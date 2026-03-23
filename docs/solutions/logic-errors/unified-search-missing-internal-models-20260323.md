---
title: Unified food search excluded recipes, staples, and buddy-shared foods
category: logic-errors
module: food-search
tags: [food-search, recipes, staples, buddy-system, unified-search]
symptoms:
  - Searching for exact recipe name returns zero results
  - Staple foods not appearing in search autocomplete
  - Buddy/partner can't find shared recipes or staples via search
root_cause: incomplete-source-coverage
severity: high
date_resolved: 2026-03-23
commits: [1f148d8, 329ed4f]
---

# Unified Food Search Excluded Recipes, Staples, and Buddy-Shared Foods

## Symptom

Searching for "protein pudding" (an exact-match recipe name) returned zero results. Users sharing a pantry with a buddy also couldn't find their buddy's recipes or staples via search.

## Investigation

The unified search endpoint (`/api/foods/search`) delegates to `unifiedSearch()` in `src/lib/food-search/unified-search.ts`. That function searched:

1. **QuickFoods** (user's custom saved foods)
2. **USDA FoodData Central** (external API)
3. **Open Food Facts** (local DB + external API fallback)

Two entire internal models were never queried:
- **Recipe** (`prisma.recipe`) - user-created recipes with full macro data
- **FoodStaple** (`prisma.foodStaple`) - pinned staple foods per meal slot

## Root Cause

When the unified search was built, it was designed around external food databases + QuickFoods. Recipes and FoodStaples were added later as separate features with their own UI surfaces (recipe book, staple pins), but were never wired into the search pipeline. The search was treated as "find new foods" rather than "find any food the user might want to log."

The buddy dimension was a second miss: even after adding recipe/staple search, the initial implementation only queried `{ userId }` (the current user). The buddy system uses `getBuddyUserIds()` to resolve shared pantry members, and this wasn't called in the search functions.

## Solution

### 1. Added `searchRecipes()` and `searchStaples()` to unified search

Both functions query Prisma with `{ contains: query, mode: 'insensitive' }` and return results mapped to `UnifiedFoodResult` with new source types `RECIPE` and `STAPLE`.

### 2. Included buddy user IDs in queries

Both functions call `getBuddyUserIds(userId)` and query with `{ userId: { in: [self, ...buddyIds] } }`. Recipes also include `{ isPublic: true }` as an OR condition.

### 3. Added source types and UI badges

- `FoodSearchSource` type: added `'RECIPE' | 'STAPLE'`
- `SOURCE_BADGES`: Recipe gets amber badge, Staple gets green badge
- `sourceMap` in FoodLogPage: both map to `'QUICK_ADD'` for logging
- `isUserFood` check: expanded to include Recipe and Staple sources
- Relevance scoring: Recipe and Staple get same `quickFoodBoost` (200 points) as QuickFoods

### 4. Wired into parallel Phase 1 search

Recipes and Staples run in parallel with QuickFoods and local OFF search (Phase 1). Their count is included in `localCount` so external API fallbacks (Phase 2) are correctly suppressed when local results are sufficient.

## Files Changed

- `src/lib/food-search/types.ts` - Added RECIPE/STAPLE to FoodSearchSource, added counts
- `src/lib/food-search/unified-search.ts` - Added searchRecipes(), searchStaples(), buddy integration
- `src/components/nutrition/FoodSearchAutocomplete.tsx` - Added source badges and isUserFood check
- `src/components/food-logging/FoodLogPage.tsx` - Added source mapping for logging

## Prevention: The "New Model Checklist"

**When adding a new food-related model to the schema, always ask:**

1. **Should this appear in search?** If it has `name` + macro fields (`calories`, `protein`, `carbs`, `fat`), the answer is almost certainly yes. Add it to `unifiedSearch()`.
2. **Should buddies see it?** If the feature has any sharing/social dimension, query `getBuddyUserIds()` and include buddy IDs. Don't assume "own data only" is correct.
3. **Does the UI know about the source?** Add the source type to:
   - `FoodSearchSource` type
   - `SOURCE_BADGES` in FoodSearchAutocomplete
   - `sourceMap` in FoodLogPage
   - `isUserFood` check if it's a user-owned food type
4. **Does relevance scoring handle it?** User-owned food types should get the `quickFoodBoost` so they rank above generic database results.

## Key Principle

> The food search is not "find new foods in external databases." It's "find anything the user might want to log." Every internal model with food data must be searchable, and every shared relationship must be queryable.

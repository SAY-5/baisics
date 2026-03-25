---
tags: [food-search, dedup, emoji, jaccard-similarity]
category: logic-errors
module: src/lib/food-search/unified-search.ts
symptoms: [duplicate-search-results, same-food-shown-twice]
date: 2026-03-25
---

# Emoji Prefixes Break Food Search Deduplication

## Problem
When a food item exists as both a Recipe and a FoodStaple (e.g. "Protein Pudding"), both appear in search results. The dedup logic uses Jaccard word-token similarity, but emoji prefixes on recipe/staple names cause the similarity to drop below the 0.85 threshold.

Example: "🍮 Protein Pudding" vs "Protein Pudding"
- words1: {"🍮", "protein", "pudding"}
- words2: {"protein", "pudding"}
- Jaccard = 2/3 = 0.67 — below 0.85, not caught as duplicate.

## Root Cause
`calculateSimilarity()` split on whitespace and included emoji characters as word tokens. Since only one side had the emoji, the intersection shrank relative to the union.

## Fix
Added `stripEmoji()` using Unicode property escapes (`\p{Emoji_Presentation}` and `\p{Extended_Pictographic}`) before Jaccard comparison. Applied only in `calculateSimilarity()` (dedup), not in `calculateRelevanceScore()` (display ranking).

Also replaced the hard-coded `shouldReplace()` with a `SOURCE_PRIORITY` map for cleaner dedup replacement across all food sources.

## Lesson
When comparing user-facing strings that may include decorative characters (emoji, special symbols), always normalize before similarity comparison. The dedup function should operate on semantic content, not display formatting.

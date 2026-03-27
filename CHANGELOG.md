# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Daily buddy food digest — email notification at 3pm ET when a buddy adds new recipes or staples (#583)
- USDA Branded Foods barcode import script — 456K+ US grocery items with UPC barcodes for improved barcode scan hit rate (#581)
- Brand selection in label scanning confirm modal — autocomplete from known brands, new brands flagged for admin review (#578)

### Fixed
- Food search deduplication across Recipe/Staple/QuickFood models — emoji prefixes no longer break similarity matching (#577)
- Add button now scrolls to search panel and auto-focuses input — no more "did it open?" confusion

- Blog: "Deprogramming, Not Programming" — manifesto post on toxic fitness mental models (#559)
- Blog: "The Free Tier Promise" — public commitment to what stays free (#560)
- Blog: "The 30-Second Food Log" — full-day logging walkthrough (#563)
- Blog: "Import Your MFP Diary in 30 Seconds" — step-by-step screenshot import tutorial (#564)
- Blog: "What Happens When You Miss a Day" — streak recovery narrative (#565)
- Blog: "Your Program Follows Your Lead" — adaptive training narrative (#566)
- Page: /mission — public-facing brand principles and belief statement (#562)
- Page: /promise — standalone free tier commitment page (#560)
- Redesign: /features restructured into workflow-based "How It Works" page (#561)
- Marketing: pricing tier audit — Free tier expanded to 9 features, Jacked to 11, "see all features" link (#472)
- Marketing: barcode + label scanning added to landing page and features page (#553)
- Marketing: MFP screenshot import cards on landing page and features page (#554)
- Marketing: streak copy updated for accuracy (7-day revival mechanic) + added to landing page (#555)
- Marketing: nutrition targets added to program builder copy (#556)
- Marketing: /features link in landing nav, /blog link in features footer (#557)
- MFP screenshot import — upload MFP diary screenshots, Vision AI parses into food log entries with review/edit flow (#543)
- Blog: "Why I Switched from MyFitnessPal" — first-person migration narrative linking all 5 MFP cluster posts (#512)
- Streak hero banner on dashboard — shows active streak count prominently above the grid (#484)
- Streak revival via backlog — amber banner with missed-day buttons, 7-day revival window (#513)
- Nutrition goals prompt at program activation — inline modal to set targets (#499)
- MFP screenshot import design doc — spike/architecture only, no code (#522)
- `?date=` URL param support for Pulse and Nutrition pages
- `GET /api/nutrition/log` endpoint for checking existing vibe checks
- `GET/POST /api/streak` endpoints for streak + gap data
- `formatUTCDate()` / `parseUTCDateString()` date helpers for `@db.Date` columns
- `NutritionLog` entries now count as qualifying streak activity
- `WeeklyStrip` distinguishes selected date (coral fill) from today (coral ring)

### Fixed
- Program page "Day 1 - Day 1" naming duplication — removed redundant prefix across dashboard, program, create, compare pages (#550)
- Mobile nav z-index — menu now renders above all page content via fixed overlay (#550)
- Program phase grouping — workouts grouped by phase with headers and duration subtitle (#550)
- Phase progression — current-workout API reads `current_phase`, advances after full rotation (#550)
- NULL `phase_duration_weeks` — AI prompts now request duration, enrichment defaults to 4 weeks (#550)
- `scripts/sync-user-from-prod.ts` — reusable tool to pull user data from prod for local debugging
- UTC timezone bugs in streak date handling — `@db.Date` columns now use UTC getters (#513)
- Food log and nutrition log POST routes now trigger `updateStreak()` for backdated entries
- Nutrition log API saves to correct calendar day (was off-by-one in US timezones)
- Landing page pricing: stale 3-tier ($0/$10/$20) → correct 2-tier (Free $0, Jacked $5/mo) matching `user-tiers.ts` (#452)
- MFP comparison blog: removed "no manual logging" claims, corrected pricing, added food search/verified data/carb cycling rows (#453)
- Nutrition-for-muscle-growth blog: softened carb cycling dismissal, added link to carb cycling guide

### Changed
- Landing page "Nutrition Targets" card → "Food Logging & Nutrition" with smart search/verified foods/recipe parsing (#452)
- Features page nutrition cards rewritten for food logging, recipe parsing, and carb cycling (#452)
- Rate limit on `/api/foods/search` — 60 req/min per IP to protect trigram queries (#448)
- Structured error logging in `unified-search.ts` — `logError()` with source tags, error IDs, query context; replaces raw `console.error` (#449)
- Verified `pg_trgm` extension lives in `public` schema on prod — migration safe to deploy (#450)

### Added
- Blog: "How to Track Macros: A Beginner's Guide" (`/blog/how-to-track-macros`)
- Blog: "Calorie Counting Made Simple: The No-BS Guide" (`/blog/calorie-counting-guide`)
- Blog: "Carb Cycling Explained: When It Works and When It Doesn't" (`/blog/carb-cycling-explained`)
- Blog: "Why Most Calorie Tracking Apps Get Food Data Wrong" (`/blog/calorie-tracking-app-food-data`)
- Blog: "Meal Prep for Your Macros: A Week-by-Week System" (`/blog/meal-prep-macros`)


### Added
- Quick check-in banner on nutrition log page — surfaces "Struggled / On track / Nailed it" as a first-class entry point when no food has been logged for the day (#436)
  - Shows above meal sections; auto-dismisses on selection or manual X; resets on date change
  - Calls `POST /api/nutrition/log` with `source: quick_checkin` (same as modal fallback)
  - `quickCheckInBanner` prop added to `MobileLayoutProps` and `DesktopLayoutProps`
- Freestyle "off-script" workout logging — log exercises not in your program (#461)
  - New freestyle workout page at `/workout/freestyle/[id]` with same one-exercise-at-a-time UX
  - Exercise search modal extracted to shared component `src/components/ExerciseSearchModal.tsx`
  - API: `POST /api/workout/freestyle` — creates singleton freestyle program + workout
  - API: `POST/DELETE /api/workout/freestyle/[workoutId]/exercises` — add/remove exercises
  - API: `GET /api/exercises/search` + `/filters` — exercise library search endpoints
  - "Go off-script" CTA on dashboard (workout day + rest day) and active workout page
  - End-of-workout "replace scheduled?" decision with quick-log integration
  - Confirmation dialog when leaving in-progress prescribed workout
  - Freestyle badge in recent activity feed
  - Program completion check skips freestyle programs
- Custom food creation when search fails or item not found (#459)
  - `CreateFoodModal` — name, brand, protein/carbs/fat with auto-calculated calories
  - `POST /api/foods/community` — saves to `foods_off` as community entry, available to all users
  - "Create custom food" CTA in search dropdown on empty/error results
  - `COMMUNITY` source type across FoodSearchSource, FoodSource enum, sourceMap, SOURCE_BADGES

### Fixed
- Food search timeout error — check content-type before JSON parse to avoid `<!DOCTYPE` crash (#459)

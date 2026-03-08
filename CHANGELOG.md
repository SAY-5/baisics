# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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

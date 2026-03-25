---
tags: [input-validation, api-endpoint, brand-review]
category: security-issues
module: src/app/api/brands/review/route.ts
symptoms: [unbounded-input, potential-abuse]
date: 2026-03-25
---

# Unbounded Input on Brand Review Endpoint

## Problem
The `/api/brands/review` POST endpoint accepted `brandName` and `foodName` with no length limits. A malicious client could submit megabytes of text into the `TEXT` columns.

## Fix
Added `.trim().slice(0, 200)` for brandName and `.trim().slice(0, 300)` for foodName before database insertion. Also added type validation for foodName (must be string or null).

## Lesson
Any user-facing API endpoint that writes to the database should validate input length at the boundary, even for low-stakes tables. `TEXT` columns in Postgres have no implicit length limit.

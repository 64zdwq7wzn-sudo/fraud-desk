# Development history

## 0.1 · 18 December 2026

- Added a pinned Sparkov simulator, fixed-reference clock and deterministic two-worker generation.
- Implemented event quality checks and 26 DuckDB inputs with same-second exclusion.
- Added seven rules, Isolation Forest, LightGBM, a frozen validation decision and native TreeSHAP examples.
- Added the responsive seven-view dashboard, offline downloads and analyst pack.
- Kept external publication separate from the build. The build specification is retained as a historical plan. See METHOD.md under docs for the implementation decisions.

## 0.2 · 18 December 2026

- Added merchant history across all cards to the analyst detail panel.
- Added an optional LightGBM score floor alongside capacity, with observed review counts and hypothetical recovery.
- Preserved the original three-way evaluation and 26 predictive inputs.

## 0.3 · 18 December 2026

- Added system, light and dark themes, view transitions, keyboard shortcuts, loading and error states, and shareable view settings. The method highlight only changes presentation.
- KPI count-ups take 700 ms. Other motion takes 160–330 ms. Reduced motion displays final values immediately.
- Made Overview interactive with a date brush, shared tooltip, legend controls, date-filtered alert examples, simulator annotation and a skippable four-step tour.
- Completed a one-time aggregation of saved predictions and labels. Only daily reviews, frauds flagged, false alarms and flagged cents were added per method and capacity. Every build reconciles the daily measures with existing quarter totals. No retraining, re-scoring, freeze change or new method selection took place.

## 0.4 · 18 December 2026

- Linked staffing and model comparison by daily limit. Added capacity gains, review mix, hypothetical recovery, break-even, two staffing scenarios, confusion counts, daily-rank precision and recall, and a pauseable rank replay.
- Added decision-first card triage with session scoring and dictionary notes. The synthetic sample cannot assess analyst performance.
- Aggregated the existing test predictions once for linked pattern counts and once for rank prefixes. Added reconciliation gates. The model, freeze record and original exports remain unchanged apart from these aggregate additions.
- Added processing checks, duration bars, a 26-input illustrative payment, timeline, holdout explanation and an accuracy counterexample.
- Standardised the Overview currency figures to cents, derived period and policy labels, improved dark placeholder contrast and refreshed the BA pack. Local build only.

## 0.4.1 · 18 December 2026

- Pinned the data-quality test fixture to UTC so the suite passes on machines in any time zone.
- Published the repository to GitHub and the static site to Vercel.

## 0.4.2 · 18 December 2026

- Replaced the top-score practice queue with a reproducible validation sample using seed 42. The available groups yielded 75 caught frauds, zero false alarms, 75 missed frauds and 75 correct clears. Empty slots stay empty.
- Added a boolean flagged field, signed TreeSHAP reasons below the cut, matching merchant history and a shuffled practice order. The queue reports the actual mix and scores both decisions against revealed labels.
- Replayed the study using the frozen LightGBM model for validation and saved predictions for the full test quarter. All evaluation summaries and the freeze record were preserved. Overview date links show test-day totals separately from validation practice.
- Added sampling, export and browser scoring regression tests. Updated the analyst pack and method notes.

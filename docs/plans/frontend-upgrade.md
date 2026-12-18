# Fraud Desk · Front-end upgrade

## Scope

Keep the one-page, offline build, existing results, synthetic labels and every limitation. Preserve the dark teal navigation and improve the visual hierarchy, spacing and mobile layout. Replace wide mobile tables with labelled records. Start each interaction with a keyboard path, a text equivalent and a visible selected state. Use distinct line styles and direct labels alongside colour.

## Completed in 0.3

The shared layer provides appearance controls, motion, keyboard navigation and URL state. Overview uses dates and days_without_fraud from overview.json, plus daily and by_day from models.json. The range reads the fixed capacity from validation_metrics[chosen].k. An alert drill-down matches the selected UTC date against alerts.json ts. The four-step tour is stored locally. No study data is written to local storage.

## Interaction plan

Paths below start inside each export’s `data` object. The enclosing `run_id`, `synthetic` and `split` identify the shared study.

| View | Proposed interaction | Exported fields |
| --- | --- | --- |
| Overview | Toggle methods, pin a date and compare daily and cumulative flagged value with a keyboard-accessible data table. Annotate days with no fraud. | overview.json — dates, days_without_fraud, chosen. models.json — each method’s daily and curve[].k. |
| Review capacity | Pin one scenario and compare a second. Show changes in reviews, false alarms, flagged value and review cost. Keep estimated recovery conditional on the user’s assumption. | models.json — curve[].k, alerts, frauds_flagged, false_alarms, flagged_cents, review_cost_cents and lgbm.threshold.{cuts,grid}. overview.json — dates, frauds. |
| Alert queue | Filter by category and amount, move between cases without losing the filter, inspect positive score contributions and reveal the outcome. | alerts.json — id, ts, category, amount, rank, score, km, reasons[].{feature,value,impact}, fraud. pipeline.json — context.merchants[id]. |
| Fraud patterns | Switch between fraud count, rate and amount. Compare two bins within one dimension. Explore aggregate activity before and after first fraud. | patterns.json — hour, category, amount, distance with n, f and cents. cohort — cards, before_events, after_events, before_cents and after_cents. |
| Model comparison | Select a reference method, inspect monthly differences, toggle the largest fraud and compare subgroup false-positive rates. | models.json — monthly, curve, without_max, ap, audit[].{field,group,n,fpr}. overview.json — chosen and validation_metrics. |
| Pipeline and method | Step through measured stages, inspect counts and file sizes, and trace the training, validation and test populations to the relevant download. | pipeline.json — stages, rejected, raw_bytes, parquet_bytes, context.rows and context.seconds. overview.json — train, fitted, validation, events, start, end and dates. |

## Evidence boundaries

The original daily and monthly series describe the original review policy. The approved one-time aggregate by_day covers every exported capacity and is reconciled on each build. Changing capacity must not shift those series. Only LightGBM has a score grid. The exported alert examples are all fraud positives, so the sample cannot support a representative classification exercise. The pattern bins are separate aggregates, with no joint distribution. Stage times can overlap. Never sum them as end-to-end runtime.

Derive displayed results, dates and ranges from the exports. Audit hard-coded chart indices, sampling descriptions and other numeric labels before implementing. Use existing summaries for further extensions. Stop and report missing evidence if a study rerun would be necessary. Preserve flagged value separately from hypothetical recovery.

## Acceptance checks for each implementation prompt

1. Write the relevant browser or export checks first and observe the expected failure.
2. Keep interactions keyboard-operable with visible focus, 44 px targets, chart alternatives and no horizontal scroll at 320, 390, 768, 1024 and 1440 px.
3. Use 150–350 ms ease-out changes to transform or opacity only when showing a change of state. KPI count-ups take 700 ms. With reduced motion, render the final state immediately.
4. Run make site test, check for zero axe violations, compare results to the frozen exports and verify offline operation. Commit and report the change with 1440 and 390 px screenshots.

# Fraud Desk upgrade

Baseline 2dddf14 · 616,705 bytes · local only. Steps 0–2 complete. All references below are to the data object of the named export.

## Data checks before implementation

- 3 · Confirmed models.*.curve contains k, alerts, frauds_flagged, false_alarms, flagged_cents, value_recall and review_cost_cents at all 50 stops. LightGBM threshold.cuts and grid, overview.dates, frauds, total and validation_metrics supply the scenario and baseline.
- 4 · Confirmed alerts[].id, ts, amount, category, km, rank, score, fraud and reasons[].feature/value/impact, pipeline.context.merchants and overview.validation_metrics. All six reason keys have dictionary entries.
- 5 · Confirmed patterns.hour/category/amount/distance and cohort are training marginals. Joint counts are missing. Saved test scores have ts_utc, category, amount_cents, km_home and sealed labels. Export test-only patterns.linked by hour and category with band and weekday counts. Check overview.events, frauds, total.
- 6 · Confirmed models.*.curve precision, recall, alerts, frauds_flagged, false_alarms and flagged_cents plus overview.events, frauds and total. Individual daily ranks missing. Aggregate cumulative reviews, frauds and cents from saved scores and sealed labels at each rank through the maximum slider stop, then sample the PR tail through full coverage.
- 7 · Confirmed pipeline.stages, cards, customers, rejected, raw_bytes, parquet_bytes, overview.rows, events, dates, total, frauds and patterns.linked.cells. Real event export prohibited. Use a labelled first-payment illustration from synthetic aggregate means and the published dictionary formulas.
- 8 · Confirmed overview.start, dates, train, fitted, validation, chosen, validation_metrics, events and frauds. Freeze refers to the same validation population. Validation immediately precedes the test quarter. All five JSON downloads and the packaged analyst file are present.
- 9 · Checked all five exports and the existing formulas against the frozen figures. Audit the embedded data, user controls, threshold balances, exact range amounts, feature labels, build size, navigation and both themes.

## Results
- Step 3 · done · make site test passed (19 passed in pytest, browser suite green). No skips. Gain uses every exported stop. Break-even is unavailable for zero flagged value. Light and dark screens reviewed.
- Step 4 · done · make site test passed (19 passed in pytest, browser suite green). No skips. All sampled outcomes are positive. The score covers first attempts on sampled cases in this visit only. Screens reviewed in both themes.
- Step 5 · done · make site test passed (20 passed in pytest, browser suite green). No skips. Counts on tiles keep small all-positive groups in context. Training marginals remain separate. Reviewed light and dark screens.
- Step 6 · done · make site test passed (21 passed in pytest, browser suite green). No skips. Ranks through the slider maximum are exact, then every hundredth rank plus full coverage for the PR tail. The race reads every rank. Both themes reviewed.
- Step 7 · done · make site test passed (21 passed in pytest, browser suite green). Illustrative-row fallback protects private events. Four steps cover all 26 features. Stage and example screens reviewed in both themes.
- Step 8 · done · make site test passed (21 passed in pytest, browser suite green). No skips. Timeline and cards animate once on entry, downloads verified. Both themes reviewed.

- Step 9 · done · make site test passed with 21 Python tests and the browser suite. Zero axe violations or sideways overflow in all 70 final captures. Keyboard and reduced-motion runs passed. No skips or deployment. HTML grew from 616,705 to 815,050 bytes, below 1,500,000 bytes.

## Numeric audit and fixes

| View | Sources and checks |
| --- | --- |
| Overview | Dates, quarter and period come from overview.dates. The full-period value, total and difference now use the same cents precision as a window. Original transactions cover all months. Windows use reviews. |
| Review capacity | Slider endpoints, presets and assumed cost come from curve and validation_metrics. All 50 displayed default flagged values and break-even rates were checked. With a score floor, the grid supplies observed queue counts. The equal-capacity table preserves its original whole-dollar convention for flagged value. Costs now show cents. |
| Alert queue | All case values, score contributions and ranks use the original alerts and merchant context. The note uses the actual sample size and describes the sampling bias. Scoring depends only on locally revealed outcomes and first decisions. |
| Fraud patterns | All linked counts reconcile to overview.events, frauds and total. Zero-count cells are distinct from zero frauds. The training and cohort sections use their original separate summaries. Cohort spending now shows cents. |
| Model comparison | All three rank series reconcile at every capacity and at the population endpoint. Confusion counts use actual reviews. Monthly and sensitivity figures show cents and are labelled with the original policy. |
| Pipeline | Counts, sizes and timings use pipeline and overview. The number of inputs is derived from the dictionary keys. The example applies formulas to aggregate-derived inputs with empty history and co-located home and merchant. |
| Method | Dates use the test period and preceding validation quarter. The fitting count, daily limit and review cost come from exports. Accuracy of clearing every payment uses the full negative share. Unexported configuration sizes are described qualitatively. |

The original values in all five JSON files match the baseline after excluding only the new linked and rank_curve aggregates. Both freeze files and the fitted model match their recorded checksums. The local build retains the original selected method. No training, scoring or new transaction-level export occurred.

[All 94 screenshots](screens/README.md) · [Method and limitations](METHOD.md)

**Complete · Steps 0–9**

## 0.4.2 · Analyst practice

- Done · Replayed the frozen study and refreshed the sample and merchant context. Seed 42 produced 75 caught frauds, 0 false alarms, 75 missed frauds and 75 correct clears. No false alarms existed at the validation cut, so the scorecard reports the actual mix. The earlier all-positive sample is superseded.
- Verified every sampled label, payment and merchant history against the private run. The original model, freeze record and published comparison figures are unchanged. All 225 practice decisions were exercised in a browser. Always flagging and LightGBM each scored 150, on different cases.
- Passed make site test with 24 Python tests and the browser suite. All seven views passed axe and overflow checks at five widths in both themes. The updated page is 797,126 bytes, down from 815,050. Screenshots are in docs/screens/final and docs/screens/step-4. No deployment.

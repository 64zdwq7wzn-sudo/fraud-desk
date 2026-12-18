# 05 · Model card

Synthetic end-of-day prioritisation only. Run e19f8570eee4 spans 2023–24 with 21,647,010 clean rows. Training period 15,534,846, validation 2,841,173, test 3,270,991. Rules and classifiers use the predeclared sample of 1,941,854 training rows with an additional 500,000-row limit for Isolation Forest. LightGBM used 300 boosting rounds.

Selected on July–September validation by maximum fraud value at 100 reviews per day. The choice was LightGBM. The following results use all October–December transactions, including 13,442 frauds worth $7,251,024.28.


| Method | Flagged value | Frauds | False alarms | Precision | Recall | Value recall | Average precision |
|---|---|---|---|---|---|---|---|
| LightGBM | $5,471,059.04 | 8540 | 660 | 92.83% | 63.53% | 75.45% | 98.75% |
| Isolation Forest | $3,044,910.65 | 3595 | 5605 | 39.08% | 26.74% | 41.99% | 7.87% |
| Rules | $1,212,423.70 | 1971 | 7229 | 21.42% | 14.66% | 16.72% | 2.63% |

## False-positive rates by group for the selected method

Rate equals selected legitimate payments divided by all legitimate payments within the group. Support counts all events. Groups under 30 events are suppressed.

| Grouping | Band | Support | False-positive rate |
|---|---|---|---|
| age_band | 25–44 | 1423639 | 0.03% |
| age_band | 45–64 | 1036080 | 0.02% |
| age_band | 65+ | 536771 | 0.01% |
| age_band | Under 25 | 274501 | 0.01% |
| pop_band | 100k+ | 1294296 | 0.02% |
| pop_band | 10–99k | 1459894 | 0.02% |
| pop_band | Under 10k | 516801 | 0.02% |

Sparkov creates distinct fraud episodes and can suppress normal activity on fraud days. Large apparent performance gains may be simulator-specific. Customers recur across periods. The exercise assumes timely label availability. Scores are not calibrated probabilities. Do not use for live approval, declines, credit assessment, individual profiling or claims of recovered money or real-world fairness.

## Calendar effect

The simulator produced transactions but no labelled fraud on 6 days (2024-12-26, 2024-12-27, 2024-12-28, 2024-12-29, 2024-12-30, 2024-12-31). At 100 reviews per day those days alone contributed 600 of 660 false alarms for LightGBM. The comparison retains the original fixed daily capacity. A future study could validate a minimum risk score for leaving slots unused.

In training, some merchant categories appear only on fraudulent events. These regularities can make synthetic fraud far easier to rank than real fraud. The 225 validation examples are illustrative, with outcomes deliberately revealed on demand. Use the full test table for performance.


The raw-score threshold explorer is retrospective. It uses cached Q4 predictions without another model fit. No threshold was selected using Q4. Performance at any newly chosen threshold would need confirmation on fresh data.

The precision–recall chart sweeps daily rank limits. The average precision column uses the pooled original scores. Linked test-quarter counts are separate from training distributions.

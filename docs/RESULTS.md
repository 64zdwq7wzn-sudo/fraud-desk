# Held-out results · Synthetic Q4 2024


| Method | Flagged value | Frauds | False alarms | Precision | Recall | Value recall | Average precision |
|---|---|---|---|---|---|---|---|
| LightGBM | $5,471,059.04 | 8540 | 660 | 92.83% | 63.53% | 75.45% | 98.75% |
| Isolation Forest | $3,044,910.65 | 3595 | 5605 | 39.08% | 26.74% | 41.99% | 7.87% |
| Rules | $1,212,423.70 | 1971 | 7229 | 21.42% | 14.66% | 16.72% | 2.63% |

# 01 · Business requirements

An operations manager needs to choose how to allocate a fixed number of end-of-day reviews. Analysts need a reason to investigate. Customers may be affected by mistaken suspicion. No actual payments are declined.

- BR1. Rank all eligible payments using strictly earlier history and observable payment details.
- BR2. Compare the value flagged at a daily limit of 100 without exceeding that limit. One payment is one review.
- BR3. Show how staffing affects false alarms, cost and exposure. Separate flagged dollars from any hypothetical recovery.

## Staffing decision

Use LightGBM, selected on validation, as the reference at 100 slots. The table covers Q4 2024 on synthetic data. Review cost is assumed to be $5.


| Daily slots | Reviews | Frauds | False alarms | Flagged value | Review cost |
|---|---|---|---|---|---|
| 50 | 4600 | 4300 | 300 | $3,171,595.42 | $23,000.00 |
| 100 | 9200 | 8540 | 660 | $5,471,059.04 | $46,000.00 |
| 200 | 18400 | 13189 | 5211 | $7,221,892.22 | $92,000.00 |

Going from 50 to 100 adds 4,600 reviews and flags another $2,299,463.62. Going from 100 to 200 adds 9,200 reviews and flags another $1,750,833.18 at $46,000.00 additional cost.

Keep 100 as the planning baseline. Consider a controlled staffing trial only if the team could recover more than 2.63% of the incremental amount, before other costs. The simulation cannot determine actual recovery.

BR4. Allow the manager to set an optional minimum LightGBM score alongside the daily cap. Show the resulting volume, fraudulent payments, false alarms, review cost and estimated net savings. Hypothetical recovery defaults to zero. Break-even is review cost divided by flagged value. No rate is reported when flagged value is zero.

BR5. Compare daily staffing levels at the same minimum score. Preserve the fixed reference when changing the exploratory capacity.
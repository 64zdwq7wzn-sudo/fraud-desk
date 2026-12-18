# Fraud Desk · Business analysis pack

Shrey Gol · Synthetic study · e19f8570eee4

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

---

# 02 · User stories and acceptance checks

## Analyst · BR1 and BR2

Given a synthetic validation payment ranked by LightGBM, when I open it, I can see its day rank, amount, time and signed contributions before the outcome. When I reveal the result and press Escape, the dialog closes and focus returns. Check the alerts route in build/test/e2e.js.

## Manager · BR2 and BR3

Given 100 daily slots, when I set the slider to 50, the table agrees with the 50-slot export. When I change review cost or assumed recovery, the score rankings and counts stay fixed. See build/test/e2e.js and tests/test_metrics.py.

## Data reviewer · BR1

Given two payments at the same second, neither can change the other’s history. A first payment retains missing prior values. See tests/test_data.py.


## Manager and analyst · BR4

Given a daily limit, increasing the score requirement must never increase reviews. At an unchanged threshold and limit, changing the recovery assumption must leave actual selections unchanged. Given a sampled alert, show the merchant’s earlier activity across all cards separately from its model contributions. See test_merchant.py and build/test/e2e.js.

## Analyst practice and staffing · BR5

The analyst can flag or clear an example before revealing its label. Only first attempts count. A staffing change must update the confusion counts and marker without changing the validation decision.

---

# 03 · Data dictionary

All data is synthetic. Source fields are pipe-delimited strings. Bronze contains typed values and the outcome. Outcomes are separated before features are computed.


| Source fields | Use after ingestion |
|---|---|
| ssn, first, last, gender, street, city, state, zip, job, profile | Discarded at ingest |
| cc_num, acct_num | SHA-256 text digests using distinct field prefixes. No public keys. |
| dob, city_pop | Audit-only age and city bands. Drop originals. |
| trans_num | Private unique key for joins and tie breaks |
| trans_date, trans_time, unix_time | UTC timestamp and epoch seconds, checked for equality |
| lat, long, merch_lat, merch_long | Numeric geographic coordinates for distances only |
| category, merchant | Category analysis and card-level history. No public merchant names. |
| amt | USD decimal converted to integer cents |
| is_fraud | Binary outcome, excluded from the feature table |

## Numeric inputs

Flags and counts are whole numbers. Other values are numeric. Empty counts and sums become zero. First-visit flags become one. Unsupported ratios, previous distance, time gap and prior statistics remain missing. The forest uses training medians. LightGBM handles missing inputs directly.

Let t be the current UTC second. For the same card, W(d) means **[t − d, t)**, including the lower bound. One day is 86,400 seconds. Use the current event’s observed amount A in USD, UTC time, merchant, category and coordinates. All historical comparisons exclude the current second and all peers at that second. Carry earlier activity across split boundaries. Merchant and category matches are within card. Use binary 0/1 flags.

| No. | Input | Exact definition |
|---|---|---|
| 01 | `n_1h` | Count in W(1 hour). |
| 02 | `n_24h` | Count in W(24 hours). |
| 03 | `n_7d` | Count in W(7 days). |
| 04 | `amt_1h` | Sum of USD in W(1 hour). |
| 05 | `amt_24h` | Sum of USD in W(24 hours). |
| 06 | `amt_7d` | Sum of USD in W(7 days). |
| 07 | `log_amt` | Natural log of 1 + A. |
| 08 | `med_30d` | Continuous median of prior USD in W(30 days). |
| 09 | `amt_vs_med30` | A divided by med_30d if positive. |
| 10 | `amt_z30` | (A − prior mean) / prior sample standard deviation in W(30 days), requiring at least two values and positive deviation. |
| 11 | `is_round` | 1 when amount_cents is divisible by 100. |
| 12 | `above_max30` | 1 when A exceeds the previous maximum in W(30 days), 0 if no history. |
| 13 | `hour_sin` | sin(2πh/24), with h the integer UTC hour. |
| 14 | `hour_cos` | cos(2πh/24). |
| 15 | `is_night` | 1 for UTC hours 00 through 05 inclusive. |
| 16 | `is_weekend` | 1 on Saturday or Sunday UTC. |
| 17 | `secs_since_prev` | t minus the latest strictly earlier card timestamp. |
| 18 | `km_home` | Haversine distance from home to current merchant, Earth radius 6,371 km. |
| 19 | `km_prev` | Haversine distance from the previous merchant location to the current one. |
| 20 | `kmh_prev` | 3,600 × km_prev / secs_since_prev for a positive gap. A location-change proxy only. |
| 21 | `first_at_merchant` | 1 if no strictly earlier observed event at the same merchant. |
| 22 | `n_merchant_30d` | Count at this merchant in W(30 days). |
| 23 | `first_in_category` | 1 if no strictly earlier observed event in this category. |
| 24 | `cat_share_30d` | Count in this category divided by all events in W(30 days), null for zero denominator. |
| 25 | `n_category_24h` | Count in this category in W(24 hours). |
| 26 | `merchants_7d` | Count of distinct merchants in W(7 days). |


## Merchant context for analysts

The following four columns live in separate Parquet files. They cover all cards sharing the same simulated merchant name. Calculations in sql/analysis/merchant.sql use DuckDB windows over the entire merchant population after combining card batches. The windows end immediately before the current second. A count or spend sum starts at zero. Ratios with no prior observations are null. These fields are descriptive and excluded from the 26 frozen scoring inputs.

| Column | Definition |
|---|---|
| merchant_n_1h | Prior payment count at this merchant in one hour |
| merchant_n_24h | Prior payment count at this merchant in 24 hours |
| merchant_spend_24h_cents | Total payment cents at this merchant over the previous 24 hours |
| amount_vs_merchant_30d | Current payment divided by the merchant’s prior 30-day mean |


---

# 04 · Data quality

Run e19f8570eee4 ingested 21,647,010 synthetic events. The pipeline retained 21,647,010 and rejected 0. The independent audit counts unique transaction IDs by their first hexadecimal character. Development tests inject invalid records even when the simulation is clean.

| Check in processing order | Action | Owner |
|---|---|---|
| Missing chunks, unreadable CSV or unexpected card reuse | Halt the run and inspect generator output | Data engineer |
| Missing key, impossible time or UTC mismatch | Reject row | Data engineer |
| Non-positive amount or non-binary label | Reject row | Analyst |
| Missing or invalid coordinates, missing merchant or category | Reject row | Analyst |
| Identical duplicate or conflicting valid ID | Retain one identical record. Halt on conflicts. | Data engineer |
| Duplicate global keys or inconsistent stage totals | Block release and reconcile the batch | Reviewer |

The first failing row rule owns the rejection count. This version does not enforce a merchant-category allowlist. The source is the pinned simulator.


---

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

---

# 06 · Risks and controls

| Risk | Owner | Control and evidence | Residual uncertainty |
|---|---|---|---|
| Leakage | Engineer | Strict prior windows and no label inputs. test_time. | Availability delays are simulated. |
| Shift | Analyst | Inspect monthly comparison and daily chart. | Q4 is a single period. |
| False alarms | Manager | Report legitimate alerts and capacity. test_example. | Customer impact is unknown. |
| Bias | Reviewer | Exclude demographic inputs. Inspect model card by group. | Location can proxy demographics. |
| Simulation bias | Analyst | Inspect pattern rates and day concentrations. | A new institution requires a new study. |
| Disclosure | Engineer | Restrict alert fields and check public JSON. test_public_files. | Synthetic fields still require review. |
| Financial overclaim | Manager | Separate hypothetical recovery and review cost. Browser test. | Recovery has not been measured. |


Post-test exploration is a selection risk. The analyst must retain the original comparison and validate any proposed threshold on a new time period before relying on it.

The validation sample deliberately overrepresents fraud and may have empty outcome groups. Do not use practice scores to assess analyst ability or estimate population accuracy. Compare the full-quarter confusion counts instead.

---

# 07 · Review lifecycle

1. At UTC close, validate completeness and compute each payment’s historical inputs.
2. Rank and break ties by transaction key. If the day is short, queue every available item. Do not carry unused slots over.
3. An analyst inspects the amount, day rank and supporting evidence. Where evidence is ambiguous, refer the case to a second reviewer.
4. Record confirmed or cleared status with the decision time and reviewer. In the demo, reveal a pre-existing simulated label instead.
5. Review false positives, missed cases and changes in activity as a team. Retain mature feedback for a separately versioned training cycle.

The public interface implements retrospective inspection. It does not create cases, modify payments or update models.

In Analyst mode the visitor records a local practice decision before revealing the synthetic label. The visitor and LightGBM each earn a point for matching the revealed label. LightGBM predicts fraud for flagged payments and legitimate for those below the cut. The score resets on leaving the queue.
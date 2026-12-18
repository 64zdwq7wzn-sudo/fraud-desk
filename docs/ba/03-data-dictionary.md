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


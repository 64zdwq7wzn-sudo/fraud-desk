# Method and limitations

This is a retrospective, synthetic, end-of-day exercise. No intervention or savings were observed. All times use UTC. Ranking individual transactions can place several events from one card in the same queue.

## Reproduction

Use Python 3.12 on Linux, two worker threads per heavy stage and local disk. The original run used an environment with about 9.7 GiB of RAM. Allow at least 16 GiB of free storage for an isolated full run, plus dependencies. The generator, SQL and fit stages have separate limits. Overlapping independent generator and SQL batches during development means the measured stage times cannot be added to obtain end-to-end wall time. The Makefile runs stages sequentially.

Sparkov revision b5eb45c89d36f2aa4ef16044a42945bed8b96d93 is included with its licence and source data. The runner calls the upstream modules from their own working directory. It fixes the reference date, time zone, job boundaries, and seeds for Python, Faker and NumPy. The adapter uses a fixed 365-day birthday reference. It seeds each profile and customer chunk separately with a root seed of 42. Faker, NumPy and Python versions are pinned to the tested environment. Two independent tiny runs matched byte for byte. A second complete study was not run. Parquet encoding, host libraries and parallel floating-point reductions can affect checksums across machines.

The initial 1,000-customer, 21-month pilot generated 1,509,093 transactions in 27.4 s. A 680-customer development run produced 1,061,000 transactions through September 2024. The separate 12,400-customer full simulation produced 21,647,010 payments on 12,376 active cards. Some profiles can generate no payments. The pilot and sample were not appended to the release. The full run was independently checked for duplicate IDs using sixteen disjoint key partitions.

## Methods

Read each 500-customer group together. Keep a single card in one group throughout the observation period. Bronze data stays in memory. Write event and outcome Parquet files separately. Fit on January 2023 through June 2024. Keep Q4 outcomes separate while computing features, fitting and selecting the method. See DATA_DICTIONARY.md for definitions.

Full training would require a large dense feature matrix. To bound memory, sample 12.5% of the training events in each shard with stable seeds, independently of labels. The rule quantiles and the boosting model use those 1,941,854 rows. Isolation Forest draws 500,000 of them and fits 200 trees without labels. Missing forest values use training medians. Higher anomaly scores are more suspicious.

Seven rules assign one point per hit. Their exact numeric thresholds are in the freeze record. They test a high overnight amount relative to history, a large first purchase at a merchant, a one-hour burst, unusual distance plus a new amount high, a new category with a large z-score, high overnight category activity, and high merchant diversity plus high spend. Ties break on the internal transaction key in ascending order.

LightGBM uses 31 leaves, 0.05 learning rate, training class weights and a 300-round ceiling. Early stopping monitors average precision on a seeded 200,000-row validation subsample with patience 50. The full validation set determines the recommended method by fraud cents at 100 daily reviews, then precision and fixed method order. All three methods score every final-quarter row before seeing test labels. Scores and configuration are cached privately under the run folder. Run only trusted local artefacts. Never load someone else’s joblib file.

The 50 capacities are prefixes of the same daily ranking. Every day in this run had at least 500 transactions. The reporting driver checks that the evaluation quarter has 92 observed days. Missing dates stop the run for review. The largest-event sensitivity removes the single largest fraud from flagged totals without reranking. Average precision uses all event scores and labels. Native LightGBM TreeSHAP contributions are checked against the raw margin before selecting reasons. Flagged cases show the three largest positive contributions where available. Below the cut, reserve a place for the strongest positive and strongest negative impact when present, then fill up to three by absolute magnitude. LightGBM scores are not probabilities.

## Limits

The simulator chooses special fraud profiles, concentrates fraud into short bursts and suppresses ordinary transactions on those dates. This creates unusually predictable patterns and a thin tail at the end of the simulation. A concentration of synthetic positives among top-ranked payments is not evidence of bank-level performance. Investigation delays, customer disputes and recovery are unobserved. No identity keys, raw coordinates or merchant names are exported.

The repository is a local research build. Private directories are separate files, not a security boundary. Run-level locking and completed-score reuse reduce accidental reruns but are not an external tamper-proof holdout. On a clean checkout, make full is a reproduction, not another independent test. No GitHub push, hosted telemetry or public deployment is needed.

## Analyst context and exploratory score floors

The second build retains the originally frozen model files and evaluation. The new build/context.py step uses no new training or model selection. It redistributes cleaned payments by merchant across all card partitions, then runs sql/analysis/merchant.sql and exports four anonymised measures for each sampled validation payment. No merchant names are transmitted. A merchant name may pool different simulated locations. It is not an outlet identifier.

The threshold grid groups the existing daily top 500 LightGBM predictions by score floor and blocks of ten daily ranks. Cumulative sums give actual reviews, selected fraud count and fraud cents at every combination. A stricter minimum can leave places unfilled. Turning the minimum off reproduces every saved LightGBM budget. Net savings are a scenario equal to user-supplied recovery fraction times flagged value, minus per-review cost times actual reviews. This retrospective exercise does not estimate real losses prevented or establish a new policy.

## Daily totals for interactive exploration

For this release, a one-time aggregation of saved predictions joined the existing scores and sealed labels by transaction key. No model was trained or scored again. The freeze record, validation choice and tie order are unchanged. The aggregation used the original per-day score order and took each existing review limit as a prefix. It did not apply an experimental score floor.

In models.json, each method’s by_day object is keyed by daily capacity. Its arrays follow overview.json dates in UTC. Each day contains only reviews, frauds flagged, false alarms and flagged cents, in that order. The new export contains no transaction rows, identifiers or merchant names. The separate, pre-existing Alert queue remains a sample of synthetic examples. The final-quarter dates have daily review totals only. Clear the date to browse validation examples.

Every static build verifies all four integer sums against every corresponding quarter summary and checks the selected policy against the original daily amounts. The build stops on a mismatch. Regular site builds use only the packaged summaries. A selected window shows reviews because daily transaction counts and total fraud opportunity are unavailable. The comparison bars then use the largest flagged amount in the window as their scale. The table underneath always covers the full quarter.

## Linked patterns and model curves

The interactive test views add two one-time aggregations of existing predictions and sealed labels. Neither operation trains, scores, tunes or changes the frozen model. No identifiers, coordinates, merchant names or individual transactions were added to the exports.

- The linked heatmap covers the test quarter. In patterns.json, linked.cells[hour][category index] holds payments, labelled frauds, fraud cents and three arrays of payment and fraud counts. The arrays follow the exported amount, distance and weekday labels. Band boundaries match the training analysis. Groups with no payments have no rate. Bars are relative to the highest observed rate within each dimension. Training marginals remain separate.
- In models.json, rank_curve contains daily rank, cumulative payments, cumulative frauds and cumulative flagged cents. Prefixes use the original deterministic tie break. The export retains every rank through the largest staffing limit, then every hundredth additional rank and the population endpoint. Curves divide cumulative frauds by cumulative payments for precision and by all test frauds for recall. The pooled average precision in the table remains a different measure.
- The build checks all heatmap marginals against their parent cells and all cells against quarter totals. It checks rank totals against every exported capacity and full population coverage. All reconciliation uses integers.

## Interaction limits

Analyst mode scores the visitor and LightGBM independently against each revealed synthetic label. The practice tally cannot estimate a population false-positive rate. The staffing break-even rate divides review cost by flagged value. Zero flagged value has no meaningful rate. The recovery input is a hypothetical assumption.

The feature walkthrough is an illustrative first payment. Its amount is the mean labelled fraud amount expressed in cents. It uses the first period date, the busiest UTC hour and co-located home and merchant. History is empty. No sample is re-scored.


## Validation practice · 0.4.2

For each UTC day in July–September 2024, use the original LightGBM ordering and tie break. Split ranks 1–100 and 101–300 by the synthetic label. Sort each pool by internal key, draw up to 75 without replacement using NumPy’s default generator seeded with 42, then shuffle the combined sample with the same generator. The pools contain 9,200 caught frauds, zero false alarms, 6,091 missed frauds and 12,309 correct clears. No substitution is allowed. This yields 225 examples. The fixed cut and synthetic data make the flagged group entirely positive. Use the full October–December results for performance.

The practice refresh checks the published freeze and model digest, recomputes validation margins and reconciles the validation decision. It replays the three test reports from saved predictions and labels and requires exact agreement with the stored results. The original run timings are retained. Only the exported example count, example rows and their merchant context change. The local practice-keys.json file links display codes to history and is bound to the sample by a digest. Internal keys and merchant names stay outside the public export.

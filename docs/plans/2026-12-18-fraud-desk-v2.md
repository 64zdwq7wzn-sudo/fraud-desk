# Fraud Desk implementation plan

**Shrey Gol · Version 2.0 · 18 December 2026**  
Companion to *Fraud Desk · Project outline v2.0*. This is a build specification. All checkboxes are open. No production results are claimed.

**Decision to support.** At the end of each day, which ranking puts the most synthetic fraud value in the first 100 transactions an analyst can review? Compare hand-written rules, Isolation Forest and LightGBM on the same transactions. Show how the workload changes if the team can review 50 or 200 instead.

**How to use this plan.** Work through tasks 1–8 in order. For each task, write the named checks first, observe the relevant failure, implement the smallest working change and run that task’s tests plus affected regressions. Record evidence in the named outputs. Commit the specific files, including new tests, only after the exit criteria pass. Tasks and pipeline stages have different purposes. Tasks include the site and documentation. The seven stages process data.

## What changed in version 2

| Earlier problem | Decision and verification |
|---|---|
| An 18M-row run could meet the build plan and miss the outline’s target. | Require at least 20,000,000 **clean, unique** rows for the full release. Aim for 21M to allow for drops. Reconcile counts at each stage. |
| The outline asked for 25+ features. The plan listed 19 and called them 22. | Specify exactly 26 numeric behavioural inputs in task 3. Test names, order, formulas and count. Keep age and population bands for audit only. |
| A category’s full training fraud rate could expose its own or future outcomes. | Remove all label-derived inputs. Keep category fraud rates in training reports. Prove feature invariance when labels change. |
| A sample test run and a later full test could expose the holdout twice. | Development stops at September 2024. Freeze the policy and three fitted scorers before evaluating October–December once. |
| The simulator command and seeding assumptions were unreliable. | Use month-day-year at the Sparkov boundary, pin the source, control worker seeds and the clock, and compare two clean runs. |
| Money flagged was treated as a loss avoided. | Report flagged fraud value, operating cost and an optional recovery scenario separately. The default view makes no recovery assumption. |
| The example queue could overlap, misrepresent outcomes or imply the wrong model. | Draw distinct examples only from daily LightGBM selections. Explain the sample design, preserve the day rank and calculate performance from the full scored population. |

## Fixed design decisions

- Use only synthetic transactions. The exercise is an end-of-day review simulation in UTC. No streaming, automatic declines, real customers, paid infrastructure or live banking integration.
- Use Python 3.11+ with a locked interpreter and packages, DuckDB over Zstandard Parquet, PyArrow, NumPy, scikit-learn, LightGBM, SHAP and pytest. Keep pandas to bounded extracts. Use a pinned supported Node LTS, npm lockfile, Playwright, axe-core, GitHub Actions and a static Vercel build.
- Budget two CPU cores and no GPU. Set thread limits for DuckDB, BLAS and model training. Record available memory, DuckDB limit, scratch directory, peak disk use, peak resident memory and hardware. Never assume the database’s memory cap covers other libraries.
- Root seed 42. Derive stable named seeds for separate streams. Use UTC, fixed ordering and versioned configuration. Store dollars as integer cents, use decimals for display and round only at presentation or scenario settlement.
- Sample acceptance range is 800,000–1,500,000 clean rows through September 2024. Full target is 20–25 million clean rows over 2023–24. A larger valid run may be reported at its measured size. Never round up to meet the minimum.
- Code under MIT, original documentation under CC BY 4.0. Preserve upstream licences and attribution. Licence third-party data and assets only under their actual terms. Treat IBM TabFormer as a separate fallback study if supplied and verified. Never combine sources silently.
- Preserve the original upload as a historical draft. Keep this plan in `docs/plans/2026-12-18-fraud-desk-v2.md`. No dependency on another portfolio repository, agent plug-in or hosted document.

### Time boundaries and exposure

Use half-open intervals on the canonical transaction timestamp, including the start and excluding the end.

| Partition | UTC interval | Permitted use |
|---|---|---|
| Train | 2023-01-01 to 2024-07-01 | Profile, set rule cutoffs, fit preprocessing and models. |
| Validate | 2024-07-01 to 2024-10-01 | Choose model settings and the proposed operating policy. Freeze before accessing final outcomes. |
| Test | 2024-10-01 to 2025-01-01 | One final comparison of all frozen methods over 92 calendar days. No tuning or selection. |

Simulate completed historical labels for training and validation. Document this idealisation and the lack of real investigation delays. The same card may appear across periods. This measures later activity on a continuing portfolio, not performance on entirely new customers.

### Repository and commands to implement

```text
fraud_desk/
  __init__.py  __main__.py  cli.py  config.py  manifest.py
  generate.py  ingest.py  quality.py  features.py  profile.py
  rules.py  models.py  evaluate.py  explain.py  export.py
sql/features/       velocity.sql  amount.sql  time.sql  location.sql  merchant.sql
vendor/sparkov/     pinned upstream files, LICENSE.md and revision record
patches/            minimal reviewed simulator changes and rationale
tests/              fixtures, unit, integration and release checks
build/              build.py, template.html, css/, js/, test/e2e.js, test/axe.js
schemas/            versioned JSON schemas for all five public files
site/               generated index.html, data/, robots.txt and sitemap.xml
docs/               plans/, ba/, METHOD.md, DATA_DICTIONARY.md and release evidence
.github/workflows/  ci.yml
```

| Proposed command | Behaviour |
|---|---|
| `make setup` | Install pinned dependencies and browser binaries. Check paths, runtime versions and free space. |
| `make test` | Run fast tests on local fixtures in an isolated directory. No large generation or public writes. |
| `make sample` | Generate through 30 Sep 2024, ingest, check, engineer, profile, train and validate. Build a marked validation preview outside the release site. |
| `make prepare-full RUN=release-01` | Run through validation on the full source. Produce candidate artefacts and the frozen manifest. Keep Q4 outcomes sealed. |
| `make final RUN=release-01` | Verify the freeze, score Q4 once, persist predictions, evaluate, explain and export. Reuse verified outputs when resuming. |
| `make full RUN=release-01` | One-command reproduction of the frozen recipe from source through site and BA pack. Chain prepare, final, site, docs and checks. Do not retune. |
| `make site`, `make docs`, `npm test` | Rebuild from the selected verified outputs, regenerate documents and run browser checks. Never trigger training or scoring. |

Implement the same stages under `python -m fraud_desk <stage...> --size sample|full --run-id <id>`. Validate stage dependencies and forbid sample access to the final evaluator. Pass an explicit run context to each stage. Keep `data/<size>/<run_id>/{raw,bronze,silver,gold,models,scores,reports,tmp}` private and ignored, with separate permissions or directories for sealed labels. Only approved summaries enter the public tree. Do not delete earlier runs. Write to temporary paths, validate, then rename atomically.

**Development and release runs.** A 21-month sample is a separate simulation for debugging. Its fitted models, rule thresholds and validation choice are provisional. Use the 24-month run’s training and validation partitions to fit fresh artefacts and select the official method once. Keep the recipe fixed across runs. The release manifest records the selected settings so a clean replay does not search for new ones.

**Seven data stages** — Generate → ingest → quality → features → models → evaluate → export. Training profiles and rules belong with model preparation. Explanations belong with evaluation. Include their time in the corresponding stage exactly once.

---

## Task 1 · Prove the generator works

**Deliverables** — Package entry points, configuration, Makefile, Python and npm locks, ignore rules, licence files, source revision, patch notes, CI, `generate.py`, `manifest.py` and `docs/METHOD.md`.

- [ ] **Tests first.** In `test_config.py` prove contiguous splits, leap-day inclusion, bounds and run isolation. In `test_generate.py` test the date adapter, profile paths, expected fields, empty chunks, header-only files, customer-file exclusion and identical canonical output on two fresh tiny runs.
- [ ] Pin a reviewed Sparkov commit and record its full SHA, source URL, licence, profile checksums and local patch checksum. Use its project directory as the working directory and absolute output paths. Respect applicable execution restrictions. If execution is unavailable, continue with fixtures and mark simulator evidence pending.
- [ ] Convert ISO dates only at the generator boundary. The upstream parser expects `%m-%d-%Y`. The following illustrates upstream argument format only. Run production generation through the controlled adapter.

```bash
# From vendor/sparkov, with a new absolute output directory
python datagen.py -n 1000 -seed 42 -o "$RAW_DIR" 01-01-2023 09-30-2024
# For the full run, use the measured customer count and end date 12-31-2024.
```

- [ ] Control Python random, NumPy and all Faker instances, including transaction IDs and merchant selection. Fix date-dependent generation to a documented reference instant, e.g. 2023-01-01 00:00 UTC, covering both today's date and relative Faker dates. Set UTC before process start. Derive seeds from root seed, size, profile and fixed customer chunk bounds. Fix chunking independently of host CPU count and use at most two workers. Seed before work in each job. Document any source patch.
- [ ] Use 20 customers over a sufficiently long interval for the tiny integration test. Verify unique transaction keys, card continuity, correct date range, epoch consistency and stable sorted row digests across clean processes. Include 29 February and the last day in a boundary fixture. If repeatability fails, fix the adapter before claiming regeneration.
- [ ] Run a 1,000-customer pilot. Estimate customers as the ceiling of target rows divided by clean rows per customer after task 2. Measure the separate 21-month and 24-month yields, using counts only for sealed months. Use the sample for timings and resource estimates. Generating a different date range can change all simulated histories, so never append a separately generated quarter to the sample. Record actuals and tune volume before opening the test labels.
- [ ] CI on pushes and pull requests runs the pinned setup, `pytest -q` and the approved tiny integration. Use fixtures for the rest. Never run sample or full workloads in routine CI. Record skipped integration checks explicitly.

**Exit** — A second clean tiny run has the same canonical data digest. A measured pilot supports the provisional sizes. Finalise clean-row counts after task 2. The source revision and limits are documented.

## Task 2 · Ingest, minimise and reconcile

**Interfaces** — `ingest.run(ctx, raw_dir) -> Path` and `quality.run(ctx) -> dict`. Produce bronze and silver Parquet, a separate keyed label table per split, and `reports/quality.json`.

- [ ] **Tests first.** Build a 30-row pipe-delimited fixture with one exact duplicate and one different negative amount, both non-fraud, and three valid frauds. Expect 28 clean rows and three positives. Add separate cases for multiple errors on one row, null IDs, leading zeroes, malformed timestamps, invalid labels, conflicting duplicates, an unknown category and an empty chunk.
- [ ] Enumerate transaction chunks from the generation manifest, skip customer files and record empty chunks. Validate headers before union. Read keys as strings with explicit types and no silent bad-line skips. Account for parse rejects. Compare `trans_date + trans_time` in UTC against `unix_time`. Treat systematic mismatch as a failed run.
- [ ] Retain only `trans_num, card_id, acct_id, ts_utc, unix_time, amount_cents, category, merchant, lat, long, merch_lat, merch_long, age_band, pop_band` in the cleaned event table. Use exact decimal parsing of USD to cents. Use source file and row number for private audit lineage. Keep the binary label keyed by transaction outside the feature relation.
- [ ] Hash string keys with SHA-256 over the documented namespace, field type and original value, separated unambiguously. Keep the full digest internally and check for collisions and reused card numbers across distinct customers. Reject empty keys before hashing. The public constant is for repeatability, not secrecy. Never publish internal IDs.
- [ ] Derive completed age at transaction time, then bands under 25, 25–44, 45–64, 65+ and unknown. Use city bands below 10k, 10k–99,999, 100k+ and unknown. Keep bands for aggregate audit only. Drop date of birth, raw population, name, address, city, state, ZIP, job, SSN, profile, gender and original account/card values at ingest. Fail the column-allowlist check on any unexpected retained field.
- [ ] Apply a single primary reject reason in this order — parse/schema error, missing required key or time, timestamp mismatch or out-of-range date, non-positive or invalid amount, invalid binary label, missing or out-of-range coordinates, missing merchant/category, duplicate. For repeated valid IDs retain one identical record by source order. Quarantine conflicting variants and fail release pending investigation. Unknown nonempty categories warn and are retained.
- [ ] Keep the sealed Q4 path automated. Validate label shape and joins without exposing outcome summaries, examples or rates to development. Do not use labels to decide between conflicting rows. Publish aggregate quality counts only after finalisation.
- [ ] Report `rows_in, rows_out, rejected_unique, warnings, checks[{name,action,failed_rows,primary_drops}]` by run and split. Enforce `rows_in = rows_out + sum(primary_drops)`. Warnings and overlapping failures are diagnostic only. Verify one label per retained event.

**Exit** — Fixture counts match, no disallowed fields reach silver, and sample totals reconcile. Confirm the full size estimate with the measured retention fraction. Record file sizes, runtime, rejected rows and peak memory.

## Task 3 · Build the 26 inputs and prove time safety

**Interfaces** — `features.run(ctx) -> Path` produces one gold row per retained event. The ordered list below defines `features.FEATURES`. Generate the dictionary and schema tests from a versioned registry, then independently verify these 26 names and their order. Exclude identifiers, raw label, geography coordinates, demographic bands and profile from the model matrix.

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

- [ ] **Tests first.** Use two cards with at least 12 hand-timed events. Include identical timestamps, month and year boundaries, a 30-day gap, an unseen merchant, equal amounts and a first-ever fraud. Compute independent expected outputs for all columns. Assert order, count, uniqueness, exact integer results and floating tolerance of 1e−6.
- [ ] Use integer epoch windows with explicit bounds. For example, the one-hour count uses the expression below. Never rely on a default window or plain row offset to exclude peers.

```sql
count(*) over (
  partition by card_id order by unix_time
  range between 3600 preceding and 1 preceding
) as n_1h
```

- [ ] For previous location, first collapse each card-second to the row with the smallest transaction key, then find the latest strictly earlier second. Use one consistent row for both coordinates. Clip the haversine intermediate to [0,1]. Count and spend default to zero, novelty flags to one, unknown ratios, medians, gaps and prior distances to null. Use no infinities.
- [ ] Test prefix invariance against a truncated dataset, then insert a same-second peer and mutate future events. All 26 inputs of the original event must stay fixed. Flip every label and require identical features. Independently mutate the current amount and prove previous-window aggregates stay unchanged while current-dependent inputs respond. Verify three distinct events in one hour give the third a count of two.
- [ ] Verify a known distance within 0.5 km, zero variance, cross-split continuity and cold-start scoring by every method. Partition work by a deterministic card hash so each card’s entire history stays together. Write ordered, compressed partitions, validate one-to-one joins and compare partitioned results to an unpartitioned fixture.

**Exit** — 26 documented numerical inputs, one row per clean event, no outcome fields in feature SQL, and all leakage tests passing. Record sample time, bytes and the cost of median and distinct-count windows.

## Task 4 · Profile fraud and write the rules baseline

**Interfaces** — `profile.run(ctx) -> dict` writes `reports/profile.json`. `rules.RULES` contains ID, condition, plain-language description, evidence and version. `rules.score(batch)` returns the number of matched rules, from 0 to 7.

- [ ] **Tests first.** In `test_profile.py` assert training totals, weighted rate reconciliation, strict split boundaries, distinct card counts and no changes when later outcomes change. In `test_rules.py` assert exact hits, null handling, no labels in predicates and equality between SQL and application scoring on hand-built events.
- [ ] Profile only training rows. For UTC hour, category, amount and home distance, give denominators, fraud counts, rate and fraud cents. Use amount edges 10, 25, 50, 100, 250, 500 USD and distance edges 10, 50, 100, 250, 500 km. Use left-inclusive bins and a final open bin. Report support for each rate. Do not treat a tiny segment as decisive.
- [ ] Analyse cards with a first training fraud and complete observation windows seven days before and seven days after. Compare event counts and spend over the two windows, excluding the index day. Include zero-activity days. Report cohort size and selection bias. Never turn the known first-fraud date into a scoring input.
- [ ] Check for simulator artefacts, including fraud concentrated on single card-days, depletion of normal activity on those days, unusually predictable amounts and end-of-period effects. Report label concentration by card and day, dates with no fraud and the largest single event’s share of flagged value. Reserve Q4 diagnostics for final reporting.
- [ ] Start with these seven candidate predicates. Fit empirical cutoffs on training alone using continuous quantiles of the named non-null input. Record measured cutoffs and the training evidence for each. Replace an unsupported predicate only before freezing, documenting the change. Keep seven rules and one point per hit. Null comparisons are false.

| ID | Candidate predicate | Analyst interpretation |
|---|---|---|
| R1 | is_night = 1 and amt_vs_med30 ≥ 4 | Unusual amount overnight. |
| R2 | first_at_merchant = 1 and log_amt ≥ train p95 | Large purchase at a new merchant. |
| R3 | n_1h ≥ max(3, train p99 of n_1h) | Burst of recent activity. |
| R4 | km_home ≥ train p99 and above_max30 = 1 | Distant purchase above the card’s recent maximum. |
| R5 | first_in_category = 1 and amt_z30 ≥ 3 | Unfamiliar category with an unusually large amount. |
| R6 | n_category_24h ≥ max(3, train p99 of n_category_24h) and is_night = 1 | Repeated activity in one category overnight. |
| R7 | merchants_7d ≥ train p95 and amt_24h ≥ train p95 of amt_24h | Broad merchant activity and high recent spend. |

**Exit** — Freeze a versioned rules file with evidence, cutoffs, standalone hit counts and overlap. Explain how often zero-score events fill remaining review slots. No rule uses source profile, label, raw identity or test information.

## Task 5 · Fit, validate and freeze the comparison

**Interfaces** — `models.fit_isoforest(train)`, `models.fit_lgbm(train, valid)`, `models.score(name, model, batch)`, `evaluate.budget_select(rows, k)`, `evaluate.metrics(rows, k)`, `evaluate.curve(rows, budgets)` and `explain.top_reasons(model, rows, k=3)`. Store privately under the current run. **Do not open Q4 outcomes in this task.**

- [ ] **Tests first.** Cover ordering direction, repeat fits, separable synthetic data, first-event scoring, missing features, forbidden columns, short days, empty days, score ties, no positives, one large fraud, and the worked calculation below. Test that validation and test labels cannot alter a fitted imputer or rule cutoffs. Confirm a sample run cannot call final evaluation.
- [ ] Fit Isolation Forest with 200 trees, `random_state=42`, at most two workers and an unlabelled deterministic sample of up to 500,000 training events. Fit median imputation on the same training sample, with a documented zero fallback for entirely missing fields. Use negative `score_samples` so higher means more unusual. Never filter that sample by outcome.
- [ ] Fit binary LightGBM on the 26 inputs with native missing values, fixed row order, seed 42, two threads, deterministic CPU settings and a fixed histogram layout. Use training negatives divided by positives for `scale_pos_weight`. Fail if training lacks either class. Start with 31 leaves, learning rate 0.05, maximum 1,000 rounds and patience 50 on validation average precision. Persist the best iteration. Treat scores as rankings, not calibrated probabilities.
- [ ] Keep large joins in DuckDB. Use compact typed arrays or a file-backed LightGBM dataset and bounded scoring batches. If memory is insufficient, partition features, reduce batch size and spill to disk first. If training must be sampled, record the protocol, actual fitted rows, weights and validation results before freezing. Score every eligible evaluation event regardless.
- [ ] Give all methods the same cleaned events, day boundary and capacity. Sort by score descending, then `trans_num` ascending. Reject non-finite scores. Select exactly min(K, events that day), including zero-score ties if needed. No minimum score. No carry-over. Rank once per method and day, then aggregate prefixes for K = 10, 20, …, 500. Make 100 the primary comparison and record boundary ties.
- [ ] For the primary policy, propose the method with the most **validation fraud cents flagged at K = 100**, then higher validation precision, then a fixed order of rules, Isolation Forest, LightGBM for exact ties. Record the validation choice separately from the eventual test ranking. Do not require a particular model to win. All other budgets are descriptive.
- [ ] Freeze configuration, input digests, exact split boundaries, feature order, preprocessing, rule definitions, fitted models, selected method, scoring direction, tie policy, budgets, metric definitions, source revision, dependency locks and code revision in `reports/freeze.json`. Validate the artefact digests before any final scoring.

### Metric contract

Use totals across the evaluation period. TP means selected events labelled fraud, FP means selected legitimate events, F is the total number of fraud events, V is total fraud cents, B is selected fraud cents and N is the actual number selected.

| Field | Definition |
|---|---|
| `alerts`, `false_alarms`, `frauds_flagged` | N, N − TP and TP. Count transactions, not distinct cards. |
| `precision`, `recall` | TP / N and TP / F. |
| `flagged_cents`, `value_recall` | B and B / V. Sum only selected positives. |
| `average_precision` | scikit-learn average_precision_score on all labels and descending-risk scores, grouping tied scores. Do not use trapezoidal integration or the selected subset. |
| `alerts_per_day`, `false_alarms_per_day` | N and FP divided by all calendar days, including inactive days. |
| `review_cost_cents` | N × unit review cost. Default 500 cents. Editable non-negative USD input with at most two decimals. |
| `scenario_net_cents` | Only when a user supplies a hypothetical recovery fraction r from 0 to 1. Round r × B to cents, half up, then subtract review cost. Ignore unmodelled intervention costs and display that limitation. |

Undefined ratios return JSON null and display “Unavailable” with the reason. AP is null with no positives. Use exact cents in stored results. Keep the recovery setting unset at first load. A change to assumptions must never alter selection, prediction or observed metrics.

**Worked unit test, illustrative only.** Day one has three events in descending risk order, a $120 fraud, a $40 legitimate payment and a $60 fraud. Day two has a single $80 fraud. At K = 2, three reviews flag two of three frauds worth $200 of $260. Precision and recall are both 2/3. Value recall is 10/13. Review cost is $15 at $5 each. A hypothetical 25% recovery gives $35 after review costs. With zero recovery the scenario is −$15. None of these are study results.

**Exit** — Validation-only preview, green unit tests and a verified freeze manifest. Check that the highest and lowest risk directions are correct. Investigate unexpected validation results before freezing without optimising for a preferred winner.

## Task 6 · Evaluate once and export

**Deliverables** — `evaluate.py`, `explain.py`, `export.py`, JSON schemas, `reports/{metrics,timings,final}.json`, private predictions, and five approved public JSON files.

- [ ] **Tests first.** Use fabricated Q4 fixtures to verify freeze mismatch refusal, resumable checkpoints, refusal to overwrite an existing final result, batch coverage, summary reconciliation, monotone value and count curves, tied ranks, unique exported examples, privacy allowlists, SHAP additivity and the JSON size limit.
- [ ] Run the full preparation path from tasks 1–5. Enforce at least 20M clean unique events and matching silver/gold totals, verified memory and storage headroom and the approved recipe. Validate all 92 dates against a calendar spine, distinguishing days with no events from missing source files.
- [ ] Under a run lock, verify the freeze, score each method once per test event without labels and save prediction shards with checksums and completion markers. Resume only missing shards under the same freeze before unsealing. Verify complete key coverage, then join the sealed outcomes once into an immutable evaluation table. Evaluate every predeclared budget from those predictions. Log access and finalise atomically.
- [ ] On rerun, load the frozen predictions and metrics without new fitting or selection. No force-overwrite switch. If a material bug is discovered after outcomes are known, issue a new version, retain the previous record and disclose the reused test period. A new confirmatory claim needs fresh unseen data. A deterministic replay is not an independent experiment.
- [ ] Report comparisons for the quarter and each month, including observed prevalence, AP, precision, recall, value recall, fraud value, false alarms, alerts, cost and paired differences from rules at 100. Count a unique daily maximum as a win, shared maxima as ties and days with no fraud separately. For sensitivity, subtract the largest test fraud from each method that selected it, without backfilling or reranking. Choose the smallest transaction key if amounts tie. Report whether the leader changes. Treat monthly results as diagnostics only.
- [ ] Select up to 300 distinct examples from LightGBM’s daily top 100. Order the pool by descending score then transaction key. Take the top 200, then up to 100 sampled without replacement from positions 201–1,000 with seed 42. Keep fewer when necessary. Include day rank, sample size, the selection note and a run-local display ID. Never infer model metrics from these examples.
- [ ] Use TreeExplainer on the frozen LightGBM model in raw-margin units, with the same feature order and number of trees as scoring. Verify baseline plus all contributions equals the raw margin within 1e−5. Show up to three largest strictly positive contributions with feature value, unit and plain-language explanation. Break ties by feature order. If fewer than three are positive, say so. Do not attribute causality, expose internal IDs or apply these reasons to other models.
- [ ] Use a schema version and the same run ID on every file. Reject mismatched IDs, duplicate keys, NaN, infinity, unexpected fields and missing required fields. Check combined minified UTF-8 size strictly below 1,500,000 bytes before inlining. Keep all large files, model binaries, logs and private predictions out of Git and the deployment. Retain the canonical clean event digest, sorted predictions digest and exact integer metrics in the run record. On a clean replay verify equal selected IDs and cents, compare floating metrics within 1e−6, and exclude timestamps and timings from equality checks.

| Public file | Required content |
|---|---|
| `overview.json` | Synthetic flag, run ID, dates, raw and clean counts, split counts, measured prevalence by period, selected method, K = 100 headline, rules difference and total time. |
| `patterns.json` | Training-only bins with denominators, rates, value and aggregate first-fraud cohort statistics. |
| `models.json` | Split metadata, validation choice, test and monthly metrics, 50 budget points per method, operating assumptions and sensitivity diagnostics. |
| `alerts.json` | Sampling description and examples with display ID, UTC time, amount in cents, category, home distance, score, day rank, outcome and reasons. No names, exact coordinates, card, account, merchant or source transaction keys. |
| `pipeline.json` | Seven stage records, input/output counts with units, elapsed seconds, bytes, quality reconciliation, hardware, peak resource use and reproducibility status. |

**Exit** — Verify 150 budget points, at most 9,200 primary reviews per method and exact agreement between overview and model totals. Report timings from the measured run only. Record cold-build versus cached stages separately.

## Task 7 · Build and test the seven views

**Deliverables** — Static template and build script, local CSS and JavaScript modules, validated inlined JSON, same-origin download links, browser tests, robots, sitemap and Vercel configuration.

- [ ] **Tests first.** In Playwright, open each hash directly and by navigation at widths 320, 390, 768, 1024 and 1440 px. Test back/forward, keyboard-only use, visible focus, chart text alternatives, reduced motion and no horizontal overflow. Run axe-core on every view and open alert details. Require zero automated violations and separately document manual checks.
- [ ] Present the central result and its workload on the first screen in plain English. Use sentence case, consistent model colours, direct labels, accessible table equivalents and a visible synthetic-data notice on every numerical view. Do not put permit claims in the public headline.
- [ ] Build from the verified JSON once. Escape embedded JSON safely and render text without injecting untrusted markup. Fail release on any invalid file. For resilience tests only, corrupt or remove one embedded data block and check an explicit per-view message while other views remain usable. Test downloadable JSON against its inlined source.
- [ ] Use local assets and no tracking by default. If retaining the existing portfolio analytics, enable only the reviewed production-host configuration. Check that no alert details, query values or data files are sent to analytics. Prevent all other third-party requests.

| Route | Acceptance check |
|---|---|
| `#overview` | Actual clean count, period, validation choice, Q4 flagged value and difference from rules at 100 match the verified files. Label underperformance plainly. |
| `#threshold` | Label the view “Review capacity”. At 50, 100 and 200, show matching totals for each method. Changing cost or recovery changes only the scenario. Compare extra reviews and incremental value against 100. |
| `#alerts` | Label the sample as LightGBM at 100 regardless of active slider or chosen method. Show reasons and day rank before revealing the known outcome. Support keyboard close and return focus. |
| `#patterns` | Training period, support counts, amounts, distance, category, hour and cohort full-window note are visible. |
| `#models` | Distinguish validation recommendation from test ranking, include monthly stability and define AP. Never label a ranking score as probability. |
| `#pipeline` | Reconcile rows and rejections, show each stage’s units, machine limits, timings, sizes and observed repeatability. |
| `#method` | Explain source, windows, identity handling, simulation, cost assumptions, limits and links to code, BA pack and all five downloads. |

**Exit** — `npm test` passes. Review 14 desktop/mobile screenshots covering all seven views at 1440 and 390 px. Confirm contrast, touch controls, text zoom and readable error states by hand.

## Task 8 · Document, verify and release

- [ ] **Tests first.** Check that all 26 ordered feature names and every source field appear in the dictionary, all seven BA items exist, the model card agrees with the frozen metrics and all internal links resolve. Fail on placeholders, sample figures in release copy or mismatched run IDs.
- [ ] Produce the following seven Markdown files in `docs/ba/` and one consolidated, shareable BA document from those files. Generate the canonical dictionary at `docs/DATA_DICTIONARY.md` from the same registry as item 3. Do not maintain two independent copies.

| File | Required evidence |
|---|---|
| `01-requirements.md` | Stakeholders, decision, daily capacity, scope, exclusions and measurable business requirements. |
| `02-user-stories.md` | Analyst review and manager capacity stories, each with Given/When/Then criteria and test IDs. |
| `03-data-dictionary.md` | Source fields, retention, types, formulas, window, null behaviour, units and leakage notes. |
| `04-data-quality.md` | Rule order, actions, measured failure counts, reconciliation and remediation owner. |
| `05-model-card.md` | Intended use, training data, validation choice, frozen Q4 metrics, subgroup audit, limitations and prohibited use. |
| `06-risk-controls.md` | Risk, owner, control, linked test and residual risk for leakage, drift, simulator artefacts, false alarms, bias and misuse. |
| `07-process-map.md` | Daily scoring, ranking, review, confirm/clear, recording and later review of feedback. Show human decisions and exceptions. |

- [ ] Include a manager’s recommendation in item 1 comparing 50, 100 and 200 reviews with incremental flags, workload and cost. Explain when results do not justify expanding capacity. Show audit-band denominators and false-positive rates, using FP divided by all legitimate events in the band. Suppress groups below 30 events and label this as a reporting convention. No inference about real-world fairness.
- [ ] Write README, METHOD, CHANGELOG, NOTICE, code and content licences, locked setup, reproduction command and measured hardware requirements. Distinguish simulated workflow from functioning website controls. Verify from a clean checkout that approved summaries rebuild the site without access to raw data.
- [ ] Gate release on `pytest -q`, locked site build, `npm test`, docs checks, JSON privacy and size checks, manual accessibility checks and full-run evidence. CI must use test fixtures or already approved summaries, never private labels or a fresh Q4 evaluation.
- [ ] Stage the public GitHub repository `fraud-desk`, Vercel project and the home card and case-study tab on `shreygol.vercel.app` for the intended release. When publication is authorised, publish only the reviewed tree, check the live routes, downloads, metadata and links, and record the URLs and release commit. Keep the prior deployment available for rollback.

**Exit** — The public story, BA documents and machine-readable summaries all describe one measured run. A reviewer can reproduce it and distinguish actual flagged value from scenario estimates.

## Primary references for the build

- [Sparkov repository and licence](https://github.com/namebrandon/Sparkov_Data_Generation) · [command entry point](https://github.com/namebrandon/Sparkov_Data_Generation/blob/master/datagen.py) · [date parser and fraud-day logic](https://github.com/namebrandon/Sparkov_Data_Generation/blob/master/datagen_transaction.py) · [customer dates](https://github.com/namebrandon/Sparkov_Data_Generation/blob/master/datagen_customer.py) · [event sampling and timestamps](https://github.com/namebrandon/Sparkov_Data_Generation/blob/master/profile_weights.py). Replace branch references with pinned permalinks in the implemented project.
- [DuckDB windows](https://duckdb.org/docs/stable/sql/functions/window_functions) · [Isolation Forest scoring](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.IsolationForest.html) · [Average precision](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html) · [LightGBM parameters](https://lightgbm.readthedocs.io/en/stable/Parameters.html) · [TreeExplainer](https://shap.readthedocs.io/en/latest/generated/shap.TreeExplainer.html).
- [Irish Statute Book, S.I. No. 213/2026](https://www.irishstatutebook.ie/eli/2026/si/213/made/en/print) · [Critical Skills Occupations List](https://enterprise.gov.ie/en/what-we-do/workplace-and-skills/economic-migration-policy/occupations-lists-and-reviews/csol.html). SOC 2423 and 2424 inform portfolio positioning only. The project cannot establish eligibility for an employment permit.

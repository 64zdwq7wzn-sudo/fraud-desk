"""Generate the public analyst pack from one verified set of summaries."""
from pathlib import Path
import json,re
root=Path(__file__).resolve().parents[1]
docs=root/'docs';ba=docs/'ba'
def get(key):return json.loads((root/f'site/data/{key}.json').read_text())
bundle=get('overview');o=bundle['data'];m=get('models')['data'];l=get('pipeline')['data']
if bundle['split']!='test':raise ValueError('BA release needs the full run')
run=bundle['run_id'];names={'lgbm':'LightGBM','isoforest':'Isolation Forest','rules':'Rules'}
k=o['chosen'];name=names[k]
def usd(a):return f'${a/100:,.2f}'
def pct(a):return f'{a:.2%}' if a is not None else 'Unavailable'
def at(j,b=100):return m[j]['curve'][b//10-1]
def tab(headers,rows):
    return '\n'+'| '+' | '.join(headers)+' |\n|'+'---|'*len(headers)+'\n'+''.join('| '+' | '.join(map(str,r))+' |\n' for r in rows)
def compare(j):
    r=at(j)
    return [names[j],usd(r['flagged_cents']),r['frauds_flagged'],r['false_alarms'],pct(r['precision']),pct(r['recall']),pct(r['value_recall']),pct(m[j]['ap'])]
results=tab(['Method','Flagged value','Frauds','False alarms','Precision','Recall','Value recall','Average precision'],[compare(j) for j in names])
def capacity(b):
    r=at(k,b)
    return [b,r['alerts'],r['frauds_flagged'],r['false_alarms'],usd(r['flagged_cents']),usd(r['review_cost_cents'])]
a,b,c=[at(k,n) for n in [50,100,200]]
delta=c['flagged_cents']-b['flagged_cents'];cost=c['review_cost_cents']-b['review_cost_cents']
req=f"""# 01 · Business requirements

An operations manager needs to choose how to allocate a fixed number of end-of-day reviews. Analysts need a reason to investigate. Customers may be affected by mistaken suspicion. No actual payments are declined.

- BR1. Rank all eligible payments using strictly earlier history and observable payment details.
- BR2. Compare the value flagged at a daily limit of 100 without exceeding that limit. One payment is one review.
- BR3. Show how staffing affects false alarms, cost and exposure. Separate flagged dollars from any hypothetical recovery.

## Staffing decision

Use {name}, selected on validation, as the reference at 100 slots. The table covers Q4 2024 on synthetic data. Review cost is assumed to be $5.

"""+tab(['Daily slots','Reviews','Frauds','False alarms','Flagged value','Review cost'],[capacity(n) for n in (50,100,200)])+f"""
Going from 50 to 100 adds {b['alerts']-a['alerts']:,} reviews and flags another {usd(b['flagged_cents']-a['flagged_cents'])}. Going from 100 to 200 adds {c['alerts']-b['alerts']:,} reviews and flags another {usd(delta)} at {usd(cost)} additional cost.

Keep 100 as the planning baseline. """+ (f"Consider a controlled staffing trial only if the team could recover more than {pct(cost/delta)} of the incremental amount, before other costs." if delta>cost else "Even complete recovery of the extra flagged amount could not justify increasing to 200 on review costs alone.")+" The simulation cannot determine actual recovery."
stories="""# 02 · User stories and acceptance checks

## Analyst · BR1 and BR2

Given a synthetic validation payment ranked by LightGBM, when I open it, I can see its day rank, amount, time and signed contributions before the outcome. When I reveal the result and press Escape, the dialog closes and focus returns. Check the alerts route in build/test/e2e.js.

## Manager · BR2 and BR3

Given 100 daily slots, when I set the slider to 50, the table agrees with the 50-slot export. When I change review cost or assumed recovery, the score rankings and counts stay fixed. See build/test/e2e.js and tests/test_metrics.py.

## Data reviewer · BR1

Given two payments at the same second, neither can change the other’s history. A first payment retains missing prior values. See tests/test_data.py.
"""
plan=next((docs/'plans').glob('*-v2.md')).read_text()
feature=plan[plan.index('Let t be'):plan.index('- [ ] **Tests first.** Use two cards')]
dictionary="""# 03 · Data dictionary

All data is synthetic. Source fields are pipe-delimited strings. Bronze contains typed values and the outcome. Outcomes are separated before features are computed.

"""+tab(['Source fields','Use after ingestion'],[
 ['ssn, first, last, gender, street, city, state, zip, job, profile','Discarded at ingest'],
 ['cc_num, acct_num','SHA-256 text digests using distinct field prefixes. No public keys.'],
 ['dob, city_pop','Audit-only age and city bands. Drop originals.'],
 ['trans_num','Private unique key for joins and tie breaks'],
 ['trans_date, trans_time, unix_time','UTC timestamp and epoch seconds, checked for equality'],
 ['lat, long, merch_lat, merch_long','Numeric geographic coordinates for distances only'],
 ['category, merchant','Category analysis and card-level history. No public merchant names.'],
 ['amt','USD decimal converted to integer cents'],
 ['is_fraud','Binary outcome, excluded from the feature table']])+"""
## Numeric inputs

Flags and counts are whole numbers. Other values are numeric. Empty counts and sums become zero. First-visit flags become one. Unsupported ratios, previous distance, time gap and prior statistics remain missing. The forest uses training medians. LightGBM handles missing inputs directly.

"""+feature
dictionary+="""
## Merchant context for analysts

The following four columns live in separate Parquet files. They cover all cards sharing the same simulated merchant name. Calculations in sql/analysis/merchant.sql use DuckDB windows over the entire merchant population after combining card batches. The windows end immediately before the current second. A count or spend sum starts at zero. Ratios with no prior observations are null. These fields are descriptive and excluded from the 26 frozen scoring inputs.

| Column | Definition |
|---|---|
| merchant_n_1h | Prior payment count at this merchant in one hour |
| merchant_n_24h | Prior payment count at this merchant in 24 hours |
| merchant_spend_24h_cents | Total payment cents at this merchant over the previous 24 hours |
| amount_vs_merchant_30d | Current payment divided by the merchant’s prior 30-day mean |
"""
(docs/'DATA_DICTIONARY.md').write_text(dictionary)
quality=f"""# 04 · Data quality

Run {run} ingested {l['stages'][0][1]:,} synthetic events. The pipeline retained {o['rows']:,} and rejected {l['rejected']:,}. The independent audit counts unique transaction IDs by their first hexadecimal character. Development tests inject invalid records even when the simulation is clean.

| Check in processing order | Action | Owner |
|---|---|---|
| Missing chunks, unreadable CSV or unexpected card reuse | Halt the run and inspect generator output | Data engineer |
| Missing key, impossible time or UTC mismatch | Reject row | Data engineer |
| Non-positive amount or non-binary label | Reject row | Analyst |
| Missing or invalid coordinates, missing merchant or category | Reject row | Analyst |
| Identical duplicate or conflicting valid ID | Retain one identical record. Halt on conflicts. | Data engineer |
| Duplicate global keys or inconsistent stage totals | Block release and reconcile the batch | Reviewer |

The first failing row rule owns the rejection count. This version does not enforce a merchant-category allowlist. The source is the pinned simulator.
"""
model=f"""# 05 · Model card

Synthetic end-of-day prioritisation only. Run {run} spans 2023–24 with {o['rows']:,} clean rows. Training period {o['train']:,}, validation {o['validation']:,}, test {o['events']:,}. Rules and classifiers use the predeclared sample of {o['fitted']:,} training rows with an additional 500,000-row limit for Isolation Forest. LightGBM used {o['trees']} boosting rounds.

Selected on July–September validation by maximum fraud value at 100 reviews per day. The choice was {name}. The following results use all October–December transactions, including {o['frauds']:,} frauds worth {usd(o['total'])}.

"""+results+"""
## False-positive rates by group for the selected method

Rate equals selected legitimate payments divided by all legitimate payments within the group. Support counts all events. Groups under 30 events are suppressed.
"""+tab(['Grouping','Band','Support','False-positive rate'],[[x['field'],x['group'],x['n'],pct(x['fpr'])] for x in m[k]['audit']])+"""
Sparkov creates distinct fraud episodes and can suppress normal activity on fraud days. Large apparent performance gains may be simulator-specific. Customers recur across periods. The exercise assumes timely label availability. Scores are not calibrated probabilities. Do not use for live approval, declines, credit assessment, individual profiling or claims of recovered money or real-world fairness.
"""
empty=o.get('days_without_fraud',[])
if empty:
    model+=f'''
## Calendar effect

The simulator produced transactions but no labelled fraud on {len(empty)} days ({", ".join(empty)}). At 100 reviews per day those days alone contributed {100*len(empty)} of {b["false_alarms"]} false alarms for {name}. The comparison retains the original fixed daily capacity. A future study could validate a minimum risk score for leaving slots unused.

In training, some merchant categories appear only on fraudulent events. These regularities can make synthetic fraud far easier to rank than real fraud. The {len(get("alerts")["data"])} validation examples are illustrative, with outcomes deliberately revealed on demand. Use the full test table for performance.
'''
risk="""# 06 · Risks and controls
"""+tab(['Risk','Owner','Control and evidence','Residual uncertainty'],[
['Leakage','Engineer','Strict prior windows and no label inputs. test_time.','Availability delays are simulated.'],
['Shift','Analyst','Inspect monthly comparison and daily chart.','Q4 is a single period.'],
['False alarms','Manager','Report legitimate alerts and capacity. test_example.','Customer impact is unknown.'],
['Bias','Reviewer','Exclude demographic inputs. Inspect model card by group.','Location can proxy demographics.'],
['Simulation bias','Analyst','Inspect pattern rates and day concentrations.','A new institution requires a new study.'],
['Disclosure','Engineer','Restrict alert fields and check public JSON. test_public_files.','Synthetic fields still require review.'],
['Financial overclaim','Manager','Separate hypothetical recovery and review cost. Browser test.','Recovery has not been measured.']])
process="""# 07 · Review lifecycle

1. At UTC close, validate completeness and compute each payment’s historical inputs.
2. Rank and break ties by transaction key. If the day is short, queue every available item. Do not carry unused slots over.
3. An analyst inspects the amount, day rank and supporting evidence. Where evidence is ambiguous, refer the case to a second reviewer.
4. Record confirmed or cleared status with the decision time and reviewer. In the demo, reveal a pre-existing simulated label instead.
5. Review false positives, missed cases and changes in activity as a team. Retain mature feedback for a separately versioned training cycle.

The public interface implements retrospective inspection. It does not create cases, modify payments or update models.
"""
req+="\n\nBR4. Allow the manager to set an optional minimum LightGBM score alongside the daily cap. Show the resulting volume, fraudulent payments, false alarms, review cost and estimated net savings. Hypothetical recovery defaults to zero. Break-even is review cost divided by flagged value. No rate is reported when flagged value is zero."
stories+="\n\n## Manager and analyst · BR4\n\nGiven a daily limit, increasing the score requirement must never increase reviews. At an unchanged threshold and limit, changing the recovery assumption must leave actual selections unchanged. Given a sampled alert, show the merchant’s earlier activity across all cards separately from its model contributions. See test_merchant.py and build/test/e2e.js."
model+="\n\nThe raw-score threshold explorer is retrospective. It uses cached Q4 predictions without another model fit. No threshold was selected using Q4. Performance at any newly chosen threshold would need confirmation on fresh data."
risk+="\n\nPost-test exploration is a selection risk. The analyst must retain the original comparison and validate any proposed threshold on a new time period before relying on it."
req+="\n\nBR5. Compare daily staffing levels at the same minimum score. Preserve the fixed reference when changing the exploratory capacity."
stories+="\n\n## Analyst practice and staffing · BR5\n\nThe analyst can flag or clear an example before revealing its label. Only first attempts count. A staffing change must update the confusion counts and marker without changing the validation decision."
model+="\n\nThe precision–recall chart sweeps daily rank limits. The average precision column uses the pooled original scores. Linked test-quarter counts are separate from training distributions."
risk+="\n\nThe validation sample deliberately overrepresents fraud and may have empty outcome groups. Do not use practice scores to assess analyst ability or estimate population accuracy. Compare the full-quarter confusion counts instead."
process+="\nIn Analyst mode the visitor records a local practice decision before revealing the synthetic label. The visitor and LightGBM each earn a point for matching the revealed label. LightGBM predicts fraud for flagged payments and legitimate for those below the cut. The score resets on leaving the queue."
parts=[req,stories,dictionary,quality,model,risk,process]
for i,(name_,part) in enumerate(zip(['requirements','user-stories','data-dictionary','data-quality','model-card','risk-controls','process-map'],parts),1):
    (ba/f'{i:02}-{name_}.md').write_text(part+'\n')
(docs/'Analyst_Pack.md').write_text('# Fraud Desk · Business analysis pack\n\nShrey Gol · Synthetic study · '+run+'\n\n'+'\n\n---\n\n'.join(parts))
(docs/'RESULTS.md').write_text('# Held-out results · Synthetic Q4 2024\n\n'+results+'\n'+req)

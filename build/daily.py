"""Aggregate the frozen scores once. Regular static builds only validate summaries."""
from pathlib import Path
import json

FIELDS=('alerts','frauds_flagged','false_alarms','flagged_cents')
METHODS=('rules','isoforest','lgbm')

def validate(models, overview):
    if models['split']!='test':return
    dates=overview['data']['dates']
    if models['run_id']!=overview['run_id'] or sorted(set(dates))!=dates:
        raise ValueError('Mismatched run or dates')
    if set(models['data'])!=set(METHODS):
        raise ValueError('Unexpected method set')
    for method,item in models['data'].items():
        series=item.get('by_day',{})
        if set(series)!={str(point['k']) for point in item['curve']}:
            raise ValueError(f'Missing or unexpected daily series for {method}')
        for point in item['curve']:
            k=point['k']
            rows=series[str(k)]
            if len(rows)!=len(dates) or not all(
                type(row)==list and len(row)==4 and all(type(x)==int and x>=0 for x in row)
                and row[0]==row[1]+row[2]<=k for row in rows):
                raise ValueError(f'Invalid daily measures at {method} / {k}')
            for i,key in enumerate(FIELDS):
                if sum(row[i] for row in rows)!=point[key]:
                    raise ValueError(f'Quarter mismatch for {key} at {method} / {k}')
            if k==overview['data']['validation_metrics'][method]['k'] and [row[3] for row in rows]!=item['daily']:
                raise ValueError('Default daily amounts changed')

def aggregate(root):
    import duckdb
    get=lambda key:json.loads((root/'summary'/(key+'.json')).read_text())
    models,overview=get('models'),get('overview')
    if models['split']!='test':raise ValueError('Requires existing test predictions')
    c=duckdb.connect(config={'threads':2,'memory_limit':'2800MB'})
    c.execute("""create temp table scored as select trans_num,day,amount_cents,is_fraud,rules,isoforest,lgbm
                 from read_parquet(?) s join read_parquet(?) y using(trans_num)""",
              [str(root/'scores.parquet'),str(root/'sealed/*.parquet')])
    n,distinct_n=c.execute('select count(*),count(distinct trans_num) from scored').fetchone()
    if n!=distinct_n or n!=overview['data']['events']:raise ValueError('Event coverage mismatch')
    for key in METHODS:
        item=models['data'][key]
        budgets=[x['k'] for x in item['curve']]
        rows=c.execute(f"""with ranked as (
                select day,amount_cents,is_fraud,row_number() over(partition by day order by {key} desc,trans_num) as rn
                from scored qualify rn <= ?
            ), budget as (select unnest(?::int[]) k)
            select k,cast(day as date),count(*),sum(is_fraud),count(*)-sum(is_fraud),sum(is_fraud*amount_cents)
            from ranked join budget on rn<=k group by k,day""",[max(budgets),budgets]).fetchall()
        lookup={(k,str(d)):values for k,d,*values in rows}
        item['by_day']={str(k):[lookup[(k,d)] for d in overview['data']['dates']] for k in budgets}
        print(key,len(budgets),'capacities checked against the saved quarter',flush=True)
    validate(models,overview)
    export={'run_id':models['run_id'],'data':{key:item['by_day'] for key,item in models['data'].items()}}
    dest=root/'daily.json'
    tmp=dest.with_suffix('.json.tmp')
    tmp.write_text(json.dumps(export,separators=(',',':')))
    tmp.replace(dest)

if __name__=='__main__':
    import sys
    aggregate(Path(sys.argv[1]))

"""Cumulative daily-rank totals from immutable predictions, including ties by key."""
from pathlib import Path
import json

def validate(m,o):
    curve=m['rank_curve']
    limit=m['curve'][-1]['k']
    prev=[0]*4
    for idx,row in enumerate(curve,1):
        if (len(row)!=4 or not all(type(v)==int and v>=u for v,u in zip(row,prev))
                or row[0]<=prev[0] or row[1]-prev[1]<row[2]-prev[2]
                or (idx<=limit and row[0]!=idx)):
            raise ValueError('Invalid cumulative rank')
        prev=row
    if prev[1:]!=[o['events'],o['frauds'],o['total']]:
        raise ValueError('Rank population mismatch')
    for point in m['curve']:
        if curve[point['k']-1]!=[point[k] for k in ('k','alerts','frauds_flagged','flagged_cents')]:
            raise ValueError('Rank capacity mismatch')

def aggregate(root):
    import duckdb
    db=duckdb.connect(config={'threads':2,'memory_limit':'2600MB'})
    o=json.loads((root/'summary/overview.json').read_text())
    models=json.loads((root/'summary/models.json').read_text())['data']
    db.execute("""create temp table labelled as select day,trans_num,amount_cents,is_fraud,rules,isoforest,lgbm
                 from read_parquet(?) s join read_parquet(?) y using(trans_num)""",
               [str(root/'scores.parquet'),str(root/'sealed/*.parquet')])
    out={}
    for k in ('lgbm','isoforest','rules'):
        m=models[k]
        rows=db.execute(f"""with ranked as (
            select row_number() over(partition by day order by {k} desc,trans_num) as r,
            is_fraud,amount_cents from labelled
        ), per_rank as (
            select r,count(*) n,sum(is_fraud) f,sum(amount_cents*is_fraud) v from ranked group by r
        )
        select r,sum(n) over w,sum(f) over w,sum(v) over w
        from per_rank window w as (order by r) order by r""").fetchall()
        # Keep every interactive stop. Compress only the long tail beyond it.
        last=m['curve'][-1]['k']
        indices=sorted(set(range(last))|set(range(last,len(rows),100))|{len(rows)-1})
        out[k]=m['rank_curve']=[list(rows[i]) for i in indices]
        validate(m,o['data'])
    (root/'ranks.json').write_text(json.dumps({'run_id':o['run_id'],'data':out}))

if __name__=='__main__':
    import sys
    aggregate(Path(sys.argv[1]))

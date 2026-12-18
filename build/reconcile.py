"""Reconcile published numbers against the saved rankings in independent SQL."""
import sys,json
from pathlib import Path
import duckdb
r=Path(sys.argv[1])
c=duckdb.connect(config={'threads':2,'memory_limit':'2100MB'})
models=json.loads((r/'summary/models.json').read_text())['data']
c.execute("""create temp table evaluation as select trans_num,day,amount_cents,is_fraud,rules,isoforest,lgbm
          from read_parquet(?) as s join read_parquet(?) as y using(trans_num)""",[str(r/'scores.parquet'),str(r/'sealed/*.parquet')])
for k in ('lgbm','isoforest','rules'):
    rows=c.execute(f"""with ranked as (
      select amount_cents, is_fraud,row_number() over(partition by day order by {k} desc,trans_num asc) as rn
      from evaluation)
    select ((rn-1)//10+1)*10 budget,count(*),sum(is_fraud),sum(amount_cents*is_fraud)
    from ranked where rn<=500 group by 1 order by 1""").fetchall()
    n=t=v=0
    for budget,count,positives,value in rows:
        n+=count;t+=positives;v+=value
        z=models[k]['curve'][int(budget/10)-1]
        assert (z['alerts'],z['frauds_flagged'],z['flagged_cents'])==(n,t,v)
    assert len(rows)==50
    print(k,'50 budget points verified',flush=True)
empty=c.execute('select day from evaluation group by day having sum(is_fraud)=0 order by day').fetchall()
(r/'empty-days.json').write_text(json.dumps([str(x[0])[:10] for x in empty]))

"""Independent, post-freeze analyst context. Never retrains or reselects the models."""
from pathlib import Path
import sys,json,time,tempfile
import duckdb,numpy as np
ROOT=Path(__file__).resolve().parents[1]

def run(r):
    c=duckdb.connect(config={'threads':2,'memory_limit':'3600MB'})
    start=time.monotonic()
    meta=json.loads((r/'summary/overview.json').read_text())
    alerts=json.loads((r/'summary/alerts.json').read_text())['data']
    out=r/'merchant'
    out.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=r) as tmp:
        c.execute("""copy (select trans_num,merchant,unix_time,amount_cents,hash(merchant)%24 as bucket
          from read_parquet(?)) to '"""+tmp+"""' (format parquet,partition_by(bucket),compression zstd)""",[str(r/'silver/*.parquet')])
        for d in sorted(Path(tmp).glob('bucket=*')):
            c.read_parquet(str(d/'*.parquet')).create_view('payments',replace=True)
            c.execute((ROOT/'sql/analysis/merchant.sql').read_text())
            c.execute(f"copy merchant_features to '{out}/{d.name.split('=')[1]}.parquet' (format parquet,compression zstd)")
    c.read_parquet(str(out/'*.parquet')).create_view('merchant_history')
    n=c.execute('select count(*) from merchant_history').fetchone()[0]
    assert n==meta['data']['rows']
    elapsed=round(time.monotonic()-start,2)
    print('Cross-card features',n,elapsed,flush=True)
    c.execute("""create temp table daily as
        select trans_num,ts_utc,amount_cents,lgbm, day,
        row_number() over(partition by day order by lgbm desc, trans_num) as rn
        from read_parquet(?) qualify rn<=500""",[str(r/'scores.parquet')])
    top=c.execute("""select trans_num,ts_utc,amount_cents,lgbm,rn from daily where rn<=100
                      order by lgbm desc,trans_num limit 1000""").fetchall()
    pool=top[:200]+[top[i] for i in np.random.default_rng(42).choice(np.arange(200,len(top)),100,replace=False)]
    c.execute('create temp table selection(trans_num varchar, display_id varchar)')
    for a,(key,ts,amount,score,rank) in zip(alerts,pool,strict=True):
        assert (a['ts'],a['amount'],a['score'],a['rank'])==(str(ts),amount,round(score,5),rank)
        c.execute('insert into selection values (?,?)',[key,a['id']])
    context={k:[h,d,s,round(m,3) if m is not None else None] for k,h,d,s,m in c.execute(
       'select display_id,merchant_history.* exclude(trans_num) from merchant_history join selection using(trans_num)').fetchall()}
    assert set(context)=={a['id'] for a in alerts}
    # Pre-aggregate counts and cents at each daily rank block and raw-score floor.
    rows=c.execute("""select ((rn-1)//10)::int i,floor(lgbm)::int score,count(*),sum(is_fraud),sum(is_fraud*amount_cents)
        from daily join read_parquet(?) as y using(trans_num) group by 1,2""",[str(r/'sealed/*.parquet')]).fetchall()
    first=min(t[1] for t in rows)
    cuts=list(range(first,max(t[1] for t in rows)+2))
    a=np.zeros((50,len(cuts),3),dtype=np.int64)
    for i,score,total,f,v in rows:a[i,score-first]=[total,f,v]
    grid=a.cumsum(0)[:,::-1].cumsum(1)[:,::-1].tolist()
    curve=json.loads((r/'summary/models.json').read_text())['data']['lgbm']['curve']
    for b,m in enumerate(curve):assert grid[b][0]==[m['alerts'],m['frauds_flagged'],m['flagged_cents']]
    # Independent check at the default cap on either side of the raw margin origin.
    for score in (-5,0,5,10):
        if score not in cuts:continue
        ref=c.execute("""select count(*),coalesce(sum(is_fraud),0),coalesce(sum(amount_cents*is_fraud),0)
          from daily join read_parquet(?) as y using(trans_num) where rn<=100 and lgbm>=?""",
          [str(r/'sealed/*.parquet'),score]).fetchone()
        assert list(ref)==grid[9][score-first]
    print('Score floors',cuts,'Base',grid[9][0],'at zero',grid[9][-first],flush=True)
    result=dict(run_id=meta['run_id'],rows=n,seconds=elapsed,merchants=context,cuts=cuts,grid=grid)
    (r/'context.json').write_text(json.dumps(result,separators=(',',':')))
if __name__=='__main__':run(Path(sys.argv[1]))

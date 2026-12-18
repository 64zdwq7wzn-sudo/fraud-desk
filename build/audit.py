"""Independent global key and cohort checks on private input. No test outcomes."""
from pathlib import Path
import duckdb,json,sys
r=Path(sys.argv[1])
c=duckdb.connect(config={'threads':1,'memory_limit':'2100MB'})
total=0;cohort=[0]*5
for p in sorted((r/'silver').glob('*.parquet')):
    c.execute("""create or replace temp table train as
    select card_id,ts_utc::date d,amount_cents,is_fraud from read_parquet(?) join read_parquet(?) using(trans_num)
    where ts_utc<'2024-07-01'""",[str(p),str(r/'labels'/p.name)])
    part=c.execute("""with firsts as (select card_id,min(d) df from train where is_fraud=1 group by 1)
    select count(distinct card_id), count(*) filter(where d<df), count(*) filter(where d>df),
    sum(amount_cents) filter(where d<df),sum(amount_cents) filter(where d>df)
    from train join firsts using(card_id) where df between '2023-01-08' and '2024-06-23'
    and abs(d-df)<=7""").fetchone()
    cohort=[a+(b or 0) for a,b in zip(cohort,part)]
c.execute("create view ids as select trans_num from read_parquet('"+str(r)+"/gold/*.parquet')")
for j in '0123456789abcdef':
    n,u=c.execute("select count(*),count(distinct trans_num) from ids where left(trans_num,1)=?",[j]).fetchone()
    if n!=u:raise ValueError('Duplicate ID')
    total+=n
q=json.loads((r/'quality.json').read_text())
assert total==sum(b['rows'] for b in q['batches'])
audit=dict(unique=total,cards=cohort[0],before_events=cohort[1],after_events=cohort[2],before_cents=cohort[3],after_cents=cohort[4])
print(audit)
(r/'audit.json').write_text(json.dumps(audit))

"""Bounded DuckDB processing. Each customer chunk contains complete card histories."""
from pathlib import Path
import time,json,duckdb,os
ROOT=Path(__file__).resolve().parents[1]
FEATURES=("n_1h n_24h n_7d amt_1h amt_24h amt_7d log_amt med_30d amt_vs_med30 amt_z30 is_round above_max30 "
          "hour_sin hour_cos is_night is_weekend secs_since_prev km_home km_prev kmh_prev "
          "first_at_merchant n_merchant_30d first_in_category cat_share_30d n_category_24h merchants_7d").split()
def clean(c):
    c.execute("""create or replace temp table checked as
      select *,case
      when trans_num is null or card_id is null or acct_id is null then 'keys'
      when ts_utc is null or unix_time is null or epoch(ts_utc)<>unix_time or ts_utc<'2023-01-01' or ts_utc>='2025-01-01' then 'time'
      when amount_cents is null or amount_cents<=0 then 'amount'
      when is_fraud is null or is_fraud not in (0,1) then 'label'
      when coalesce(abs(lat),91)>90 or coalesce(abs(lon),181)>180 or coalesce(abs(merch_lat),91)>90 or coalesce(abs(merch_lon),181)>180 then 'coordinates'
      when merchant is null or category is null then 'merchant'
      end as reason from bronze""")
    rejects=dict(c.execute('select reason,count(*) from checked where reason is not null group by 1').fetchall())
    c.execute('create or replace temp table accepted as select distinct * exclude(reason) from checked where reason is null')
    if c.execute('select trans_num from accepted group by 1 having count(*)>1 limit 1').fetchone():
        raise ValueError('Conflicting duplicate ID')
    rejects['duplicates']=c.execute('select (select count(*) from checked where reason is null)-count(*) from accepted').fetchone()[0]
    return rejects

def features(c):
    c.execute("""create or replace macro distance_km(a,b,x,y) as
     case when a is not null and x is not null then 12742*asin(sqrt(least(1,greatest(0,
     sin(radians(x-a)/2)**2+cos(radians(a))*cos(radians(x))*sin(radians(y-b)/2)**2)))) end""")
    c.execute((ROOT/'sql/features/behaviour.sql').read_text())

def connect():
    c=duckdb.connect(config={'threads':2,'memory_limit':'3900MB'})
    c.execute("set timezone='UTC'")
    return c

def write(c,sql,path):
    temp=path.with_suffix('.tmp')
    c.execute("copy ("+sql+") to '"+str(temp).replace("'","''")+"' (format parquet,compression zstd)")
    temp.replace(path)

def process(root):
    info=json.loads((root/'generation.json').read_text())
    for d in ['silver','labels','gold','sealed']:(root/d).mkdir(exist_ok=True)
    c=connect()
    if c.execute("""select count(*)<>count(distinct cc_num) from read_csv(?,delim='|',quote='',all_varchar=true)""",
                 [str(root/'raw/customers.csv')]).fetchone()[0]:raise ValueError('Reused card')
    for start in range(0,info['customers'],500):
        key=f'{start:05}'
        meta=root/f'batch-{key}.json'
        if meta.exists():continue
        chunks=sorted((root/'raw').glob(f'events-*-{start}.csv'))
        if len(chunks)!=12:raise ValueError('Missing chunk')
        before=time.monotonic()
        c.execute("""create or replace temp table bronze as select trans_num,
          sha256('fd:card:'||cc_num) card_id,sha256('fd:account:'||acct_num) acct_id,
          try_cast(trans_date||' '||trans_time as timestamp) ts_utc,try_cast(unix_time as bigint) unix_time,
          (try_cast(amt as decimal(16,2))*100)::bigint amount_cents,category,merchant,
          try_cast(lat as double) lat,try_cast("long" as double) lon,try_cast(merch_lat as double) merch_lat,
          try_cast(merch_long as double) merch_lon,try_cast(is_fraud as tinyint) is_fraud,
          case when try_cast(dob as date) is null then 'Unknown'
          when year(age(try_cast(trans_date as date),try_cast(dob as date)))<25 then 'Under 25'
          when year(age(try_cast(trans_date as date),try_cast(dob as date)))<45 then '25–44'
          when year(age(try_cast(trans_date as date),try_cast(dob as date)))<65 then '45–64' else '65+' end age_band,
          case when try_cast(city_pop as int) is null then 'Unknown' when city_pop::int<10000 then 'Under 10k'
          when city_pop::int<100000 then '10–99k' else '100k+' end pop_band
          from read_csv(?,delim='|',quote='',header=true,all_varchar=true)""",[[str(p) for p in chunks]])
        ingest=time.monotonic()
        drops=clean(c)
        n=c.execute('select count(*) from accepted').fetchone()[0]
        for d,op in [('labels','<'),('sealed','>=')]:
            write(c,f"select trans_num,is_fraud from accepted where ts_utc {op} '2024-10-01'",root/d/(key+'.parquet'))
        write(c,"select * exclude(is_fraud) from accepted order by card_id,unix_time,trans_num",root/'silver'/(key+'.parquet'))
        c.execute('drop table bronze;drop table checked;drop table accepted')
        checked=time.monotonic()
        c.read_parquet(str(root/'silver'/(key+'.parquet'))).create_view('events',replace=True)
        features(c)
        out=root/'gold'/(key+'.parquet')
        write(c,'select * from gold order by ts_utc,trans_num',out)
        if c.read_parquet(str(out)).count('*').fetchall()[0][0]!=n:raise ValueError('Lost gold events')
        result=dict(rows=n,rejects=drops,ingest=ingest-before,quality=checked-ingest,features=time.monotonic()-checked)
        print(key,result,flush=True)
        meta.write_text(json.dumps(result))
    info['batches']=[json.loads(p.read_text()) for p in sorted(root.glob('batch*.json'))]
    if sum(b['rows']+sum(b['rejects'].values()) for b in info['batches'])!=info['rows']:raise ValueError('Unreconciled inputs')
    c.close()
    (root/'quality.json').write_text(json.dumps(info))
if __name__=='__main__':
    import sys
    process(Path(sys.argv[1]))

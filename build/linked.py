"""Test-quarter marginal counts within UTC hour and category. No event export."""
import json
from pathlib import Path

def validate(x,o):
    totals=[0,0,0]
    if len(x['cells'])!=24 or set(x)!={'cells','category','amount','distance','weekday'}:
        raise ValueError('Invalid pattern dimensions')
    for hour in x['cells']:
        if len(hour)!=len(x['category']):
            raise ValueError('Missing category')
        for row in hour:
            if len(row)!=6 or not all(type(v)==int and v>=0 for v in row[:3]):
                raise ValueError('Invalid pattern record')
            for i in range(3):
                totals[i]+=row[i]
            for band,key in zip(row[3:],['amount','distance','weekday']):
                if (len(band)!=len(x[key]) or any(not (type(n)==type(f)==int and 0<=f<=n) for n,f in band)
                        or [sum(c) for c in zip(*band)]!=row[:2]):
                    raise ValueError('Pattern cell mismatch')
    if totals!=[o['events'],o['frauds'],o['total']]:
        raise ValueError('Pattern quarter mismatch')

def aggregate(root):
    import duckdb
    overview=json.loads((root/'summary/overview.json').read_text())
    x={'amount':['Under $10','$10–25','$25–50','$50–100','$100–250','$250–500','$500+'],
       'distance':['Under 10 km','10–50 km','50–100 km','100–250 km','250–500 km','500+ km'],
       'weekday':'Mon Tue Wed Thu Fri Sat Sun'.split()}
    db=duckdb.connect(config={'threads':2})
    rows=db.execute("""select hour(ts_utc),category,
          case when amount_cents<1000 then 0 when amount_cents<2500 then 1 when amount_cents<5000 then 2
           when amount_cents<10000 then 3 when amount_cents<25000 then 4 when amount_cents<50000 then 5 else 6 end,
          case when km_home<10 then 0 when km_home<50 then 1 when km_home<100 then 2
           when km_home<250 then 3 when km_home<500 then 4 else 5 end,
          isodow(ts_utc)-1,count(*),sum(is_fraud),sum(amount_cents*is_fraud)
          from read_parquet(?) join read_parquet(?) using(trans_num) group by 1,2,3,4,5""",
          [str(root/'scores.parquet'),str(root/'sealed/*.parquet')]).fetchall()
    x['category']=sorted({r[1] for r in rows})
    def cell():
        return [0,0,0]+[[[0,0] for _ in x[key]] for key in ['amount','distance','weekday']]
    x['cells']=[[cell() for _ in x['category']] for _ in range(24)]
    for h,c,a,d,w,n,f,v in rows:
        r=x['cells'][h][x['category'].index(c)]
        r[0]+=n
        r[1]+=f
        r[2]+=v
        for i,b in enumerate([a,d,w],3):
            r[i][b][0]+=n
            r[i][b][1]+=f
    validate(x,overview['data'])
    (root/'linked.json').write_text(json.dumps({'run_id':overview['run_id'],'data':x}))

if __name__=='__main__':
    import sys
    aggregate(Path(sys.argv[1]))

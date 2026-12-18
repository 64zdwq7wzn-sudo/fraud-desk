from .generate import generate
import time, sys, json
from pathlib import Path
import duckdb
def run(root,n,size):
    t=time.monotonic()
    paths=generate(root/'raw',n,size)
    elapsed=time.monotonic()-t
    c=duckdb.connect(config={'threads':2})
    query="""select count(*),min(trans_date),max(trans_date), count(distinct cc_num)
        from read_csv(?,delim='|',header=true,quote='',all_varchar=true)"""
    rows,start,end,cards=c.execute(query,[[str(p) for p in paths]]).fetchone()
    result=dict(customers=n,seconds=round(elapsed,3),rows=rows,start=start,end=end,cards=cards,
                rows_per_customer=rows/n,bytes=sum(p.stat().st_size for p in paths),chunks=len(paths))
    print(result,flush=True)
    (root/'generation.json').write_text(json.dumps(result))
if __name__=='__main__':run(Path(sys.argv[1]),int(sys.argv[2]),sys.argv[3])

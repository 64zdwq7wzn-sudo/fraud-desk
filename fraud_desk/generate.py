"""Run isolated, deterministically seeded Sparkov jobs with a fixed UTC clock."""
from pathlib import Path
import os, subprocess, sys, json, time, random, hashlib, datetime as dt

VENDOR=Path(__file__).resolve().parents[1]/'vendor/sparkov'

def generate(dest,n,size):
    dest=dest.resolve()
    dest.mkdir(parents=True,exist_ok=False)
    subprocess.run([sys.executable,str(Path(__file__).resolve()),str(dest),str(n),size],
                   cwd=VENDOR,env={**os.environ,'TZ':'UTC','PYTHONHASHSEED':'42','OPENBLAS_NUM_THREADS':'1'},check=True)
    return sorted(dest.glob('events*.csv'))

def seed(job):
    import numpy as np
    from faker import Faker
    s=int.from_bytes(hashlib.sha256(f'42|{job}'.encode()).digest()[:4],'big')
    random.seed(s)
    np.random.seed(s)
    Faker.seed(s)
    return s

def worker(job):
    import datagen_transaction as tx
    out,profile,start,stop,size=job
    seed((size,profile,start,stop))
    path=out/f'events-{profile[:-5]}-{start}.csv'
    tx.main(str(out/'customers.csv'), Path('profiles')/profile,
            tx.valid_date('01-01-2023'),tx.valid_date('12-31-2024' if size=='full' else '09-30-2024'),
            str(path),start,stop)

if __name__=='__main__':
    from multiprocessing import Pool
    sys.path.insert(0,str(VENDOR))
    if hasattr(time,'tzset'):time.tzset()
    import datagen_customer as dc
    from faker import Faker
    class ReferenceDate(dt.date):
        @classmethod
        def today(cls):return cls(2023,1,1)
    class FixedCustomer(dc.Customer):
        def __init__(self,*args,**kwargs):
            super().__init__(*args,**kwargs)
            self.fake.date_time_this_century=lambda: dt.datetime(2000,1,1)+dt.timedelta(days=random.randrange(365))
    dc.date,dc.Customer=ReferenceDate,FixedCustomer
    dest,n,size=Path(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
    conf=Path('profiles/main_config.json')
    dc.main(n,seed((size,'customers')),str(conf),str(dest/'customers.csv'))
    jobs=[(dest,p,i,min(n,i+500)-1,size) for i in range(0,n,500) for p in sorted(json.loads(conf.read_text()))]
    with Pool(2) as pool: pool.map(worker,jobs,chunksize=1)

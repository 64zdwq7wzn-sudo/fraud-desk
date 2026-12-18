"""Reproducible study driver. The sample is validation only."""
from pathlib import Path
import json,time,hashlib,os,sys
import joblib,numpy as np,pandas as pd
from .data import connect,FEATURES,ROOT
from .models import fit, predict, examples
from .evaluate import rank,report,metrics

def dump(path,obj):
    path.parent.mkdir(parents=True,exist_ok=True)
    temp=path.with_suffix('.tmp')
    temp.write_text(json.dumps(obj,allow_nan=False,separators=(',',':'),ensure_ascii=False))
    temp.replace(path)

def fingerprint(paths):
    h=hashlib.sha256()
    for p in sorted(paths):
        h.update(p.name.encode())
        with p.open('rb') as f:h.update(hashlib.file_digest(f,'sha256').digest())
    return h.hexdigest()

def load(c,root,split):
    condition={'train':"ts_utc < '2024-07-01'",'val':"ts_utc >= '2024-07-01' and ts_utc < '2024-10-01'",
               'test':"ts_utc >= '2024-10-01'"}[split]
    cols=','.join(f'{f}::float as {f}' for f in FEATURES)
    frames=[]
    for p in sorted((root/'gold').glob('*.parquet')):
        q=f"select trans_num,ts_utc,category,amount_cents,age_band,pop_band,{cols} from read_parquet(?) where {condition}"
        if split=='test':a=c.execute(q,[str(p)]).df()
        else:
            a=c.execute(f"select * from ({q}) join read_parquet(?) using(trans_num) order by ts_utc,trans_num",
              [str(p),str(root/'labels'/p.name)]).df()
        if split=='train':
            if len(list((root/'gold').glob('*.parquet')))>4:a=a.sample(frac=.125,random_state=42+int(p.stem)).sort_index()
            a=a[FEATURES+['is_fraud']]
        else:
            for k in ['category','age_band','pop_band']:a[k]=a[k].astype('category')
        frames.append(a)
    df=pd.concat(frames,ignore_index=True)
    if split!='train':
        if df.trans_num.duplicated().any(): raise ValueError('Duplicate key')
        df['day']=df.ts_utc.dt.normalize()
    return df

def profile(c,root):
    groups={'hour':'hour(ts_utc)::varchar','category':'category',
         'amount':"""case when amount_cents<1000 then 'Under $10' when amount_cents<2500 then '$10–25'
         when amount_cents<5000 then '$25–50' when amount_cents<10000 then '$50–100'
         when amount_cents<25000 then '$100–250' when amount_cents<50000 then '$250–500' else '$500+' end""",
         'distance':"""case when km_home<10 then 'Under 10 km' when km_home<50 then '10–50 km'
         when km_home<100 then '50–100 km' when km_home<250 then '100–250 km'
         when km_home<500 then '250–500 km' else '500+ km' end"""}
    out={}
    for p in sorted((root/'gold').glob('*.parquet')):
        c.execute("""create or replace temp table t as select ts_utc,category,amount_cents,km_home,is_fraud
          from read_parquet(?) join read_parquet(?) using(trans_num) where ts_utc<'2024-07-01'""",
          [str(p),str(root/'labels'/p.name)])
        for name,exp in groups.items():
            for k,n,f,v in c.execute(f'select {exp},count(*),sum(is_fraud),sum(amount_cents*is_fraud) from t group by 1').fetchall():
                b=out.setdefault(name,{}).setdefault(k,dict(n=0,f=0,cents=0))
                b['n']+=n;b['f']+=f;b['cents']+=v
    return out

def compare(df,scores):
    return {k:metrics(df,rank(df,s),100) for k,s in scores.items()}

def study(root,final=False,refresh_examples=False):
    root=Path(root)
    info=json.loads((root/'quality.json').read_text())
    n=sum(b['rows'] for b in info['batches'])
    if final and (n<20000000 or info['end']!='2024-12-31'):raise ValueError('Full release gate')
    if not final and info['end']>='2024-10-01': raise ValueError('Wrong split')
    dest=root/'summary';fp=root/'freeze.json';saved=root/'scores.parquet'
    if refresh_examples:
        if not final or not saved.exists() or not (dest/'pipeline.json').exists():
            raise ValueError('Refresh requires a completed full study and saved test scores')
        freeze=json.loads(fp.read_text())
        if freeze!=json.loads((ROOT/'docs/freeze.json').read_text()) or freeze['features']!=FEATURES:
            raise ValueError('Published freeze mismatch')
    elif (dest/'pipeline.json').exists():return
    start=time.monotonic();c=connect()
    code=[*Path(__file__).parent.glob('*.py'),*ROOT.glob('sql/features/*.sql')]
    # A practice refresh replays a published study. It never refits or changes its identity.
    source=freeze['source'] if refresh_examples else fingerprint([*code,*root.glob('gold/*.parquet'),*root.glob('labels/*.parquet')])
    if not fp.exists():
        patterns=profile(c,root)
        dump(root/'patterns.json',patterns)
        print('Prepared training profile',flush=True)
        train=load(c,root,'train');val=load(c,root,'val')
        print('Fitting',len(train),'rows. Validating',len(val),flush=True)
        models=fit(train,val)
        fitted=len(train);del train
        scores=predict(models,val)
        validation=compare(val,scores)
        chosen=max(validation,key=lambda m:(validation[m]['flagged_cents'],validation[m]['precision']))
        joblib.dump(models,root/'models.joblib')
        freeze=dict(source=source,model_hash=fingerprint([root/'models.joblib']),features=FEATURES,
          fitted=fitted,cutoffs=models[0],trees=int(models[2].best_iteration_),validation=validation,chosen=chosen,
          val_rows=len(val),seed=42,budget=100,tie='trans_num asc',seconds=time.monotonic()-start)
        dump(fp,freeze)
        print('Frozen',chosen,flush=True)

    else:
        freeze=json.loads(fp.read_text())
        if freeze['source']!=source or freeze['model_hash']!=fingerprint([root/'models.joblib']):raise ValueError('Freeze mismatch')
        models=joblib.load(root/'models.joblib')
        val=load(c,root,'val')
        scores={'lgbm':models[2].predict(val[FEATURES],raw_score=True)} if final else predict(models,val)
    budget=freeze['budget']
    ranks=rank(val,scores['lgbm'])
    if len(val)!=freeze['val_rows'] or metrics(val,ranks,budget)!=freeze['validation']['lgbm']:
        raise ValueError('Validation replay mismatch')
    sampling,keys={},{}
    alerts=examples(val,ranks,scores['lgbm'],models[2],budget,sampling=sampling,keys=keys)
    sampling.update(start=str(val.day.min().date()),end=str(val.day.max().date()))
    print('Validation available',sampling['available'],'sampled',
          {k:min(sampling['target'],v) for k,v in sampling['available'].items()},flush=True)
    if final:del val,scores
    mark=time.monotonic()
    patterns=json.loads((root/'patterns.json').read_text())
    if final:
        if not saved.exists():
            df=load(c,root,'test')
            print('Scoring',len(df),flush=True)
            scores=predict(models,df)
            for k,v in scores.items():df[k]=v
            df.to_parquet(root/'predictions.tmp',index=False)
            (root/'predictions.tmp').replace(saved)
        else: df=pd.read_parquet(saved)
        scores={k:df.pop(k).to_numpy() for k in ('rules','isoforest','lgbm')}
        y=c.execute('select * from read_parquet(?)',[str(root/'sealed/*.parquet')]).df()
        if len(y)!=len(df):raise ValueError('Missing test scores')
        df['is_fraud']=y.set_index('trans_num',verify_integrity=True).loc[df.trans_num,'is_fraud'].to_numpy()
        del y
    else:df=val
    c.close()
    count=sum(x['n'] for x in patterns['hour'].values())
    if n!=count+freeze['val_rows']+(len(df) if final else 0):raise ValueError('Split count mismatch')
    dates=sorted(df.day.dt.strftime('%Y-%m-%d').unique().tolist())
    if len(dates)!=92:raise ValueError('Check calendar coverage')
    reports={}
    largest=df[df.is_fraud==1].sort_values(['amount_cents','trans_num'],ascending=[False,True]).index[0]
    for name,s in scores.items():
        ranks=rank(df,s)
        reports[name]=report(df,ranks,s)
        reports[name]['without_max']=reports[name]['curve'][9]['flagged_cents']-(int(df.loc[largest,'amount_cents']) if ranks[largest]<=100 else 0)

    overview=dict(rows=n,train=count,validation=freeze['val_rows'],events=len(df),frauds=int(df.is_fraud.sum()),
        total=int(df.loc[df.is_fraud==1,'amount_cents'].sum()),fitted=freeze['fitted'],dates=dates,chosen=freeze['chosen'],
        trees=freeze['trees'],validation_metrics=freeze['validation'],start=info['start'],end=info['end'])
    public=dict(run_id=source[:12],synthetic=True,split='test' if final else 'validation',version=1)
    elapsed=time.monotonic()-mark
    mark=time.monotonic()
    for name,item in [('overview',overview),('patterns',patterns),('models',reports)]:
        path=dest/(name+'.json')
        result=dict(**public,data=item)
        if refresh_examples:
            if result!=json.loads(path.read_text()):raise ValueError(f'{name} changed during replay')
        else:dump(path,result)
    alert_path=dest/'alerts.json'
    dump(alert_path,{**public,'split':'validation','sampling':sampling,'data':alerts})
    dump(root/'practice-keys.json',dict(run_id=public['run_id'],digest=fingerprint([alert_path]),keys=keys))
    if refresh_examples:
        pipeline=json.loads((dest/'pipeline.json').read_text())
        pipeline['data']['stages'][-1][1]=len(alerts)
        dump(dest/'pipeline.json',pipeline)
        print('All published metrics reproduced',flush=True)
        return
    stages=[['Generate',info['rows'],info['seconds']],['Ingest',info['rows'],sum(b['ingest'] for b in info['batches'])],
          ['Quality',n,sum(b['quality'] for b in info['batches'])],['Features',n,sum(b['features'] for b in info['batches'])],
          ['Fit and validate',freeze['fitted'],freeze['seconds']],['Evaluate',len(df),elapsed],['Export',len(alerts),time.monotonic()-mark]]
    dump(dest/'pipeline.json',dict(**public,data=dict(stages=stages,raw_bytes=info['bytes'],customers=info['customers'],
          cards=info['cards'],rejected=info['rows']-n,parquet_bytes=sum(p.stat().st_size for p in root.glob('gold/*.parquet')))))
    print(overview['events'],overview['frauds'],{k:v['curve'][9] for k,v in reports.items()},flush=True)
if __name__=='__main__':study(sys.argv[1],'--final' in sys.argv,'--refresh-examples' in sys.argv)

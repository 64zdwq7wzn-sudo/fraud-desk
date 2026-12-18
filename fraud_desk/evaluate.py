"""Fixed daily capacity and retrospective metrics on the entire scored split."""
import numpy as np
from sklearn.metrics import average_precision_score

def rank(df,score):
    if not np.isfinite(score).all():raise ValueError('Non-finite score')
    order=df[['day','trans_num']].assign(score=score).sort_values(['day','score','trans_num'],ascending=[True,False,True])
    return (order.groupby('day').cumcount()+1).reindex(df.index).to_numpy()

def ratio(n,d):
    return float(n/d) if d else None

def metrics(df,r,k):
    selected=r<=k
    y=df.is_fraud.to_numpy().astype(bool)
    a=df.amount_cents.to_numpy()
    n=int(selected.sum()); tp=int((selected&y).sum()); value=int(a[selected&y].sum())
    return dict(k=k,alerts=n,frauds_flagged=tp,false_alarms=n-tp,flagged_cents=value,
        precision=ratio(tp,n),recall=ratio(tp,y.sum()),value_recall=ratio(value,a[y].sum()),review_cost_cents=n*500)

def report(df,r,s):
    y=df.is_fraud
    ap=float(average_precision_score(y,s)) if y.sum() else None
    small=r<=500
    # Prefix aggregation retains the full population denominators.
    top=df[small];rr=r[small]
    f=int(y.sum());v=int(df.loc[y==1,'amount_cents'].sum())
    curve=[]
    for k in range(10,501,10):
        m=metrics(top,rr,k)
        m.update(recall=ratio(m['frauds_flagged'],f),value_recall=ratio(m['flagged_cents'],v))
        curve.append(m)
    mask=(r<=100)&(y==1)
    daily=df.amount_cents.where(mask,0).groupby(df.day).sum()
    dates=df.day.dt.strftime('%Y-%m') if len(df)<500000 else df.day.dt.month
    monthly=[dict(month=str(df.day.iloc[ix[0]].strftime('%b')),**metrics(df.iloc[ix],r[ix],100))
        for _,ix in df.groupby(dates).indices.items()]
    audits=[]
    for field in ('age_band','pop_band'):
        for group,idx in df.groupby(field,observed=True).indices.items():
            if len(idx)<30:continue
            legit=(y.iloc[idx].to_numpy()==0)
            audits.append(dict(field=field,group=group,n=int(len(idx)),fpr=ratio(((r[idx]<=100)&legit).sum(),legit.sum())))
    return dict(ap=ap,curve=curve,daily=[int(x) for x in daily],monthly=monthly,audit=audits)

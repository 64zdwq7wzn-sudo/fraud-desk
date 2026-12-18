"""Scorers. Model training never reads sealed labels."""
import numpy as np
import lightgbm as lgb
from sklearn.impute import SimpleImputer
from sklearn.ensemble import IsolationForest
from sklearn.pipeline import make_pipeline
from .data import FEATURES

def cutoffs(x):
    return {k:float(np.quantile(x[k],q)) for k,q in zip(
        ['log_amt','n_1h','km_home','n_category_24h','merchants_7d','amt_24h'],[.95,.99,.99,.99,.95,.95])}

def rules(x,q):
    return np.column_stack([
        (x.is_night==1)&(x.amt_vs_med30>=4),
        (x.first_at_merchant==1)&(x.log_amt>=q['log_amt']),
        x.n_1h>=max(3,q['n_1h']),
        (x.km_home>=q['km_home'])&(x.above_max30==1),
        (x.first_in_category==1)&(x.amt_z30>=3),
        (x.n_category_24h>=max(3,q['n_category_24h']))&(x.is_night==1),
        (x.merchants_7d>=q['merchants_7d'])&(x.amt_24h>=q['amt_24h'])
    ]).astype(int).sum(axis=1)

def fit(train,val):
    x=train[FEATURES];y=train.is_fraud
    if y.nunique()!=2:raise ValueError('Training requires both classes')
    q=cutoffs(x)
    forest=make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),
         IsolationForest(n_estimators=200,n_jobs=2,random_state=42))
    forest.fit(x.sample(n=min(len(x),500000),random_state=42))
    if len(val)>200000:val=val.sample(n=200000,random_state=42)
    clf=lgb.LGBMClassifier(objective='binary',metric='average_precision',learning_rate=.05,n_estimators=300,
        num_leaves=31,scale_pos_weight=float((y==0).sum()/y.sum()),deterministic=True,force_col_wise=True,
        random_state=42,n_jobs=2,verbosity=-1)
    clf.fit(x,y,eval_set=[(val[FEATURES],val.is_fraud)],callbacks=[lgb.early_stopping(50,verbose=False)])
    return q,forest,clf

def predict(models,df):
    q,forest,clf=models
    x=df[FEATURES]
    return dict(rules=rules(x,q),isoforest=-forest.score_samples(x),
                lgbm=clf.predict(x,raw_score=True))

def examples(df,r,s,clf,budget=100,*,sampling=None,keys=None):
    """Sample validation decisions without replacement. Keep join keys private."""
    flagged=(r>0)&(r<=budget)
    below=(r>budget)&(r<=budget*3)
    fraud=df.is_fraud.to_numpy()==1
    groups={'caught':flagged&fraud,'false_alarms':flagged&~fraud,
            'missed':below&fraud,'correct_clears':below&~fraud}
    seed,target=42,75
    rng=np.random.default_rng(seed)
    selected=[]
    available={}
    ids=df.trans_num.to_numpy()
    for name,mask in groups.items():
        pool=np.flatnonzero(mask)
        pool=pool[np.argsort(ids[pool])]
        available[name]=len(pool)
        selected.extend(rng.choice(pool,min(target,len(pool)),replace=False))
    if sampling is not None:
        sampling.update(seed=seed,target=target,budget=budget,available=available)
    if not selected:return []
    ix=rng.permutation(selected)
    z=df.iloc[ix].reset_index(drop=True)
    # LightGBM's native TreeSHAP engine, final column is the expected margin.
    values=clf.predict(z[FEATURES],pred_contrib=True)
    np.testing.assert_allclose(values.sum(axis=1),s[ix],atol=1e-5)
    result=[]
    for j,i in enumerate(ix):
        a=z.iloc[j];v=values[j,:-1];reasons=[]
        if flagged[i]:
            top=[k for k in np.argsort(-v,kind='stable') if v[k]>0][:3]
        else:
            # Reserve a slot for each direction, then fill by absolute impact.
            order=[k for k in np.argsort(-abs(v),kind='stable') if v[k]!=0]
            top=list(dict.fromkeys([np.argmax(v),np.argmin(v)]+order))[:3] if v.min()<0<v.max() else order[:3]
            top.sort(key=lambda k:-abs(v[k]))
        for k in top:
            val=a[FEATURES[k]]
            impact=float(v[k])
            reasons.append(dict(feature=FEATURES[k],value=round(float(val),4) if np.isfinite(val) else None,
                                impact=round(impact,5) or impact))
        display_id=f'FD-{1001+j}'
        if keys is not None:keys[display_id]=str(a.trans_num)
        result.append(dict(id=display_id,ts=str(a.ts_utc),amount=int(a.amount_cents),category=a.category,
          km=round(float(a.km_home),1),score=round(float(s[i]),5),rank=int(r[i]),flagged=bool(flagged[i]),
          fraud=int(a.is_fraud),reasons=reasons))
    return result

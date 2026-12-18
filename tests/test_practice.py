from collections import Counter
import numpy as np
import pandas as pd
from fraud_desk.data import FEATURES
from fraud_desk.models import examples

class Explainer:
    def predict(self, features, pred_contrib):
        assert pred_contrib
        values=np.zeros((len(features),len(FEATURES)+1))
        values[:,:5]=[4,3,2,-9,-1]
        return values

def sample(sizes,budget=7):
    ranks=np.repeat([1,budget,budget+1,budget*3,budget*3+1],sizes)
    labels=np.repeat([1,0,1,0,0],sizes)
    n=sum(sizes)
    df=pd.DataFrame(np.ones((n,len(FEATURES))),columns=FEATURES)
    df=df.assign(trans_num=[f'key{i}' for i in range(n)],is_fraud=labels,
                 amount_cents=np.arange(n),ts_utc=pd.Timestamp('2024-07-01'),category='home')
    return examples(df,ranks,np.full(n,-1.),Explainer(),budget=budget)

def test_seeded_four_groups_and_signed_contributions():
    rows=sample([100]*5)
    assert rows==sample([100]*5)
    assert len({r['amount'] for r in rows})==300
    assert Counter((r['flagged'],r['fraud']) for r in rows)=={(b,f):75 for b in [True,False] for f in [0,1]}
    for r in rows:
        assert r['rank']<=21 and r['flagged']==(r['rank']<=7)
        impacts=[a['impact'] for a in r['reasons']]
        if r['flagged']:assert impacts==[4,3,2]
        else:assert 4 in impacts and -9 in impacts
    assert len({(r['flagged'],r['fraud']) for r in rows[:10]})>1

def test_shortfall_never_backfills_or_duplicates():
    rows=sample([12,0,150,3,200])
    assert Counter((r['flagged'],r['fraud']) for r in rows)=={(True,1):12,(False,1):75,(False,0):3}
    assert len({r['amount'] for r in rows})==90

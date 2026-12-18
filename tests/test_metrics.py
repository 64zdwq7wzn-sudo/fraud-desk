import pandas as pd
import numpy as np
from fraud_desk.evaluate import metrics,rank

def test_example():
    y=pd.DataFrame({'trans_num':list('abcd'),'day':[0,0,0,1],'amount_cents':[12000,4000,6000,8000],'is_fraud':[1,0,1,1]})
    r=rank(y,np.array([1,1,1,.2]))
    assert r.tolist()==[1,2,3,1]
    m=metrics(y,r,2)
    assert m['alerts']==3 and m['flagged_cents']==20000
    assert m['precision']==m['recall']==2/3
    assert m['value_recall']==10/13 and m['review_cost_cents']==1500
    assert metrics(y.assign(is_fraud=0),r,2)['recall'] is None

def test_invalid_score():
    import pytest
    with pytest.raises(ValueError):
        rank(pd.DataFrame(),np.array([np.nan]))

def test_ties_by_key_even_when_shuffled():
    df=pd.DataFrame(dict(day=[1,1,1,2],trans_num=['z','c','a','m']))
    assert rank(df,np.ones(4)).tolist()==[3,2,1,1]

def test_cold_rules():
    from fraud_desk.models import rules,cutoffs
    from fraud_desk.data import FEATURES
    x=pd.DataFrame([[0.0]*26],columns=FEATURES)
    x[['amt_vs_med30','amt_z30','km_prev','secs_since_prev']]=np.nan
    assert np.isfinite(rules(x,cutoffs(x))).all()

import json
from pathlib import Path
import pytest

def read(k):return json.loads(Path('site/data/'+k+'.json').read_text())['data']

def test_merchant_export():
    if 'context' not in read('pipeline'):
        assert not read('overview')['end'].endswith('12-31')
        pytest.skip('Development set has no held-out examples')
    context=read('pipeline')['context']
    assert context['rows']==read('overview')['rows']
    assert set(context['merchants'])=={item['id'] for item in read('alerts')}
    for h,d,s,m in context['merchants'].values():
        assert 0<=h<=d and s>=0 and (m is None or m>=0)

def test_floors():
    model=read('models')['lgbm']
    if 'threshold' not in model:pytest.skip('Development sample')
    sim=model['threshold']
    assert len(sim['grid'])==50 and sorted(set(sim['cuts']))==sim['cuts']
    for base,row in zip(model['curve'],sim['grid'],strict=True):
        assert len(row)==len(sim['cuts'])
        assert row[0]==[base['alerts'],base['frauds_flagged'],base['flagged_cents']]
        assert row[-1]==[0,0,0]
        for left,right in zip(row,row[1:]):
            assert all(a>=b>=0 for a,b in zip(left,right))

import json
from pathlib import Path
import pytest

def read(key):
    return json.loads(Path('site/data',key+'.json').read_text())['data']

def test_linked():
    from build.linked import validate
    o=read('overview')
    x=read('patterns')['linked']
    validate(x,o)
    rows=[r for hour in x['cells'] for r in hour]
    assert [sum(r[j] for r in rows) for j in range(3)]==[o['events'],o['frauds'],o['total']]
    for r in rows:
        for band in r[3:]:
            assert [sum(c) for c in zip(*band)]==r[:2]
    rows[0][3][0][0]+=1
    with pytest.raises(ValueError):validate(x,o)

def test_daily_rank_curve():
    from build.ranks import validate
    o=read('overview')
    for m in read('models').values():
        validate(m,o)
        r=m['rank_curve']
        assert r[-1][1:]==[o['events'],o['frauds'],o['total']]
        for v in m['curve']:
            assert r[v['k']-1]==[v[k] for k in ['k','alerts','frauds_flagged','flagged_cents']]
        r[9][3]+=1
        with pytest.raises(ValueError):validate(m,o)

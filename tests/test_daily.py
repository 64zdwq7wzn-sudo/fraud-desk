import json
from pathlib import Path
import pytest
from build.daily import validate, FIELDS

def read(key):
    return json.loads(Path('site/data',key+'.json').read_text())

def test_daily_exact_reconciliation():
    overview,models=read('overview'),read('models')
    if models['split']!='test':pytest.skip('No held-out study')
    validate(models,overview)
    for name,m in models['data'].items():
        for entry in m['curve']:
            rows=m['by_day'][str(entry['k'])]
            assert len(rows)==len(overview['data']['dates'])
            assert all(len(r)==4 and all(type(x)==int and x>=0 for x in r) for r in rows)
            assert [sum(a) for a in zip(*rows)]==[entry[k] for k in FIELDS]
            assert all(t+f==n<=entry['k'] for n,t,f,_ in rows)

def test_corrupt_day_blocks_build():
    overview,models=read('overview'),read('models')
    if models['split']!='test':pytest.skip('No held-out study')
    first=next(iter(models['data'].values()))
    next(iter(first['by_day'].values()))[0][3]+=1
    with pytest.raises(ValueError):validate(models,overview)

def test_build_rejects_one_cent_difference(tmp_path):
    from subprocess import run
    import sys
    from shutil import copytree
    directory = tmp_path / 'summary'
    copytree('site/data', directory)
    models = read('models')
    if models['split'] != 'test':
        pytest.skip('No held-out study')
    models['data']['rules']['by_day']['10'][0][3] += 1
    (directory / 'models.json').write_text(json.dumps(models))
    result = run([sys.executable, 'build/build.py', str(directory)], capture_output=True, text=True)
    assert result.returncode != 0
    assert 'Quarter mismatch for flagged_cents at rules / 10' in result.stderr

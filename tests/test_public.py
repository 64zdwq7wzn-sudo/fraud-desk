import json
from pathlib import Path
from fraud_desk.data import FEATURES
ROOT=Path(__file__).resolve().parents[1]
def read(k):return json.loads((ROOT/'site/data'/f'{k}.json').read_text())
def test_public_files():
    files=list((ROOT/'site/data').glob('*.json'))
    assert len(files)==5 and sum(f.stat().st_size for f in files)<1500000
    assert len({read(f.stem)['run_id'] for f in files})==1
    a=read('alerts')['data']
    assert len(a)==len({r['id'] for r in a})==300
    for r in a:
        assert set(r)==set('id ts amount category km score rank fraud reasons'.split())
        assert 0<r['rank']<=100
        assert len(r['reasons'])<=3
        for why in r['reasons']:
            assert why['impact']>0 and why['feature'] in FEATURES

def test_totals():
    meta=read('overview')
    o=meta['data']
    models=read('models')['data']
    assert o['rows']==o['train']+o['validation']+(o['events'] if meta['split']=='test' else 0)
    assert len(o['dates'])==92
    assert len(models)==3
    for model in models.values():
        assert len(model['curve'])==50
        seen=0
        for row in model['curve']:
            assert row['frauds_flagged']+row['false_alarms']==row['alerts']<=row['k']*92
            assert row['review_cost_cents']==row['alerts']*500
            assert seen<=row['flagged_cents']<=o['total']
            seen=row['flagged_cents']
        assert len(model['daily'])==92
        assert sum(model['daily'])==sum(m['flagged_cents'] for m in model['monthly'])==model['curve'][9]['flagged_cents']

def test_documentation():
    if read('overview')['split']!='test':return
    card=(ROOT/'docs/ba/05-model-card.md').read_text()
    assert len(list((ROOT/'docs/ba').glob('*.md')))==7
    assert all(('%.2f'%(m['curve'][9]['flagged_cents']/100)) in card.replace(',','') for m in read('models')['data'].values())
    dictionary=(ROOT/'docs/DATA_DICTIONARY.md').read_text()
    assert all(f'`{f}`' in dictionary for f in FEATURES)

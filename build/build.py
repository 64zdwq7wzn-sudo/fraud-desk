"""Assemble a self-contained static site. No CDN or remote API."""
from daily import validate
import sys,json,base64,re,shutil,hashlib
from pathlib import Path
root=Path(__file__).resolve().parents[1]
src=Path(sys.argv[1]) if len(sys.argv)>1 else root/'site/data'
out=root/'site'
assets=root/'node_modules'
data={k:json.loads((src/f'{k}.json').read_text()) for k in ('overview','models','patterns','pipeline','alerts')}
import linked,ranks
if data['overview']['split']=='test':
    if (src.parent/'linked.json').exists():
        extra=json.loads((src.parent/'linked.json').read_text())
        if extra['run_id']!=data['overview']['run_id']:raise ValueError('Pattern run mismatch')
        data['patterns']['data']['linked']=extra['data']
    if (src.parent/'ranks.json').exists():
        extra=json.loads((src.parent/'ranks.json').read_text())
        if extra['run_id']!=data['overview']['run_id']:raise ValueError('Ranks run mismatch')
        for k,v in extra['data'].items():
            data['models']['data'][k]['rank_curve']=v
    for m in data['models']['data'].values():
        ranks.validate(m,data['overview']['data'])
    linked.validate(data['patterns']['data']['linked'],data['overview']['data'])
series=src.parent/'daily.json'
if series.exists():
    extra=json.loads(series.read_text())
    if extra['run_id']!=data['models']['run_id']:raise ValueError('Daily run ID mismatch')
    for key,rows in extra['data'].items():
        data['models']['data'][key]['by_day']=rows
validate(data['models'],data['overview'])
if (src.parent/'empty-days.json').exists():
    data['overview']['data']['days_without_fraud']=json.loads((src.parent/'empty-days.json').read_text())
context=src.parent/'context.json'
if context.exists():
    extra=json.loads(context.read_text())
    assert extra.pop('run_id')==data['overview']['run_id']
    digest=hashlib.sha256(b'alerts.json'+hashlib.sha256((src/'alerts.json').read_bytes()).digest()).hexdigest()
    if extra.pop('practice_digest')!=digest:raise ValueError('Stale practice context')
    data['models']['data']['lgbm']['threshold']={k:extra.pop(k) for k in ['grid','cuts']}
    data['pipeline']['data']['context']=extra
audit=src.parent/'audit.json'
if audit.exists():
    stats=json.loads(audit.read_text())
    assert stats['unique']==data['overview']['data']['rows']
    data['patterns']['data']['cohort']=stats
assert sum(p.stat().st_size for p in src.glob('*.json'))<1500000
assert len({(v['run_id'],v['version']) for v in data.values()})==1
assert all(v['split']==('validation' if k=='alerts' else data['overview']['split']) for k,v in data.items())
practice=data['alerts']
sample=practice['sampling']
cap=sample['budget']
validation=data['overview']['data']['validation_metrics']['lgbm']
assert cap==validation['k'] and sample['target']==75 and sample['seed']==42
assert sample['available']['caught']==validation['frauds_flagged']
assert sample['available']['false_alarms']==validation['false_alarms']
assert data['pipeline']['data']['stages'][-1][1]==len(practice['data'])
assert all(sample['start']<=a['ts'][:10]<=sample['end'] and a['fraud'] in (0,1) for a in practice['data'])
for name,flag,truth in [('caught',True,1),('false_alarms',True,0),('missed',False,1),('correct_clears',False,0)]:
    count=sum(a['flagged']==flag and a['fraud']==truth for a in practice['data'])
    if count!=min(sample['target'],sample['available'][name]):
        raise ValueError(f'Practice group mismatch for {name}')
assert all(0<a['rank']<=3*cap and a['flagged'] is (a['rank']<=cap) for a in practice['data'])
if 'context' in data['pipeline']['data']:
    assert set(data['pipeline']['data']['context']['merchants'])=={a['id'] for a in practice['data']}
assert all(v['synthetic'] and v['data'] for v in data.values())
assert all(set(a)==set('id ts amount category km score rank flagged fraud reasons'.split()) for a in data['alerts']['data'])
assert len(set(a['id'] for a in data['alerts']['data']))==len(data['alerts']['data'])
for m in data['models']['data'].values():
    assert [x['k'] for x in m['curve']]==list(range(10,501,10))
    assert sum(m['daily'])==m['curve'][9]['flagged_cents']
    assert all(a['flagged_cents']<=b['flagged_cents'] for a,b in zip(m['curve'],m['curve'][1:]))
(out/'data').mkdir(parents=True,exist_ok=True)
for name in data:
    (out/'data'/(name+'.json')).write_text(json.dumps(data[name],ensure_ascii=False,separators=(',',':')))
assert sum(p.stat().st_size for p in (out/'data').glob('*.json'))<1500000
font=base64.b64encode((assets/'@fontsource-variable/inter/files/inter-latin-wght-normal.woff2').read_bytes()).decode()
icons={}
for name in 'layout-dashboard sliders-horizontal scan-search chart-no-axes-combined layers database book-open download calendar-days chevron-down arrow-up-right arrow-right chevron-right chevron-left shield-check circle-dollar-sign list-checks crosshair menu x search check circle-help info file-text triangle-alert chart-column clock history eye gauge banknote filter sun moon monitor keyboard rotate-ccw'.split():
    svg=(assets/'lucide-static/icons'/(name+'.svg')).read_text()
    icons[name]=svg[svg.index('<svg'):].replace('<svg','<svg aria-hidden="true"').replace('stroke-width="2"','stroke-width="1.8"')
template=(root/'build/template.html').read_text()
files=''.join(f'<script id="json-{k}" type="application/json">'+json.dumps(v,separators=(',',':')).replace('<',r'\u003c')+'</script>' for k,v in data.items())
page=template.replace('/*CSS*/',(root/'build/style.css').read_text().replace('FONTDATA',font)).replace('<!--DATA-->',files).replace('/*JS*/','const icons='+json.dumps(icons)+';\n'+(root/'build/app.js').read_text()+'\n'+(root/'build/explore.js').read_text()+'\n'+(root/'build/desk.js').read_text()+'\n'+(root/'build/shared.js').read_text())
pack=root/'docs/Analyst_Pack.md'
if pack.exists() and data['overview']['run_id'] in pack.read_text():
    page=page.replace('<!--PACK-->', '<script type="application/json" id="pack">'+json.dumps(pack.read_text()).replace('<',r'\u003c')+'</script>')
notices='\n'.join(p.read_text() for p in sorted((root/'docs/licenses').glob('*.txt')))
(out/'index.html').write_text(page+'\n<!-- '+notices.replace('--','- -')+' -->')

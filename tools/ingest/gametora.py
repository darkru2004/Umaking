#!/usr/bin/env python3
"""P02 local acquisition; exact manifest and payload hashes, no game-rule conversion."""
import argparse, datetime as dt, hashlib, json, re, tempfile, time
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

BASE = 'https://gametora.com/data/'
MANIFEST = BASE + 'manifests/umamusume.json'
CORE = ('ko/skills','skills','racetracks','racetracks_extended','ko/layout_data','ko/events/champions-meeting','ko/events/league-of-heroes','static/skill_conditions','static/skill_condition_values','static/skill_effect_values','character-cards','support-cards','support_effects','ko/db-files/succession_relation','ko/db-files/succession_relation_member','db-files/succession_relation','db-files/succession_relation_member','factors','evolutions','scenarios','static/scenario_factors','ko/foresight/timeline','ko/foresight/predicted_releases')

def digest(b): return hashlib.sha256(b).hexdigest()
def parse(b):
    obj=json.loads(b)
    if not isinstance(obj,(list,dict)): raise ValueError('unexpected JSON root')
    return obj

def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'Umaking-data-research/0.1','Accept':'application/json'}),timeout=30) as r:
        b=r.read(64*1024*1024+1)
    if len(b)>64*1024*1024: raise ValueError('payload exceeds 64 MiB')
    parse(b)
    return b

def atomic(path,body):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        f.write(body); tmp=Path(f.name)
    tmp.replace(path)

def safe_key(k):
    return isinstance(k,str) and all(part not in ('','.','..') and '\\' not in part and ':' not in part for part in k.split('/'))

def run(manifest_bytes, cache, keys, import_dir=None, download=False):
    m=parse(manifest_bytes)
    if not isinstance(m,dict) or any(not safe_key(k) or not isinstance(h,str) or not re.fullmatch('[a-f0-9]{8}',h) for k,h in m.items()): raise ValueError('invalid manifest')
    mh=digest(manifest_bytes); root=cache/'snapshots'/mh; raw=root/'raw'; docs=[]
    for k in dict.fromkeys(keys):
        h=m.get(k)
        if h is None: docs.append({'key':k,'status':'missing_manifest_key'}); continue
        leaf=k.rsplit('/',1)[-1]+'.'+h+'.json'; url=BASE+'umamusume/'+quote(k+'.'+h+'.json',safe='/'); dest=raw/leaf
        row={'key':k,'upstreamHash':h,'url':url,'status':'not_acquired'}
        candidates=[dest]
        if import_dir:
            candidates += [import_dir/leaf,import_dir/(k+'.'+h+'.json'),import_dir/'payloads'/(k+'.'+h+'.json')]
            candidates += sorted(import_dir.glob(leaf[:-5]+' (?).json'))+sorted(import_dir.glob(leaf[:-5]+' (??).json'))
        body=None
        for p in candidates:
            if not p.is_file(): continue
            b=p.read_bytes()
            if not digest(b).startswith(h): continue
            parse(b); body=b; row['status']='cached' if p==dest else 'imported'; break
        if body is None and download:
            try:
                time.sleep(1); b=fetch(url)
                if not digest(b).startswith(h): raise ValueError('hash mismatch')
                body=b; row['status']='downloaded'
            except Exception as e: row.update(status='failed',error=str(e))
        if body is not None:
            if dest.exists() and digest(dest.read_bytes())!=digest(body): raise ValueError('conflicting existing snapshot file: '+leaf)
            if not dest.exists(): atomic(dest,body)
            row.update(sha256=digest(body),bytes=len(body),file=leaf)
        docs.append(row)
    atomic(raw/'umamusume.json',manifest_bytes)
    inv={'manifestSha256':mh,'manifestEntries':len(m),'asOf':dt.datetime.now(dt.timezone.utc).isoformat(),'documents':docs,'rawDirectory':str(raw),'patchId':None}
    atomic(root/'inventory.json',json.dumps(inv,ensure_ascii=False,indent=2).encode())
    return inv

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--manifest-file',type=Path); p.add_argument('--import-dir',type=Path); p.add_argument('--cache',type=Path,required=True); p.add_argument('--key',action='append'); p.add_argument('--download',action='store_true')
    a=p.parse_args(); cache=a.cache.expanduser().resolve()
    if any((x/'.git').exists() for x in (cache,*cache.parents)): p.error('private cache outside repository required')
    if a.download and not a.manifest_file: p.error('pin a reviewed manifest before download')
    if a.download and not a.key: p.error('explicit --key required for downloads')
    raw=a.manifest_file.read_bytes() if a.manifest_file else fetch(MANIFEST)
    result=run(raw,cache,a.key or CORE,a.import_dir,a.download)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    return int(any(x['status'] not in ('cached','imported','downloaded') for x in result['documents']))
if __name__=='__main__': raise SystemExit(main())

#!/usr/bin/env python3
"""Compare manifests and optionally fetch changed selected payloads to private cache."""
import argparse, hashlib, json, re, tempfile, time
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen
BASE='https://gametora.com/data/'

def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'Umaking-data-research/0.1','Accept':'application/json'}),timeout=30) as r:
        raw=r.read(64*1024*1024+1)
    if len(raw)>64*1024*1024: raise ValueError('file too large')
    return raw

def check(m):
    if not isinstance(m,dict) or any(not isinstance(v,str) or not re.fullmatch('[0-9a-f]{8}',v) or any(p in ('','.','..') for p in k.split('/')) or '\\' in k for k,v in m.items()): raise ValueError('invalid manifest')
    return m

def changes(old,new):
    return {'added':sorted(new.keys()-old.keys()),'removed':sorted(old.keys()-new.keys()),'changed':sorted(k for k in old.keys()&new.keys() if old[k]!=new[k]),'unchanged':sorted(k for k in old.keys()&new.keys() if old[k]==new[k])}

def save(p,raw):
    p.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=p.parent,delete=False) as f: f.write(raw); tmp=Path(f.name)
    tmp.replace(p)

def main():
    p=argparse.ArgumentParser();p.add_argument('--previous',type=Path,required=True);p.add_argument('--current',type=Path);p.add_argument('--cache',type=Path,required=True);p.add_argument('--download',action='store_true');p.add_argument('--key',action='append',default=[]);a=p.parse_args()
    root=a.cache.resolve(); repo=Path(__file__).resolve().parents[2]
    if (repo/'.git').exists() and (root==repo or repo in root.parents):p.error('private cache outside repository required')
    if a.download and not a.key:p.error('explicit --key required for download')
    old=check(json.loads(a.previous.read_bytes()));raw=a.current.read_bytes() if a.current else fetch(BASE+'manifests/umamusume.json');new=check(json.loads(raw));report=changes(old,new);report['payloads']={}
    for k in a.key:
        if k not in new:report['payloads'][k]='missing_manifest_key';continue
        h=new[k]; dest=root/'payloads'/(k+'.'+h+'.json')
        if dest.exists() and hashlib.sha256(dest.read_bytes()).hexdigest().startswith(h):report['payloads'][k]='cached';continue
        if not a.download:report['payloads'][k]='not_requested';continue
        try:
            time.sleep(1);body=fetch(BASE+'umamusume/'+quote(k+'.'+h+'.json',safe='/'));json.loads(body)
            if not hashlib.sha256(body).hexdigest().startswith(h):raise ValueError('hash mismatch')
            save(dest,body);report['payloads'][k]='downloaded'
        except Exception as e:report['payloads'][k]='failed: '+str(e)
    digest=hashlib.sha256(raw).hexdigest(); save(root/'manifests'/(digest+'.json'),raw);save(root/'reports'/(digest+'.json'),json.dumps(report,indent=2).encode());print(json.dumps({k:len(v) for k,v in report.items()}));return int(any(v.startswith(('failed','missing')) for v in report['payloads'].values()))
if __name__=='__main__':raise SystemExit(main())

#!/usr/bin/env python3
"""Prepare local P03/training files using the existing collector and normalizers."""
import argparse, datetime, hashlib, json, subprocess, sys
from pathlib import Path
import gametora
HERE=Path(__file__).resolve().parent
def main():
 p=argparse.ArgumentParser(description=__doc__)
 p.add_argument('output',type=Path)
 p.add_argument('--cache',type=Path)
 p.add_argument('--import-dir',type=Path)
 p.add_argument('--as-of',type=datetime.date.fromisoformat,default=datetime.date(2026,12,7))
 a=p.parse_args()
 out=a.output.expanduser().resolve()
 cache=(a.cache or out.parent/'umaking-source-cache').expanduser().resolve()
 repo=HERE.parents[1]
 for path in (out,cache):
  if path==repo or repo in path.parents or any((x/'.git').exists() for x in (path,*path.parents)):p.error('private paths must be outside repository')
 registry=json.loads((repo/'data/sources.json').read_text(encoding='utf-8'))
 source=next(x for x in registry['sources'] if x['id']=='gametora')
 pins={x['key']:x for x in source['snapshot']['verifiedPayloads']}
 if set(gametora.CORE)-pins.keys():raise ValueError('registry missing core source')
 # Derived subset manifest, not the original 294-entry manifest.
 manifest=json.dumps({k:pins[k]['hash'] for k in gametora.CORE},sort_keys=True,separators=(',',':')).encode()
 report=gametora.run(manifest,cache,gametora.CORE,a.import_dir,True)
 for item in report['documents']:
  if item['status'] not in ('cached','imported','downloaded') or item.get('sha256')!=pins[item['key']]['sha256']:raise ValueError('missing or exact hash mismatch: '+item['key'])
 subprocess.run([sys.executable,str(HERE/'prepare_local.py'),report['rawDirectory'],str(out),'--as-of',a.as_of.isoformat()],check=True)
 (out/'source-preparation.json').write_text(json.dumps({'kind':'pinned-registry-subset','originalManifestSHA256':source['snapshot']['manifestSha256'],'derivedManifestSHA256':hashlib.sha256(manifest).hexdigest(),'asOf':a.as_of.isoformat(),'sourceCount':len(report['documents']),'patchId':None,'simulationReady':False},indent=2),encoding='utf-8')
 (out/'external').mkdir(exist_ok=True)
 print('Connect this folder once in Umaking:',out)
if __name__=='__main__':main()

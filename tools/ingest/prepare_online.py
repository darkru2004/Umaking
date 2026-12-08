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
 p.add_argument('--as-of',type=datetime.date.fromisoformat)
 p.add_argument('--manifest-file',type=Path,help='explicitly reviewed local manifest for a newer snapshot')
 a=p.parse_args()
 out=a.output.expanduser().resolve()
 cache=(a.cache or out.parent/'umaking-source-cache').expanduser().resolve()
 repo=HERE.parents[1]
 for path in (out,cache):
  if path==repo or repo in path.parents or any((x/'.git').exists() for x in (path,*path.parents)):p.error('private paths must be outside repository')
 registry=json.loads((repo/'data/sources.json').read_text(encoding='utf-8'))
 source=next(x for x in registry['sources'] if x['id']=='gametora')
 pins={x['key']:x for x in source['snapshot']['verifiedPayloads']}
 pinned_day=datetime.date.fromisoformat(registry['asOf'])
 if a.manifest_file and not a.as_of:p.error('--manifest-file requires explicit --as-of')
 if not a.manifest_file and a.as_of and a.as_of!=pinned_day:p.error('pinned snapshot date is '+pinned_day.isoformat()+'; use a reviewed manifest for a different date')
 asof=a.as_of or pinned_day
 if set(gametora.CORE)-pins.keys():raise ValueError('registry missing core source')
 # Derived subset manifest, not the original 294-entry manifest.
 manifest=a.manifest_file.read_bytes() if a.manifest_file else json.dumps({k:pins[k]['hash'] for k in gametora.CORE},sort_keys=True,separators=(',',':')).encode()
 manifest_obj=gametora.parse(manifest)
 if not isinstance(manifest_obj,dict) or set(gametora.CORE)-manifest_obj.keys():raise ValueError('manifest missing required sources')
 report=gametora.run(manifest,cache,gametora.CORE,a.import_dir,True)
 for item in report['documents']:
  if item['status'] not in ('cached','imported','downloaded') or (not a.manifest_file and item.get('sha256')!=pins[item['key']]['sha256']):raise ValueError('missing or exact hash mismatch: '+item['key'])
 subprocess.run([sys.executable,str(HERE/'prepare_local.py'),report['rawDirectory'],str(out),'--as-of',asof.isoformat()],check=True)
 (out/'source-preparation.json').write_text(json.dumps({'kind':'reviewed-local-manifest' if a.manifest_file else 'pinned-registry-subset','originalManifestSHA256':hashlib.sha256(manifest).hexdigest() if a.manifest_file else source['snapshot']['manifestSha256'],'independentFullHashPins':not bool(a.manifest_file),'derivedManifestSHA256':hashlib.sha256(manifest).hexdigest(),'asOf':asof.isoformat(),'sourceCount':len(report['documents']),'patchId':None,'simulationReady':False},indent=2),encoding='utf-8')
 (out/'external').mkdir(exist_ok=True)
 print('Connect this folder once in Umaking:',out)
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Prepare a private local Umaking data folder using existing normalizers."""
import argparse,datetime,subprocess,sys,tempfile,os,hashlib,json
import gametora
from pathlib import Path
HERE=Path(__file__).resolve().parent
def main():
 p=argparse.ArgumentParser();p.add_argument('raw',type=Path);p.add_argument('output',type=Path);p.add_argument('--as-of',required=True,type=datetime.date.fromisoformat);a=p.parse_args()
 out=a.output.expanduser().resolve();raw=a.raw.expanduser().resolve();repo=HERE.parents[1]
 if out==repo or repo in out.parents or any((v/'.git').exists() for v in (out,*out.parents)):p.error('private output must be outside Git repositories')
 out.mkdir(parents=True,exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='umaking-',dir=out) as temp:
  for script in ['normalize.py','training_index.py','training_extra.py']:
   subprocess.run([sys.executable,str(HERE/script),str(raw),temp,'--as-of',a.as_of.isoformat()],check=True)
  # All canonical outputs first, manifest last. Readers verify exact bytes and reject a mixed generation.
  staging=Path(temp)
  raw_manifest=(raw/'umamusume.json').read_bytes()
  pins=json.loads(raw_manifest)
  sources={}
  for key in gametora.CORE:
   h=pins.get(key)
   if not h: raise ValueError('required source missing: '+key)
   matches=sorted(raw.glob(key.rsplit('/',1)[-1]+'.'+h+'*.json'))
   valid=[v for v in matches if hashlib.sha256(v.read_bytes()).hexdigest().startswith(h)]
   if not valid: raise ValueError('required source bytes missing: '+key)
   sources[key]=hashlib.sha256(valid[0].read_bytes()).hexdigest()
  source_id=hashlib.sha256(json.dumps(sources,sort_keys=True,separators=(',',':')).encode()).hexdigest()
  names=['kr-dataset.json','jp-dataset.json','kr-training.json','jp-training.json','training-extra.json']
  files={}
  for name in names:
   path=staging/name
   if not path.is_file(): raise ValueError('canonical output missing: '+name)
   content=path.read_bytes(); files[name]={'sha256':hashlib.sha256(content).hexdigest(),'bytes':len(content)}
  bundle={'type':'umakingDataBundle','version':1,'asOf':a.as_of.isoformat(),'manifestSha256':hashlib.sha256(raw_manifest).hexdigest(),'sourceSetSha256':source_id,'sources':sources,'files':files,'patchCertified':False}
  (staging/'data-bundle.json').write_text(json.dumps(bundle,ensure_ascii=False,indent=2),encoding='utf-8')
  for file in staging.glob('*.json'):
   if file.name!='data-bundle.json': os.replace(file,out/file.name)
  os.replace(staging/'data-bundle.json',out/'data-bundle.json')
 print('Private data folder:',out)
if __name__=='__main__':main()

#!/usr/bin/env python3
"""Prepare a private local Umaking data folder using existing normalizers."""
import argparse,datetime,subprocess,sys,tempfile,os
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
  for file in Path(temp).glob('*.json'):os.replace(file,out/file.name)
 print('Private data folder:',out)
if __name__=='__main__':main()

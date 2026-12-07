// Local-only J01 CLI. Usage: node core/run-j01.mjs <normalized-dataset.json> <request.json> <profile.json>
// Prints a research result; never publishes raw input.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import * as engine from './race-benchmark.mjs';
import {createJ01} from './j01-adapter.mjs';
const args=process.argv.slice(2);
if(args.length!==3)throw Error('Usage: node core/run-j01.mjs <dataset> <request> <profile>');
const [ds,req,profile]=args.map(p=>JSON.parse(readFileSync(p,'utf8')));
const j=createJ01(engine);
const research=j.runCandidate(ds,req,profile);
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
const hash=x=>createHash('sha256').update(canonical(x)).digest('hex');
// Do not create a patch ID to force the contract. The caller must independently validate schema/semantics.
const contract=ds.patchId&&req.runners.every(r=>r.characterId)?j.contractResult(ds,req,research,{requestHash:hash(req),configurationHash:hash({profile,datasetHash:hash(ds)})}):null;
console.log(JSON.stringify({research,contract},null,2));

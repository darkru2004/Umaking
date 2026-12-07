// Node local CLI: read-only. P07 draft must be merged or passed explicitly.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {runResearch} from './research.mjs';
const [datasetPath,configPath,enginePath='core/race-benchmark.mjs',tablePath='tools/ingest/bashin_table.mjs']=process.argv.slice(2);
if(!datasetPath||!configPath)throw Error('node contracts/v0.2/run-research.mjs DATASET CONFIG [ENGINE] [P07_TABLE]');
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const ds=await load(datasetPath),config=await load(configPath);
const bytes=await readFile(enginePath),revision=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
if(config.engineRevision!==revision)throw Error('engine blob revision mismatch');
const engine=await import(pathToFileURL(resolve(enginePath)).href),table=await import(pathToFileURL(resolve(tablePath)).href);
console.log(JSON.stringify(runResearch(ds,config,engine,revision,table),null,2));

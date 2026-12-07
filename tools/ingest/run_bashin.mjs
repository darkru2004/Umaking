// P07 reference acquisition and J02 research comparison. No direct raw/plan conversion.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {ingestReference,linkReference,generateTable,compareTables} from './bashin_table.mjs';
const [configPath,outPath]=process.argv.slice(2);
if(!configPath||!outPath)throw Error('node tools/ingest/run_bashin.mjs CONFIG_JSON PRIVATE_OUT_DIR');
const config=JSON.parse(await readFile(configPath,'utf8')),out=resolve(outPath);
for(let p=out;;p=dirname(p)){
 try{await lstat(join(p,'.git'));throw Error('private output cannot be inside repository')}catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))throw e}
 if(dirname(p)===p)break;
}
if(config.planPath)throw Error('legacy direct plan forbidden; use J02 researchConfigPath');
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const ds=await load(config.datasetPath);
const ref=linkReference(ingestReference(await load(config.referenceRowsPath),config.referenceMeta),ds);
let generated=null,comparison=null,report=null;
if(config.resolutionsPath){
 const resolutions=await load(config.resolutionsPath);
 for(const row of ref.rows){const r=resolutions[row.rowId];if(r&&row.candidateIds.includes(r.skillId)&&typeof r.evidence==='string'&&r.evidence.trim()){row.resolvedSkillId=r.skillId;row.resolutionEvidence=r.evidence}}
}
if(config.researchConfigPath){
 const req=await load(config.researchConfigPath),path=resolve(config.enginePath??'core/race-benchmark.mjs');
 const raw=await readFile(path),revision=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 if(req.engineRevision!==revision)throw Error('engine file revision mismatch');
 const engine=await import(pathToFileURL(path).href);
 const {runResearch}=await import(pathToFileURL(resolve(config.researchModulePath??'contracts/v0.2/research.mjs')).href);
 // The canonical J02 runner supplies a reviewed plan; capture its existing table result, not a second run.
 report=runResearch(ds,req,engine,revision,{generateTable:(e,plan)=>(generated=generateTable(e,plan))});
 comparison=compareTables(ref,generated,config.review??{});
 if(report.simulationReady!==false||comparison.compared!==0||comparison.metrics!==null)throw Error('unverified J02 results cannot produce certified comparison');
}
await mkdir(out,{recursive:true});
for(const [file,value] of Object.entries({'reference-linked.json':ref,'generated.json':generated,'comparison.json':comparison,'research-report.json':report}))if(value!==null)await writeFile(join(out,file),JSON.stringify(value,null,2)+'\n');
console.log(JSON.stringify({referenceRows:ref.rows.length,matchCounts:ref.rows.reduce((o,r)=>(o[r.matchStatus]=(o[r.matchStatus]??0)+1,o),{}),generatedRows:generated?.rows.length??0,compared:comparison?.compared??0,blockers:comparison?.blockers??ref.missingContext},null,2));

// Local runner; no raw data writes inside a repository.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,join,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {ingestReference,linkReference,generateTable,compareTables} from './bashin_table.mjs';
const [configPath,outPath]=process.argv.slice(2);
if(!configPath||!outPath)throw Error('node tools/ingest/run_bashin.mjs CONFIG_JSON PRIVATE_OUT_DIR');
const config=JSON.parse(await readFile(configPath,'utf8')),out=resolve(outPath);
for(let p=out;;p=dirname(p)){
 try{await readFile(join(p,'.git','HEAD'));throw Error('private output cannot be inside repository')}catch(e){if(e.code!=='ENOENT'&&e.code!=='ENOTDIR')throw e}
 if(dirname(p)===p)break;
}
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const ds=await load(config.datasetPath);
const ref=linkReference(ingestReference(await load(config.referenceRowsPath),config.referenceMeta),ds);
let generated=null,comparison=null;
if(config.planPath){
 const plan=await load(config.planPath),path=resolve(config.enginePath);
 const raw=await readFile(path);
 const revision=createHash('sha1').update('blob '+raw.length+'\0').update(raw).digest('hex');
 if(plan.engineRevision!==revision)throw Error('engine file revision mismatch');
 if(plan.datasetId!==ds.datasetId)throw Error('dataset identity mismatch');
 const engine=await import(pathToFileURL(path).href);
 generated=generateTable(engine,plan);
 if(config.resolutionsPath){
  const resolutions=await load(config.resolutionsPath);
  for(const row of ref.rows){const r=resolutions[row.rowId];if(r&&row.candidateIds.includes(r.skillId)&&typeof r.evidence==='string'&&r.evidence.trim()){row.resolvedSkillId=r.skillId;row.resolutionEvidence=r.evidence}}
 }
 comparison=compareTables(ref,generated,config.review??{});
}
await mkdir(out,{recursive:true});
for(const [file,value] of Object.entries({'reference-linked.json':ref,'generated.json':generated,'comparison.json':comparison}))if(value!==null)await writeFile(join(out,file),JSON.stringify(value,null,2)+'\n');
console.log(JSON.stringify({referenceRows:ref.rows.length,matchCounts:ref.rows.reduce((o,r)=>(o[r.matchStatus]=(o[r.matchStatus]??0)+1,o),{}),generatedRows:generated?.rows.length??0,compared:comparison?.compared??0,blockers:comparison?.blockers??ref.missingContext},null,2));

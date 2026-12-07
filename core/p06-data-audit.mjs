// Local-only P06 source/coverage audit. Canonical J02 CLI owns research execution.
import {readFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import * as engine from './race-benchmark.mjs';
const hash=(b,algorithm='sha256')=>createHash(algorithm).update(b).digest('hex');
const blob=p=>{const b=readFileSync(p);return hash(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1')};
const load=p=>JSON.parse(readFileSync(p,'utf8'));
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function requireThat(ok,msg){if(!ok)throw Error('P06: '+msg)}
function verifySources(ds,dir){
 const manifest=load(join(dir,'umamusume.json')),files=readdirSync(dir),sources=new Map(),raw=new Map();
 const keys=['skills','ko/skills','character-cards','support-cards','racetracks','racetracks_extended','static/skill_conditions','static/skill_condition_values','static/skill_effect_values','ko/events/champions-meeting','ko/events/league-of-heroes','ko/layout_data'];
 requireThat(ds.type==='dataset'&&ds.schemaVersion==='0.1.0'&&ds.server==='KR'&&ds.patchId===null&&ds.gameVersion===null,'unverified KR benchmark dataset required');
 requireThat(Array.isArray(ds.records)&&Array.isArray(ds.sources),'dataset arrays required');
 for(const key of keys){const prefix=manifest[key];requireThat(typeof prefix==='string'&&/^[a-f0-9]{8,64}$/.test(prefix),'manifest '+key);const stem=key.split('/').at(-1)+'.'+prefix;
  const names=files.filter(n=>n===stem+'.json'||(n.startsWith(stem+' (')&&/^ \(\d+\)\.json$/.test(n.slice(stem.length))));
  const valid=names.map(n=>readFileSync(join(dir,n))).filter(b=>hash(b).startsWith(prefix));requireThat(valid.length>0,'missing/hash mismatch '+key);
  const sha256=hash(valid[0]),id='gametora:'+key;raw.set(key,JSON.parse(valid[0].toString('utf8')));sources.set(id,{key,sha256});
 }
 const listed=new Map(ds.sources.map(s=>[s.id,s]));requireThat(listed.size===ds.sources.length,'duplicate source IDs');
 for(const s of ds.sources)requireThat(sources.has(s.id)&&s.notes?.includes('SHA256 '+sources.get(s.id).sha256),'dataset source provenance '+s.id);
 const idx=new Map(ds.records.map(r=>[r.id,r]));requireThat(idx.size===ds.records.length,'duplicate record IDs');
 for(const r of ds.records){requireThat(r.payload?.simulationReady!==true,'unexpected simulationReady '+r.id);requireThat(Array.isArray(r.sourceIds)&&r.sourceIds.length&&r.sourceIds.every(s=>listed.has(s)),'missing source link '+r.id)}
 return {idx,raw,sources,manifestCount:Object.keys(manifest).length};
}
function classify(r,bridge){
 const p=r.payload,k=p.candidate;if(r.availability==='unreleased')return 'unreleased';if(p.conditionConflict)return 'krConditionConflict';
 if(!k||k.activation!==1||!Array.isArray(k.condition_groups)||k.condition_groups.length!==1)return 'activationOrMultipleGroups';
 const g=k.condition_groups[0];if(Object.keys(g).some(k=>!['base_time','condition','effects'].includes(k)))return 'groupMetadata';
 if(!Array.isArray(g.effects)||g.effects.length!==1)return 'compoundEffects';const e=g.effects[0];
 if(Object.keys(e).some(k=>!['type','value'].includes(k)))return 'dynamicEffect';if(![9,27,31].includes(e.type))return 'effectCode';
 if(!Number.isFinite(e.value)||e.value<0||e.value>10000||!Number.isFinite(g.base_time)||g.base_time<0||g.base_time>3000000||(e.type===9?g.base_time!==0:g.base_time===0))return 'invalidUnitsOrDuration';
 try{bridge.conditionAst(g.condition)}catch{return 'conditionNotInSharedBridge'}return 'structurallyEligibleNeedsReview';
}
function audit(ds,idx,bridge){
 const count={},skillStatus={},courses={total:0,flagged:0,geometryCandidate:0,compileBlocked:0},events={total:0,linked:0,conflicted:0};
 for(const r of ds.records){count[r.kind]=(count[r.kind]??0)+1;if(r.kind==='skill'){const k=classify(r,bridge);skillStatus[k]=(skillStatus[k]??0)+1;}
 if(r.kind==='course'){courses.total++;if(r.payload.issues?.length){courses.flagged++;continue}try{engine.compileCourse(r,s=>s.slope/10000);courses.geometryCandidate++}catch{courses.compileBlocked++}}
 if(r.kind==='event'){events.total++;if(idx.get(r.payload.courseId)?.kind==='course')events.linked++;if(r.payload.mismatches?.length)events.conflicted++}}
 return {records:count,skillStatus,courses,events,structuralOnly:true};
}
const [datasetFile,rawDir,bridgePath]=process.argv.slice(2);
requireThat(datasetFile&&rawDir&&bridgePath,'node core/p06-data-audit.mjs KR_DATASET RAW_DIR J01_BRIDGE');
const bridge=await import(pathToFileURL(resolve(bridgePath)).href),ds=load(datasetFile),{idx,raw,sources,manifestCount}=verifySources(ds,rawDir);
const cr=idx.get('course:10807'),event=idx.get('event:CM:40');
requireThat(cr&&event?.payload.courseId===cr.id&&!event.payload.mismatches?.length,'Kyoto event/course conflict');
const original=raw.get('racetracks').flatMap(t=>t.courses).filter(c=>c.id===10807);requireThat(original.length===1&&equal(original[0],cr.payload.geometry),'normalized Kyoto geometry differs from source');
console.log(JSON.stringify({type:'p06DataAudit',datasetId:ds.datasetId,datasetSha256:hash(readFileSync(datasetFile)),server:'KR',patchId:null,simulationReady:false,engineRevision:blob(new URL('./race-benchmark.mjs',import.meta.url)),bridgeRevision:blob(bridgePath),manifestCount,verifiedSourceFiles:sources.size,engineChecks:engine.tests().checks,inventory:audit(ds,idx,bridge),limitations:['Structure only, not approval to simulate; special conditions require explicit per-case J01 reviews','Use contracts/v0.2/run-research.mjs for canonical execution']},null,2));

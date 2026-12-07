// Local-only P06/J01 integration runner. No original or derived dataset is committed.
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
function verifyReviewSource(review,r,sources){const source=review?.source;requireThat(source&&sources.get('gametora:'+source.key)?.sha256===source.sha256&&r.sourceIds.includes('gametora:'+source.key),'review source mismatch '+r.id)}
async function main(){
 const [datasetFile,rawDir,bridgePath,adapterPath,reviewFile]=process.argv.slice(2);
 requireThat(datasetFile&&rawDir&&bridgePath&&adapterPath,'node core/p06-local.mjs KR_DATASET RAW_DIR J01_BRIDGE DATA_ADAPTER [REVIEW_JSON]');
 const bridge=await import(pathToFileURL(resolve(bridgePath)).href),data=await import(pathToFileURL(resolve(adapterPath)).href),ds=load(datasetFile),{idx,raw,sources,manifestCount}=verifySources(ds,rawDir);
 const engineRevision=blob(new URL('./race-benchmark.mjs',import.meta.url)),sourceHash=hash(readFileSync(datasetFile)),engineChecks=engine.tests().checks;
 const inventory=audit(ds,idx,bridge),cr=idx.get('course:10807'),event=idx.get('event:CM:40');
 requireThat(cr&&event?.payload.courseId===cr.id&&!event.payload.mismatches?.length,'Kyoto event/course conflict');
 const original=raw.get('racetracks').flatMap(t=>t.courses).filter(c=>c.id===10807);requireThat(original.length===1&&equal(original[0],cr.payload.geometry),'normalized Kyoto geometry differs from source');
 const courseReview={recordId:cr.id,gradeDivisor:10000,geometryVerified:true,expectedSlopes:[{start:970,end:1145,slope:15000},{start:1270,end:1420,slope:-15000}],source:sources.get('gametora:racetracks'),evidence:'J01 Kyoto course review; GameTora and data PR #8; not a KR patch certificate'};
 verifyReviewSource(courseReview,cr,sources);const course=bridge.compileCourseRecord(cr,courseReview,engine);
 const results=[],blocked=[],seed=42,trials=32;
 for(const activation of ['modeled','forced']){
  const plan=data.makePlan(ds,engine,engineRevision,{seed,trials,activation});requireThat(plan.datasetId===ds.datasetId&&plan.context.patchId===null&&plan.base.rules.certified===false,'data plan provenance');
  const base={...plan.base,course};requireThat(equal({...plan.base.course,terrain:course.terrain},course),'course compilation discrepancy');
  for(const item of plan.cases){const r=idx.get(item.skillId);if(!item.skill||!r||r.availability==='unreleased'||r.payload.conditionConflict){blocked.push({id:item.skillId,activation,reason:item.reason??'unavailable/conflict'});continue}
   const actual=raw.get('skills').filter(x=>'skill:'+x.id===r.id);requireThat(actual.length===1,'source skill ambiguous');const expected=actual[0].loc?.ko?.condition_groups??actual[0].condition_groups;
   requireThat(equal(expected,r.payload.candidate.condition_groups),'KR condition differs from source '+r.id);
   engine.validateCondition(item.skill.condition);const v=engine.compareTrials(base,{...base,skills:[item.skill]},{seed,trials,metersPerLength:plan.context.metersPerLength});requireThat(v.simulationReady===false&&v.trials===trials,'benchmark output invalid');
   const repeat=engine.compareTrials(base,{...base,skills:[item.skill]},{seed,trials,metersPerLength:plan.context.metersPerLength});requireThat(equal(v,repeat),'nondeterministic '+r.id);
   results.push({id:r.id,activation,meanGapM:v.gapMetersAtFirstFinish.mean,meanTimeGainS:v.timeGainS.mean,illustrativeLengths:v.marginLengths.mean,activationRate:v.variantActivationRate[r.id],normalization:item.normalizationEvidence});
  }
 }
 // Additional skill reviews use the super-owned shared bridge, never infer review from syntax.
 if(reviewFile){const reviewed=load(reviewFile);requireThat(Array.isArray(reviewed),'review list required');const plan=data.makePlan(ds,engine,engineRevision,{seed,trials,activation:'forced'});
  for(const review of reviewed){const r=idx.get(review.recordId);try{requireThat(r?.kind==='skill','missing skill');verifyReviewSource(review,r,sources);const skill=bridge.normalizeSkill(r,course,review);const base={...plan.base,course};const v=engine.compareTrials(base,{...base,skills:[skill]},{seed,trials});results.push({id:r.id,activation:'explicit-review',meanGapM:v.gapMetersAtFirstFinish.mean,meanTimeGainS:v.timeGainS.mean,illustrativeLengths:null,activationRate:v.variantActivationRate[r.id]})}catch(e){blocked.push({id:review.recordId,reason:e.message})}}
 }
 console.log(JSON.stringify({type:'p06ResearchIntegration',datasetId:ds.datasetId,datasetSha256:sourceHash,server:'KR',patchId:null,simulationReady:false,contract:null,engineRevision,bridgeRevision:blob(bridgePath),dataAdapterRevision:blob(adapterPath),manifestCount,verifiedSourceFiles:sources.size,engineChecks,seed,trialsPerCase:trials,inventory,results,blocked,limitations:['Actual local dataset, adjusted synthetic runner; no KR patch, full skill metadata, or independent margin-table calibration','Only two reviewed data-adapter skill cases plus optional explicit shared-bridge reviews; other structural candidates are not approved','Course geometry audit is not per-course formula certification','No current/future or v0.1 product output; no opponent conditions or P08 ranking']},null,2));
}
await main();

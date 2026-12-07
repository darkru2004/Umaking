// T09-D: manual, local-only evidence import. No remote fetching or canonical writes.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
const kinds={skill:'skill',character:'chara',support:'scard'};
const fields={skill:['cost','conditionGroups'],character:['baseStats','fiveStarStats','growth','aptitude'],support:['effectRows','unique','events'],race:['name','track','surface','distanceM','turn','layout','grade','schedule','fans']};
const norm=s=>String(s??'').normalize('NFKC').replace(/\s+/gu,'').replace(/○/gu,'◯');
const finite=x=>typeof x==='number'&&Number.isFinite(x);
export function auditEvidence(e,ds){
 if(ds?.server!=='KR'||!Array.isArray(ds.records))throw Error('KR P03 candidate dataset required');
 if(!e||!fields[e.kind]||!e.observedAt||!Number.isFinite(Date.parse(e.observedAt)))throw Error('invalid evidence identity');
 const u=new URL(e.sourceUrl);
 if(u.origin!=='https://uma.inven.co.kr'||u.search||u.hash)throw Error('source must be public Inven canonical URL');
 if(e.kind==='race'){
  if(!/^\/db\/race\/?$/.test(u.pathname))throw Error('race source mismatch');
 }else if(!/^\d+$/.test(String(e.sourceId))||u.pathname.replace(/\/$/,'')!=='/db/'+kinds[e.kind]+'/'+e.sourceId)throw Error('source ID mismatch');
 if(!e.fields||Object.keys(e.fields).some(k=>!fields[e.kind].includes(k)))throw Error('unreviewed field');
 const expected=e.kind+':'+e.sourceId;
 const hits=e.kind==='race'?[]:ds.records.filter(r=>r.kind===e.kind&&r.id===expected);
 const hit=hits.length===1?hits[0]:null,p=hit?.payload?.candidate;
 const comparisons=[];
 function compare(field,a,b){comparisons.push({field,observed:a??null,candidate:b??null,status:a==null||b==null?'unknown':JSON.stringify(a)===JSON.stringify(b)?'equal':'different'});}
 if(p){
  if(e.kind==='character'){
   for(const [a,b] of [['baseStats','base_stats'],['fiveStarStats','five_star_stats'],['growth','stat_bonus'],['aptitude','aptitude']])if(a in e.fields)compare(a,e.fields[a],p[b]);
  }
  if(e.kind==='skill'){
   if('cost'in e.fields)compare('cost',e.fields.cost,p.cost);
   // Never infer equivalence from Korean prose or branch order; reviewer must map branch.
   for(const g of e.fields.conditionGroups??[]){
    if(!Number.isSafeInteger(g.candidateGroupIndex)||g.candidateGroupIndex<0){comparisons.push({field:'conditionGroup',status:'review_required'});continue}
    const raw=p.condition_groups?.[g.candidateGroupIndex];
    const prefix='group:'+g.candidateGroupIndex+':';
    compare(prefix+'condition',g.reviewedRawCondition,raw?.condition);
    // 1e4 scaling is an explicit research assumption, not a new engine conversion.
    compare(prefix+'baseDurationSec',g.baseDurationSec,finite(raw?.base_time)?raw.base_time/10000:null);
    compare(prefix+'cooldownSec',g.cooldownSec,finite(raw?.cd)?raw.cd/10000:null);
    for(const a of g.effects??[]){
     const b=raw?.effects?.filter(x=>x.type===a.reviewedType)??[];
     compare(prefix+'effect:'+a.reviewedType,a.value, [27,31].includes(a.reviewedType)&&b.length===1&&finite(b[0].value)?b[0].value/10000:null);
    }
   }
  }
  if(e.kind==='support'){
   // Source rows are per limit break; GameTora stores sparse level anchors.
   // Keep the raw observations separate until level and interpolation review.
   comparisons.push({field:'effectRows',status:'level_mapping_review_required'});
   comparisons.push({field:'events',status:'event_branch_mapping_review_required'});
  }
 }
 return {kind:e.kind,sourceId:e.sourceId??null,sourceUrl:e.sourceUrl,observedAt:e.observedAt,sourceDate:e.sourceDate??null,candidateId:hit?.id??null,idMatch:hit?'candidate':hits.length?'ambiguous':'unmatched',nameMatch:hit?norm(e.name)===norm(hit.name):null,availability:hit?.availability??'unknown',conditionConflict:hit?.payload?.conditionConflict??null,comparisons,evidence:e.fields,patchId:null,simulationReady:false,reviewRequired:true};
}
export function aggregateOnly(input){
 // Accept pre-aggregated data only; never collect profiles, IDs, URLs or nicknames.
 const keys=['sourceDate','sampleScope','distance','style','entityKind','entityId','numerator','denominator','denominatorKind'];
 if(!input||Object.keys(input).some(k=>!keys.includes(k))||keys.some(k=>!(k in input)))throw Error('aggregate-only schema');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(input.sourceDate)||!['ranked_sample','filtered_ranked_sample'].includes(input.sampleScope)||!['short','mile','middle','long','dirt','all'].includes(input.distance)||!['front','pace','late','end','all'].includes(input.style)||!['character','support','skill'].includes(input.entityKind)||!/^\d+$/.test(String(input.entityId))||!['runner_slots','eligible_builds','support_slots','sampled_builds'].includes(input.denominatorKind)||!Number.isSafeInteger(input.numerator)||!Number.isSafeInteger(input.denominator)||input.numerator<0||input.numerator>input.denominator||input.denominator<20)throw Error('invalid or too-small aggregate');
 // Suppress rare cells and complements; no linkage across individual profiles.
 if(input.numerator<5||input.denominator-input.numerator<5)return null;
 return {...input,rate:input.numerator/input.denominator,representativeOfAllKR:false,mode:'team-race',notCMOrLoH:true};
}
async function main(){
 const [datasetPath,evidencePath,outDir]=process.argv.slice(2);
 if(!outDir)throw Error('node tools/ingest/inven_reference.mjs KR_DATASET EVIDENCE_JSON PRIVATE_OUT');
 const out=resolve(outDir);
 for(let p=out;;p=dirname(p)){if(existsSync(join(p,'.git')))throw Error('private output outside repository required');if(dirname(p)===p)break;}
 const bytes=await readFile(evidencePath),dsBytes=await readFile(datasetPath),doc=JSON.parse(bytes),ds=JSON.parse(dsBytes);
 if(doc.schema!=='inven-manual-evidence/1'||!Array.isArray(doc.records)||!Array.isArray(doc.aggregates??[]))throw Error('invalid input schema');
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const rows=doc.records.map(x=>auditEvidence(x,ds)),aggregates=(doc.aggregates??[]).map(aggregateOnly).filter(Boolean);
 const report={schema:'inven-reference-overlay/1',source:'inven',datasetId:ds.datasetId,sourceHash:hash(bytes),datasetHash:hash(dsBytes),rows,aggregates,patchId:null,simulationReady:false,canonicalWrite:false,automaticCollection:false};
 await mkdir(out,{recursive:true});await writeFile(join(out,'inven-'+hash(bytes).slice(0,16)+'-'+hash(dsBytes).slice(0,16)+'.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)await main();

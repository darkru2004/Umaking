// Data-side J01 preflight. The shared bridge is the sole SI/AST converter.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const [datasetFile,manifestFile,skillFile,courseFile,bridgeFile,outDir]=process.argv.slice(2);
if(!outDir)throw Error('usage: node j01_normalize.mjs KR_DATASET MANIFEST COMMON_SKILLS COURSES BRIDGE PRIVATE_OUT');
const out=resolve(outDir);for(let p=out;;p=dirname(p)){try{await lstat(join(p,'.git'));throw Error('private output outside repository required')}catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))throw e}if(dirname(p)===p)break}
const load=async p=>JSON.parse(await readFile(p,'utf8'));
const ds=await load(datasetFile),m=await load(manifestFile),b=await readFile(bridgeFile);
const blob=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
if(blob!=='f2a650654f180db5bfdbad50ca6ada6d61db481c')throw Error('reviewed J01 bridge revision required');
const {normalizeSkill,compileCourseRecord}=await import(pathToFileURL(resolve(bridgeFile)).href);
async function source(file,key){const b=await readFile(file),sha256=createHash('sha256').update(b).digest('hex');if(!/^[a-f0-9]{8}$/.test(m[key])||!sha256.startsWith(m[key]))throw Error('hash mismatch '+key);return {data:JSON.parse(b),ref:{key,sha256}}}
const skills=await source(skillFile,'skills'),courses=await source(courseFile,'racetracks');
const canon=x=>Array.isArray(x)?x.map(canon):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
function overlay(a,b){const out=structuredClone(a);for(const [k,v] of Object.entries(b))out[k]=v&&typeof v==='object'&&!Array.isArray(v)&&out[k]&&typeof out[k]==='object'&&!Array.isArray(out[k])?overlay(out[k],v):structuredClone(v);return out}
if(ds.server!=='KR'||ds.schemaVersion!=='0.1.0'||ds.patchId!==null||ds.simulationReady===true)throw Error('KR research dataset required');
const idx=new Map(ds.records.map(r=>[r.id,r]));if(idx.size!==ds.records.length)throw Error('duplicate IDs');
const rawSkills=new Map(skills.data.map(r=>[String(r.id),r])),rawCourses=new Map(courses.data.flatMap(t=>t.courses.map(c=>[String(c.id),c])));
const skillRows=ds.records.filter(r=>r.kind==='skill'),courseRows=ds.records.filter(r=>r.kind==='course');
if(skillRows.length!==rawSkills.size||courseRows.length!==rawCourses.size)throw Error('incomplete P03 dataset');
for(const r of skillRows){const raw=rawSkills.get(r.id.slice(6));if(!raw)throw Error('missing upstream skill');const {loc,...common}=raw;if(!equal(overlay(common,loc?.ko??{}),r.payload.candidate))throw Error('P03 overlay mismatch '+r.id)}
for(const r of courseRows)if(!equal(rawCourses.get(r.id.slice(7)),r.payload.geometry))throw Error('P03 geometry mismatch '+r.id);
// This adapter captures the bridge's validated geometry projection, not a race engine.
const capture={compileCourse:(record,grade)=>({id:record.id,distanceM:record.payload.geometry.length,terrain:record.payload.geometry.terrain,slopes:record.payload.geometry.slopes.map(s=>({start:s.start,end:s.end,gradePercent:grade(s)}))})};
const courseId='course:10807',cr=idx.get(courseId);if(!cr)throw Error('Kyoto missing');
const courseReview={recordId:courseId,source:courses.ref,gradeDivisor:10000,geometryVerified:true,expectedSlopes:cr.payload.geometry.slopes,evidence:'Research course review in contracts/j01/README.md; Kyoto raw slope 15000 = 1.5%, course data and source hash cross-checked; patch unverified.'};
const course=compileCourseRecord(cr,courseReview,capture);
const reviewed={'skill:201281':{value:550,style:1,slope:1,url:'https://uma.inven.co.kr/db/skill/201282'},'skill:201282':{value:150,style:1,slope:1,url:'https://uma.inven.co.kr/db/skill/201282'},'skill:201481':{value:550,style:4,slope:2,url:'https://uma.inven.co.kr/db/skill/201481'},'skill:201482':{value:150,style:4,slope:2,url:'https://uma.inven.co.kr/db/skill/201482'}};
const audit={bridgeBlob:blob,datasetId:ds.datasetId,datasetSHA256:createHash('sha256').update(await readFile(datasetFile)).digest('hex'),patchId:null,sourceRefs:[skills.ref,courses.ref],counts:{},reasons:{},courseCounts:{},reviewed:[],simulationReady:false};
const rows=[],reviews=[];function bump(o,k){o[k]=(o[k]??0)+1}
for(const r of skillRows){const group=r.payload.candidate.condition_groups?.[0];const draft={recordId:r.id,source:skills.ref,sourceVerified:true,target:'self',durationScale:'distance/1000',maxActivations:1,activationModel:'explicit-research-probability',activationProbability:1,cooldownPolicy:'single-activation-only',expectedGroup:group,evidence:'INTERNAL SHAPE PROBE ONLY; no source approval'};let normalized;
 try{normalized=normalizeSkill(r,course,draft)}catch(e){const reason=String(e.message).replace(/^(J01: unsupported (?:condition syntax|condition|effect code)):.+$/,'$1');rows.push({id:r.id,status:'blocked',reason:String(e.message)});bump(audit.counts,'blocked');bump(audit.reasons,reason);continue}
 const check=reviewed[r.id];if(!check){rows.push({id:r.id,status:'shape_eligible_review_pending',normalizedPreview:normalized,simulationReady:false});bump(audit.counts,'shape_eligible_review_pending');continue}
 const expected={base_time:0,condition:'running_style=='+check.style+'&slope=='+check.slope+'&accumulatetime>=10',effects:[{type:9,value:check.value}]};if(!equal(group,expected))throw Error('review source drift '+r.id);
 const review={...draft,evidence:check.url+'; public Korean DB condition, recovery fraction, zero duration and cooldown 500s cross-check. One activation, forced probability 1 for research only. No live patch or roll certification.'};
 normalized=normalizeSkill(r,course,review);reviews.push(review);rows.push({id:r.id,status:'research_reviewed',normalized,simulationReady:false});bump(audit.counts,'research_reviewed');audit.reviewed.push({id:r.id,recovery:normalized.effects[0].amount,strategy:check.style});
}
const courseAudit=courseRows.map(r=>{const g=r.payload.geometry;let status=r.payload.issues?.length?'flagged':g.terrainChanges?.length?'mixed_terrain':r.id===courseId?'research_reviewed':'individual_review_pending';bump(audit.courseCounts,status);return {id:r.id,status,simulationReady:false}});
audit.historicalGroupConflicts=skillRows.filter(r=>r.payload.conditionConflict).length;audit.eventConflicts=ds.records.filter(r=>r.kind==='event'&&r.payload.mismatches?.length).length;
audit.note='Shape probes only: temporary review values are not published as approvals. Only four individually cross-checked recovery skills and Kyoto have research reviews; no actual engine race run or live patch certificate.';
await mkdir(out,{recursive:true});for(const [n,v] of Object.entries({'audit':audit,'skill-index':rows,'course-index':courseAudit,'reviews':{courseReview,skillReviews:reviews}}))await writeFile(join(out,n+'.json'),JSON.stringify(v,null,2)+'\n');console.log(JSON.stringify(audit,null,2));

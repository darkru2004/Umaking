// Remote reference only. No raw dataset vendoring or engine calibration.
const revision='8f6f60d94ff9e803ad1ef70643c946257d7499ea';
const root='https://raw.githubusercontent.com/Tsuyuchan-jp/umamusume-data/'+revision+'/';
const pins={"10105/runner":["c0d7e3f5feb240eae1eb60f29b22c8cbd86449f6",98,366],"10105/leader":["5f5fc8a96f9da5d04328fc1fbe725e3402d7b520",114,440],"10105/betweener":["5160181d91ef0d8bd4ac374f8db1120d94cfd1aa",109,419],"10105/chaser":["da162dfc6c0375e2fdc1d8ca181440054239d5cd",102,397],"10807/runner":["e18a7c97aa076b32b0b64e80275072a81243c12b",117,412],"10807/leader":["ebe4cb76afb9f77267ce85a8b3d1f6effba7adc9",138,507],"10807/betweener":["6600229db7d258851d6342005838136740e8884f",135,487],"10807/chaser":["05fd1027899623840d250a3f6c73ac72cd876e64",126,462]};
const styles={runner:'front',leader:'pace',betweener:'late',chaser:'end'};
function validateReference(doc,course,style){
 const pin=pins[course+'/'+style],url='https://xn--gck1f423k.xn--1bvt37a.tools/race/courses/'+course+'/effects/'+style;
 if(!pin||doc?.courseId!==Number(course)||doc.style!==style||doc.source!==url||!Number.isFinite(Date.parse(doc.fetchedAt))||doc.whiteCommonCount!==pin[1]||doc.rankedCount!==pin[2]||!Array.isArray(doc.skills)||doc.skills.length!==pin[1])throw Error('U-tools snapshot identity/count mismatch');
 if(new Set(doc.skills.map(s=>s.id)).size!==doc.skills.length||doc.skills.some(s=>!Number.isSafeInteger(s.id)||s.id<1||typeof s.name!=='string'||!Number.isFinite(s.expectedEffect)||!Number.isFinite(s.needSkillPoint)||s.needSkillPoint<0))throw Error('Invalid skill rows');
 return {source:doc.source,fetchedAt:doc.fetchedAt,revision,courseId:'course:'+course,strategy:styles[style],rankedCount:doc.rankedCount,rows:doc.skills.map(s=>({skillId:'skill:'+s.id,name:s.name,sourceEffect:s.expectedEffect,sp:s.needSkillPoint})),comparisonEligible:false,patchId:null,server:'JP',metric:'unverified expectedEffect',subset:'white-common',externalComparison:{compared:0,mae:null}};
}
async function loadReference(course,style,fetcher=fetch){
 const key=course+'/'+style,pin=pins[key];if(!pin)throw Error('지원하지 않는 코스/각질');
 const response=await fetcher(root+'data/effects/'+key+'.json',{credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok)throw Error('원격 JSON HTTP '+response.status);
 const bytes=new Uint8Array(await response.arrayBuffer());if(bytes.length>500000)throw Error('Unexpected size');
 const header=new TextEncoder().encode('blob '+bytes.length+'\0'),blob=new Uint8Array(header.length+bytes.length);blob.set(header);blob.set(bytes,header.length);
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',blob)),b=>b.toString(16).padStart(2,'0')).join('');
 if(digest!==pin[0])throw Error('Git blob fingerprint mismatch');
 return validateReference(JSON.parse(new TextDecoder().decode(bytes)),course,style);
}
function joinReference(ref,ds,report){
 const records=new Map((ds?.records??[]).filter(r=>r.kind==='skill').map(r=>[r.id,r]));
 const contextMatch=report?.courseId===ref.courseId&&report?.context?.strategy===ref.strategy;
 const computed=new Map(contextMatch?(report.rows??[]).filter(r=>r.status==='research_calculated').map(r=>[r.skillId,r]):[]);
 return ref.rows.map(s=>{const r=records.get(s.skillId),candidate=computed.get(s.skillId);return {...s,label:r?.name??s.name,availability:r?.availability??'unknown',localValue:Number.isFinite(candidate?.expectedLengths)?candidate.expectedLengths:null,conditionConflict:r?.payload?.conditionConflict===true}});
}
export {loadReference,validateReference,joinReference,pins,revision};

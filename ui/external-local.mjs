
function validateExternal(x){
 const c=x?.meta?.context;
 if(x?.kind!=='external-bashin-reference'||!c||!['KR','JP'].includes(c.server)||!/^course:\d+$/.test(c.courseId??'')||!['front','pace','late','end'].includes(c.strategy)||typeof x.meta.sourceId!=='string'||!Array.isArray(x.rows)||x.rows.length>20000||x.comparisonEligible!==false||x.simulationReady!==false||x.officialVerified!==false)throw Error('지원하지 않는 외부 참조 보고서');
 if(x.rows.some(r=>typeof r.name!=='string'||!Number.isFinite(r.expectedLengths)))throw Error('외부 효과 행 오류');
 return x;
}
async function readExternalDirectory(dir){
 let sub;try{sub=await dir.getDirectoryHandle('external')}catch(e){if(e.name==='NotFoundError')return {reports:[],errors:[],present:false};throw e}
 const reports=[],errors=[],ids=new Set();let count=0;
 for await(const [name,handle] of sub.entries()){
  if(handle.kind!=='file'||! /^(kr-emu-|utools-).+\.json$/.test(name)||name==='utools-summary.json')continue;
  if(++count>100){errors.push('외부 참조 파일 최대 100개');break}
  try{const file=await handle.getFile();if(file.size>12_000_000)throw Error('12MB 초과');const x=validateExternal(JSON.parse(await file.text()));if(ids.has(x.meta.sourceId))throw Error('중복 sourceId');ids.add(x.meta.sourceId);reports.push(x)}catch(e){errors.push(name+': '+e.message)}
 }
 return {reports,errors,present:true};
}
function referenceRows(ref,external,ds,report){
 const records=new Map((ds?.records??[]).filter(r=>r.kind==='skill').map(r=>[r.id,r]));
 const own=new Map(report?.courseId===ref.courseId&&report?.context?.strategy===ref.strategy?(report.rows??[]).filter(x=>x.status==='research_calculated').map(x=>[x.skillId,x.expectedLengths]):[]);
 const rows=new Map(ref.rows.map(s=>[s.skillId,{id:s.skillId,name:records.get(s.skillId)?.name??s.name,jp:s.sourceEffect,sp:s.sp,kr:[],availability:records.get(s.skillId)?.availability??'unknown'}]));
 if(external)for(const x of external.rows){
  const ids=x.candidateIds??[],id=x.resolvedSkillId??(ids.length===1?ids[0]:null);
  // A single candidate is still not an approved identity; preserve the qualifier.
  if(!id)continue;
  if(!rows.has(id))rows.set(id,{id,name:records.get(id)?.name??x.name,jp:null,sp:null,kr:[],availability:records.get(id)?.availability??'unknown'});
  rows.get(id).kr.push({value:x.expectedLengths,status:x.resolvedSkillId?'resolved':'candidate'});
 }
 return [...rows.values()].map(x=>({...x,own:own.get(x.id)??null,conditionConflict:records.get(x.id)?.payload?.conditionConflict===true}));
}
export {validateExternal,readExternalDirectory,referenceRows};

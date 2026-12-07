import * as engine from '../core/race-benchmark.mjs';
import {prepareResearchPlan} from '../contracts/v0.2/research.mjs';
import {ENGINE_REVISION} from '../apps/multi-research.mjs';
function skillCoverage(dataset,config,fieldSize=9){
 if(!dataset||!Array.isArray(dataset.records))throw Error('데이터셋 필요');
 if(![9,12].includes(fieldSize))throw Error('출전 수 9 또는 12');
 const skills=dataset.records.filter(x=>x.kind==='skill');
 if(new Set(skills.map(x=>x.id)).size!==skills.length)throw Error('중복 스킬 ID');
 let solo=new Map(),multi=new Map(),error=null;
 if(config&&dataset.server==='KR'){
  try{
   if(config.engineRevision!==ENGINE_REVISION)throw Error('엔진 검토 버전 불일치');
   solo=new Map(prepareResearchPlan(dataset,config,engine,ENGINE_REVISION).cases.map(x=>[x.skillId,x]));
   multi=new Map(prepareResearchPlan(dataset,config,engine,ENGINE_REVISION,{scope:'multi',fieldSize}).cases.map(x=>[x.skillId,x]));
  }catch(e){error=e.message}
 }
 const counts={total:skills.length,released:0,unknown:0,unreleased:0,conflict:0,soloReady:0,multiOnly:0,blockedReview:0,unreviewed:0},conditionFrequency={},effectFrequency={};
 const rows=skills.map(s=>{
  counts[s.availability==='released'?'released':s.availability==='unreleased'?'unreleased':'unknown']++;
  const raw=s.payload?.candidate,groups=raw?.condition_groups??[];
  const cond=[...new Set(groups.flatMap(g=>String(g.condition??'').match(/[a-z_]+(?=\s*[<>=!])/g)??[]))];
  const effects=[...new Set(groups.flatMap(g=>(g.effects??[]).map(e=>String(e.type))))];
  cond.forEach(k=>conditionFrequency[k]=(conditionFrequency[k]??0)+1);effects.forEach(k=>effectFrequency[k]=(effectFrequency[k]??0)+1);
  let state,reason;
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const conflict=s.payload?.conditionConflict===true||(s.payload?.standaloneKrConditionGroups!=null&&JSON.stringify(canonical(s.payload.standaloneKrConditionGroups))!==JSON.stringify(canonical(groups)));
  if(s.availability==='unreleased'){state='unreleased';reason='미실장 후보'}
  else if(conflict){state='conflict';counts.conflict++;reason='한섭 조건 충돌'}
  else if(solo.get(s.id)?.skill&&multi.get(s.id)?.skill){state='soloReady';counts.soloReady++;reason='현재 검토 코스에서 단독·다인 변환 통과'}
  else if(multi.get(s.id)?.skill){state='multiOnly';counts.multiOnly++;reason='현재 검토 코스에서 다인 전용 변환 통과'}
  else if(solo.has(s.id)||multi.has(s.id)){state='blockedReview';counts.blockedReview++;reason=multi.get(s.id)?.reason??solo.get(s.id)?.reason??'검토 미통과'}
  else {state='unreviewed';counts.unreviewed++;reason=error?'검토 설정 오류':'개별 검토 없음'}
  return {id:s.id,name:s.name,availability:s.availability,state,reason,conditions:cond,effects};
 });
 return {server:dataset.server,datasetId:dataset.datasetId,courseId:config?.courseId??null,fieldSize,counts,rows,conditionFrequency,effectFrequency,error,simulationReady:false,notes:'검토 변환 통과는 발동률·효과 정확도 인증이 아님. 실장 미확인 후보 포함. 조건/효과 빈도는 해당 필드를 가진 고유 스킬 수.'};
}
export {skillCoverage};

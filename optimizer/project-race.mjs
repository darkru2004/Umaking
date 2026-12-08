import {MAX_RESEARCH_SKILLS} from '../contracts/research-limits.mjs';
// B05-A: accepted observations -> existing race research API. No race formulas.
import * as P from '../records/training-project.mjs';
import {validateMainAttempt,assessMain} from '../optimizer/training-observations.mjs';
import {ENGINE_REVISION} from '../apps/multi-research.mjs';
const need=(v,m)=>{if(!v)throw Error(m)},copy=x=>JSON.parse(JSON.stringify(x));
function projectRaceInputs(p,ds,config){
 P.validateProject(p);
 need(P.currentData(p,ds),'육성 프로젝트와 동일한 한섭 P03 필요');
 const event=p.event.data;
 need(event.courseId&&config?.courseId===event.courseId&&config.datasetId===ds.datasetId&&config.engineRevision===ENGINE_REVISION&&Array.isArray(config.cases)&&config.cases.length>0,'대회 코스와 일치하는 최신 J02 검토 설정 필요');
 need(p.runners.length===3,'3명 모두 육성 및 채택 필요');
 const reviewed=new Set(config.cases.map(x=>x.skillId));
 const runners=p.runners.map(r=>{
  const final=r.stages[11];
  need(final.status==='confirmed'&&final.data?.ready===true,'13단계 채택 완료 필요: '+(r.stages[0].data?.label??r.runnerPlanId));
  const a=r.observations.mainTrainingAttempts.find(x=>x.attemptId===final.data.attemptId);
  validateMainAttempt(a);
  need(assessMain(r,a).ready&&a.skillsComplete,'현재 계획 및 전체 스킬 기록 재확인 필요');
  const missing=a.skillIds.filter(x=>!reviewed.has(x));
  return {id:r.runnerPlanId,name:a.characterLabel,own:true,buildId:a.attemptId,strategy:a.strategy,displayed:copy(a.stats),aptitudes:copy(a.aptitudes),mood:'normal',skillIds:copy(a.skillIds),missingReviewed:missing,reviewRevision:final.revision};
 });
 return {event:{id:event.eventId,mode:event.mode,courseId:event.courseId.replace(/^course:/,''),label:event.label},runners,limitations:runners.flatMap(x=>[...(x.missingReviewed.length?[x.name+' 미검토 스킬 '+x.missingReviewed.join(', ')]:[]),...(x.skillIds.length>MAX_RESEARCH_SKILLS?[x.name+' 스킬 '+x.skillIds.length+'개: 현 연구 최대 '+MAX_RESEARCH_SKILLS+'개']:[])])};
}
export {projectRaceInputs};

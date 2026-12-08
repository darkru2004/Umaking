import {MAX_RESEARCH_SKILLS} from '../contracts/research-limits.mjs';
import * as solo from '../core/race-benchmark.mjs';
import * as multi from '../core/race-multi.mjs';
import {candidateMechanics} from '../core/race-mechanics.mjs';
import {adjustResearchStats,makeResearchRules} from '../core/race-profile.mjs';
import {prepareResearchPlan} from '../contracts/v0.2/research.mjs';

const ENGINE_REVISION='8e619301de5ed3eef4cb285851455f00c789d226',MULTI_REVISION='8c376ddb60570bf8ebbd764f9e5bb9b393e017b5',PROFILE_REVISION='2ce6c126494744477332493a688d01414a7ed1fe';
const keys=['speed','stamina','power','guts','wisdom'];
const grades=['S','A','B','C','D','E','F','G'];
const need=(v,m)=>{if(!v)throw Error('T04: '+m)};
function buildResearchField(input,eventMode){
 need(input?.purpose==='benchmark'&&input.patchId===null,'연구 모드만 지원');
 need(eventMode==='CM'||eventMode==='LOH','대회 모드');
 const n=eventMode==='CM'?9:12,rows=input.runners;
 need(Array.isArray(rows)&&rows.length===n,'출전 수 불일치');
 need(rows.filter(x=>x.own===true).length===3,'내 출전마 3명 필요');
 need(new Set(rows.map(x=>x.id)).size===n,'중복 주자 ID');
 need(Number.isInteger(input.seed)&&input.seed>=0&&input.seed<=4294967295,'시드 범위');
 need(Number.isInteger(input.trials)&&input.trials>=1&&input.trials<=32,'브라우저 연구 반복 1~32회');
 need(['firm','good','soft','heavy'].includes(input.ground),'마장 상태');
 const fixture=multi.fixture(n),useReal=input.source==='reviewed';
 need(useReal||input.source==='fixture','코스 출처 선택');
 let course=fixture.course,ds=input.dataset,config=input.config,initialPlan=null;
 if(useReal){
  need(ds?.server==='KR'&&ds.patchId===null&&config?.engineRevision===ENGINE_REVISION,'한섭 연구 데이터 및 최신 엔진 검토 config 필요');
  need(Array.isArray(config.cases)&&config.cases.length>0,'검토된 스킬 목록 없음');
  initialPlan=prepareResearchPlan(ds,config,solo,ENGINE_REVISION,{scope:'multi',fieldSize:n});
  course=initialPlan.base.course;
 }
 const baseRules=solo.fixture().rules,plans=[],metadata=[];
 const runners=rows.map((x,i)=>{
  need(typeof x.id==='string'&&x.id&&typeof x.name==='string'&&x.name.trim(),'주자 ID/이름');
  need(['front','pace','late','end'].includes(x.strategy),'지원 각질만');
  need(keys.every(k=>Number.isFinite(x.displayed?.[k])&&x.displayed[k]>0&&x.displayed[k]<=5000),'표시 스탯 1~5000');
  need(['great','good','normal','bad','awful'].includes(x.mood),'컨디션');
  need(['surface','distance','strategy'].every(k=>grades.includes(x.aptitudes?.[k])),'적성');
  need(Array.isArray(x.skillIds)&&new Set(x.skillIds).size===x.skillIds.length&&x.skillIds.length<=MAX_RESEARCH_SKILLS,'스킬 최대 '+MAX_RESEARCH_SKILLS+'개');
  need(useReal||x.skillIds.length===0,'가상 코스는 스킬 없이 실행');
  const adjustment=adjustResearchStats({displayed:x.displayed,mood:x.mood,aptitudes:x.aptitudes,surface:course.terrain,ground:input.ground,thresholdStats:[],passiveBonuses:{}},{id:'p06-stats-candidate-v1',certified:false,evidence:'P06 research profile; no threshold/passive adjustments'});
  const rules=makeResearchRules(baseRules,{strategy:x.strategy,courseDistanceM:course.distanceM,adjustment,advancedSpurt:true});
  if(input.mechanics==='t05-candidate-v1')rules.mechanics=candidateMechanics({powerForCharge:x.displayed.power,staminaForContest:x.displayed.stamina,evidence:'T05 opt-in community research; unverified KR patch'});
  else need(input.mechanics===undefined||input.mechanics==='legacy','unknown mechanics profile');
  const teamId=x.own?'our':(eventMode==='CM'?'opponent:'+Math.floor(rows.slice(0,i).filter(r=>!r.own).length/3):'npc:'+i);
  const u={id:x.id,gate:i+1,teamId,strategy:x.strategy,statsKind:'adjusted-research',stats:adjustment.stats,rules,skills:[]};
  if(x.skillIds.length){
   const cases=x.skillIds.map(id=>{const c=config.cases.filter(q=>q.skillId===id);need(c.length===1,'검토되지 않은 스킬 '+id);return c[0]});
   const plan=prepareResearchPlan(ds,{...config,runner:{statsKind:'adjusted-research',stats:u.stats,strategy:u.strategy,dt:1/15},rules,seed:input.seed,trials:input.trials,cases,conditions:{...config.conditions,groundCondition:input.ground,mood:x.mood,aptitudes:x.aptitudes}},solo,ENGINE_REVISION,{scope:'multi',fieldSize:n});
   plans.push({runnerId:x.id,plan,skillIds:x.skillIds});
  }
  metadata.push({id:x.id,name:x.name,own:x.own,gate:u.gate,teamId,displayed:x.displayed,adjusted:adjustment.stats,strategy:x.strategy,mood:x.mood,aptitudes:x.aptitudes,skillIds:x.skillIds,buildId:x.buildId??null});
  return u;
 });
 let field={...fixture,eventMode,course,runners,seed:input.seed,dt:1/15,interaction:{...fixture.interaction,id:'t04-mechanics-v2-research',model:'mechanics-v2',positionKeepEndM:course.distanceM*10/24,laneWidthM:.625,courseWidthM:11.25,pacemakerPolicy:'frontmost'},sourceEngineRevision:ENGINE_REVISION};
 if(useReal)field.sourceDatasetId=ds.datasetId;
 for(const x of plans)field=multi.attachReviewedPlan(field,x.runnerId,x.plan,x.skillIds);
 if(input.rankPoints!=null){need(eventMode==='LOH'&&Array.isArray(input.rankPoints)&&input.rankPoints.length===12&&input.rankPoints.every(v=>Number.isFinite(v)&&v>=0),'말오스 1~12위 점수 입력 필요')}
 return {field,metadata,rankPoints:input.rankPoints??null,courseSource:useReal?'reviewed':'fixture',datasetId:useReal?ds.datasetId:null,reviewedSkillCount:plans.reduce((n,x)=>n+x.skillIds.length,0)};
}
function summarizeResearch(distribution,metadata,rankPoints=null){
 need(distribution?.type==='multiResearchDistribution'&&distribution.patchId===null&&distribution.simulationReady===false,'연구 결과만 허용');
 const own=new Set(metadata.filter(x=>x.own).map(x=>x.id));
 need(own.size===3,'내 말 3명');
 const selected=distribution.runners.filter(x=>own.has(x.id));need(selected.length===3,'주자 결과 일치');
 const teamWin=selected.reduce((n,x)=>n+x.winRate,0),expectedTop3=selected.reduce((n,x)=>n+x.rankProbabilities.filter(p=>p.rank<=3).reduce((a,p)=>a+p.probability,0),0);
 const expectedPoints=rankPoints===null?null:selected.reduce((n,x)=>n+x.rankProbabilities.reduce((a,p)=>a+p.probability*rankPoints[p.rank-1],0),0);
 return {teamWin,expectedTop3,expectedPoints,rankPoints,scoring:'입력 순위 점수의 선형 기댓값만; 보너스/공동 착순 조건 제외'};
}
function runTeamResearch(input,eventMode){
 const p=buildResearchField(input,eventMode);
 const sample=multi.runMulti({...p.field,...(input.distanceTrace===true?{distanceTraceM:100}:{})});
 const distribution=multi.simulateMulti(p.field,{trials:input.trials,seed:input.seed});
 const team=summarizeResearch(distribution,p.metadata,p.rankPoints);
 return {type:'umakingTeamResearch',version:'0.1.0',purpose:'benchmark',patchId:null,simulationReady:false,eventMode,seed:input.seed,trials:input.trials,course:{id:p.field.course.id,distanceM:p.field.course.distanceM,terrain:p.field.course.terrain,source:p.courseSource},datasetId:p.datasetId,engineRevision:ENGINE_REVISION,multiRevision:MULTI_REVISION,profileRevision:PROFILE_REVISION,ground:input.ground,mechanics:input.mechanics??'legacy',reviewedSkillCount:p.reviewedSkillCount,runners:p.metadata,team,distribution,sample,externalComparison:{compared:0,mae:null},limitations:['연구 결과이며 실제 승률/마신 정확도는 인증되지 않음','P06 후보 보정, 코스 보정 스탯과 패시브 보너스 제외','위치 선정/레인/경합은 연구 모델','상대 raw 스킬 미승인, 선택한 J02 개별 검토 스킬만 계산','표본 구간은 모델 오차를 나타내지 않음','합성 또는 사용자가 직접 구성한 상대 편성; 실제 상대 분포가 아님','말오스 보너스/공동 착순 점수 미적용']};
}
export {buildResearchField,summarizeResearch,runTeamResearch,ENGINE_REVISION};

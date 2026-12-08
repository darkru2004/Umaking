// B06-5: planning-only stats experiment on the existing T05/T04 engine.
import {MAX_RESEARCH_SKILLS} from '../contracts/research-limits.mjs';
const STATS=['speed','stamina','power','guts','wisdom'];
const need=(x,m)=>{if(!x)throw Error(m)},same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const validStats=s=>STATS.every(k=>Number.isSafeInteger(s?.[k])&&s[k]>=1&&s[k]<=5000);
const patterns=[['front','front','front','pace','pace','late','late','end','end'],['front','pace','late','late','late','end','end','late','end'],['front','pace','pace','pace','pace','end','front','pace','end']];
function makeTargetExperiment({dataset,config,courseId,eventMode,runner,baseline,opponentStats,aptitudes,ground,step=100,maxFieldLoss=0,seed=42,trials=4,rankPoints=null,pointEvidence='',acknowledgeExcluded=false}){
 need(dataset?.server==='KR'&&config?.datasetId===dataset.datasetId&&config.courseId===courseId,'동일 한섭 데이터 및 대회 J02 설정 필요');
 need(['CM','LOH'].includes(eventMode)&&runner?.cardId&&['front','pace','late','end'].includes(runner.strategy),'주자와 각질 필요');
 need(validStats(baseline)&&validStats(opponentStats)&&['surface','distance','strategy'].every(k=>['S','A','B','C','D','E','F','G'].includes(aptitudes?.[k])),'기준/상대 스탯과 목표 적성 입력 필요');
 need(Number.isInteger(step)&&step>=25&&step<=500&&Number.isFinite(maxFieldLoss)&&maxFieldLoss>=0&&Number.isInteger(trials)&&trials>=1&&trials<=8,'탐색 간격/반복/허용 손실 범위 오류');
 need(Array.isArray(runner.skillIds)&&new Set(runner.skillIds).size===runner.skillIds.length,'목표 스킬 목록 필요');
 const reviewed=new Set((config.cases??[]).map(c=>c.skillId)),excluded=runner.skillIds.filter(x=>!reviewed.has(x)),skills=runner.skillIds.filter(x=>reviewed.has(x));
 need(!excluded.length||acknowledgeExcluded,'미검토 목표 스킬 제외에 명시적 동의 필요: '+excluded.join(', '));
 need(skills.length<=MAX_RESEARCH_SKILLS,'검토 스킬 상한 초과');
 const n=eventMode==='CM'?9:12,profile=(id,strategy,displayed,skillIds=[],a={surface:'A',distance:'A',strategy:'A'})=>({id,characterId:id,name:id,strategy,displayed:{...displayed},skillIds,aptitudes:{...a},mood:'normal'});
 const team=[profile('target:'+runner.cardId,runner.strategy,baseline,skills,aptitudes),profile('synthetic-own:1','pace',opponentStats),profile('synthetic-own:2','late',opponentStats)];
 const fields=patterns.map((p,i)=>({id:'field:'+i,weight:1,ground,runners:p.slice(0,n-3).map((s,j)=>profile('op:'+i+':'+j,s,opponentStats))}));
 if(eventMode==='LOH')need(Array.isArray(rankPoints)&&rankPoints.length===12&&rankPoints.every(x=>Number.isFinite(x)&&x>=0)&&pointEvidence.trim(),'말오스 순위 점수 및 근거 필요');
 const grids=Object.fromEntries(STATS.map(k=>[k,[...new Set([Math.max(1,baseline[k]-step),baseline[k],Math.min(5000,baseline[k]+step)])]]));
 const input={eventMode,base:{purpose:'benchmark',patchId:null,source:'reviewed',dataset,config,trials,mechanics:'legacy',...(eventMode==='LOH'?{rankPoints}: {})},fields,seeds:[seed],gateOffsets:[0,3],maxRaces:1200,worstWeight:.5,team,runnerId:team[0].id,grids,maxFieldLoss,pointEvidence};
 return {input,baseline:{...baseline},aptitudes:{...aptitudes},excluded,skills,courseId,opponentStats:{...opponentStats},step,seed,trials,ground};
}
function runTargetExperiment(spec,explore){
 const a=explore(spec.input);
 need(a?.action==='stats'&&a.status==='research'&&a.failures.length===0&&a.course?.id===spec.courseId&&a.revisions?.datasetId===spec.input.base.dataset.datasetId,'스탯 연구 실패 또는 컨텍스트 불일치');
 const minimum=Object.fromEntries(a.targets.map(x=>[x.stat,x.minimumTested]));
 need(STATS.every(k=>Number.isFinite(minimum[k])),'개별 스탯 탐색 미완');
 // Joint retest is mandatory. Never combine independently found thresholds as a proven profile.
 const b=explore({...spec.input,grids:{},jointProfiles:[{id:'combined-minimum',displayed:minimum}]});
 need(b?.status==='research'&&b.failures.length===0&&b.course?.id===spec.courseId&&same(a.revisions,b.revisions)&&b.joint?.length===1,'복합 스탯 재검증 실패');
 const joint=b.joint[0],accepted=joint.meetsTolerance===true;
 const sensitivity=Object.fromEntries(a.targets.map(x=>[x.stat,Math.max(0,...x.curve.map(v=>Math.abs(v.worstDelta)))]));
 const peak=Math.max(...Object.values(sensitivity));
 const priority=Object.fromEntries(STATS.map(k=>[k,peak>0?Math.round((1+4*sensitivity[k]/peak)*10)/10:1]));
 return {type:'umakingTargetResearch',researchOnly:true,courseId:spec.courseId,baseline:spec.baseline,baselineObjective:{mean:a.baseline.mean,worst:a.baseline.worst,robust:a.baseline.robust},metric:a.metric,stats:accepted?minimum:spec.baseline,aptitudes:spec.aptitudes,axisMinimum:minimum,jointAccepted:accepted,joint,axis:a.targets,priority,excluded:spec.excluded,skills:spec.skills,races:a.races+b.races,revisions:a.revisions,assumptions:{opponentStats:spec.opponentStats,step:spec.step,seed:spec.seed,trials:spec.trials,ground:spec.ground,maxFieldLoss:spec.input.maxFieldLoss,patterns:spec.input.fields.map(f=>f.runners.map(r=>r.strategy)),rankPoints:spec.input.base.rankPoints??null,pointEvidence:spec.input.pointEvidence},limitations:['합성 2팀원·3개 상대 편성, 미검토 스킬 제외, 실제 승률 또는 최적 스탯 인증 아님','기준 성적 자체의 경쟁력은 보장하지 않음. 기준 스탯 주변 3값 탐색. 축별 최솟값은 공동 재시험 통과 시에만 제안. 실패하면 기준값 유지.','고유 패시브·실장·마장 임계 보정 및 실제 시나리오 달성 가능성 미검증']};
}
export {STATS,makeTargetExperiment,runTargetExperiment};

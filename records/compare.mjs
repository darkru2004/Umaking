
import {comparisonEligibility} from './archive.mjs';
const equal=(a,b)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
function canon(v){return Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v}
function calculateRows(probabilities,races){
 const n=probabilities.length,ids=probabilities.map(p=>p.runnerId);
 const m=new Map(probabilities.map(p=>[p.runnerId,p]));
 if(n<2||new Set(ids).size!==n||probabilities.some(p=>!Number.isFinite(p.winRate)||p.winRate<0||p.winRate>1||!Array.isArray(p.rankProbabilities)||p.rankProbabilities.length!==n||new Set(p.rankProbabilities.map(v=>v.rank)).size!==n||p.rankProbabilities.some(v=>!Number.isInteger(v.rank)||v.rank<1||v.rank>n||!Number.isFinite(v.probability)||v.probability<0||v.probability>1)||Math.abs(p.rankProbabilities.reduce((a,v)=>a+v.probability,0)-1)>1e-6||Math.abs(p.winRate-p.rankProbabilities.find(v=>v.rank===1).probability)>1e-6))throw Error('잘못된 확률 분포');
 for(let rank=1;rank<=n;rank++)if(Math.abs(probabilities.reduce((a,p)=>a+p.rankProbabilities.find(v=>v.rank===rank).probability,0)-1)>1e-6)throw Error('착순별 확률 합 불일치');
 const counts=new Map(ids.map(id=>[id,{wins:0,sum:0,rankAbs:0}]));
 let brier=0;
 for(const rr of races){
  if(rr.length!==n||new Set(rr.map(x=>x.runnerId)).size!==n||new Set(rr.map(x=>x.rank)).size!==n||rr.some(x=>!m.has(x.runnerId)||!Number.isInteger(x.rank)||x.rank<1||x.rank>n))throw Error('불완전 또는 동착 결과');
  for(const x of rr){const p=m.get(x.runnerId),a=counts.get(x.runnerId),expected=p.rankProbabilities.reduce((s,v)=>s+v.rank*v.probability,0);a.wins+=Number(x.rank===1);a.sum+=x.rank;a.rankAbs+=Math.abs(expected-x.rank);brier+=(p.winRate-Number(x.rank===1))**2;}
 }
 const sampleCount=races.length;
 const rows=probabilities.map(p=>{const a=counts.get(p.runnerId),predictedRank=p.rankProbabilities.reduce((s,v)=>s+v.rank*v.probability,0);return {runnerId:p.runnerId,predictedWin:p.winRate,observedWin:sampleCount?a.wins/sampleCount:null,predictedRank,observedRank:sampleCount?a.sum/sampleCount:null,rankMAE:sampleCount?a.rankAbs/sampleCount:null}});
 return {sampleCount,rows,meanRankMAE:sampleCount?rows.reduce((s,x)=>s+x.rankMAE,0)/n:null,winnerBrier:sampleCount?brier/sampleCount:null,meanWinRateError:sampleCount?rows.reduce((s,x)=>s+Math.abs(x.predictedWin-x.observedWin),0)/n:null};
}
function compareArchivedPrediction(archive,predictionId){
 const p=archive.predictions.find(x=>x.id===predictionId);
 if(!p)throw Error('예측 기록 없음');
 const s=archive.sessions.find(x=>x.id===p.sessionId),eligibility=comparisonEligibility(archive,predictionId),excluded=[...eligibility.excluded],accepted=[],races=[],reference=new Map();
 for(const raceId of eligibility.eligible){
  const race=archive.races.find(x=>x.id===raceId),map=new Map(p.slotMap.map(x=>[x.slotId,x.runnerId])),entries=race.entries;
  const snapshot=new Map(entries.map(e=>[e.slotId,{buildId:e.buildId,condition:e.condition,strategy:e.strategy,teamId:e.teamId,own:e.own}]));
  const consistent=reference.size===0||[...snapshot].every(([id,x])=>reference.has(id)&&equal(reference.get(id),x));
  const ranks=entries.map(e=>e.rank);
  if(!consistent||entries.length!==p.probabilities.length||new Set(ranks).size!==ranks.length||entries.some(e=>!map.has(e.slotId))){excluded.push({raceId,reasons:['동일 편성/착순/매핑 불일치']});continue}
  if(!reference.size)for(const [id,x] of snapshot)reference.set(id,x);
  accepted.push(raceId);races.push(entries.map(e=>({runnerId:map.get(e.slotId),rank:e.rank})));
 }
 return {type:'archiveComparison',status:'descriptive-unverified',certified:false,predictionId,sessionId:p.sessionId,split:s?.split??'none',protocol:p.protocol,accepted,excluded,...calculateRows(p.probabilities,races),limitations:['구조상 비교 후보만 집계. 예측 요청 원문/해시/사전등록/입력 동일성은 독립 감사 필요','보정과 독립 검증 표본 분리; 이 화면은 모델 정확도 인증이 아님','동착 및 서로 다른 편성 제외','표본 수가 적으면 오차의 불확실성이 큼']};
}
function compareResearchSession(archive,sessionId,report){
 if(report?.type!=='umakingTeamResearch'||report.patchId!==null||report.simulationReady!==false||report.course?.source!=='reviewed'||!report.datasetId)throw Error('실제 후보 코스로 실행한 T04 연구 보고서 필요');
 const s=archive.sessions.find(x=>x.id===sessionId);
 if(!s||s.kind!=='ROOM'||s.sampling!=='controlled'||s.split==='none'||!s.plan)throw Error('통제된 룸매치 세션과 실험 계획 필요');
 const n=report.eventMode==='CM'?9:report.eventMode==='LOH'?12:0,rows=report.runners;
 if(!n||!Array.isArray(rows)||rows.length!==n||rows.some(x=>!x.buildId)||new Set(rows.map(x=>x.buildId)).size!==n)throw Error('모든 출전마가 고유 보관 스냅샷으로 연결되어야 함');
 const builds=new Map(archive.builds.map(b=>[b.id,b])),runnerMap=new Map(rows.map(x=>[x.buildId,x]));
 for(const x of rows){
  const b=builds.get(x.buildId);
  if(!b||b.server!=='KR'||!b.skillsComplete||b.skillIds===null||!equal([...b.skillIds].sort(),[...x.skillIds].sort())||!equal(b.stats,x.displayed)||!equal(b.aptitudes,x.aptitudes)||b.strategy!==x.strategy)throw Error('육성마 스냅샷/스킬 불일치: '+x.name);
 }
 const accepted=[],excluded=[],races=[];
 const fixed=['server','datasetId','courseId','ground','weather','season','fieldSize'];
 for(const race of archive.races.filter(x=>x.sessionId===sessionId)){
  const reasons=[],ctx=race.context;
  if(!race.rosterComplete||!race.resultComplete||race.outcome!=='completed'||race.entries.length!==n)reasons.push('완전한 레이스 결과 필요');
  if(ctx.server!=='KR'||ctx.datasetId!==report.datasetId||ctx.courseId!==report.course.id||ctx.ground!==report.ground||ctx.fieldSize!==n||fixed.some(k=>ctx[k]==null||ctx[k]!==s.context[k]))reasons.push('코스/데이터/마장/세션 조건 불일치');
  const ids=race.entries.map(e=>e.buildId),ranks=race.entries.map(e=>e.rank);
  if(new Set(ids).size!==n||new Set(ranks).size!==n||race.entries.some(e=>{const x=runnerMap.get(e.buildId);return !x||x.mood!==e.condition||x.strategy!==e.strategy||x.own!==e.own}))reasons.push('출전마/컨디션/착순 불일치');
  if(reasons.length){excluded.push({raceId:race.id,reasons});continue}
  accepted.push(race.id);races.push(race.entries.map(e=>({runnerId:runnerMap.get(e.buildId).id,rank:e.rank})));
 }
 const probabilities=report.distribution.runners.map(x=>({runnerId:x.id,winRate:x.winRate,rankProbabilities:x.rankProbabilities}));
 return {type:'researchRoomComparison',status:'exploratory-only',certified:false,sessionId,split:s.split,accepted,excluded,...calculateRows(probabilities,races),limitations:['패치 미확정 T04 연구값과 실제 기록의 탐색적 대조이며 P17 독립 검증으로 집계하지 않음','날씨/계절/팀별 효과 등 실제 계산 조건 동일성 미검증','모든 말의 스냅샷·스킬 목록·컨디션·각질·코스·데이터셋을 대조','동착 제외, 연구 결과의 사전등록 증빙 없음']};
}
export {calculateRows,compareArchivedPrediction,compareResearchSession};

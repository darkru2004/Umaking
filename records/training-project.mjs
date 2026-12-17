import * as B from '../optimizer/training-paths.mjs';
import * as C from '../optimizer/factor-workflow.mjs';
import * as D from '../optimizer/training-observations.mjs';
import {calculateRows} from './compare.mjs';
// B01: private training project; no race or inheritance formulas.
const VERSION='0.1.0',STEPS=['대회 선택','주자 선택','각질 선택','목표 스킬 확정','본육성 서포트','부족 스킬','필요 인자','조부모·부모 설계','인자작 서포트','인자작 기록','인자 평가','본육성 기록','완성 주자 평가','최종 시뮬레이션'];
const STATUSES=['empty','draft','confirmed','stale','blocked'],STYLES=['front','pace','late','end'],TIERS=['required','recommended','optional'],PHASES=['start','middle','late','finish','multiple','unknown'];
const clone=x=>JSON.parse(JSON.stringify(x)),ok=(v,m)=>{if(!v)throw Error(m)},str=x=>typeof x==='string'&&x.trim().length>0,id=x=>str(x)&&/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(x),date=x=>str(x)&&Number.isFinite(Date.parse(x)),uid=()=>globalThis.crypto.randomUUID(),clock=()=>new Date().toISOString();
const stage=(status='empty',data=null,revision=0,updatedAt=null)=>({status,data,revision,updatedAt});
function snapshot(ds){return ds?.server==='KR'&&ds.type==='dataset'?{datasetId:ds.datasetId,asOf:ds.asOf,patchId:ds.patchId??null,sources:[...(ds.sources??[]).map(s=>({id:s.id??null,sha256:s.sha256??s.hash??s.notes?.match(/SHA256 ([a-f0-9]{64})/)?.[1]??null})),...(ds.bundleSourceSetSha256?[{id:'umaking:source-set',sha256:ds.bundleSourceSetSha256}]:[]),...(ds.bundleOutputSetSha256?[{id:'umaking:output-set',sha256:ds.bundleOutputSetSha256}]:[])],reason:ds.patchId?'source version':'official KR patch not certified'}:null}
function key(s){return JSON.stringify(s)}
function eventSnapshot(e,source){
 ok(e&&id(e.id)&&['CM','LOH'].includes(e.mode)&&str(e.label)&&str(source),'대회 정보 필요');
 return {eventId:e.id,mode:e.mode,label:e.label,name:e.name??e.label,courseId:e.courseId?'course:'+String(e.courseId).replace(/^course:/,''):null,dateLabel:e.dateLabel??null,start:e.start??e.startDate??null,end:e.end??null,condition:e.condition??null,source};
}
function newRunner(runnerPlanId){return {runnerPlanId,stages:Array.from({length:13},()=>stage()),observations:{factorAttempts:[],mainTrainingAttempts:[]}}}
function newProject(e,source,ds,{projectId=uid(),runnerId=uid(),now=clock()}={}){
 return validateProject({type:'umakingTrainingProject',schemaVersion:VERSION,projectId,revision:1,updatedAt:now,server:'KR',event:stage('confirmed',eventSnapshot(e,source),1,now),dataSnapshot:snapshot(ds),runners:[newRunner(runnerId)]});
}
function validStage(s){return s&&STATUSES.includes(s.status)&&Number.isInteger(s.revision)&&s.revision>=0&&(s.updatedAt===null||date(s.updatedAt))&&(s.data===null||typeof s.data==='object'&&!Array.isArray(s.data))&&(s.status!=='confirmed'||s.data!==null)}
// Unverified auto-generated non-essential goals may remain research candidates in a confirmed plan.
// Required goals still require explicit availability/phase review; no skill is marked acquired.
const hardGoalBlock=g=>g.availability==='unreleased'||g.conditionConflict===true;
const reviewGoal=g=>!hardGoalBlock(g)&&((g.phase!=='unknown'&&(g.availability==='released'||g.evidence?.availabilityReviewed===true))||(g.tier!=='required'&&g.evidence?.planningCandidate===true)||g.evidence?.planningAccepted===true);
function validateGoal(g){ok(g&&/^skill:[1-9]\d*$/.test(g.skillId??'')&&str(g.label)&&TIERS.includes(g.tier)&&PHASES.includes(g.phase)&&str(g.reason)&&['user','external-research'].includes(g.origin)&&['released','unknown','unreleased'].includes(g.availability)&&(g.sp===null||Number.isSafeInteger(g.sp)&&g.sp>=0)&&Array.isArray(g.prerequisites)&&g.prerequisites.every(x=>/^skill:[1-9]\d*$/.test(x))&&new Set(g.prerequisites).size===g.prerequisites.length&&!g.prerequisites.includes(g.skillId),'스킬 목표 형식 오류');if(g.origin==='external-research')ok(g.evidence&&str(g.evidence.source)&&str(g.evidence.metric)&&Number.isFinite(g.evidence.sourceEffect)&&g.evidence.comparisonEligible===false,'외부 연구 근거 오류');return g}
function teamBasis(p){return JSON.stringify([p.event.revision,p.dataSnapshot,p.runners.map(r=>[r.runnerPlanId,r.stages[11].status,r.stages[11].revision,r.stages[11].data?.attemptId])])}
function validateStoredReport(r){
 const n=r?.eventMode==='CM'?9:r?.eventMode==='LOH'?12:0;
 ok(n&&r.type==='umakingTeamResearch'&&r.patchId===null&&r.simulationReady===false&&r.course?.source==='reviewed'&&str(r.datasetId)&&str(r.engineRevision)&&Number.isInteger(r.trials)&&r.trials>=1&&r.trials<=32&&Number.isInteger(r.seed)&&r.seed>=0&&r.seed<=4294967295&&Array.isArray(r.runners)&&r.runners.length===n&&r.runners.filter(x=>x.own===true).length===3&&new Set(r.runners.map(x=>x.id)).size===n,'연구 보고서 형식 오류');
 ok(r.runners.every(x=>id(x.id)&&str(x.name)&&STYLES.includes(x.strategy)&&Array.isArray(x.skillIds)&&x.displayed&&x.aptitudes)&&Array.isArray(r.distribution?.runners)&&r.distribution.runners.length===n&&r.distribution.runners.every(x=>r.runners.some(y=>y.id===x.id)),'출전마 분포 오류');
 calculateRows(r.distribution.runners.map(x=>({runnerId:x.id,winRate:x.winRate,rankProbabilities:x.rankProbabilities})),[]);
 ok(Number.isFinite(r.team?.teamWin)&&r.team.teamWin>=0&&r.team.teamWin<=1+1e-9&&Number.isFinite(r.team.expectedTop3)&&r.team.expectedTop3>=0&&r.team.expectedTop3<=3+1e-9,'팀 지표 오류');
}
function validateRaceHistory(p){
 const h=p.simulations??[];ok(Array.isArray(h)&&h.length<=100&&new Set(h.map(x=>x.id)).size===h.length,'시뮬레이션 이력 오류');
 for(const x of h){ok(id(x.id)&&date(x.savedAt)&&str(x.basis)&&str(x.label)&&x.report?.type==='umakingTeamResearch'&&x.report.patchId===null&&x.report.simulationReady===false&&x.report.course?.source==='reviewed'&&Array.isArray(x.report.runners)&&x.report.runners.length===(x.report.eventMode==='CM'?9:x.report.eventMode==='LOH'?12:0)&&Array.isArray(x.report.distribution?.runners),'연구 기록 오류');validateStoredReport(x.report);if(x.comparisons)ok(Array.isArray(x.comparisons)&&x.comparisons.every(y=>date(y.savedAt)&&y.result?.type==='researchRoomComparison'&&y.result.certified===false),'룸매치 대조 기록 오류')}
 for(const r of p.runners){const s=r.stages[12];if(s.status==='confirmed')ok(r.stages[11].status==='confirmed'&&h.some(x=>x.id===s.data?.simulationId&&x.basis===teamBasis(p)),'현재 팀과 시뮬레이션 불일치')}
}
function validateProject(p){
 ok(p?.type==='umakingTrainingProject'&&p.schemaVersion===VERSION&&p.server==='KR'&&id(p.projectId)&&Number.isSafeInteger(p.revision)&&p.revision>=1&&date(p.updatedAt),'육성 프로젝트 형식 오류');
 ok(validStage(p.event)&&p.event.status==='confirmed'&&p.event.data&&id(p.event.data.eventId)&&['CM','LOH'].includes(p.event.data.mode)&&str(p.event.data.label)&&str(p.event.data.source)&&(p.event.data.courseId===null||/^course:\d+$/.test(p.event.data.courseId)),'대회 스냅샷 오류');
 ok(p.dataSnapshot===null||p.dataSnapshot&&id(p.dataSnapshot.datasetId)&&date(p.dataSnapshot.asOf)&&(p.dataSnapshot.patchId===null||str(p.dataSnapshot.patchId))&&Array.isArray(p.dataSnapshot.sources)&&str(p.dataSnapshot.reason),'데이터 스냅샷 오류');
 ok(Array.isArray(p.runners)&&p.runners.length>=1&&p.runners.length<=3,'주자 1~3명 필요');
 const ids=new Set(),confirmedCards=new Set();for(const r of p.runners){
  ok(id(r.runnerPlanId)&&!ids.has(r.runnerPlanId)&&Array.isArray(r.stages)&&r.stages.length===13&&r.stages.every(validStage)&&Array.isArray(r.observations?.factorAttempts)&&Array.isArray(r.observations?.mainTrainingAttempts),'주자 형식 오류');ids.add(r.runnerPlanId);
  const [character,style,skills,deck,coverage,factors,lineage,jobs,attempts,evaluation,main,final]=r.stages;
  const observations=r.observations; if(observations.factorAttempts.length||observations.mainTrainingAttempts.length){observations.factorAttempts.forEach(D.validateFactorAttempt);observations.mainTrainingAttempts.forEach(D.validateMainAttempt);ok(new Set([...observations.factorAttempts,...observations.mainTrainingAttempts].map(x=>x.attemptId)).size===observations.factorAttempts.length+observations.mainTrainingAttempts.length,'실제 기록 ID 중복')}
  if(character.data){ok(/^character:[1-9]\d*$/.test(character.data.cardId??'')&&str(character.data.label)&&['released','unknown','unreleased'].includes(character.data.availability),'주자 카드 오류');if(character.status==='confirmed'){ok(character.data.availability==='released'&&!confirmedCards.has(character.data.cardId),'미실장/미확인 또는 중복 주자');confirmedCards.add(character.data.cardId)}}
  if(style.data)ok(STYLES.includes(style.data.strategy),'각질 오류');
  if(skills.data){ok(Array.isArray(skills.data.goals)&&skills.data.goals.length<=250,'스킬 목록 오류');skills.data.goals.forEach(validateGoal);ok(new Set(skills.data.goals.map(g=>g.skillId)).size===skills.data.goals.length,'중복 스킬');if(skills.status==='confirmed')ok(skills.data.goals.length&&skills.data.goals.every(reviewGoal)&&skills.data.goals.some(g=>g.tier==='required'),'필수 스킬 및 한섭 상태 확인 필요')}
  if(style.status==='confirmed')ok(character.status==='confirmed','주자 먼저 확정');
  if(skills.status==='confirmed')ok(style.status==='confirmed'&&p.dataSnapshot!==null&&p.event.data.courseId!==null,'각질·코스·정규화 데이터 필요');
  if(deck.data){const a=deck.data.deck;ok(Array.isArray(a)&&a.length<=6&&new Set(a.map(x=>x.supportId)).size===a.length&&new Set(a.map(x=>x.characterId)).size===a.length&&a.filter(x=>x.ownership==='borrowed').length<=1,'덱 스냅샷 오류');for(const x of a)ok(/^support:[1-9]\d*$/.test(x.supportId)&&str(x.label)&&str(x.characterId)&&['owned','borrowed'].includes(x.ownership)&&Number.isInteger(x.level)&&x.level>=1&&x.level<=50&&Number.isInteger(x.limitBreak)&&x.limitBreak>=0&&x.limitBreak<=4,'서포트 프로필 오류')}
  if(deck.status==='confirmed')ok(skills.status==='confirmed'&&deck.data.deck.length===6&&str(deck.data.scenarioId),'스킬·덱·시나리오 확정 필요');
  if(coverage.data)ok(Array.isArray(coverage.data.rows)&&coverage.data.rows.every(x=>/^skill:[1-9]\d*$/.test(x.skillId)&&str(x.label)&&['indexed-start','conditional','inheritance-required','no-indexed-path','unverified','blocked'].includes(x.status)&&Array.isArray(x.paths)&&Array.isArray(x.inheritedOwners)&&Array.isArray(x.alternatives)),'습득 경로 오류');
  if(coverage.status==='confirmed')ok(deck.status==='confirmed'&&coverage.data.deckRevision===deck.revision&&coverage.data.skillRevision===skills.revision,'습득 분석 선행 확정 필요');
  if(factors.data)ok(Array.isArray(factors.data.goals)&&factors.data.goals.every(x=>['factor','parent','skip','pending'].includes(x.decision)&&['required','recommended','optional'].includes(x.priority)),'인자 목표 오류');
  if(factors.status==='confirmed')ok(coverage.status==='confirmed'&&factors.data.coverageRevision===coverage.revision&&!factors.data.goals.some(x=>x.priority==='required'&&x.decision==='pending'),'인자 검토 필요');
  if(lineage.data){const a=lineage.data.slots;ok(Array.isArray(a)&&a.length===6&&C.SLOTS.every(s=>a.filter(x=>x.slot===s).length===1)&&a.every(x=>['new','owned','borrowed'].includes(x.source)&&(x.cardId===null||/^character:[1-9]\d*$/.test(x.cardId))&&Array.isArray(x.assignments))&&Array.isArray(lineage.data.order)&&Array.isArray(lineage.data.tally)&&Array.isArray(lineage.data.unique),'계보 스냅샷 오류')}
  if(lineage.status==='confirmed')ok(factors.status==='confirmed'&&lineage.data.factorRevision===factors.revision&&lineage.data.slots.every(s=>s.cardId&&s.characterId)&&lineage.data.tally.every(x=>x.priority!=='required'||x.met)&&lineage.data.unique.every(x=>x.priority!=='required'||x.met),'계보 확정 조건 오류');
  if(jobs.data)ok(Array.isArray(jobs.data.jobs)&&Array.isArray(jobs.data.order)&&new Set(jobs.data.jobs.map(x=>x.slot)).size===jobs.data.jobs.length&&jobs.data.jobs.every(x=>C.SLOTS.includes(x.slot)&&Array.isArray(x.deck)&&x.deck.length<=6&&Array.isArray(x.coverage)),'인자작 작업 오류');
  if(jobs.status==='confirmed')ok(lineage.status==='confirmed'&&jobs.data.lineageRevision===lineage.revision&&lineage.data.order.every(x=>jobs.data.jobs.some(j=>j.slot===x.slot&&j.deck.length===6)),'인자작 덱 확정 조건 오류');
  if(attempts.status==='confirmed')ok(jobs.status==='confirmed'&&attempts.data.jobsRevision===jobs.revision,'인자작 기록 계획 불일치');
  if(evaluation.status==='confirmed')ok(attempts.status==='confirmed'&&evaluation.data.ready===true&&evaluation.data.attemptRevision===attempts.revision,'인자 평가 확정 오류');
  if(main.data?.targets)D.targets(main.data.targets);
  if(main.status==='confirmed')ok(evaluation.status==='confirmed'&&observations.mainTrainingAttempts.some(x=>x.attemptId===main.data.latestAttemptId),'본육성 기록 확정 오류');
  if(final.status==='confirmed')ok(main.status==='confirmed'&&final.data.ready===true&&observations.mainTrainingAttempts.some(x=>x.attemptId===final.data.attemptId),'최종 주자 확정 오류');
 }
 validateRaceHistory(p);return p;
}
function mutate(p,now,fn){const n=clone(validateProject(p));n.revision++;n.updatedAt=now;fn(n);if(teamBasis(n)!==teamBasis(p))for(const r of n.runners)invalidate(r,13);return validateProject(n)}
function invalidate(r,after){for(let i=after-1;i<r.stages.length;i++){const s=r.stages[i];if(s.status!=='empty')s.status='stale'}}
function runner(p,rid){const r=p.runners.find(x=>x.runnerPlanId===rid);ok(r,'주자 없음');return r}
function addRunner(p,{runnerId=uid(),now=clock()}={}){return mutate(p,now,n=>{ok(n.runners.length<3,'최대 3명');n.runners.push(newRunner(runnerId))})}
function removeRunner(p,rid,now=clock()){return mutate(p,now,n=>{const r=runner(n,rid);ok(n.runners.length>1,'최소 1명');ok(!r.observations.factorAttempts.length&&!r.observations.mainTrainingAttempts.length,'실제 육성 기록 보존');n.runners=n.runners.filter(x=>x.runnerPlanId!==rid)})}
function changeEvent(p,e,source,now=clock()){const data=eventSnapshot(e,source);if(key(data)===key(p.event.data))return p;return mutate(p,now,n=>{n.event=stage('confirmed',data,n.revision,now);for(const r of n.runners)invalidate(r,1)})}
function changeSnapshot(p,ds,now=clock()){const s=snapshot(ds);if(!s||key(s)===key(p.dataSnapshot))return p;return mutate(p,now,n=>{n.dataSnapshot=s;for(const r of n.runners)invalidate(r,1)})}
function currentData(p,ds){return !!p.dataSnapshot&&key(p.dataSnapshot)===key(snapshot(ds))}
function findRecord(ds,kind,id){return ds?.server==='KR'?ds.records?.find(r=>r.kind===kind&&r.id===id)??null:null}
function skillRecords(ds){if(ds?.server!=='KR')return [];const items=(ds.records??[]).filter(r=>r.kind==='skill'),seen=new Set(items.map(r=>r.id)),genes=new Map();for(const r of items){const g=r.payload?.candidate?.gene_version;if(!g||!Number.isSafeInteger(g.id)||g.id<1)continue;const id='skill:'+g.id;if(!genes.has(id))genes.set(id,[]);genes.get(id).push({r,g})}for(const [id,rs] of genes){if(seen.has(id)||rs.length!==1)continue;const {r,g}=rs[0];items.push({id,kind:'skill',name:g.name_ko??g.jpname??id,availability:r.availability==='unreleased'?'unreleased':'unknown',payload:{candidate:g,inheritedFrom:r.id,conditionConflict:r.payload?.conditionConflict===true}})}return items}
function setCharacter(p,rid,rec,ds,now=clock()){
 ok(rec?.kind==='character'&&/^character:[1-9]\d*$/.test(rec.id)&&str(rec.name),'육성마 선택 필요');const actual=findRecord(ds,'character',rec.id);ok(actual&&actual.name===rec.name,'한섭 데이터에서 주자 선택');
 const confirmed=currentData(p,ds)&&actual.availability==='released'&&ds.type==='dataset';
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[0]=stage(confirmed?'confirmed':'draft',{cardId:actual.id,label:actual.name,availability:actual.availability},n.revision,now);invalidate(r,2)})
}
function setStrategy(p,rid,strategy,now=clock()){ok(STYLES.includes(strategy),'각질 선택 필요');return mutate(p,now,n=>{const r=runner(n,rid);ok(r.stages[0].data,'주자 선택 필요');r.stages[1]=stage(r.stages[0].status==='confirmed'?'confirmed':'draft',{strategy},n.revision,now);invalidate(r,3)})}
// Conservative phase hint: only explicit, consistent phase==N in all condition groups; no inference from name or distance.
function skillPhaseHint(rec){const gs=rec?.payload?.candidate?.condition_groups;if(!Array.isArray(gs)||!gs.length)return 'unknown';const phases=[];for(const g of gs){const c=g?.condition;if(typeof c!=='string'||c.includes('@')||c.includes('|'))return 'unknown';const matches=[...c.matchAll(/(?:^|&)phase==([0-3])(?=&|$)/g)];if(matches.length!==1)return 'unknown';phases.push(matches[0][1])}return new Set(phases).size===1?['start','middle','late','finish'][Number(phases[0])]:'multiple'}
function makeGoal(rec,{tier='required',phase='unknown',reason,origin='user',evidence=null,prerequisites=[]}={}){
 const cost=rec.payload?.candidate?.cost??rec.payload?.cost;return validateGoal({skillId:rec.id,label:rec.name,tier,phase,reason,origin,evidence,availability:rec.availability,sp:Number.isSafeInteger(cost)&&cost>=0?cost:null,prerequisites:[...prerequisites],conditionConflict:rec.payload?.conditionConflict===true,inheritedFrom:rec.payload?.inheritedFrom??null})
}
function setGoals(p,rid,goals,ds,{confirm=false,acceptUnverified=false,now=clock()}={}){
 ok(Array.isArray(goals)&&goals.length<=250,'스킬 목표 최대 250개');const byId=new Map(skillRecords(ds).map(x=>[x.id,x]));
 const checked=goals.map(g=>{validateGoal(g);const rec=byId.get(g.skillId);ok(rec,'한섭 데이터의 스킬 필요: '+g.label);const next=makeGoal(rec,g);if(confirm&&acceptUnverified&&!hardGoalBlock(next)&&!(next.phase!=='unknown'&&(next.availability==='released'||next.evidence?.availabilityReviewed===true)))next.evidence={...(next.evidence??{}),planningAccepted:true};return next});
 if(confirm){ok(currentData(p,ds)&&ds.type==='dataset'&&p.event.data.courseId!==null,'대회 코스 및 일치하는 P03 한섭 데이터 필요');ok(checked.length,'목표 스킬을 먼저 추가해');const blocked=checked.filter(hardGoalBlock);ok(!blocked.length,'제외 필요: '+blocked.map(g=>g.label).join(' / '));ok(checked.some(g=>g.tier==='required'),'필수 목표를 1개 이상 지정해');const pending=checked.filter(g=>!reviewGoal(g));ok(!pending.length,'계획 검토 필요: '+pending.map(g=>g.label).join(' / '))}
 return mutate(p,now,n=>{const r=runner(n,rid);ok(r.stages[1].data,'각질 선택 필요');if(confirm)ok(r.stages[1].status==='confirmed','주자와 각질 먼저 확정');r.stages[2]=stage(confirm?'confirmed':'draft',{goals:checked},n.revision,now);invalidate(r,4)})
}
function setDeck(p,rid,deck,scenarioId,ds,t,e,{confirm=false,now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');const r=runner(p,rid);ok(r.stages[2].status==='confirmed','목표 스킬 확정 필요');const data=B.normalizeDeck(ds,t,e,r.stages[0].data.cardId,deck,scenarioId,confirm);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[3]=stage(confirm?'confirmed':'draft',data,n.revision,now);invalidate(r,5)})
}
function setCoverage(p,rid,ds,t,e,manual=[],now=clock()){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');const r=runner(p,rid);ok(r.stages[3].status==='confirmed'&&r.stages[2].status==='confirmed','본육성 덱 확정 필요');B.normalizeDeck(ds,t,e,r.stages[0].data.cardId,r.stages[3].data.deck,r.stages[3].data.scenarioId,true);
 const rows=B.acquisition(ds,t,e,r.stages[0].data.cardId,r.stages[3].data,r.stages[2].data.goals,skillRecords(ds),manual);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[4]=stage('confirmed',{rows,manualPaths:clone(manual),deckRevision:r.stages[3].revision,skillRevision:r.stages[2].revision},n.revision,now);invalidate(r,6)})
}
function setFactors(p,rid,ds,t,e,goals,{confirm=false,now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');B.checkData(ds,t,e);const r=runner(p,rid);ok(r.stages[4].status==='confirmed','부족 스킬 분석 필요');const data=B.validateFactors(r.stages[4].data.rows,e,goals,confirm);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[5]=stage(confirm?'confirmed':'draft',{goals:data,coverageRevision:r.stages[4].revision},n.revision,now);invalidate(r,7)})
}
function setLineage(p,rid,ds,t,e,slots,{confirm=false,now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');const r=runner(p,rid);ok(r.stages[5].status==='confirmed','필요 인자 먼저 확정');const data=C.normalizeLineage(ds,t,e,r.stages[0].data.cardId,r.stages[5].data.goals,slots,confirm);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[6]=stage(confirm?'confirmed':'draft',{...data,factorRevision:r.stages[5].revision},n.revision,now);invalidate(r,8)})
}
function setFactorJobs(p,rid,ds,t,e,jobs,{confirm=false,now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');const r=runner(p,rid);ok(r.stages[6].status==='confirmed','조부모·부모 계보 확정 필요');const data=C.normalizeJobs(ds,t,e,r.stages[6].data,jobs,skillRecords(ds),confirm);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[7]=stage(confirm?'confirmed':'draft',{...data,lineageRevision:r.stages[6].revision},n.revision,now);invalidate(r,9)})
}
function recordFactorAttempt(p,rid,ds,t,e,raw,{attemptId=uid(),now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');B.checkData(ds,t,e);const r=runner(p,rid);ok(r.stages[7].status==='confirmed','인자작 계획 확정 필요');
 const catalog=new Map(B.factorCatalog(e).map(x=>[x.id,x.kind]));ok(raw.factors.every(f=>catalog.get(f.factorId)===f.kind),'실제 인자 카탈로그 확인 필요');
 const a=D.factorAttempt(r.stages[6].data,r.stages[7].revision,r.stages[6].revision,r.observations.factorAttempts,raw,attemptId);
 return mutate(p,now,n=>{const r=runner(n,rid);r.observations.factorAttempts.push(a);const all=C.SLOTS.every(s=>r.observations.factorAttempts.some(x=>x.slot===s&&x.complete&&x.jobsRevision===r.stages[7].revision&&x.lineageRevision===r.stages[6].revision));r.stages[8]=stage(all?'confirmed':'draft',{jobsRevision:r.stages[7].revision,lineageRevision:r.stages[6].revision},n.revision,now);invalidate(r,10)})
}
function setFactorEvaluation(p,rid,accepted,{confirm=false,now=clock()}={}){
 const r=runner(p,rid);ok(r.stages[7].status==='confirmed','인자작 계획 필요');const data=D.assessFactors(r.stages[6].data,r.stages[5].data.goals,r.observations.factorAttempts,accepted,r.stages[6].revision,r.stages[7].revision);
 if(confirm)ok(r.stages[8].status==='confirmed'&&data.ready,'필수 인자/실제 계보 미충족 또는 기록 미완료');
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[9]=stage(confirm?'confirmed':'draft',{...data,attemptRevision:r.stages[8].revision},n.revision,now);invalidate(r,11)})
}
function setMainTargets(p,rid,raw,now=clock()){
 const r=runner(p,rid);ok(r.stages[9].status==='confirmed','채택 인자 먼저 확정');const targets=D.targets(raw);
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[10]=stage('draft',{targets,targetRevision:n.revision,latestAttemptId:null},n.revision,now);invalidate(r,12)})
}
function recordMainAttempt(p,rid,ds,raw,{attemptId=uid(),now=clock()}={}){
 ok(currentData(p,ds),'P03 데이터 재검토 필요');const r=runner(p,rid),available=new Set(skillRecords(ds).map(x=>x.id));ok(raw.skillIds.every(id=>available.has(id)),'실제 스킬 ID 확인 필요');
 const a=D.mainAttempt(r,raw,attemptId);return mutate(p,now,n=>{const r=runner(n,rid);r.observations.mainTrainingAttempts.push(a);r.stages[10]=stage('confirmed',{...r.stages[10].data,latestAttemptId:a.attemptId},n.revision,now);invalidate(r,12)})
}
function setMainEvaluation(p,rid,attemptId,{confirm=false,now=clock()}={}){
 const r=runner(p,rid);ok(r.stages[10].status==='confirmed','본육성 기록 필요');const a=r.observations.mainTrainingAttempts.find(x=>x.attemptId===attemptId);const data=D.assessMain(r,a);if(confirm)ok(data.ready,'목표 미충족 또는 미확인 기록');
 return mutate(p,now,n=>{const r=runner(n,rid);r.stages[11]=stage(confirm?'confirmed':'draft',data,n.revision,now);invalidate(r,13)})
}
function saveSimulation(p,report,label,{config=null,simulationId=uid(),now=clock()}={}){
 ok(p.runners.length===3&&p.runners.every(r=>r.stages[11].status==='confirmed'),'채택 주자 3명 필요');
 ok(report?.type==='umakingTeamResearch'&&report.patchId===null&&report.simulationReady===false&&report.course?.source==='reviewed'&&report.course.id===p.event.data.courseId&&report.eventMode===p.event.data.mode&&report.datasetId===p.dataSnapshot?.datasetId,'대회/데이터/연구 보고서 불일치');
 validateStoredReport(report);
 const own=report.runners.filter(x=>x.own===true);ok(own.length===3&&new Set(own.map(x=>x.id)).size===3,'내 팀 3명 필요');
 for(const r of p.runners){const a=r.observations.mainTrainingAttempts.find(x=>x.attemptId===r.stages[11].data.attemptId),u=own.find(x=>x.id===r.runnerPlanId);ok(a&&u&&u.buildId===a.attemptId&&u.strategy===a.strategy&&['speed','stamina','power','guts','wisdom'].every(k=>u.displayed[k]===a.stats[k])&&['surface','distance','strategy'].every(k=>u.aptitudes[k]===a.aptitudes[k])&&key([...u.skillIds].sort())===key([...a.skillIds].sort()),'채택 완성마 불일치')}
 ok(str(label)&&config?.courseId===report.course.id&&config.engineRevision===report.engineRevision,'편성 이름과 일치하는 검토 설정 필요');
 const compact=clone(report);delete compact.sample;
 return mutate(p,now,n=>{n.simulations??=[];ok(!n.simulations.some(x=>x.id===simulationId)&&n.simulations.length<100,'시뮬레이션 ID 중복 또는 100건 한도');n.simulations.push({id:simulationId,savedAt:now,label:label.trim(),basis:teamBasis(p),report:compact,reviewedConfig:clone(config),comparisons:[]});for(const r of n.runners)r.stages[12]=stage('confirmed',{simulationId,researchOnly:true},n.revision,now)})
}
function saveRoomComparison(p,simulationId,result,now=clock()){
 ok(result?.type==='researchRoomComparison'&&result.certified===false,'탐색 대조만 저장 가능');
 return mutate(p,now,n=>{const x=n.simulations?.find(x=>x.id===simulationId);ok(x,'시뮬레이션 기록 없음');x.comparisons??=[];x.comparisons.push({savedAt:now,result:clone(result)})})
}
function simulationHistory(p){return (p.simulations??[]).map(x=>({...x,current:x.basis===teamBasis(p)}))}
function validateCollection(x){ok(x?.type==='umakingTrainingProjects'&&x.schemaVersion===VERSION&&Number.isSafeInteger(x.revision)&&x.revision>=0&&Array.isArray(x.projects)&&x.projects.length<=100,'프로젝트 보관함 형식 오류');x.projects.forEach(validateProject);ok(new Set(x.projects.map(p=>p.projectId)).size===x.projects.length,'프로젝트 ID 중복');return x}
function emptyCollection(){return {type:'umakingTrainingProjects',schemaVersion:VERSION,revision:0,projects:[]}}
function upsert(c,p){validateCollection(c);validateProject(p);const n=clone(c),i=n.projects.findIndex(x=>x.projectId===p.projectId);if(i<0)n.projects.push(p);else{ok(p.revision>n.projects[i].revision,'이전 프로젝트 버전 덮어쓰기 차단');n.projects[i]=p}n.revision++;return validateCollection(n)}
function importProjects(c,other){validateCollection(c);validateCollection(other);const n=clone(c);for(const p of other.projects){if(n.projects.some(x=>x.projectId===p.projectId)){if(key(n.projects.find(x=>x.projectId===p.projectId))!==key(p))throw Error('동일 프로젝트 ID 충돌: 기존 프로젝트 유지');continue}n.projects.push(clone(p))}n.revision++;return validateCollection(n)}
export {VERSION,STEPS,STYLES,TIERS,PHASES,validateProject,newProject,addRunner,removeRunner,changeEvent,changeSnapshot,currentData,setCharacter,setStrategy,makeGoal,setGoals,skillRecords,validateCollection,emptyCollection,upsert,importProjects,runner,skillPhaseHint,setDeck,setCoverage,setFactors,setLineage,setFactorJobs,recordFactorAttempt,setFactorEvaluation,setMainTargets,recordMainAttempt,setMainEvaluation,saveSimulation,saveRoomComparison,simulationHistory};

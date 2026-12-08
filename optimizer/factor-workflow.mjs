// B03: planned pedigree, explicit existing observations, and per-slot factor farming decks.
import {checkData,normalizeDeck,supportCandidates,acquisition} from './training-paths.mjs';
import {sharedPoints} from './inheritance.mjs';
import {optimizeSupports} from './training-plans.mjs';
const SLOTS=['GP_L1','GP_L2','GP_R1','GP_R2','P_L','P_R'];
const BRANCHES=[['P_L','GP_L1','GP_L2'],['P_R','GP_R1','GP_R2']];
const need=(x,m)=>{if(!x)throw Error(m)},raw=x=>String(x??'').replace(/^(character|support|skill):/,''),txt=x=>typeof x==='string'&&x.trim().length>0;
const goalKey=g=>g.skillId??'factor:'+g.factorId;
const factorGoals=goals=>goals.filter(g=>g.decision==='factor');
function emptySlots(){return SLOTS.map(slot=>({slot,cardId:null,source:'new',reference:'',assignments:[]}))}
function availableCards(ds,t){return ds.records.filter(r=>r.kind==='character'&&r.availability==='released'&&t.characters[raw(r.id)]?.availability==='source_released'&&t.characters[raw(r.id)].releaseDate<=t.asOf)}
function candidateCards(ds,t,e,target,slot,slots,goals){
 checkData(ds,t,e);const index=e.KR,tc=t.characters[raw(target)]?.characterId;
 const branch=BRANCHES.find(b=>b.includes(slot)),parent=slots.find(s=>s.slot===branch[0]),parentChar=t.characters[raw(parent?.cardId)]?.characterId;
 const excluded=new Set((slot.startsWith('P_')?[tc,...slots.filter(s=>s.slot.startsWith('P_')&&s.slot!==slot).map(s=>t.characters[raw(s.cardId)]?.characterId)]:[parentChar,...slots.filter(s=>branch.includes(s.slot)&&s.slot!==slot).map(s=>t.characters[raw(s.cardId)]?.characterId)]).filter(Boolean));
 const requiredParents=goals.filter(g=>g.decision==='parent'&&g.priority==='required').map(g=>g.parentCardId);
 return availableCards(ds,t).filter(r=>!excluded.has(t.characters[raw(r.id)].characterId)).map(r=>{const c=t.characters[raw(r.id)].characterId;let affinity=null;try{affinity=slot.startsWith('P_')?sharedPoints(index,[tc,c]):parentChar?sharedPoints(index,[tc,parentChar,c]):null}catch{};return {id:r.id,name:r.name,availability:r.availability,affinity,requiredParent:slot.startsWith('P_')&&requiredParents.includes(r.id)}}).sort((a,b)=>Number(b.requiredParent)-Number(a.requiredParent)||(b.affinity??-1)-(a.affinity??-1)||a.name.localeCompare(b.name));
}
function normalizeLineage(ds,t,e,target,goals,slots,confirm=false){
 checkData(ds,t,e);need(Array.isArray(slots)&&slots.length===6&&new Set(slots.map(x=>x.slot)).size===6&&SLOTS.every(s=>slots.some(x=>x.slot===s)),'계보 6슬롯 필요');
 const available=new Map(availableCards(ds,t).map(r=>[r.id,r])),factors=new Map(factorGoals(goals).map(g=>[goalKey(g),g]));
 const out=SLOTS.map(slot=>{const x=slots.find(s=>s.slot===slot),rec=available.get(x.cardId);need(!x.cardId&&!confirm||rec,'한섭 실장 주자 선택: '+slot);need(['new','owned','borrowed'].includes(x.source),'인자 출처 오류');
  if(confirm&&x.source!=='new')need(txt(x.reference),'기존 인자 기록 근거 필요: '+slot);
  need(Array.isArray(x.assignments)&&new Set(x.assignments.map(a=>a.key)).size===x.assignments.length,'인자 중복 배정');
  const assignments=x.assignments.map(a=>{const g=factors.get(a.key);need(g&&Number.isInteger(a.stars)&&a.stars>=1&&a.stars<=3,'인자 배정 오류');return {key:a.key,factorId:g.factorId,skillId:g.skillId??null,label:g.label,kind:g.kind,stars:a.stars,priority:g.priority}});
  for(const k of ['blue','red','green'])need(new Set(assignments.filter(a=>a.kind===k).map(a=>a.factorId)).size<=1,'슬롯당 '+k+' 인자 1종');
  if(confirm&&x.source==='new'&&assignments.length===0)need(txt(x.reference),'신규 인자작 목표 또는 작업 목적 필요: '+slot);
  return {slot,cardId:x.cardId??null,label:rec?.name??null,characterId:rec?String(t.characters[raw(rec.id)].characterId):null,source:x.source,reference:String(x.reference??''),assignments}
 });
 const by=Object.fromEntries(out.map(s=>[s.slot,s])),tc=String(t.characters[raw(target)]?.characterId??'');
 const parents=[by.P_L,by.P_R];need(parents.every(x=>!x.characterId||x.characterId!==tc),'본육성 대상과 동일 부모 금지');need(!parents[0].characterId||!parents[1].characterId||parents[0].characterId!==parents[1].characterId,'부모 동일 캐릭터 금지');need(parents.filter(x=>x.source==='borrowed').length<=1,'대여 부모 최대 1명');
 for(const b of BRANCHES){const [p,...gp]=b.map(s=>by[s]);const chars=[p,...gp].map(s=>s.characterId).filter(Boolean);need(new Set(chars).size===chars.length,'부모 육성 계보 내 동일 캐릭터 금지');if(p.source==='new')need(gp.filter(s=>s.source==='borrowed').length<=1,'부모 육성 시 대여 조부모 최대 1명');else if(confirm)need(gp.every(s=>s.source!=='new'),'보유/대여 부모의 실제 조부모만 입력 가능')}
 const tally=factorGoals(goals).map(g=>{const key=goalKey(g),hits=out.filter(s=>s.assignments.some(a=>a.key===key&&a.stars>=g.stars));return {key,label:g.label,priority:g.priority,required:g.count,planned:hits.length,existing:hits.filter(s=>s.source!=='new').length,met:hits.length>=g.count}});
 const unique=goals.filter(g=>g.decision==='parent').map(g=>({skillId:g.skillId,label:g.label,priority:g.priority,cardId:g.parentCardId,met:parents.some(s=>s.cardId===g.parentCardId)}));
 if(confirm){need(tally.every(x=>x.priority!=='required'||x.met),'필수 인자 수량/별수 부족');need(unique.every(x=>x.priority!=='required'||x.met),'필수 계승 고유기 부모 누락')}
 const affinities=out.map(s=>{let value=null;try{if(s.characterId){const b=BRANCHES.find(b=>b.includes(s.slot));value=s.slot.startsWith('P_')?sharedPoints(e.KR,[tc,s.characterId]):by[b[0]].characterId?sharedPoints(e.KR,[tc,by[b[0]].characterId,s.characterId]):null}}catch{}return {slot:s.slot,value}});
 const order=out.filter(s=>s.source==='new'&&s.cardId).map(s=>({slot:s.slot,cardId:s.cardId,dependsOn:s.slot.startsWith('P_')?BRANCHES.find(b=>b[0]===s.slot).slice(1):[],externalParentsRequired:s.slot.startsWith('GP_')}));
 return {slots:out,tally,unique,affinities,order,researchOnly:true,warnings:['상성은 기존 공유 그룹 후보 점수, G1 이력 및 최종 계승 확률 아님.','신규 조부모의 실제 양친은 범위 밖, 인자작 전 확인 필요.','기존 인자 별수/계보는 사용자가 입력한 실제 근거이며 자동 검증 아님.']}
}
function jobGoals(slot){return [...new Map(slot.assignments.filter(x=>x.kind==='white'&&x.skillId).map(x=>[x.skillId,{skillId:x.skillId,label:x.label,tier:x.priority,prerequisites:[]}])).values()]}
function jobCandidates(ds,t,e,slot){return supportCandidates(ds,t,e,slot.cardId,jobGoals(slot))}
function recommendJobDeck(ds,t,e,slot,scenarioId,pool,records){
 checkData(ds,t,e);need(Array.isArray(pool)&&pool.length>=6&&pool.length<=16,'검토된 보유·대여 후보 6~16장 필요');
 const cards=new Map(jobCandidates(ds,t,e,slot).map(x=>[x.supportId,x]));
 need(new Set(pool.map(x=>x.supportId)).size===pool.length,'중복 후보 카드');
 const goals=jobGoals(slot),own=new Set(Object.values(t.characters[raw(slot.cardId)].skills??{}).flat().map(String));
 const required=goals.filter(g=>g.tier==='required'&&!own.has(raw(g.skillId))).map(g=>raw(g.skillId));
 const profiles=pool.map(x=>{normalizeDeck(ds,t,e,slot.cardId,[x],scenarioId,false);const c=cards.get(x.supportId);need(c,'인자작 카드 후보 오류');return {profileId:x.supportId,cardId:raw(x.supportId),scenarioId,borrowed:x.ownership==='borrowed',level:x.level,limitBreak:x.limitBreak,metrics:{links:c.hits.length},evidence:'KR index: potential skill sources only'}});
 const res=optimizeSupports({training:t,targetCardId:raw(slot.cardId),scenarioId,profiles,goals:['links'],weights:{links:1},requiredSkills:required,limit:5,maxDecks:10000});
 return {...res,decks:res.results.map(x=>({deck:x.profiles.map(id=>pool.find(y=>y.supportId===id)),potentialLinks:x.skillCoverage,score:x.score})),requiredSkills:required,limitations:[...res.limitations,'인자작 덱 추천은 목표 스킬 경로 수 기준. 훈련 성능·백인자 발생확률 미모델링.']}
}
function normalizeJobs(ds,t,e,lineage,jobs,records,confirm=false){
 checkData(ds,t,e);need(Array.isArray(jobs)&&new Set(jobs.map(j=>j.slot)).size===jobs.length,'인자작 작업 중복');const planned=lineage.order,by=new Map(lineage.slots.map(s=>[s.slot,s]));
 const result=jobs.map(j=>{need(planned.some(x=>x.slot===j.slot),'신규 인자작 슬롯만 작업 가능');const slot=by.get(j.slot),main=normalizeDeck(ds,t,e,slot.cardId,j.deck,j.scenarioId,confirm),goals=jobGoals(slot),coverage=acquisition(ds,t,e,slot.cardId,main,goals,records);
  const statGoal=String(j.statGoal??''),raceGoal=String(j.raceGoal??''),note=String(j.note??'');
  if(confirm){need(!slot.assignments.some(a=>a.kind==='blue')||txt(statGoal),'청인자 목표 스탯 기록 필요');need(!slot.assignments.some(a=>['race','scenario'].includes(a.kind))||txt(raceGoal),'레이스·시나리오 인자 목표 기록 필요');need(coverage.every(x=>x.tier!=='required'||['indexed-start','conditional'].includes(x.status)),'필수 백인자 스킬 습득 경로 부족: '+slot.label)}
  return {slot:j.slot,cardId:slot.cardId,...main,coverage,statGoal,raceGoal,note}
 });
 if(confirm)need(planned.every(x=>result.some(j=>j.slot===x.slot)),'모든 신규 인자작 덱 확정 필요');
 return {jobs:result,order:planned.map(x=>x.slot),researchOnly:true}
}
export {SLOTS,BRANCHES,goalKey,emptySlots,candidateCards,normalizeLineage,jobGoals,jobCandidates,recommendJobDeck,normalizeJobs};

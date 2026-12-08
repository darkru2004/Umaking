// B06-4: evidence-labeled factor candidates and hypothetical pedigrees.
import {checkData,factorCatalog,supportCandidates} from './training-paths.mjs';
import {emptySlots,goalKey,normalizeLineage} from './factor-workflow.mjs';
import {sharedPoints} from './inheritance.mjs';
import {skillRecords} from '../records/training-project.mjs';
const need=(x,m)=>{if(!x)throw Error(m)},raw=x=>String(x??'').replace(/^(character|skill):/,'');
const norm=x=>String(x??'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const names=x=>[x?.name_ko,x?.name_jp,x?.jpname,x?.name_en,x?.name].filter(v=>typeof v==='string'&&v.length>0).map(norm);
function factorMatches(ds,e,skillId){
 const rec=skillRecords(ds).find(x=>x.id===skillId);
 if(!rec||rec.availability==='unreleased'||rec.payload?.conditionConflict||rec.payload?.inheritedFrom)return [];
 const s=rec.payload?.candidate??{},id=raw(skillId),n=new Set([...names(s),norm(rec.name)].filter(x=>x&&x!==norm(id)));
 return factorCatalog(e).filter(x=>x.kind==='white').flatMap(f=>{
  const v=e.shared.factors[f.id].raw??{},explicit=[v.skill_id,v.skillId].filter(x=>x!=null).map(String);
  if(explicit.length&&!explicit.every(x=>x===id))return [];
  const exact=explicit.length>0,match=names(v).some(x=>n.has(x));
  return exact||match?[{factorId:f.id,label:f.label,match:exact?'explicit-field':'exact-name',evidence:exact?'원천 명시 skill_id/skillId 일치 · 실제 획득 확인 필요':'원천 이름 완전 일치 · 실제 스킬 대응 확인 필요'}]:[];
 }).sort((a,b)=>Number(b.match==='explicit-field')-Number(a.match==='explicit-field')||a.factorId.localeCompare(b.factorId));
}
function suggestFactors(ds,t,e,rows,target,goals){
 checkData(ds,t,e);const index=e.KR,tc=t.characters[raw(target)]?.characterId;
 const proposals=[];
 for(const row of rows){
  const old=goals.find(g=>g.skillId===row.skillId);if(!old||old.decision!=='pending'||row.status==='indexed-start'||row.status==='blocked')continue;
  if(row.status==='inheritance-required'){
   const parents=row.inheritedOwners.map(x=>{let score=null;try{score=sharedPoints(index,[tc,t.characters[raw(x.cardId)].characterId])}catch{}return {...x,score}}).sort((a,b)=>(b.score??-1)-(a.score??-1)||a.cardId.localeCompare(b.cardId));
   if(parents.length)proposals.push({skillId:row.skillId,kind:'green',decision:'parent',parentCardId:parents[0].cardId,evidence:'계승 고유기 원천 ID·부모 경로 후보 / 공유 상성 '+(parents[0].score??'미확인'),parents});continue
  }
  if(row.isInherited||row.isEvolution)continue;
  const matches=factorMatches(ds,e,row.skillId);
  if(matches.length===1)proposals.push({skillId:row.skillId,kind:'white',decision:'factor',factorId:matches[0].factorId,stars:3,count:1,evidence:matches[0].evidence,matches});
  else if(matches.length)proposals.push({skillId:row.skillId,decision:'pending',matches,evidence:'복수 후보: 직접 선택'});
 }
 return proposals;
}
function redFactorCandidates(ds,e,courseId,strategy){
 const g=ds.records.find(r=>r.kind==='course'&&r.id===courseId&&!r.payload?.issues?.length)?.payload?.geometry;
 if(!g)return [];
 const distance={1:['단거리','短距離','sprint'],2:['마일','マイル','mile'],3:['중거리','中距離','middle','medium'],4:['장거리','長距離','long']}[g.distance]??[];
 const surface={1:['잔디','芝','turf'],2:['더트','ダート','dirt']}[g.terrain]??[];
 const style={front:['도주','逃げ','front','runner'],pace:['선행','先行','pace','leader'],late:['선입','差し','late','betweener'],end:['추입','追込','追い込み','end','chaser']}[strategy]??[];
 return [['거리',distance],['마장',surface],['각질',style]].map(([role,aliases])=>({role,matches:factorCatalog(e).filter(f=>f.kind==='red'&&names(e.shared.factors[f.id].raw).some(n=>aliases.map(norm).includes(n)))}));
}
function recommendLineages(ds,t,e,target,goals,pool,{limit=5,branchLimit=8}={}){
 checkData(ds,t,e);need(Array.isArray(pool)&&pool.length>=4&&pool.length<=30&&new Set(pool).size===pool.length,'실제 보유 육성마 후보 4~30장 필요');
 const index=e.KR,tc=t.characters[raw(target)]?.characterId;need(tc!=null&&index?.membership&&index?.relationWeights,'한섭 상성 데이터 필요');
 const available=new Map(ds.records.filter(r=>r.kind==='character'&&r.availability==='released').map(x=>[x.id,x]));
 const cards=pool.map(id=>{const c=t.characters[raw(id)];need(available.has(id)&&c?.availability==='source_released'&&c.releaseDate<=t.asOf,'미실장/미확인 육성마 '+id);return {id,char:String(c.characterId)}});
 const cache=new Map(),affinity=(...ids)=>{const key=ids.map(String).sort().join('|');if(!cache.has(key)){try{cache.set(key,sharedPoints(index,ids.map(String)))}catch{cache.set(key,null)}}return cache.get(key)};
 const required=new Set(goals.filter(g=>g.decision==='parent'&&g.priority==='required').map(g=>g.parentCardId)),preferred=new Set(goals.filter(g=>g.decision==='parent'&&g.priority!=='required').map(g=>g.parentCardId));
 need(required.size<=2&&[...required].every(id=>pool.includes(id)),'필수 계승 부모를 후보에 포함 (최대 2명)');
 const parents=cards.filter(x=>x.char!==String(tc)&&affinity(tc,x.char)!=null),branchCache=new Map();
 const factorGoals=goals.filter(g=>g.decision==='factor').sort((a,b)=>({required:0,recommended:1,optional:2})[a.priority]-({required:0,recommended:1,optional:2})[b.priority]);
 const route=new Map();for(const c of cards){const own=new Set(Object.values(t.characters[raw(c.id)].skills??{}).flat().map(String));const eligible=supportCandidates(ds,t,e,c.id,factorGoals.filter(x=>x.skillId).map(x=>({skillId:x.skillId,tier:x.priority})));route.set(c.id,new Set([...own,...eligible.flatMap(x=>x.hits.map(raw))]))}
 function branches(p){if(branchCache.has(p.id))return branchCache.get(p.id);const out=[];for(let i=0;i<cards.length;i++)for(let j=i+1;j<cards.length;j++){const a=cards[i],b=cards[j];if(new Set([p.char,a.char,b.char]).size!==3)continue;const v=[affinity(tc,p.char,a.char),affinity(tc,p.char,b.char),affinity(p.char,a.char),affinity(p.char,b.char),affinity(a.char,b.char)];if(v.some(x=>x===null))continue;out.push({cards:[a,b],score:v[0]+v[1],breeding:v.slice(2).reduce((s,x)=>s+x,0)})}out.sort((a,b)=>b.score-a.score||b.breeding-a.breeding||a.cards.map(c=>c.id).join().localeCompare(b.cards.map(c=>c.id).join()));const best=out.slice(0,branchLimit);branchCache.set(p.id,best);return best}
 function assign(slots){const missing=[];for(const g of factorGoals){const options=slots.filter(s=>g.kind!=='green').filter(s=>!['blue','red','green'].includes(g.kind)||!s.assignments.some(a=>a.kind===g.kind)).filter(s=>g.kind!=='white'||!g.skillId||route.get(s.cardId)?.has(raw(g.skillId))).sort((a,b)=>a.assignments.length-b.assignments.length||a.slot.localeCompare(b.slot));const chosen=options.slice(0,g.count);for(const s of chosen)s.assignments.push({key:goalKey(g),stars:g.stars,kind:g.kind});if(chosen.length<g.count)missing.push({label:g.label,priority:g.priority,count:g.count-chosen.length})}return missing}
 const results=[];let evaluated=0;
 for(let i=0;i<parents.length;i++)for(let j=i+1;j<parents.length;j++){const a=parents[i],b=parents[j];if(a.char===b.char||[...required].some(id=>id!==a.id&&id!==b.id))continue;const pair=affinity(a.char,b.char);if(pair===null)continue;
  for(const l of branches(a))for(const r of branches(b)){const ids=[...l.cards,...r.cards,a,b],slots=emptySlots().map((s,k)=>({...s,cardId:ids[k].id,reference:'신규 인자작 계획 · 실제 보유·양친·레이스 확인 필요'})),missing=assign(slots);evaluated++;const requiredMissing=missing.filter(x=>x.priority==='required').reduce((s,x)=>s+x.count,0),allMissing=missing.reduce((s,x)=>s+x.count,0),score=affinity(tc,a.char)+affinity(tc,b.char)+pair+l.score+r.score,preferredCount=Number(preferred.has(a.id))+Number(preferred.has(b.id));results.push({slots,missing,requiredMissing,allMissing,score,preferredCount,breeding:l.breeding+r.breeding});results.sort((a,b)=>a.requiredMissing-b.requiredMissing||b.preferredCount-a.preferredCount||a.allMissing-b.allMissing||b.score-a.score||b.breeding-a.breeding);if(results.length>limit)results.pop()}
 }
 return {results:results.map(x=>({...x,slots:normalizeLineage(ds,t,e,target,goals,x.slots,false).slots})),evaluated,limitations:['신규 인자작 계획만 생성. 실제 보유 인자/대여 인자/계보는 사용자가 별도로 입력.','부모 후보 쌍 전수, 각 부모 조부모 상위 '+branchLimit+'조합만 비교; 전역 최적 보장 없음.','백인자 습득 경로는 실장 서포트 전체 기준, 실제 보유 덱은 9단계 검토.','공유 상성만 비교. G1 기록/실제 인자 발생 확률 미반영.']};
}
export {factorMatches,suggestFactors,redFactorCandidates,recommendLineages};

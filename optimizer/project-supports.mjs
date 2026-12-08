// B06-3: exact checkpoint raw-effect reading and bounded deck planning. Not a turn simulation.
import {checkData,scenarioCatalog,normalizeDeck,acquisition,supportCandidates} from './training-paths.mjs';
import {optimizeSupports} from './training-plans.mjs';
import {skillRecords} from '../records/training-project.mjs';
const need=(v,m)=>{if(!v)throw Error(m)},raw=x=>String(x).replace(/^(support|character|skill):/,'');
const LEVELS=[1,5,10,15,20,25,30,35,40,45,50],STATS=['speed','stamina','power','guts','wisdom'];
const names={1:'friendship',2:'mood',3:'speedBonus',4:'staminaBonus',5:'powerBonus',6:'gutsBonus',7:'wisdomBonus',8:'training',9:'initialSpeed',10:'initialStamina',11:'initialPower',12:'initialGuts',13:'initialWisdom',14:'bond',15:'race',17:'hintLevel',18:'hintRate',19:'specialty',25:'eventRecovery',26:'eventEffect',27:'failureProtection',28:'energyReduction',30:'skillPoint',31:'wisdomRecovery',32:'initialSP'};
const SOURCE='https://umamusu.wiki/Module:Game/Supports/Data/Effects';const LEVEL_SOURCE='https://beta.daftuyda.moe/guides/deck-tools';
function maxLevel(rarity,limitBreak){const base=({1:20,2:25,3:30,R:20,SR:25,SSR:30})[String(rarity).toUpperCase()];need(base&&Number.isInteger(limitBreak)&&limitBreak>=0&&limitBreak<=4,'레어도·돌파 확인 필요');return base+5*limitBreak}
function typeStat(t){return ({speed:'speed',stamina:'stamina',power:'power',guts:'guts',wisdom:'wisdom',wit:'wisdom',wiz:'wisdom',intelligence:'wisdom',int:'wisdom'})[String(t).toLowerCase()]??null}
function readEffects(card,extra,cardId,level,limitBreak){
 need(LEVELS.includes(level)&&level<=maxLevel(card.rarity,limitBreak),'효과값 확인 가능한 레벨(1,5,10…50) 및 돌파 범위 필요');
 const rows=extra.shared.supportEffectsByCard?.[raw(cardId)],defs=extra.shared.supportEffectDefinitions;
 need(Array.isArray(rows)&&rows.length>0&&defs,'서포트 효과 인덱스 필요');
 const metrics=Object.fromEntries(Object.values(names).map(k=>[k,0])),unknown=[],seen=new Set(),idx=LEVELS.indexOf(level);
 for(const r of rows){
  const id=String(r.effectId),key=names[id];if(!key){unknown.push('미반영 코드 '+id);continue}
  need(!seen.has(id)&&String(r.definitionId)===id&&Object.hasOwn(defs,id),'효과 정의 중복/누락 '+id);seen.add(id);
  need(Array.isArray(r.rawValues)&&r.rawValues.length===LEVELS.length,'레벨 열 구조 미검증: '+id);
  const value=r.rawValues[idx];need(Number.isFinite(value)&&value>=0,'레벨 효과값 미확인: '+id+' / Lv'+level);metrics[key]=value;
 }
 if(card.unique!=null)unknown.push('고유 보너스 조건·수치 미반영');
 return {metrics,unknown,level,limitBreak};
}
function profileMetrics(card,decoded,statWeights){
 const m=decoded.metrics,stat=typeStat(card.type),w=stat?statWeights[stat]:0;
 const typed=stat?{speed:m.speedBonus,stamina:m.staminaBonus,power:m.powerBonus,guts:m.gutsBonus,wisdom:m.wisdomBonus}[stat]:0;
 // Explicit adjustable planning units, not an expected-stat or training formula.
 const base=m.training+m.mood*.2+m.bond*.15+m.energyReduction*.25+m.failureProtection*.15;
 const specialty=stat?w*(m.friendship*.5+m.specialty*.15+typed*8):0;
 const statBonus=STATS.reduce((s,k,i)=>s+statWeights[k]*(m[k+'Bonus']??0)*2+s*0,0);
 const initial=STATS.reduce((s,k)=>s+statWeights[k]*(m['initial'+k[0].toUpperCase()+k.slice(1)]??0)*.08,0);
 return {training:base+specialty+statBonus+initial,sp:m.skillPoint*5+m.initialSP*.08,hints:m.hintLevel*2+m.hintRate*.05,race:m.race,energy:m.wisdomRecovery+m.eventRecovery*.1};
}
function recommendSupportDecks({dataset,training,extra,target,scenarioId,goals,inventory,statWeights,weights={training:1,sp:1,hints:1,race:.1,energy:.2},typeLimits={},coveragePriority=true,limit=5,maxDecks=100000}){
 checkData(dataset,training,extra);need(scenarioCatalog(extra,training).some(x=>x.id===scenarioId&&x.available),'실장 시나리오 선택 필요');
 need(Array.isArray(inventory)&&inventory.length<=18&&inventory.length>=6,'검토 후보 6~18장 선택 필요');
 need(STATS.every(k=>Number.isFinite(statWeights?.[k])&&statWeights[k]>=0&&statWeights[k]<=5)&&STATS.some(k=>statWeights[k]>0),'목표 스탯 우선도 0~5 필요');
 const candidates=new Map(supportCandidates(dataset,training,extra,target,goals).map(x=>[x.supportId,x]));
 const ids=new Set(),profiles=[],rejected=[],details={};
 for(const p of inventory){try{
  const c=candidates.get(p.supportId);need(c&&!ids.has(p.supportId+'|'+p.ownership)&&['owned','borrowed'].includes(p.ownership),'후보 중복/미실장/동일 캐릭터');ids.add(p.supportId+'|'+p.ownership);
  const card=training.supports[raw(p.supportId)],d=readEffects(card,extra,p.supportId,p.level,p.limitBreak),profileId=p.supportId+'|'+p.ownership;
  const metrics=profileMetrics(card,d,statWeights);profiles.push({profileId,cardId:raw(p.supportId),borrowed:p.ownership==='borrowed',level:p.level,limitBreak:p.limitBreak,scenarioId,metrics,evidence:'출처 후보 기본 효과 · '+SOURCE+' · '+LEVEL_SOURCE+' · 사용자 스탯 가중치'});
  details[profileId]={...p,label:c.label,type:c.type,rawEffects:d.metrics,metrics,unknown:d.unknown};
 }catch(err){rejected.push({supportId:p.supportId,reason:err.message})}}
 need(profiles.length>=6,'검토 가능한 효과값을 가진 후보 6장 필요: '+rejected.map(x=>x.supportId+' '+x.reason).join(' / '));
 const records=skillRecords(dataset),noDeck=acquisition(dataset,training,extra,target,{scenarioId,deck:[]},goals,records),skillWeights={};
 // Only skills that actually have released support paths; count each once, not per card. Required dominates recommended/optional.
 const paths=noDeck.filter(x=>!['indexed-start','conditional','inheritance-required','blocked'].includes(x.status)&&x.alternatives.some(a=>a.owner.startsWith('support:')));
 const unit=paths.length+1;
 for(const x of paths)skillWeights[raw(x.skillId)]=x.tier==='required'?unit*unit:x.tier==='recommended'?unit:1;
 const out=optimizeSupports({training,targetCardId:raw(target),scenarioId,profiles,goals:Object.keys(weights),weights,skillWeights,coveragePriority,typeLimits,limit,maxDecks});
 const decks=out.results.map(result=>{
  const deck=result.profiles.map(id=>{const x=details[id];return {supportId:x.supportId,ownership:x.ownership,level:x.level,limitBreak:x.limitBreak}});
  const normalized=normalizeDeck(dataset,training,extra,target,deck,scenarioId,true),coverage=acquisition(dataset,training,extra,target,normalized,goals,records);
  return {...result,deck:normalized.deck,coverage,missingRequired:coverage.filter(x=>x.tier==='required'&&!['indexed-start','conditional'].includes(x.status)).map(x=>x.label),coveredRequired:coverage.filter(x=>x.tier==='required'&&['indexed-start','conditional'].includes(x.status)).length,unknown:result.profiles.flatMap(id=>details[id].unknown.map(reason=>details[id].label+': '+reason))};
 });
 return {...out,decks,details,rejected:[...rejected,...out.rejected],limitations:['기본 효과의 정확한 체크포인트 후보값만 사용. 원천 열 구조 실데이터 검증 대기.','고유 보너스·시나리오 기믹·실제 훈련 턴 시뮬 미포함. 점수는 가중치 기반 비교용.','입력한 보유 및 실제 대여 가능 후보 18장 이내 완전탐색; 전체 카드 최적해 아님.','스킬은 현재 덱에서 조건부 제공 경로로만 판정. 부족 스킬은 인자 설계에서 검토.']};
}
export {LEVELS,STATS,maxLevel,readEffects,profileMetrics,recommendSupportDecks};

// B06-2: conservative training candidates, not a new race model or calibrated skill rating.
import {skillRecords} from '../records/training-project.mjs';
import {checkData} from './training-paths.mjs';
import {conditionStateExtras} from '../core/race-benchmark.mjs';
const need=(v,m)=>{if(!v)throw Error(m)},raw=x=>String(x??'').replace(/^(skill|character):/,''),sid=x=>'skill:'+raw(x);
const styles={front:1,pace:2,late:3,end:4},phases=['start','middle','late','finish'];
const effects={1:'스피드 스탯',2:'스태미나 스탯',3:'파워 스탯',4:'근성 스탯',5:'지능 스탯',9:'회복',21:'현재 속도',22:'현재 속도·자연 감속',27:'목표 속도',31:'가속',32:'자체 특수 스탯'};
const phaseSet=(ps)=>ps.length===1?phases[ps[0]]:ps.length?'multiple':'unknown';
function inspectGroup(g,geo,strategy,context={}){
 const condition=g?.condition;
 // @ is the source's OR separator. Reject only when every branch is incompatible.
 if(typeof condition==='string'&&condition.includes('@')&&!/[|()]/.test(condition)){
  const branches=condition.split('@').map(condition=>inspectGroup({...g,condition},geo,strategy,context)),valid=branches.filter(x=>!x.excluded),ps=[...new Set(valid.map(x=>x.phase))];
  return {phase:ps.length===1?ps[0]:ps.length>1&&!ps.includes('unknown')?'multiple':'unknown',excluded:!valid.length,complex:true,earlyAcceleration:false,types:[...new Set(valid.flatMap(x=>x.types))],why:['OR 분기별 코스·각질 대조',...valid.flatMap(x=>x.why)]};
 }
 return inspectSingle(g,geo,strategy,context)
}
function inspectSingle(g,geo,strategy,context){
 const condition=g?.condition,types=[...new Set((g?.effects??[]).map(e=>e.type))],why=[];
 if(typeof condition!=='string'||!condition.trim()||/[@|()]/.test(condition))return {phase:'unknown',excluded:false,complex:true,earlyAcceleration:false,types,why:['복합 조건·분기 수동 검토']};
 let possible=[0,1,2,3],complex=Object.keys(g).some(k=>!['base_time','condition','effects'].includes(k)),excluded=false,random=false,early=false;
 for(const term of condition.split('&')){
  const m=/^([a-z_]+)\s*(==|!=|>=|<=|>|<)\s*(\d+)$/.exec(term.trim());
  if(!m){complex=true;continue}const [,field,op,n]=m,v=Number(n);
  const test=x=>({'==':x===v,'!=':x!==v,'>=':x>=v,'<=':x<=v,'>':x>v,'<':x<v})[op];
  if(field==='running_style'){if(!test(styles[strategy]))excluded=true;continue}
  if(field==='distance_type'&&[1,2,3,4].includes(geo.distance)){if(!test(geo.distance))excluded=true;continue}
  const staticValue={ground_type:geo.terrain,rotation:geo.turn,track_id:context.trackId,season:context.season,weather:context.weather,ground_condition:context.groundCondition}[field];if(Number.isInteger(staticValue)&&staticValue>0){if(!test(staticValue))excluded=true;continue}
  if(field==='straight_random'||field==='corner_random'||field==='activate_count_middle'){if(field==='activate_count_middle'){possible=possible.filter(x=>x>=1)}complex=true;continue}
  if(field==='phase'&&v<=3){possible=possible.filter(test);if(op==='=='&&v===2)early=true;continue}
  if(field==='phase_random'&&op==='=='&&v<=3){possible=possible.filter(x=>x===v);random=true;continue}
  if(field==='is_last_straight'&&op==='=='&&v===1&&Array.isArray(geo.straights)&&geo.straights.length){
   const last=[...geo.straights].sort((a,b)=>a.end-b.end).at(-1);
   if(Number.isFinite(last.start)&&last.start>=0&&last.end<=geo.length&&last.end>last.start){
    const a=conditionStateExtras(last.start,geo.length,{corner:0,straight:1}).racePhase,b=conditionStateExtras(last.end-0.000001,geo.length,{corner:0,straight:1}).racePhase;
    possible=possible.filter(x=>x>=a&&x<=b);why.push('최종 직선 시작 '+last.start+'m · 연구 구간 '+phases[a]);complex=true;continue
   }
  }
  complex=true;
 }
 if(!possible.length)excluded=true;
 const phase=phaseSet(possible);
 const self=(g.effects??[]).length>0&&(g.effects??[]).every(e=>Object.keys(e).every(k=>['type','value'].includes(k))&&Number.isFinite(e.value)&&e.value>0);
 if(!self)complex=true;
 return {phase,excluded,complex,earlyAcceleration:!excluded&&!complex&&!random&&early&&phase==='late'&&types.includes(31),types,why};
}
function recommendProjectSkills({dataset,training,extra,courseId,strategy,characterId,reference=null,eventId=null}){
 checkData(dataset,training,extra);need(Object.hasOwn(styles,strategy),'각질 선택 필요');
 const card=training.characters[raw(characterId)],geo=dataset.records.find(r=>r.kind==='course'&&r.id===courseId&&!(r.payload?.issues??[]).length)?.payload?.geometry;
 need(card?.availability==='source_released'&&card.releaseDate<=training.asOf,'한섭 출처상 실장 주자 필요');need(geo&&Number.isFinite(geo.length)&&geo.length>0,'검토 가능한 코스 필요');
 if(reference)need(reference.type==='umakingExternalRecommendation'&&reference.datasetId===dataset.datasetId&&reference.datasetAsOf===dataset.asOf&&reference.provenance?.courseId===courseId&&reference.provenance?.strategy===strategy&&reference.comparisonEligible===false,'외부표 컨텍스트 불일치');
 const course=dataset.records.find(r=>r.kind==='course'&&r.id===courseId),event=dataset.records.filter(r=>r.kind==='event'&&r.payload?.courseId===courseId),eventDay=eventId?.match(/\d{4}-\d{2}$/)?.[0],matching=eventDay?event.filter(r=>Number.isFinite(r.payload?.event?.start)&&new Date(r.payload.event.start*1000+32400000).toISOString().slice(0,7)===eventDay):[],race=matching.length===1?matching[0].payload.event.race:{},context={trackId:Number(course?.payload?.trackId),season:race.season,weather:race.weather,groundCondition:race.condition};
 const factorSkills=new Set(Object.values(extra.shared.factors??{}).flatMap(f=>(f.raw?.effects??[]).filter(e=>e.type===41&&Array.isArray(e.value_1)).flatMap(e=>e.value_1.map(String))));
 const ranks=new Map((reference?.shortlist??[]).filter(x=>x.eligible===true).map(x=>[x.skillId,x]));
 const records=skillRecords(dataset),byId=new Map(records.map(r=>[r.id,r])),own=new Map();
 for(const [via,ids] of Object.entries(card.skills??{}))for(const id of ids)own.set(sid(id),via);
 const released=c=>c?.availability==='source_released'&&c.releaseDate<=training.asOf;
 const rows=[],blocked=[];
 for(const r of records){
  const id=r.id,v=r.payload?.candidate,ext=ranks.get(id),evo=extra.shared.evolutions?.[raw(id)],links=training.skillSources[raw(id)]??[],via=own.get(id);
  const reject=reason=>blocked.push({skillId:id,label:r.name,reason});
  if(r.availability==='unreleased'||v?.unreleased?.includes?.('ko')){reject('한섭 미실장');continue}
  if(r.payload?.conditionConflict){reject('한섭 조건 충돌');continue}
  const ownEvolution=evo?.owner===characterId,datedEvolution=ownEvolution&&evo.KR==='future_candidate'&&evo.krFutureDate&&evo.krFutureDate<=training.asOf;
  if(evo&&((evo.KR!=='source_listed'&&!datedEvolution)||(evo.owner.startsWith('character:')&&!ownEvolution))){reject('타 주자 진화 또는 한섭 미확인 진화');continue}
  const parentIds=training.inheritanceParents[raw(id)]??[],parents=[];
  for(const parent of parentIds)for(const link of training.skillSources[String(parent)]??[]){const c=training.characters[raw(link.owner)];if(link.owner.startsWith('character:')&&link.via==='skills_unique'&&released(c)&&String(c.characterId)!==String(card.characterId))parents.push(link.owner)}
  const inherited=parentIds.length>0||!!r.payload?.inheritedFrom;
  const foreignUnique=!via&&links.some(l=>l.via==='skills_unique')&&!links.some(l=>l.owner.startsWith('support:')||l.owner===characterId);
  if(foreignUnique&&!inherited){reject('타 주자 고유기 · 원본 습득 불가');continue}
  if(inherited&&!parents.length&&!via){reject('계승 가능한 실장 부모 미확인');continue}
  const groups=(v?.condition_groups??[]).map(g=>{const a=inspectGroup(g,geo,strategy,context);if(g.precondition){const pre=inspectGroup({condition:g.precondition,effects:[]},geo,strategy,context);if(pre.excluded)a.excluded=true;a.complex=true;a.why.push('선행 조건 검토')}return a}),valid=groups.filter(g=>!g.excluded);
  if(groups.length&&!valid.length){reject('코스·각질 조건 불일치');continue}
  const groupPhases=[...new Set(valid.map(g=>g.phase))],phase=groupPhases.length===1?groupPhases[0]:groupPhases.length>1&&!groupPhases.includes('unknown')?'multiple':'unknown';
  const types=[...new Set(valid.flatMap(g=>g.types))],simple=valid.length===1&&groups.length===1&&!valid[0].complex&&v?.activation===1&&types.every(t=>Object.hasOwn(effects,t));
  const earlyAcceleration=simple&&valid[0].earlyAcceleration,already=via==='skills_unique';
  const prereq=evo?.raw?.old!=null?[sid(evo.raw.old)]:[];
  if(prereq.some(x=>!byId.has(x)||byId.get(x).availability==='unreleased'||byId.get(x).payload?.conditionConflict)){reject('진화 선행 스킬 미확인');continue}
  const supportPath=links.some(l=>l.owner.startsWith('support:')&&released(training.supports[l.owner.split(':')[1]])),factorPath=factorSkills.has(raw(id)),positive=(v?.condition_groups??[]).some((g,i)=>!groups[i]?.excluded&&(g.effects??[]).some(e=>Object.hasOwn(effects,e.type)&&Number.isFinite(e.value)&&e.value>0)),negative=(v?.condition_groups??[]).some((g,i)=>!groups[i]?.excluded&&(g.effects??[]).some(e=>Object.hasOwn(effects,e.type)&&Number.isFinite(e.value)&&e.value<0));
  const acquisition=evo?(datedEvolution?'진화 실장일 도래 · 확인 필요':'진화 조건 검토'):already?'자체 고유기':via==='skills_innate'?'자체 기본 힌트':via?'자체 각성·이벤트':inherited?'계승 부모 후보':supportPath?'실장 서포트 경로':factorPath?'백인자 경로':'습득 경로 미확인';
  if(!already&&(!positive&&!ext&&!via&&!evo||negative&&!positive)){reject('자기 강화 효과 미확인 또는 역효과');continue}
  // Broad planning pool: support hints, factor IDs, own skills, and inherited skills,
  // not merely the handful present in an external ranking.
  if(!ext&&!via&&!evo&&!inherited&&!supportPath&&!factorPath&&!earlyAcceleration)continue;
  let tier='optional';
  if(!already&&ext&&phase!=='unknown'&&simple&&earlyAcceleration&&ext.sourceRank<=30)tier='required';
  else if(!already&&phase!=='unknown'&&(earlyAcceleration||ext&&ext.sourceRank<=60||ownEvolution&&!datedEvolution||via||positive&&supportPath&&types.every(t=>Object.hasOwn(effects,t))))tier='recommended';
  if(acquisition==='습득 경로 미확인'||phase==='unknown'||datedEvolution||evo?.owner.startsWith('scenario:')||types.some(t=>!Object.hasOwn(effects,t)))tier='optional';
  const reasons=[acquisition,types.map(t=>effects[t]??'효과 코드 '+t).join('·')||'효과 미확인',earlyAcceleration?'종반 시작 조건 후보(발동·스퍼트 미검증)':types.includes(31)&&phase==='finish'?'최종 구간 가속 · 유효 시점 검토':null,...valid.flatMap(g=>g.why),ext?'외부 순위 '+ext.sourceRank+' · '+ext.referencePer100KRSP?.toFixed(3)+'/100SP (출처 단위)':null,!simple?'복합·동적 조건 검토':null,r.availability==='unknown'?'한섭 실장 확인 필요':null].filter(Boolean);
  const category=evo?'evolution':inherited?'inherited':already?'unique':v?.activation===0?'green':v?.rarity===2?'gold':'white',familyIds=[id,...(Array.isArray(v?.versions)?v.versions.map(sid):[]),...prereq];
  rows.push({skillId:id,label:r.name,tier,phase,already,acquisition,category,familyIds,supportPath,factorPath,parents:[...new Set(parents)],prerequisites:prereq,availability:r.availability,external:ext??null,sp:Number.isSafeInteger(v?.cost)?v.cost:null,earlyAcceleration,reason:reasons.join(' / '),effectTypes:types});
 }
 const order={required:0,recommended:1,optional:2};rows.sort((a,b)=>Number(a.already)-Number(b.already)||order[a.tier]-order[b.tier]||Number(b.earlyAcceleration)-Number(a.earlyAcceleration)||(b.external?.referencePer100KRSP??-Infinity)-(a.external?.referencePer100KRSP??-Infinity)||Number(b.supportPath)-Number(a.supportPath)||Number(b.factorPath)-Number(a.factorPath)||a.skillId.localeCompare(b.skillId));
 return {rows,blocked,context:{courseId,strategy,characterId,datasetId:dataset.datasetId},limitations:['우선순위는 연구 후보 분류이며 실제 필수·승률 인증이 아님','외부 순위 30/60은 탐색용 기준; 다른 출처의 효과 단위를 합산하지 않음','미검토 복합·랜덤·순위 조건과 진화 조건은 직접 검토','자체 기본·고유 스킬은 별도 표시, SP 구매 목표 자동 추가하지 않음']};
}
// Pick a broad draft, not a prediction or a mandate to buy all variants.
function planSkillPool(rows,existing=[],target=60){
 const prior=new Set(existing.map(x=>typeof x==='string'?x:x.skillId)),used=new Set(prior),out=[];
 const available=rows.filter(x=>!x.already&&!prior.has(x.skillId));
 for(const r of rows.filter(r=>prior.has(r.skillId)))for(const id of r.familyIds??[])used.add(id);
 const score=x=>(x.tier==='required'?1000:0)+(x.external?150-Math.min(100,x.external.sourceRank??100):0)+(x.earlyAcceleration?55:0)+(x.acquisition.startsWith('자체')?65:0)+(x.category==='evolution'?75:0)+(x.category==='green'?35:0)+(x.supportPath?18:0)+(x.factorPath?10:0)+(x.tier==='recommended'?15:0)+(x.phase==='unknown'?-20:0);
 const sorted=[...available].sort((a,b)=>score(b)-score(a)||a.skillId.localeCompare(b.skillId));
 function add(x){if(prior.size+out.length>=target||used.has(x.skillId)||(x.familyIds??[]).some(id=>used.has(id)))return false;out.push(x);for(const id of x.familyIds??[x.skillId])used.add(id);used.add(x.skillId);return true}
 for(const x of sorted.filter(x=>x.tier==='required'))add(x);
 for(const [kind,max] of [['evolution',3],['green',10],['gold',14],['inherited',8],['white',20]]){let count=rows.filter(x=>prior.has(x.skillId)&&x.category===kind).length;for(const x of sorted.filter(x=>x.category===kind)){if(count>=max)break;if(add(x))count++}}
 for(const x of sorted)add(x);
 return out;
}
export {inspectGroup,recommendProjectSkills,planSkillPool};

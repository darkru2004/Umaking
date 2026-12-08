// B06-2: conservative training candidates, not a new race model or calibrated skill rating.
import {skillRecords} from '../records/training-project.mjs';
import {checkData} from './training-paths.mjs';
import {conditionStateExtras} from '../core/race-benchmark.mjs';
const need=(v,m)=>{if(!v)throw Error(m)},raw=x=>String(x??'').replace(/^(skill|character):/,''),sid=x=>'skill:'+raw(x);
const styles={front:1,pace:2,late:3,end:4},phases=['start','middle','late','finish'];
const effects={1:'스피드 스탯',2:'스태미나 스탯',3:'파워 스탯',4:'근성 스탯',5:'지능 스탯',9:'회복',21:'현재 속도',22:'현재 속도·자연 감속',27:'목표 속도',31:'가속'};
function inspectGroup(g,geo,strategy){
 const condition=g?.condition,types=[...new Set((g?.effects??[]).map(e=>e.type))],why=[];
 if(typeof condition!=='string'||!condition.trim()||/[@|()]/.test(condition))return {phase:'unknown',excluded:false,complex:true,earlyAcceleration:false,types,why:['복합 조건·분기 수동 검토']};
 let possible=[0,1,2,3],complex=Object.keys(g).some(k=>!['base_time','condition','effects'].includes(k)),excluded=false,random=false,early=false;
 for(const term of condition.split('&')){
  const m=/^([a-z_]+)\s*(==|!=|>=|<=|>|<)\s*(\d+)$/.exec(term.trim());
  if(!m){complex=true;continue}const [,field,op,n]=m,v=Number(n);
  const test=x=>({'==':x===v,'!=':x!==v,'>=':x>=v,'<=':x<=v,'>':x>v,'<':x<v})[op];
  if(field==='running_style'){if(!test(styles[strategy]))excluded=true;continue}
  if(field==='distance_type'&&[1,2,3,4].includes(geo.distance)){if(!test(geo.distance))excluded=true;continue}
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
 const phase=possible.length===1?phases[possible[0]]:possible.length<4&&possible.length>1?'multiple':'unknown';
 const self=(g.effects??[]).length>0&&(g.effects??[]).every(e=>Object.keys(e).every(k=>['type','value'].includes(k))&&Number.isFinite(e.value)&&e.value>0);
 if(!self)complex=true;
 return {phase,excluded,complex,earlyAcceleration:!excluded&&!complex&&!random&&early&&phase==='late'&&types.includes(31),types,why};
}
function recommendProjectSkills({dataset,training,extra,courseId,strategy,characterId,reference=null}){
 checkData(dataset,training,extra);need(Object.hasOwn(styles,strategy),'각질 선택 필요');
 const card=training.characters[raw(characterId)],geo=dataset.records.find(r=>r.kind==='course'&&r.id===courseId&&!(r.payload?.issues??[]).length)?.payload?.geometry;
 need(card?.availability==='source_released'&&card.releaseDate<=training.asOf,'한섭 출처상 실장 주자 필요');need(geo&&Number.isFinite(geo.length)&&geo.length>0,'검토 가능한 코스 필요');
 if(reference)need(reference.type==='umakingExternalRecommendation'&&reference.datasetId===dataset.datasetId&&reference.datasetAsOf===dataset.asOf&&reference.provenance?.courseId===courseId&&reference.provenance?.strategy===strategy&&reference.comparisonEligible===false,'외부표 컨텍스트 불일치');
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
  if(evo&&(evo.KR!=='source_listed'||(evo.owner.startsWith('character:')&&evo.owner!==characterId))){reject('타 주자 진화 또는 한섭 미확인 진화');continue}
  const parentIds=training.inheritanceParents[raw(id)]??[],parents=[];
  for(const parent of parentIds)for(const link of training.skillSources[String(parent)]??[]){const c=training.characters[raw(link.owner)];if(link.owner.startsWith('character:')&&link.via==='skills_unique'&&released(c)&&String(c.characterId)!==String(card.characterId))parents.push(link.owner)}
  const inherited=parentIds.length>0||!!r.payload?.inheritedFrom;
  const foreignUnique=!via&&links.some(l=>l.via==='skills_unique')&&!links.some(l=>l.owner.startsWith('support:')||l.owner===characterId);
  if(foreignUnique&&!inherited){reject('타 주자 고유기 · 원본 습득 불가');continue}
  if(inherited&&!parents.length&&!via){reject('계승 가능한 실장 부모 미확인');continue}
  const groups=(v?.condition_groups??[]).map(g=>inspectGroup(g,geo,strategy)),valid=groups.filter(g=>!g.excluded);
  if(groups.length&&!valid.length){reject('코스·각질 조건 불일치');continue}
  const groupPhases=[...new Set(valid.map(g=>g.phase))],phase=groupPhases.length===1?groupPhases[0]:groupPhases.length>1&&!groupPhases.includes('unknown')?'multiple':'unknown';
  const types=[...new Set(valid.flatMap(g=>g.types))],simple=valid.length===1&&groups.length===1&&!valid[0].complex&&v?.activation===1&&types.every(t=>Object.hasOwn(effects,t));
  const earlyAcceleration=simple&&valid[0].earlyAcceleration,already=via==='skills_unique'||via==='skills_innate';
  const prereq=evo?.raw?.old!=null?[sid(evo.raw.old)]:[];
  if(prereq.some(x=>!byId.has(x)||byId.get(x).availability==='unreleased'||byId.get(x).payload?.conditionConflict)){reject('진화 선행 스킬 미확인');continue}
  const acquisition=evo?'진화 조건 검토':already?'자체 기본·고유':via?'자체 각성·이벤트':inherited?'계승 부모 후보':links.some(l=>l.owner.startsWith('support:')&&released(training.supports[l.owner.split(':')[1]]))?'실장 서포트 경로':'습득 경로 미확인';
  if(!ext&&!via&&!evo&&!inherited&&!earlyAcceleration)continue;
  let tier='optional';
  if(!already&&ext&&phase!=='unknown'&&simple&&earlyAcceleration&&ext.sourceRank<=30)tier='required';
  else if(!already&&phase!=='unknown'&&(earlyAcceleration||ext&&ext.sourceRank<=60||evo&&simple))tier='recommended';
  if(acquisition==='습득 경로 미확인'||phase==='unknown'||evo?.owner.startsWith('scenario:')||types.some(t=>!Object.hasOwn(effects,t)))tier='optional';
  const reasons=[acquisition,types.map(t=>effects[t]??'효과 코드 '+t).join('·')||'효과 미확인',earlyAcceleration?'종반 시작 조건 후보(발동·스퍼트 미검증)':types.includes(31)&&phase==='finish'?'최종 구간 가속 · 유효 시점 검토':null,...valid.flatMap(g=>g.why),ext?'외부 순위 '+ext.sourceRank+' · '+ext.referencePer100KRSP?.toFixed(3)+'/100SP (출처 단위)':null,!simple?'복합·동적 조건 검토':null,r.availability==='unknown'?'한섭 실장 확인 필요':null].filter(Boolean);
  rows.push({skillId:id,label:r.name,tier,phase,already,acquisition,parents:[...new Set(parents)],prerequisites:prereq,availability:r.availability,external:ext??null,sp:Number.isSafeInteger(v?.cost)?v.cost:null,earlyAcceleration,reason:reasons.join(' / '),effectTypes:types});
 }
 const order={required:0,recommended:1,optional:2};rows.sort((a,b)=>Number(a.already)-Number(b.already)||order[a.tier]-order[b.tier]||Number(b.earlyAcceleration)-Number(a.earlyAcceleration)||(b.external?.referencePer100KRSP??-Infinity)-(a.external?.referencePer100KRSP??-Infinity)||a.skillId.localeCompare(b.skillId));
 return {rows,blocked,context:{courseId,strategy,characterId,datasetId:dataset.datasetId},limitations:['우선순위는 연구 후보 분류이며 실제 필수·승률 인증이 아님','외부 순위 30/60은 탐색용 기준; 다른 출처의 효과 단위를 합산하지 않음','미검토 복합·랜덤·순위 조건과 진화 조건은 직접 검토','자체 기본·고유 스킬은 별도 표시, SP 구매 목표 자동 추가하지 않음']};
}
export {inspectGroup,recommendProjectSkills};

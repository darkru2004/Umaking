import {analyze} from '../apps/trainer.mjs';
import {cachedReference} from './reference-cache.mjs';
const E=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined&&t!==null)n.textContent=String(t);if(cls)n.className=cls;return n};
const add=(p,...x)=>{p.append(...x.filter(Boolean));return p};
const note=t=>E('p',t,'muted'),panel=(t,...x)=>add(E('section',null,'panel'),E('h3',t),...x),row=(...x)=>add(E('div',null,'row'),...x);
const field=(t,x)=>add(E('label',null,'race-field'),E('span',t),x);
const select=(options,v)=>{const x=E('select');for(const [id,t] of options){const o=E('option',t);o.value=id;x.append(o)}x.value=v;return x};
const input=(v,type='text')=>{const x=E('input');x.type=type;x.value=v??'';return x};
const check=(v,fn)=>{const x=E('input');x.type='checkbox';x.checked=v;x.onchange=()=>fn(x.checked);return x};
const button=(t,fn,cls='')=>{const b=E('button',t,cls);b.type='button';b.onclick=fn;return b};
const fmt=x=>Number.isFinite(x)?x.toFixed(3):'—';
const table=(hs,rs)=>{const t=E('table'),h=E('tr'),b=E('tbody');hs.forEach(x=>h.append(E('th',x)));t.append(add(E('thead'),h));for(const rr of rs){const tr=E('tr');rr.forEach(x=>tr.append(add(E('td'),x instanceof Node?x:document.createTextNode(String(x??'—')))));b.append(tr)}t.append(b);return add(E('div',null,'scroll'),t)};
const styles={front:'도주',pace:'선행',late:'선입',end:'추입'},remoteStyle={front:'runner',pace:'leader',late:'betweener',end:'chaser'};
const state={course:'10807',style:'front',source:'mirror',allowForeign:false,allowUnknown:false,target:'',owned:[],deck:[],confirmed:[],learned:[],reviews:{},budget:'1800',sort:'efficiency',query:'',offset:0,result:null,plan:null,error:null,busy:false,version:0,environmentKey:null};
const strip=id=>String(id??'').replace(/^(character|support):/,'');
function buildRequest(s,env,reference,plan=false){
 if(env.dataset?.type!=='dataset'||env.dataset.server!=='KR')throw Error('P03 한섭 정규화 데이터 필요. 공개 도감으로 추천을 확정하지 않음.');
 const training=env.training?.server==='KR'&&env.training.asOf===env.dataset.asOf.slice(0,10)?env.training:null;
 const base={dataset:env.dataset,reference,context:{courseId:'course:'+s.course,strategy:s.style},allowCrossRegion:s.allowForeign,allowUnknownAvailability:s.allowUnknown,limit:2000,confirmedSkillIds:[...s.confirmed],...(training?{training,targetCardId:s.target||null,deckSupportIds:s.deck,supportInventory:s.owned}:{}),costOverrides:{}};
 if(!plan)return base;
 if(!/^\d+$/.test(s.budget)||!Number.isSafeInteger(Number(s.budget)))throw Error('SP 예산은 정수로 입력');
 const rows=(s.result?.shortlist??[]).filter(x=>s.reviews[x.skillId]?.selected);
 if(!rows.length||rows.length>30)throw Error('구매 검토 후보 1~30개 선택');
 const purchaseOptions=rows.map(x=>{const v=s.reviews[x.skillId];if(!/^[1-9]\d*$/.test(String(v.cost))||!Number.isSafeInteger(Number(v.cost))||!v.evidence?.trim()||!v.prerequisiteChecked)throw Error(x.label+'의 실제 비용·습득·선행조건 검토 필요');base.costOverrides[x.skillId]={cost:Number(v.cost),evidence:v.evidence};const requires=(v.requires??'').split(',').map(x=>x.trim()).filter(Boolean);if(requires.some(x=>!/^skill:[1-9]\d*$/.test(x)))throw Error('선행 스킬 ID 형식: skill:숫자');return {skillId:x.skillId,requires,reviewEvidence:v.evidence,...(v.group?.trim()?{exclusiveGroup:v.group.trim()}:{})}});
 return {...base,budget:Number(s.budget),purchaseOptions,alreadyLearned:[...s.learned],allowPotentialSources:false,allowBaseCostPlanning:false};
}
function renderRecommendations(env,{courseId=null}={}){
 const root=E('div',null,'race-workspace');
 const envKey=[env.dataset?.datasetId??'',env.dataset?.asOf??'',env.training?.asOf??'',(env.externalReports??[]).map(x=>x.meta.sourceId).join('|')].join('\n');
 if(state.environmentKey!==envKey){state.environmentKey=envKey;state.result=null;state.plan=null;state.reviews={};state.confirmed=[];state.learned=[];state.target='';state.deck=[];state.owned=[];state.version++}
 if(courseId&&state.course!==courseId){state.course=courseId;state.result=null;state.plan=null;state.reviews={};state.confirmed=[];state.learned=[];state.source='mirror';state.version++}
 let ref=null;
 function draw(){root.replaceChildren();render()}
 function clearPlan(){state.plan=null;root.querySelector('.rec-plan-result')?.remove()}
 function reset(){state.version++;state.result=null;clearPlan();state.error=null;ref=null}
 function rerank(){reset();draw();void run(false)}
 function choice(opts,v,fn){const x=select(opts,v);x.onchange=()=>fn(x.value);return x}
 function edit(v,fn,type='text'){const x=input(v,type);x.oninput=()=>fn(x.value);return x}
 function reports(){return (env.externalReports??[]).filter(x=>x.meta?.context?.courseId==='course:'+state.course&&x.meta.context.strategy===state.style)}
 async function run(plan){
  if(state.busy)return;state.busy=true;state.error=null;if(!plan){state.result=null;state.plan=null}draw();const token=state.version;
  try{
   const reference=state.source==='mirror'?await cachedReference(state.course,remoteStyle[state.style]):reports().find(x=>x.meta.sourceId===state.source);
   if(!reference)throw Error('선택 외부표 없음');
   const out=await analyze(plan?'T07.externalPlan':'T07.externalRank',buildRequest(state,env,reference,plan));if(token!==state.version)return;
   if(plan)state.plan=out.plan;else{state.result=out;state.offset=0}
  }catch(e){state.error=e.message}finally{state.busy=false;draw()}
 }
 function picker(title,items,selected,max,onChange){
  const q=input(''),list=E('div',null,'picker-list');q.placeholder='이름 / ID 검색';
  function filter(){list.replaceChildren();const v=q.value.trim().toLowerCase();for(const [id,name] of items.filter(x=>(x[0]+' '+x[1]).toLowerCase().includes(v)).slice(0,40)){const box=check(selected.includes(id),v=>{if(v&&selected.length>=max){filter();return}if(v)selected.push(id);else selected.splice(selected.indexOf(id),1);onChange();filter()});list.append(add(E('label'),box,document.createTextNode(' '+name+' ('+id+')')))}}
  q.oninput=filter;filter();const d=E('details');d.append(E('summary',title+' · '+selected.length+'개'),q,list);return d;
 }
 function render(){
  const ds=env.dataset,training=env.training?.server==='KR'&&ds?.asOf&&env.training.asOf===ds.asOf.slice(0,10)?env.training:null;
  const src=[['mirror','일섭 U-tools 공개 미러'],...reports().map(x=>[x.meta.sourceId,x.meta.context.server+' '+x.meta.sourceId+' · '+x.rows.length+'행'])];
  if(!src.some(x=>x[0]===state.source))state.source='mirror';
  const p=panel('외부 마신표 기반 육성 연구',note('마신표의 상대적 우선순위. 자체 레이스 결과나 실제 승률이 아니다. 일섭/한섭 미확인 후보는 연구 허용 여부를 직접 선택.'));
  const g=E('div',null,'race-config-grid');g.append(field('코스',choice(courseId?[[courseId,courseId==='10807'?'교토 2000m':'삿포로 2600m']]:[['10807','교토 2000m'],['10105','삿포로 2600m']],state.course,v=>{state.course=v;state.source='mirror';rerank()})),field('각질',choice(Object.entries(styles),state.style,v=>{state.style=v;state.source='mirror';rerank()})),field('출처',choice(src,state.source,v=>{state.source=v;rerank()})));p.append(g);
  p.append(row(add(E('label'),check(state.allowForeign,v=>{state.allowForeign=v;rerank()}),document.createTextNode(' 일섭 참조 허용')),add(E('label'),check(state.allowUnknown,v=>{state.allowUnknown=v;rerank()}),document.createTextNode(' 한섭 실장 미확인 후보 허용'))));
  if(!ds){p.append(note('전체 P03 데이터가 없어 실제 추천은 차단. 외부 마신표 조회는 계산실에서 가능.'),button('데이터 연결',env.openSettings,'primary'));root.append(p);return}
  if(training){
   const records=new Map(ds.records.map(r=>[r.id,r]));
   const cards=Object.entries(training.characters).filter(([id,c])=>c.availability==='source_released').map(([id,c])=>[id,records.get('character:'+id)?.name??c.name??id]);
   const supports=Object.entries(training.supports).filter(([id,c])=>c.availability==='source_released').map(([id,c])=>[id,records.get('support:'+id)?.name??c.name??id]);
   p.append(field('육성 대상',choice([['','미선택'],...cards],state.target,v=>{state.target=v;state.reviews={};state.confirmed=[];state.learned=[];rerank()})),picker('보유 서포트',supports,state.owned,300,()=>{state.result=null;state.plan=null;root.querySelector('.rec-results')?.remove()}),picker('현재 덱 (최대 6장)',supports,state.deck,6,()=>{state.result=null;state.plan=null;root.querySelector('.rec-results')?.remove()}));
  }else p.append(note('육성 인덱스 없음/기준일 불일치: 스킬 후보 순위만 제공. 서포트·습득 경로는 차단.'));
  p.append(button(state.busy?'분석 중…':'스킬·서포트 후보 분석',()=>run(false),'primary'));root.append(p);
  if(state.error)root.append(E('p',state.error,'error'));
  const o=state.result;if(o){
   const result=panel('추천 후보',note(o.coverage.eligible+'개 후보 / '+o.coverage.sourceRows+'행 · 차단 '+o.coverage.blocked+'행 · '+o.provenance.subset),note('원표 효과값/한국 후보 SP 분리. 연구 우선순위를 실제 마신 합으로 표시하지 않음.'));result.classList.add('rec-results');
   const list=E('div'),q=input(state.query);q.placeholder='스킬 이름 / ID';q.oninput=()=>{state.query=q.value;state.offset=0;showRows()};
   const sort=choice([['efficiency','100 한국 후보 SP당'],['effect','원표 효과'],['acquisition','습득 가능 후보 우선']],state.sort,v=>{state.sort=v;state.offset=0;showRows()});
   function showRows(){const query=state.query.toLowerCase();const all=o.shortlist.filter(x=>(x.label+' '+x.skillId).toLowerCase().includes(query)).sort((a,b)=>state.sort==='effect'?b.sourceEffect-a.sourceEffect:state.sort==='acquisition'?Number(b.acquisition!=='unknown')-Number(a.acquisition!=='unknown')||b.referencePer100KRSP-a.referencePer100KRSP:b.referencePer100KRSP-a.referencePer100KRSP);
    list.replaceChildren(table(['스킬','외부 효과','원표 SP','KR 후보 SP','효율/100SP','습득 경로','구매 검토'],all.slice(state.offset,state.offset+30).map(x=>[x.label+' ('+x.skillId+')',fmt(x.sourceEffect),x.sourceSP,x.localSP,fmt(x.referencePer100KRSP),x.acquisition,button(state.reviews[x.skillId]?.selected?'검토 중':'검토 추가',()=>{state.reviews[x.skillId]??={selected:true,cost:String(x.localSP??''),evidence:'',requires:'',group:'',prerequisiteChecked:false};state.reviews[x.skillId].selected=true;state.plan=null;draw()})])),note(all.length+'개 · '+(all.length?state.offset+1:0)+'~'+Math.min(all.length,state.offset+30)),row(button('이전',()=>{state.offset=Math.max(0,state.offset-30);showRows()}),button('다음',()=>{if(state.offset+30<all.length)state.offset+=30;showRows()})));
   }
   result.append(row(q,sort),list);showRows();
   if(o.supportPriorities.length)result.append(E('h3','보유 서포트 스킬 경로 우선순위'),table(['서포트','관련 스킬','커버리지 점수'],o.supportPriorities.map(x=>[x.cardId,x.skills.map(y=>y.label).join(' / '),fmt(x.coverageProxy)])));
   const blocked=E('details');blocked.append(E('summary','차단 사유'),table(['사유','행수'],Object.entries(o.coverage.blockerCounts)));result.append(blocked);root.append(result);
   const buy=panel('SP 구매 조합 연구',note('실제 습득 가능 여부, 할인 적용 비용, 선행/상위 스킬 관계를 확인한 후보만 계산.'));
   buy.append(field('보유 SP',edit(state.budget,v=>{state.budget=v;clearPlan()},'number')));
   for(const x of o.shortlist.filter(x=>state.reviews[x.skillId]?.selected)){
    const v=state.reviews[x.skillId],id=x.skillId;const g=E('div',null,'race-config-grid');
    g.append(field('실제 구매 SP',edit(v.cost,w=>{v.cost=w;clearPlan()},'number')),field('구매 비용·습득 확인 근거',edit(v.evidence,w=>{v.evidence=w;clearPlan()})),field('선행 스킬 ID (쉼표)',edit(v.requires,w=>{v.requires=w;clearPlan()})),field('상호 배타 그룹 (선택)',edit(v.group,w=>{v.group=w;clearPlan()})));
    buy.append(panel(x.label,g,row(add(E('label'),check(state.confirmed.includes(id),w=>{if(w&&!state.confirmed.includes(id))state.confirmed.push(id);if(!w)state.confirmed=state.confirmed.filter(x=>x!==id);clearPlan()}),document.createTextNode(' 습득 가능 확인')),add(E('label'),check(v.prerequisiteChecked,w=>{v.prerequisiteChecked=w;clearPlan()}),document.createTextNode(' 선행·상위 조건 확인')),add(E('label'),check(state.learned.includes(id),w=>{if(w&&!state.learned.includes(id))state.learned.push(id);if(!w)state.learned=state.learned.filter(x=>x!==id);clearPlan()}),document.createTextNode(' 이미 습득')),button('제거',()=>{v.selected=false;state.plan=null;draw()}))));
   }
   buy.append(button('SP 조합 계산',()=>run(true),'primary'));root.append(buy);
   if(state.plan){const p=state.plan;const planResult=panel('구매 조합 결과',note(p.status+' · '+(p.reason??'정규화 우선순위 점수 합, 마신 합 아님')),table(['구매 스킬','사용 SP','남은 SP','우선순위 점수'],p.results.map(x=>[x.details.map(y=>y.label).join(' / '),x.cost,x.remaining,fmt(x.priorityProxySum)])),table(['제외 스킬','사유'],(p.excluded??[]).map(x=>[x.skillId,x.reason])));planResult.classList.add('rec-plan-result');root.append(planResult)}
   root.append(button('연구 결과 백업',()=>env.download({...o,plan:state.plan},'umaking-external-recommendation.json')));
  }
  if(state.busy)root.querySelectorAll('input,select,button').forEach(x=>x.disabled=true);
 }
 draw();return root;
}
export {renderRecommendations,buildRequest};

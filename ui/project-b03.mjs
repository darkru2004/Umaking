import * as P from '../records/training-project.mjs';
import * as C from '../optimizer/factor-workflow.mjs';
import * as B from '../optimizer/training-paths.mjs';
const E=(t,v,c)=>{const x=document.createElement(t);if(v!==undefined&&v!==null)x.textContent=String(v);if(c)x.className=c;return x},add=(x,...y)=>{x.append(...y.filter(Boolean));return x},row=(...x)=>add(E('div',null,'row'),...x),note=t=>E('p',t,'muted'),field=(t,x)=>add(E('label',null,'race-field'),E('span',t),x),panel=(t,...x)=>add(E('section',null,'panel'),E('h3',t),...x);
function select(opts,v){const x=E('select');for(const [id,t] of opts){const o=E('option',t);o.value=id;x.append(o)}x.value=v??'';return x}
function input(v='',type='text'){const x=E('input');x.type=type;x.value=v??'';return x}
const names={GP_L1:'왼쪽 조부모 1',GP_L2:'왼쪽 조부모 2',GP_R1:'오른쪽 조부모 1',GP_R2:'오른쪽 조부모 2',P_L:'부모 1',P_R:'부모 2'};
const src={new:'새 인자작',owned:'기존 보유',borrowed:'대여'};
function renderB03({p,r,env,step,update,btn,table,next}){
 const root=E('div',null,'training-project-workspace'),ds=env.dataset,t=env.training,e=env.extra,rid=r.runnerPlanId,target=r.stages[0].data?.cardId;
 try{if(!P.currentData(p,ds))throw Error('프로젝트 데이터 재검토 필요');B.checkData(ds,t,e)}catch(err){root.append(panel('데이터 연결',note(err.message),btn('데이터 설정',env.openSettings)));return root}
 if(r.stages[5].status!=='confirmed'){root.append(panel('필요 인자 확정 필요',btn('7단계 이동',()=>next(7))));return root}
 const goals=r.stages[5].data.goals;
 if(step===8){
  const slots=JSON.parse(JSON.stringify(r.stages[6].data?.slots??C.emptySlots())),body=E('div'),summary=E('div');
  const refreshSummary=()=>{try{const n=C.normalizeLineage(ds,t,e,target,goals,slots,false);summary.replaceChildren(table(['인자','목표 개수','계획 수','기존 수'],n.tally.map(x=>[x.label,x.required,x.planned,x.existing])),note('계승 부모: '+n.unique.map(x=>x.label+' '+(x.met?'배정됨':'미배정')).join(' / ')),note('작업 순서: '+n.order.map(x=>names[x.slot]).join(' → ')))}catch(err){summary.replaceChildren(E('p',err.message,'error'))}};
  function draw(){body.replaceChildren();for(const slot of slots){const current=E('p',ds.records.find(x=>x.id===slot.cardId)?.name??'미선택'),source=select(Object.entries(src),slot.source),ref=input(slot.reference),search=input(),list=E('div',null,'picker-list');
   source.onchange=()=>{slot.source=source.value;draw()};ref.oninput=()=>slot.reference=ref.value;
   search.placeholder='육성마 이름 검색';function find(){list.replaceChildren();const cards=C.candidateCards(ds,t,e,target,slot.slot,slots,goals);for(const x of cards.filter(x=>(x.name+' '+x.id).toLowerCase().includes(search.value.toLowerCase())).slice(0,25))list.append(row(E('span',x.name+' · 상성 후보 '+(x.affinity??'미확인')+(x.requiredParent?' · 필수 계승 부모':'')),btn('선택',()=>{slot.cardId=x.id;draw()})))}search.oninput=find;find();
   const details=add(E('details'),E('summary','육성마 선택'),current,search,list);
   const block=panel(names[slot.slot],details,field('인자 출처',source),field(slot.source==='new'?'작업 목적 / 메모':'기존 실제 인자·계보 확인 근거',ref));
   const factors=goals.filter(x=>x.decision==='factor');for(const g of factors){const key=C.goalKey(g),a=slot.assignments.find(x=>x.key===key),stars=select([['','미배정'],['1','1성'],['2','2성'],['3','3성']],String(a?.stars??''));stars.onchange=()=>{slot.assignments=slot.assignments.filter(x=>x.key!==key);if(stars.value)slot.assignments.push({key,stars:Number(stars.value)});refreshSummary()};block.append(field(g.label+' · '+g.priority+' / '+g.stars+'성 이상',stars))}
   body.append(block)}refreshSummary()}
  draw();root.append(panel('조부모 → 부모 계보 설계',note('신규 슬롯 별수는 목표, 기존 슬롯 별수는 직접 확인한 실제값. 기존 부모는 실제 조부모를 입력해야 함.'),body,summary,row(btn('초안 저장',()=>update(P.setLineage(p,rid,ds,t,e,slots))),btn('계보 확정',async()=>{await update(P.setLineage(p,rid,ds,t,e,slots,{confirm:true}));next(9)},'primary'))));return root
 }
 if(r.stages[6].status!=='confirmed'){root.append(panel('계보 확정 필요',btn('8단계 이동',()=>next(8))));return root}
 const lineage=r.stages[6].data,previous=r.stages[7].data?.jobs??[],jobs=lineage.order.map(x=>{const old=previous.find(j=>j.slot===x.slot&&j.cardId===x.cardId);return old?JSON.parse(JSON.stringify(old)):{slot:x.slot,cardId:x.cardId,scenarioId:r.stages[3].data.scenarioId,deck:[],statGoal:'',raceGoal:'',note:''}});
 const body=E('div');let index=0;
 function draw(){body.replaceChildren();if(!jobs.length){body.append(note('기존 인자만 사용. 신규 인자작 작업 없음.'));return}
  body.append(row(...jobs.map((j,i)=>btn(names[j.slot],()=>{index=i;draw()},i===index?'primary':''))));
  const j=jobs[index],slot=lineage.slots.find(s=>s.slot===j.slot),cards=C.jobCandidates(ds,t,e,slot),scenario=select([['','선택'],...B.scenarioCatalog(e,t).filter(x=>x.available).map(x=>[x.id,x.label])],j.scenarioId),q=input(),list=E('div',null,'picker-list'),selected=E('div'),summary=E('div'),stat=input(j.statGoal),race=input(j.raceGoal),memo=input(j.note);
  scenario.onchange=()=>{j.scenarioId=scenario.value||null;show()};stat.oninput=()=>j.statGoal=stat.value;race.oninput=()=>j.raceGoal=race.value;memo.oninput=()=>j.note=memo.value;
  function show(){selected.replaceChildren();for(const x of j.deck){const own=select([['owned','보유'],['borrowed','대여']],x.ownership),lv=input(x.level,'number'),lb=select([0,1,2,3,4].map(n=>[String(n),n+'돌']),String(x.limitBreak));own.onchange=()=>x.ownership=own.value;lv.oninput=()=>x.level=Number(lv.value);lb.onchange=()=>x.limitBreak=Number(lb.value);selected.append(panel(cards.find(y=>y.supportId===x.supportId)?.label??x.supportId,row(field('보유/대여',own),field('레벨',lv),field('돌파',lb),btn('제거',()=>{j.deck=j.deck.filter(y=>y.supportId!==x.supportId);show();find()}))))}
   try{const main=B.normalizeDeck(ds,t,e,slot.cardId,j.deck,j.scenarioId,false);const cover=B.acquisition(ds,t,e,slot.cardId,main,C.jobGoals(slot),P.skillRecords(ds));summary.replaceChildren(note(j.deck.length+'/6장'),table(['목표 스킬','습득 경로'],cover.map(x=>[x.label,x.status==='indexed-start'?'자체 시작':x.status==='conditional'?'조건부':x.status==='no-indexed-path'?'현 덱 경로 없음':'미확인'])))}catch(err){summary.replaceChildren(E('p',err.message,'error'))}}
  function find(){list.replaceChildren();for(const x of cards.filter(x=>!j.deck.some(y=>y.supportId===x.supportId)&&(x.label+' '+x.supportId).toLowerCase().includes(q.value.toLowerCase())).slice(0,35))list.append(row(E('span',x.label+' · 필수 '+x.required+' / 권장 '+x.recommended),btn('추가',()=>{if(j.deck.length>=6)throw Error('최대 6장');j.deck.push({supportId:x.supportId,ownership:'owned',level:1,limitBreak:0});show();find()})))}
  q.placeholder='서포트 검색';q.oninput=find;show();find();
  const proposal=E('div');body.append(panel(names[j.slot]+' · '+slot.label,note(slot.assignments.map(a=>a.label+' '+a.stars+'성').join(' / ')||'별도 인자 목표 없음'),field('시나리오',scenario),field('목표 스탯',stat),field('레이스·시나리오 목표',race),field('작업 메모',memo),selected,q,list,summary,btn('본육성 덱 가져오기',()=>{const valid=new Set(cards.map(x=>x.supportId));j.deck=r.stages[3].data.deck.filter(x=>valid.has(x.supportId)).map(x=>({...x}));show();find()}),btn('보유 후보로 덱 추천',()=>{const valid=new Set(cards.map(x=>x.supportId)),pool=[...new Map([...j.deck,...r.stages[3].data.deck.filter(x=>x.ownership==='owned')].filter(x=>valid.has(x.supportId)).map(x=>[x.supportId,x])).values()];const out=C.recommendJobDeck(ds,t,e,slot,j.scenarioId,pool,P.skillRecords(ds));proposal.replaceChildren(note('검토 후보 '+pool.length+'장 · 필수 스킬 경로 충족 덱 '+out.eligible+'개. 훈련 성능/인자 발생률 아님.'),...out.decks.map(x=>row(E('span',x.deck.map(y=>cards.find(z=>z.supportId===y.supportId)?.label??y.supportId).join(' / ')),btn('적용',()=>{j.deck=x.deck.map(y=>({...y}));show();find()}))))}),proposal))
 }
 draw();root.append(panel('세대별 인자작 덱',note('조부모부터 부모까지 각 슬롯별 목표 백인자 스킬 제공 경로를 기준으로 덱을 구성. 신규 조부모의 실제 양친은 별도 준비.'),body,row(btn('초안 저장',()=>update(P.setFactorJobs(p,rid,ds,t,e,jobs))),btn('인자작 계획 확정',()=>update(P.setFactorJobs(p,rid,ds,t,e,jobs,{confirm:true})),'primary')),note('10단계 실제 인자작 기록은 B04.')));return root
}
export {renderB03};

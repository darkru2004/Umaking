import * as P from '../records/training-project.mjs';
import {GROUPS,workflowProgress,runnerOverview,skillGoalOverview} from './project-layout.mjs';
import {recommendProjectSkills} from '../optimizer/project-skills.mjs';
import {renderB02} from './project-b02.mjs';
import {renderB03} from './project-b03.mjs';
import {renderB04} from './project-b04.mjs';
import {projectRaceInputs} from '../optimizer/project-race.mjs';
import {createProjectRaceState,renderRaceWorkspace} from './race-workspace.mjs';
import {renderHistory,renderFuturePlan} from './project-b05.mjs';
import {createProjectStrategyState,renderStrategyWorkspace} from './strategy-workspace.mjs';
import {archiveBuild} from '../optimizer/training-observations.mjs';
const raceStates=new Map();
import * as Store from './storage.mjs';
import {cachedReference} from './reference-cache.mjs';
import {analyze} from '../apps/trainer.mjs';
const E=(t,v,c)=>{const x=document.createElement(t);if(v!==null&&v!==undefined)x.textContent=String(v);if(c)x.className=c;return x};
const add=(x,...y)=>{x.append(...y.filter(Boolean));return x},row=(...x)=>add(E('div',null,'row'),...x),note=t=>E('p',t,'muted'),panel=(t,...x)=>add(E('section',null,'panel'),E('h3',t),...x);
const field=(t,x)=>add(E('label',null,'race-field'),E('span',t),x);
const select=(opts,v)=>{const n=E('select');for(const [id,t] of opts){const o=E('option',t);o.value=id;n.append(o)}n.value=v??'';return n};
const input=(v='',placeholder='')=>{const x=E('input');x.value=v;x.placeholder=placeholder;return x};
const labels={front:'도주',pace:'선행',late:'선입',end:'추입',required:'필수',recommended:'권장',optional:'선택',start:'초반',middle:'중반',latePhase:'종반',late:'종반',finish:'최종 구간',multiple:'복합·전 구간',unknown:'미분류',empty:'미착수',draft:'작성 중',confirmed:'확정',stale:'재검토',blocked:'차단',released:'출처상 실장',unreleased:'미실장',unknownAvailability:'실장 미확인'};
const styleLabel={front:'도주',pace:'선행',late:'선입',end:'추입'},phaseLabel={start:'초반',middle:'중반',late:'종반',finish:'최종 구간',multiple:'복합·전 구간',unknown:'미분류'},tierLabel={required:'필수',recommended:'권장',optional:'선택'};
const KEY='training-projects-v1';
let selectedProject=null,selectedRunner=null,selectedStep=2,collection=null,loadError=null,pendingLoad=null,saveBusy=false,reference=null,referenceKey=null,referenceError=null,referenceBusy=false,autoRankKey=null;
function table(h,rows){const t=E('table'),th=E('tr'),b=E('tbody');h.forEach(x=>th.append(E('th',x)));t.append(add(E('thead'),th));rows.forEach(x=>{const tr=E('tr');x.forEach(v=>tr.append(add(E('td'),v instanceof Node?v:E('span',v??'—'))));b.append(tr)});t.append(b);return add(E('div',null,'scroll'),t)}
async function load(){if(collection)return collection;if(!pendingLoad)pendingLoad=Store.get(KEY).then(x=>{collection=x?P.validateCollection(x):P.emptyCollection();if(!selectedProject&&collection.projects.length){const last=[...collection.projects].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0];selectedProject=last.projectId;selectedRunner=last.runners[0].runnerPlanId;selectedStep=workflowProgress(last,last.runners[0]).next}return collection}).catch(e=>{loadError=e.message;throw e}).finally(()=>{pendingLoad=null});return pendingLoad}
function renderProjects(env){
 const root=E('div',null,'training-project-workspace project-shell');let localError='';
 function draw(){if(!root.isConnected&&collection&&root.childNodes.length) return;root.replaceChildren();render()}
 function jump(n){selectedStep=n;draw();root.querySelector('.project-stage-title')?.scrollIntoView({block:'start'});}
 function btn(t,fn,cls=''){const b=E('button',t,cls);b.type='button';b.onclick=async()=>{try{localError='';await fn()}catch(e){localError=e.message;draw()}};return b}
 function choice(opts,v,fn){const x=select(opts,v);x.onchange=async()=>{try{await fn(x.value)}catch(e){localError=e.message;draw()}};return x}
 function active(){return collection?.projects.find(x=>x.projectId===selectedProject)??null}
 async function save(next){if(saveBusy)throw Error('저장 중');saveBusy=true;try{await Store.compareAndSet(KEY,collection.revision,next);collection=next;loadError=null;env.status('육성 프로젝트 저장 완료')}catch(e){localError=e.message;throw e}finally{saveBusy=false}}
 async function update(p){if(p===active())return;await save(P.upsert(collection,p));draw()}
 function pick(items,placeholder,fn){const q=input('',placeholder),box=E('div',null,'picker-list');function show(){box.replaceChildren();const k=q.value.normalize('NFKC').trim().toLowerCase();for(const rec of items.filter(r=>(r.name+' '+r.id).normalize('NFKC').toLowerCase().includes(k)).slice(0,40)){box.append(row(E('span',rec.name+' · '+(rec.availability==='released'?'출처상 실장':rec.availability==='unreleased'?'미실장':'미확인')),btn('선택',()=>fn(rec))))}if(!box.childNodes.length)box.append(note('검색 결과 없음'))}q.oninput=show;show();return add(E('div'),q,box)}
 function resetReference(){reference=null;referenceKey=null;referenceError=null;autoRankKey=null}
 async function loadRank(p,r,source){if(referenceBusy)return;referenceBusy=true;referenceError=null;draw();try{if(!P.currentData(p,env.dataset)||r.stages[0].status!=='confirmed'||r.stages[1].status!=='confirmed'||!p.event.data.courseId)throw Error('일치하는 P03, 주자, 각질, 코스 확정 필요');const style=r.stages[1].data.strategy,context={courseId:p.event.data.courseId,strategy:style};const ref=source==='mirror'?await cachedReference(context.courseId.replace(/^course:/,''),({front:'runner',pace:'leader',late:'betweener',end:'chaser'})[style]):env.externalReports.find(x=>x.meta.sourceId===source);if(!ref)throw Error('외부표 미연결');const out=await analyze('T07.externalRank',{dataset:env.dataset,reference:ref,context,training:env.training,extra:env.extra,targetCardId:r.stages[0].data.cardId,allowCrossRegion:source==='mirror'||ref.meta?.context?.server!=='KR',allowUnknownAvailability:true,limit:2000});if(active()?.revision!==p.revision||selectedRunner!==r.runnerPlanId)return;reference=out;referenceKey=[p.projectId,r.runnerPlanId,p.event.data.courseId,style,r.stages[0].data.cardId,JSON.stringify(p.dataSnapshot)].join('|')}catch(e){referenceError=e.message}finally{referenceBusy=false;draw()}}
 function render(){
  if(localError||loadError)root.append(E('p',localError||loadError,'error'));
  if(!collection){root.append(panel('육성 프로젝트',note(loadError?'저장 데이터 오류. 자동 덮어쓰기 금지.':'보관함 불러오는 중'),btn('다시 불러오기',async()=>{loadError=null;await load();draw()})));return}
  const eventChoices=env.events.map(e=>[e.id,e.dateLabel+' · '+e.label]),initial=env.initialEventId??env.nextEvent()?.id??env.events[0].id;
  const create=select(eventChoices,initial),projects=collection.projects;
  const head=panel('육성 프로젝트 보관함',note('대회별로 주자 1~3명. 모든 확정 결과를 기기 안에 저장한다.'),row(field('새 프로젝트 대회',create),btn('새 프로젝트 만들기',async()=>{const event=env.events.find(e=>e.id===create.value);const p=P.newProject(event,env.scheduleSource,env.dataset);await save(P.upsert(collection,p));selectedProject=p.projectId;selectedRunner=p.runners[0].runnerPlanId;selectedStep=2;resetReference();draw()},'primary')));
  if(projects.length){const list=select([['','프로젝트 선택'],...projects.map(p=>[p.projectId,p.event.data.label+' · '+p.runners.map(r=>r.stages[0].data?.label??'미선택').join(' / ')+' · '+p.updatedAt.slice(0,10)])],selectedProject);list.onchange=()=>{selectedProject=list.value||null;const p=active();selectedRunner=p?.runners[0].runnerPlanId??null;selectedStep=p?workflowProgress(p,p.runners[0]).next:2;resetReference();draw()};head.append(field('기존 프로젝트 열기',list),row(btn('전체 프로젝트 백업',()=>env.download(collection,'umaking-training-projects.json')),btn('저장소 다시 읽기',async()=>{collection=null;loadError=null;await load();draw()})))}
  const restore=E('input');restore.type='file';restore.accept='.json,application/json';restore.onchange=async()=>{try{const file=restore.files?.[0];if(!file)return;if(file.size>10_000_000)throw Error('10MB 초과');await save(P.importProjects(collection,JSON.parse(await file.text())));draw()}catch(e){localError=e.message;draw()}};const backup=E('details');backup.append(E('summary','백업 복원'),note('동일 ID의 다른 내용은 덮어쓰지 않음.'),restore);head.append(backup);if(active()){const manage=E('details',null,'project-manager');manage.append(E('summary','프로젝트 전환 · 신규 생성 · 백업'),head);root.append(manage)}else root.append(head);
  const p=active();if(!p)return;
  if(!p.runners.some(x=>x.runnerPlanId===selectedRunner))selectedRunner=p.runners[0].runnerPlanId;
  const r=P.runner(p,selectedRunner),ds=env.dataset??env.catalog,matched=P.currentData(p,env.dataset);
  const summary=E('section',null,'project-overview'),headline=E('div',null,'project-headline'),title=E('div');
  title.append(E('div',p.event.data.mode==='LOH'?'LEAGUE OF HEROES':'CHAMPIONS MEETING','project-kicker'),E('h2',p.event.data.label),note(p.event.data.dateLabel+' · '+(p.event.data.condition??'조건 미확정')));
  const connectivity=E('div',null,'project-connectivity');connectivity.append(E('span',matched?'한섭 P03 연결':'데이터 확인 필요',matched?'project-status confirmed':'project-status stale'),E('span',env.config?.datasetId===env.dataset?.datasetId&&env.config?.courseId===p.event.data.courseId&&env.config?'코스 검토 설정 연결':'코스 검토 설정 필요','project-status '+(env.config?.datasetId===env.dataset?.datasetId&&env.config?.courseId===p.event.data.courseId&&env.config?'confirmed':'stale')),note('연구용 · 실제 정확도 미인증'));
  if(env.dataset&&!matched)connectivity.append(btn('현재 한섭 데이터로 재검토',()=>update(P.changeSnapshot(p,env.dataset)),'primary'));
  if(!env.dataset||!env.config||env.config.courseId!==p.event.data.courseId||env.config.datasetId!==env.dataset?.datasetId)connectivity.append(btn('데이터 설정',env.openSettings));
  headline.append(title,connectivity);summary.append(headline);
  const roster=E('div',null,'project-roster');
  for(const [i,x] of p.runners.entries()){const v=runnerOverview(p,x),b=btn('',()=>{selectedRunner=x.runnerPlanId;selectedStep=workflowProgress(p,x).next;resetReference();draw()},'project-runner');b.setAttribute('aria-pressed',String(x.runnerPlanId===selectedRunner));const top=E('div',null,'project-runner-top'),bar=E('div',null,'bar'),fill=E('span');fill.style.width=(100*v.confirmed/v.total)+'%';bar.append(fill);top.append(E('span','주자 '+(i+1),'project-kicker'),E('span',v.ready?'채택 완료':v.stale?'재검토 '+v.stale:v.confirmed+'/'+v.total+' 확정','project-status '+(v.ready?'confirmed':v.stale?'stale':'draft')));b.append(top,E('strong',v.name),E('span',v.style+' · 필수 '+v.required+' · 덱 '+v.deck+'/6','project-runner-meta'),bar);roster.append(b)}
  if(p.runners.length<3)roster.append(btn('+ 주자 추가',async()=>{const n=P.addRunner(p);await save(P.upsert(collection,n));selectedRunner=n.runners.at(-1).runnerPlanId;selectedStep=2;resetReference();draw()},'project-add-runner'));
  summary.append(roster);root.append(summary);
  const layout=E('div',null,'project-layout'),nav=E('aside',null,'project-steps'),content=E('div',null,'project-content'),progress=workflowProgress(p,r);
  nav.setAttribute('aria-label','육성 진행 단계');nav.append(E('div','육성 진행 '+progress.confirmed+'/'+progress.total,'project-nav-heading'));
  for(const group of GROUPS){const block=E('section',null,'project-step-group');block.append(E('h3',group.label));for(const n of group.steps){const i=n-1,s=i===0?p.event:r.stages[i-1],b=btn('',()=>jump(n),'project-step');b.append(E('span',String(n).padStart(2,'0'),'project-step-number'),E('span',P.STEPS[i],'project-step-label'),E('span',labels[s.status],'project-status '+s.status));b.setAttribute('aria-current',selectedStep===n?'step':'false');block.append(b)}nav.append(block)}
  layout.append(nav,content);root.append(layout);
  const stage=selectedStep===1?p.event:r.stages[selectedStep-2],stageTitle=E('div',null,'project-stage-title'),stageLeft=E('div');stageLeft.append(E('div','STEP '+String(selectedStep).padStart(2,'0')+' / 14','project-kicker'),E('h2',P.STEPS[selectedStep-1]),E('span',r.stages[0].data?.label??'주자 미선택','muted'));
  stageTitle.append(stageLeft,E('span',labels[stage.status],'project-status '+stage.status));
  const actions=E('div',null,'project-stage-actions');if(selectedStep>1)actions.append(btn('← 이전',()=>jump(selectedStep-1)));if(selectedStep<14)actions.append(btn('다음 단계 →',()=>jump(selectedStep+1)));actions.append(btn('미완료 단계 이동',()=>jump(progress.next),'primary'));stageTitle.append(actions);content.append(stageTitle);
  const detail=E('section',null,'panel project-stage-body');
  if(selectedStep===1){detail.append(field('대회',choice(eventChoices,p.event.data.eventId,async v=>{const e=env.events.find(e=>e.id===v);if(!confirm('대회 변경 시 후속 설계가 재검토 상태가 된다. 변경할까?')){draw();return}resetReference();await update(P.changeEvent(p,e,env.scheduleSource))})),note(p.event.data.condition??'조건 미확정'));content.append(detail);return}
  if(selectedStep===2){const v=r.stages[0];detail.append(note(v.data?'현재: '+v.data.label+' · '+labels[v.status]:'육성할 캐릭터의 의상/카드까지 선택.'));if(!ds)detail.append(note('한섭 데이터가 없어 선택 불가. 데이터 설정에서 연결.'),btn('데이터 설정',env.openSettings));else detail.append(pick(ds.records.filter(x=>x.kind==='character'&&x.availability!=='unreleased'),'육성마 이름 또는 ID',async x=>{resetReference();await update(P.setCharacter(p,r.runnerPlanId,x,ds));selectedStep=3;draw()}));if(p.runners.length>1)detail.append(btn('이 주자 삭제',async()=>{if(!confirm('선택한 주자 계획을 삭제할까?'))return;const n=P.removeRunner(p,r.runnerPlanId);await save(P.upsert(collection,n));selectedRunner=n.runners[0].runnerPlanId;resetReference();draw()}));content.append(detail);return}
  if(selectedStep===3){const v=r.stages[1],ch=r.stages[0];detail.append(note(ch.data?.label??'먼저 주자 선택'),row(...Object.entries(styleLabel).map(([k,t])=>btn(t,async()=>{resetReference();await update(P.setStrategy(p,r.runnerPlanId,k));selectedStep=4;draw()},v.data?.strategy===k?'primary':''))));const card=ds?.records?.find(x=>x.id===ch.data?.cardId);if(card?.payload?.candidate?.aptitude)detail.append(note('원천 적성: '+JSON.stringify(card.payload.candidate.aptitude)));content.append(detail);return}
  if(selectedStep>=5&&selectedStep<=7){content.append(renderB02({p,r,env,step:selectedStep,update,btn,table,next:n=>jump(n)}));return}
  if(selectedStep>=8&&selectedStep<=9){content.append(renderB03({p,r,env,step:selectedStep,update,btn,table,next:n=>jump(n)}));return}
  if(selectedStep>=10&&selectedStep<=13){content.append(renderB04({p,r,env,step:selectedStep,update,btn,table,next:n=>jump(n)}));return}
  if(selectedStep===14){
   detail.append(renderHistory(p,env,update,btn,table));
   const future=E('details');future.append(E('summary','대회 준비 및 미래시 투자'),renderFuturePlan(p,env,btn,table));detail.append(future);
   detail.append(note('3명 모두 13단계에서 채택하면 실제 기록을 자동 연결. 연구값은 인증 성능이 아니며 전체 스킬을 임의로 누락하지 않는다.'));
   try{const input=projectRaceInputs(p,env.dataset,env.config);detail.append(table(['채택 주자','각질','기록','전체 스킬'],input.runners.map(x=>[x.name,styleLabel[x.strategy],x.buildId,x.skillIds.length])));if(input.limitations.length){detail.append(E('p','계산 차단: '+input.limitations.join(' / '),'error'),note('검토 스킬 및 엔진 제한 보완 전에는 전체 완성마 결과를 산출하지 않는다.'));content.append(detail);return}
    let entry=raceStates.get(p.projectId);if(!entry||entry.revision!==p.revision||entry.config!==env.config||entry.dataset!==env.dataset){entry?.state.worker?.terminate();entry?.strategy?.worker?.terminate();entry={revision:p.revision,config:env.config,dataset:env.dataset,state:createProjectRaceState(input)};raceStates.set(p.projectId,entry)}
    detail.append(renderRaceWorkspace({...env,event:input.event,projectState:entry.state,saveProjectRace:(out,label)=>update(P.saveSimulation(p,out,label,{config:env.config}))}));
    const builds=p.runners.map(x=>archiveBuild(p,x,x.observations.mainTrainingAttempts.find(a=>a.attemptId===x.stages[11].data.attemptId)));
    const candidates=[...new Map([...(env.archive?.builds??[]),...builds].map(b=>[b.id,b])).values()].filter(b=>b.server==='KR'&&b.skillsComplete&&b.datasetId===p.dataSnapshot.datasetId);
    if(!entry.strategy)entry.strategy=createProjectStrategyState(input.event,builds);
    const advanced=E('details');advanced.append(E('summary','복수 상대 편성 · 3인 조합 · 스탯 및 SP 개선 연구'),note('채택한 3명이 기본 비교군. 같은 데이터의 보관 후보를 추가 선택 가능. 실제 부족 스킬이나 스탯의 개선 방향을 기존 전략 API로 시험하며 자동 확정하지 않음.'),renderStrategyWorkspace({...env,event:input.event,archive:{...env.archive,builds:candidates},projectStrategyState:entry.strategy}));detail.append(advanced);
   }catch(e){detail.append(E('p',e.message,'error'),btn('데이터 설정',env.openSettings))}content.append(detail);return
  }
  if(selectedStep!==4){content.append(detail,note('B05 이후 개발 예정'));return}
  const ss=r.stages[2],goals=ss.data?.goals??[],byId=new Map(P.skillRecords(ds).map(x=>[x.id,x])),overview=skillGoalOverview(goals);
  detail.append(note((r.stages[0].data?.label??'주자 미선택')+' / '+(styleLabel[r.stages[1].data?.strategy]??'각질 미선택')+' · '+labels[ss.status]),note('스킬 구간과 우선순위를 직접 확정. 외부표는 연구 후보이며 필수 스킬로 자동 확정하지 않는다.'));
  if(!r.stages[1].data||!ds){detail.append(note('주자·각질·한섭 데이터부터 선택'));content.append(detail);return}
  const skillGrid=E('div',null,'project-skill-grid'),candidateColumn=E('div',null,'project-skill-column'),goalColumn=E('div',null,'project-skill-column');
  const totals=E('div',null,'project-skill-metrics');for(const [label,value] of [['필수',overview.tiers.required],['권장',overview.tiers.recommended],['선택',overview.tiers.optional],['검토 필요',overview.review]]){const m=E('div');m.append(E('span',label,'muted'),E('strong',value));totals.append(m)}
  detail.append(totals,note('표기 SP 합계 '+overview.sp+' · 미상 '+overview.unknownSP+'개 (할인·선행·진화 비용 미반영)'));candidateColumn.append(E('h3','추천 및 검색'));goalColumn.append(E('h3','확정할 목표 목록'));skillGrid.append(candidateColumn,goalColumn);detail.append(skillGrid);
  async function editGoals(next){await update(P.setGoals(p,r.runnerPlanId,next,ds))}
  function addGoal(rec,ext=null){if(goals.some(g=>g.skillId===rec.id))throw Error('이미 선택된 스킬');const evidence=ext?{source:reference.provenance.source,metric:reference.provenance.metric,sourceEffect:ext.sourceEffect,comparisonEligible:false,revision:reference.provenance.revision??null}:null;return editGoals([...goals,P.makeGoal(rec,{tier:'recommended',phase:P.skillPhaseHint(rec),reason:ext?'외부 효과값 연구 후보 · 구간과 주자 적합성 검토 필요':'사용자 선택 · 구간 및 필요성 검토',origin:ext?'external-research':'user',evidence})])}
  const sourceOpts=[['mirror','일섭 U-tools · 연구용'],...env.externalReports.filter(x=>x.meta.context.courseId===p.event.data.courseId&&x.meta.context.strategy===r.stages[1].data.strategy).map(x=>[x.meta.sourceId,x.meta.context.server+' '+x.meta.sourceId])],source=select(sourceOpts,'mirror');
  candidateColumn.append(row(field('연구 후보 출처',source),btn(referenceBusy?'조회 중…':'코스·각질별 후보 조회',()=>loadRank(p,r,source.value)),btn('수동 스킬 검색',()=>{const m=root.querySelector('.project-manual-picker');if(m){m.open=true;m.scrollIntoView({block:'nearest'})}})));
  if(referenceError)candidateColumn.append(E('p',referenceError,'error'));
  const rk=[p.projectId,r.runnerPlanId,p.event.data.courseId,r.stages[1].data.strategy,r.stages[0].data?.cardId,JSON.stringify(p.dataSnapshot)].join('|');
  if(P.currentData(p,env.dataset)&&r.stages[0].status==='confirmed'&&r.stages[1].status==='confirmed'&&p.event.data.courseId&&env.training&&env.extra){
   if(autoRankKey!==rk&&!referenceBusy){autoRankKey=rk;const preferred=env.externalReports.find(x=>x.meta.context.courseId===p.event.data.courseId&&x.meta.context.strategy===r.stages[1].data.strategy&&x.meta.context.server==='KR');queueMicrotask(()=>{if(active()?.revision===p.revision&&selectedRunner===r.runnerPlanId&&selectedStep===4)void loadRank(p,r,preferred?.meta.sourceId??'mirror')})}
   try{
    const ref=referenceKey===rk?reference:null,rec=recommendProjectSkills({dataset:env.dataset,training:env.training,extra:env.extra,courseId:p.event.data.courseId,strategy:r.stages[1].data.strategy,characterId:r.stages[0].data.cardId,reference:ref});
    const available=rec.rows.filter(x=>!x.already&&!goals.some(g=>g.skillId===x.skillId)),selected=new Set(),chosen=E('span'),body=E('div');
    const toGoal=x=>P.makeGoal(byId.get(x.skillId),{tier:x.tier,phase:x.phase,reason:x.reason,origin:x.external?'external-research':'user',evidence:x.external?{source:ref.provenance.source,metric:ref.provenance.metric,sourceEffect:x.external.sourceEffect,comparisonEligible:false,revision:ref.provenance.revision??null,automaticCandidate:true}: {automaticCandidate:true},prerequisites:x.prerequisites});
    function count(){chosen.textContent='선택 '+selected.size+'개'}
    const own=rec.rows.filter(x=>x.already);candidateColumn.append(panel('주자·코스·각질 자동 추천',note('필수 후보는 확정이 아니다. 순위 조건·실장·구간·진화 조건을 검토한 뒤 승인. '+(ref?'외부표 연결 · '+ref.provenance.server+' · '+ref.provenance.subset:'외부표 미연결 · 자체 조건 후보만 표시')),note('자체 기본·고유기: '+(own.map(x=>x.label).join(' / ')||'없음')),note('제외 '+rec.blocked.length+'개 · 후보 '+rec.rows.length+'개'),row(btn('필수·권장 후보 모두 선택',()=>{for(const x of available.filter(x=>x.tier!=='optional'&&x.phase!=='unknown'))selected.add(x.skillId);show()}),btn('선택 후보 목표에 추가',()=>editGoals([...goals,...available.filter(x=>selected.has(x.skillId)).map(toGoal)]),'primary'),chosen),body));
    const filter=select([['all','전체 구간'],...Object.entries(phaseLabel)],'all'),tierFilter=select([['all','전체 우선순위'],...Object.entries(tierLabel)],'all'),search=input('','추천 후보 이름 검색'),opts=E('div');body.append(row(filter,tierFilter),search,opts);
    function show(){count();opts.replaceChildren();const rows=available.filter(x=>(filter.value==='all'||x.phase===filter.value)&&(tierFilter.value==='all'||x.tier===tierFilter.value)&&(x.label+' '+x.skillId).toLowerCase().includes(search.value.toLowerCase()));opts.append(note('검색 '+rows.length+'개 · 상위 100개 표시'),table(['선택','후보','우선순위','구간','SP','실장','근거'],rows.slice(0,100).map(x=>{const ck=E('input');ck.type='checkbox';ck.checked=selected.has(x.skillId);ck.onchange=()=>{if(ck.checked)selected.add(x.skillId);else selected.delete(x.skillId);count()};return [ck,x.label,tierLabel[x.tier],phaseLabel[x.phase],x.sp,x.availability==='unknown'?'미확인':'출처상 실장',x.reason]})))}filter.onchange=show;tierFilter.onchange=show;search.oninput=show;show();
    const ex=E('details');ex.append(E('summary','제외 사유 집계'),table(['이유','건수'],Object.entries(rec.blocked.reduce((a,x)=>(a[x.reason]=(a[x.reason]??0)+1,a),{}))));candidateColumn.append(ex);
   }catch(e){candidateColumn.append(E('p',e.message,'error'))}
  }else candidateColumn.append(note('자동 추천은 일치하는 P03·육성·인자 인덱스, 주자·각질·코스 확정 후 제공.'));
  const picker=pick([...byId.values()].filter(x=>x.availability!=='unreleased'),'스킬 이름 / ID (계승 후보 포함)',x=>addGoal(x));picker.classList.add('project-skill-picker');const manual=E('details',null,'project-manual-picker');manual.append(E('summary','수동 스킬 검색'),picker);candidateColumn.append(manual);
  for(const [phase,pl] of Object.entries(phaseLabel)){const group=goals.filter(g=>g.phase===phase);if(!group.length)continue;const block=E('details',null,'project-goal-group');block.open=phase==='unknown'||group.some(g=>g.tier==='required');block.append(E('summary',pl+' · '+group.length+'개'));
   for(const g of group){const card=E('div',null,'project-skill-card'),tier=select(Object.entries(tierLabel),g.tier),ph=select(Object.entries(phaseLabel),g.phase),reason=input(g.reason,'필요성 근거'),pre=[...g.prerequisites],review=E('input');review.type='checkbox';review.checked=g.evidence?.availabilityReviewed===true;
    const rec=byId.get(g.skillId),raw=rec?.payload?.candidate,preBox=E('div'),preDetails=E('details');
    function drawPre(){preBox.replaceChildren(...pre.map(id=>row(E('span',byId.get(id)?.name??id),btn('제거',()=>{pre.splice(pre.indexOf(id),1);drawPre()}))))}drawPre();preDetails.append(E('summary','선행 스킬 선택'),pick([...byId.values()].filter(x=>x.id!==g.skillId&&x.availability!=='unreleased'),'선행 스킬 이름 검색',x=>{if(!pre.includes(x.id)){pre.push(x.id);drawPre()}}),preBox);
    card.append(E('strong',g.label),raw?.desc_ko?note(raw.desc_ko):E('span'),note((g.availability==='unknown'?'실장 미확인':g.availability==='released'?'출처상 실장':'미실장')+' · SP '+(g.sp??'미상')+(g.inheritedFrom?' · 계승 후보':'')+(g.conditionConflict?' · 조건 충돌':'')),row(field('우선순위',tier),field('발동 구간',ph)),field('필요성 근거',reason),preDetails,add(E('label'),review,document.createTextNode(' 실제 한섭 습득 가능 여부를 확인함')),row(btn('수정 저장',()=>editGoals(goals.map(x=>x.skillId===g.skillId?{...g,tier:tier.value,phase:ph.value,reason:reason.value,prerequisites:pre,evidence:{...(g.evidence??{}),availabilityReviewed:review.checked}}:x))),btn('삭제',()=>editGoals(goals.filter(x=>x.skillId!==g.skillId)))));block.append(card)}
   goalColumn.append(block)}
  goalColumn.append(note('필수 '+goals.filter(g=>g.tier==='required').length+' / 권장 '+goals.filter(g=>g.tier==='recommended').length+' / 선택 '+goals.filter(g=>g.tier==='optional').length),btn('목표 스킬 확정',async()=>{await update(P.setGoals(p,r.runnerPlanId,goals,env.dataset,{confirm:true}));jump(5)},'primary'),btn('5단계 본육성 덱',()=>jump(5)),note('본육성 덱 및 인자 설계로 연결.'));
  content.append(detail)
 }
 render();if(!collection)void load().then(draw).catch(draw);return root
}
export {renderProjects};

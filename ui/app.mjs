
import {validateArchive,exportArchive,importArchive} from '../records/archive.mjs';
import {optimizeParents,planGrandparents} from '../optimizer/inheritance.mjs';
import * as M from './model.mjs';
import * as Store from './storage.mjs';
import {analyze} from '../apps/trainer.mjs';
import {joinReference} from '../apps/utools-public-reference.mjs';
import {loadCatalogs} from './public-catalog.mjs';
import {cachedReference} from './reference-cache.mjs';
import {referenceRows,validateExternal} from './external-local.mjs';
import {renderRaceWorkspace,configureEventRace} from './race-workspace.mjs';
import {renderStrategyWorkspace,configureEventStrategy} from './strategy-workspace.mjs';
import {renderRecommendations} from './recommend-workspace.mjs';
import {renderProjects} from './project-workspace.mjs';
import {events,eventStatus,nextEvent,source as scheduleSource} from './event-schedule.mjs';
import {skillCoverage} from '../apps/skill-coverage.mjs';
import {compareArchivedPrediction,compareResearchSession} from '../records/compare.mjs';
import {readDirectory,readSelectedFiles,chooseDirectory} from './data-folder.mjs';
import {prepareBrowserBundle} from './online-data.mjs';
const $=id=>document.getElementById(id),main=$('main'),nav=$('nav'),notice=$('notice');
const tabs=[['홈','⌂'],['대회','♜'],['도감','▤'],['계산실','∑'],['육성','♧'],['미래시','◷'],['기록','▣'],['데이터 설정','⚙']];
let projectEventId=null,trainingAdvanced=false,selectedEventId=nextEvent()?.id??events[0].id,eventSection='reference',eventWorkspace='race',publicCatalogs={},catalogBusy=false,catalogError=null,externalReports=[];
const displayDataset=server=>datasets[server]??publicCatalogs[server]??null;
let active='홈',sub='builds',archive,schema,storageOK=true,report=null,datasets={},datasetServer='KR',search={query:'',kind:'',availability:'',offset:0,limit:30},edit=null,trainerFiles={},trainerResult=null,researchFiles={},researchBusy=false,reportRowSort='value',plannerAction='P09.targets',plannerInput=null,plannerResult=null,plannerResultAction=null,plannerBusy=false,folderHandle=null,folderInfo=null,folderBusy=false,activeBundle=null,roomReport=null,roomResult=null;
const names={character:'육성마',skill:'스킬',support:'서포트',course:'코스',event:'대회',scenario:'시나리오',inheritance:'계승',rule:'규칙'};
const modes={CM:'챔미',LOH:'말오스',ROOM:'룸매치'},strategies={front:'도주',pace:'선행',late:'선입',end:'추입'},avail={released:'출처상 실장',unreleased:'미실장',unknown:'미확인'};
const E=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined&&value!==null)n.textContent=String(value);if(cls)n.className=cls;return n};
const add=(p,...children)=>{p.append(...children.filter(x=>x!==null&&x!==undefined));return p};
const row=(...x)=>add(E('div',null,'row'),...x);
const grid=(...x)=>add(E('div',null,'grid'),...x);
const panel=(title,...x)=>add(E('section',null,'panel'),E('h3',title),...x.map(y=>typeof y==='string'?E('p',y,'muted'):y));
const metric=(t,v)=>panel(t,E('div',v,'big'));
const note=t=>E('p',t,'muted');
const button=(t,fn,cls='')=>{const b=E('button',t,cls);b.type='button';b.onclick=async()=>{try{await fn()}catch(e){status(e.message,true)}};return b};
function status(t,err=false){notice.textContent=t;notice.className='notice'+(err?' error':'')}
function go(t){active=t;edit=null;render();window.scrollTo(0,0)}
function table(headers,rows){const wrap=E('div',null,'scroll'),t=E('table'),h=E('thead'),b=E('tbody'),head=E('tr');headers.forEach(x=>head.append(E('th',x)));h.append(head);for(const row of rows){const tr=E('tr');for(const cell of row){const td=E('td');if(cell instanceof Node)td.append(cell);else td.textContent=String(cell??'—');tr.append(td)}b.append(tr)}t.append(h,b);return add(wrap,t)}
function toggle(items,value,fn){const wrap=E('div',null,'tabs');for(const [v,label] of items){const b=button(label,()=>fn(v));b.setAttribute('aria-pressed',String(v===value));wrap.append(b)}return wrap}
function field(label,name,value='',type='text',opts=null){const wrap=E('div',null,'field'),lab=E('label',label),uid='f-'+name+'-'+Math.random().toString(36).slice(2);lab.htmlFor=uid;const input=E(opts?'select':type==='textarea'?'textarea':'input');input.id=uid;input.name=name;if(opts){for(const [v,t] of opts){const o=E('option',t);o.value=v;input.append(o)}}else if(type!=='textarea'){input.type=type;if(type==='number'){input.min='0';input.step='any'}}if(type==='checkbox')input.checked=!!value;else input.value=value??'';return add(wrap,lab,input)}
const opts=(o,blank=true)=>[...(blank?[['','미상']]:[]),...Object.entries(o)];
const fgrid=(...x)=>add(E('div',null,'formgrid'),...x);
const fm=(...x)=>{const form=E('form');form.onsubmit=e=>e.preventDefault();return add(form,...x)};
const values=form=>{const o={};for(const x of form.elements){if(!x.name)continue;o[x.name]=x.type==='checkbox'?x.checked:x.value}return o};
const fmt=x=>Number.isFinite(x)?x.toFixed(3):'—';
const iso=x=>x?new Date(x).toISOString():null;
const localDT=x=>x?new Date(new Date(x).getTime()-new Date(x).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
const labelBuild=id=>archive.builds.find(x=>x.id===id)?.characterLabel??id;
const labelEvent=id=>archive.events.find(x=>x.id===id)?.title??id;
function download(value,filename){const url=URL.createObjectURL(new Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/json'}));const a=E('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function upload(label,fn){const wrap=E('div',null,'field'),lab=E('label',label),input=E('input');input.type='file';input.accept='.json,application/json';input.setAttribute('aria-label',label);input.onchange=async()=>{try{const file=input.files?.[0];if(!file)return;if(file.size>50_000_000)throw Error('50MB 초과');await fn(JSON.parse(await file.text()));if(!notice.classList.contains('error'))status(label+' 완료');render()}catch(e){status(e.message,true)}};return add(wrap,lab,input)}
async function persist(key,value){if(!storageOK){status('브라우저 저장 불가: JSON 백업 필요',true);return false}try{await Store.set(key,value);return true}catch(e){status('저장 실패: '+e.message+' · JSON 백업 필요',true);return false}}
async function commitArchive(next){archive=next;const ok=await persist('archive',next);if(ok)status('개인 기록 로컬 저장 완료');}

async function reloadFolder(request=false){
 if(folderBusy||!folderHandle)return;
 folderBusy=true;
 try{
  const info=await readDirectory(folderHandle,{request});await applyBundle(info);
 }finally{folderBusy=false}
}
async function applyBundle(info,{filePicker=false}={}){
  if(!storageOK)throw Error('저장소 오류 · 기존 데이터 유지');
  const entries={},ds={...datasets},tf={...trainerFiles},rf={...researchFiles};let nextReport=report;
  for(const [key,value] of Object.entries(info.loaded)){
   let x=value,cacheKey;
   if(key==='KR'||key==='JP'){if(info.bundle.sourceSetSha256)x={...x,bundleSourceSetSha256:info.bundle.sourceSetSha256,bundleOutputSetSha256:info.bundle.outputSetSha256};ds[key]=x;cacheKey='dataset:'+key}
   else if(key==='config'){rf.config=x;cacheKey='research-config'}
   else if(key==='report'){nextReport=x;cacheKey='report'}
   else{tf[key]=x;cacheKey='training:'+key}
   entries[cacheKey]=x;
  }
  if(activeBundle?.verifiedBundle&&!info.bundle.verifiedBundle)throw Error('검증 묶음에서 구형 파일로 자동 전환 금지 · 기존 캐시 유지');
  if(activeBundle?.asOf&&info.bundle.asOf<activeBundle.asOf)throw Error('이전 기준일 데이터로 자동 교체 금지 · 기존 캐시 유지');
  if(rf.config&&rf.config.datasetId!==ds.KR.datasetId){entries['research-config:previous']=rf.config;rf.config=null;entries['research-config']=null;info.errors.push('J02 설정 데이터셋 불일치 · 재검토 필요')}
  if((info.bundle.sourceSetSha256&&activeBundle?.sourceSetSha256!==info.bundle.sourceSetSha256)||(activeBundle?.outputSetSha256&&activeBundle.outputSetSha256!==info.bundle.outputSetSha256)){if(rf.config){entries['research-config:previous']=rf.config;rf.config=null;entries['research-config']=null;info.errors.push('원천 또는 정규화 결과 변경 · J02 재검토 필요. 기존 설정 별도 보존')}}
  if(info.external?.present)entries['external-reports']=info.external.reports;
  entries['active-data-bundle']=info.bundle;
  if(filePicker)entries['data-folder']=null;
  await Store.setMany(entries);
  if(filePicker)folderHandle=null;
  datasets=ds;trainerFiles=tf;researchFiles=rf;report=nextReport;activeBundle=info.bundle;
  if(info.external?.present)externalReports=info.external.reports;
  folderInfo={name:info.folder,loaded:Object.keys(info.loaded),missing:info.missing,errors:info.errors};
  status(info.errors.length?'데이터 묶음 연결 · 선택 자료 검토 필요':'데이터 묶음 검증 및 캐시 저장 완료',!!info.errors.length);
}
let onlineAttempted=false,onlineBusy=false,onlineMessage='';
function hasTrainingData(){return datasets.KR?.type==='dataset'&&trainerFiles.training?.server==='KR'&&trainerFiles.training.asOf===datasets.KR.asOf?.slice(0,10)&&trainerFiles.extra?.asOf===trainerFiles.training.asOf&&!!trainerFiles.training.characters&&!!trainerFiles.training.supports&&!!trainerFiles.training.skillSources&&!!trainerFiles.extra.shared?.factors&&!!trainerFiles.extra.shared?.scenarios}
async function connectOnlineData(){
 if(folderBusy||onlineBusy)return;
 if(hasTrainingData()&&datasets.KR.asOf.slice(0,10)>='2026-12-17'){status('육성 분석 데이터 연결됨');return}
 onlineAttempted=true;onlineBusy=true;folderBusy=true;
 const progress=t=>{onlineMessage=t;status(t);for(const el of document.querySelectorAll('.online-data-status'))el.textContent=t};
 try{progress('한섭 분석 데이터 자동 연결 시작');const info=await prepareBrowserBundle({onProgress:progress});await applyBundle(info,{filePicker:true});onlineMessage='분석 데이터 연결 완료';}
 catch(e){onlineMessage='자동 연결 실패: '+e.message;status(onlineMessage,true)}
 finally{onlineBusy=false;folderBusy=false;if(active==='육성'||active==='데이터 설정'||active==='홈')render()}
}
function autoConnectTraining(){if(!hasTrainingData()&&!onlineAttempted&&!folderBusy&&storageOK){onlineAttempted=true;queueMicrotask(()=>void connectOnlineData())}}
function folderPanel(){
 const p=panel('데이터 연결 · 최초 1회',note(folderInfo?'연결: '+folderInfo.name+' / '+folderInfo.loaded.join(', '):folderHandle?'저장된 폴더 · 권한 확인 필요':'PC 폴더 또는 모바일 JSON 파일을 연결하면 이 기기에 저장.'));
 const auto=button(onlineBusy?'연결 중…':hasTrainingData()?'분석 데이터 검토본 갱신':'분석 데이터 자동 연결',connectOnlineData,'primary');auto.disabled=onlineBusy||(hasTrainingData()&&datasets.KR.asOf.slice(0,10)>='2026-12-17');p.append(auto,E('p',hasTrainingData()?'육성 분석 데이터 연결 완료':onlineMessage||'모바일에서 원천 데이터를 직접 받아 검증하고 기기에 저장. PC 불필요.','muted online-data-status'));if(typeof showDirectoryPicker==='function')p.append(row(button('폴더 연결',async()=>{folderHandle=await chooseDirectory();await persist('data-folder',folderHandle);await reloadFolder(true);render()},'primary'),button('새로고침',async()=>{if(!folderHandle)throw Error('폴더 먼저 연결');await reloadFolder(true);render()}),button('연결 해제',async()=>{folderHandle=null;folderInfo=null;await Store.remove('data-folder');render()})));
 const picker=E('input');picker.type='file';picker.accept='.json,application/json';picker.multiple=true;picker.setAttribute('aria-label','정규화 데이터 JSON 여러 파일 선택');const fileStatus=note('단일 umaking-data-bundle.json 파일 하나를 선택하거나, 기존 data-bundle.json 및 정규화 JSON 5개를 함께 선택. 파일은 서버에 전송하지 않음.');const apply=button('선택 파일 검증·저장',async()=>{if(folderBusy)throw Error('데이터 처리 중');if(!picker.files?.length)throw Error('파일부터 선택해');folderBusy=true;try{await applyBundle(await readSelectedFiles(picker.files),{filePicker:true});render()}finally{folderBusy=false}},'primary');p.append(E('h3','모바일 · 파일 연결'),fileStatus,picker,apply);
 if(activeBundle){p.append(note('원천 기준일 '+(datasets.KR?.rawSourceAsOf??activeBundle.asOf)+' · 검토본 기준일 '+activeBundle.asOf+' · '+(activeBundle.verifiedBundle?'23개 원천 지문 및 출력 파일 확인':'구형 묶음 · 기준일/ID 일치만 확인')+' · 공식 패치 미인증'),table(['스킬','육성마','서포트','코스','대회'],[[...['skill','character','support','course','event'].map(k=>activeBundle.counts[k])]]),table(['분류','출처상 실장','미확인','미실장'],Object.entries(activeBundle.byKind??{}).map(([k,v])=>[({skill:'스킬',character:'육성마',support:'서포트'})[k],v.released,v.unknown,v.unreleased])));}
 if(folderInfo?.missing?.length)p.append(note('없는 선택 파일: '+folderInfo.missing.join(', ')));
 if(folderInfo?.errors?.length)p.append(E('p',folderInfo.errors.join(' / '),'error'));
 p.append(note('자동 연결 실패 시 수동 대안: PC에서 최초 실행: python tools/ingest/prepare_online.py C:/UmakingData · 이후 이 폴더 1회 연결. 한국 마신표 변환 JSON은 external 하위 폴더에 두면 자동 읽기. 원천 외부 전송 없음.'));
 return p;
}


function datasetPicker(form,kind,fieldName,{single=false,labelField=null,max=null}={}){
 const wrap=E('div',null,'panel'),input=E('input'),list=E('div',null,'picker-list');
 input.placeholder=(names[kind]??kind)+' 이름 또는 ID 검색';input.setAttribute('aria-label',input.placeholder);
 function update(){
  const server=form.querySelector('[name=server]')?.value??'KR';
  const found=M.searchDataset(displayDataset(server),{query:input.value,kind,limit:20});
  list.replaceChildren(note(found.total+'개 · 상위 20개 표시'));
  for(const x of found.rows){
   const target=form.querySelector('[name='+fieldName+']');
   const ids=(target?.value??'').split(/[,\n]/).map(v=>v.trim()).filter(Boolean);
   const selected=single?target?.value===x.id:ids.includes(x.id);
   const choose=button(selected?'선택 해제':'선택',()=>{
    if(!target)return;
    if(single){target.value=selected?'':x.id;if(labelField){const el=form.querySelector('[name='+labelField+']');if(el)el.value=selected?'':x.name}}
    else{if(!selected&&max!==null&&ids.length>=max)throw Error('최대 '+max+'개');target.value=(selected?ids.filter(id=>id!==x.id):[...ids,x.id]).join(', ')}
    update();
   });
   list.append(row(E('span',x.name+' · '+(avail[x.availability]??x.availability)),choose));
  }
 }
 input.oninput=update;form.querySelector('[name=server]')?.addEventListener('change',update);
 wrap.append(E('h3',(names[kind]??kind)+' 선택'),input,list);update();return wrap;
}

function contextFields(x={}){return fgrid(field('서버','server',x.server||'KR','text',opts({KR:'한섭',JP:'일섭'},false)),field('코스명','courseLabel',x.courseLabel),field('코스 ID','courseId',x.courseId),field('거리 m','distanceM',x.distanceM,'number'),field('마장','surface',x.surface,'text',opts({turf:'잔디',dirt:'더트'})),field('방향','direction',x.direction,'text',opts({left:'좌',right:'우',straight:'직선'})),field('날씨','weather',x.weather),field('마장 상태','ground',x.ground),field('계절','season',x.season),field('출전 수','fieldSize',x.fieldSize,'number'),field('패치 ID','patchId',x.patchId),field('데이터셋 ID','datasetId',x.datasetId))}
function recordForm(kind,old=null){
 const x=old??{},form=fm(),notes=field('메모','notes',x.notes,'textarea');
 if(kind==='builds')form.append(fgrid(field('육성마 이름','characterLabel',x.characterLabel),field('캐릭터 ID','characterId',x.characterId),field('서버','server',x.server||'KR','text',opts({KR:'한섭',JP:'일섭'},false)),field('육성일','trainedOn',x.trainedOn,'date'),field('각질','strategy',x.strategy,'text',opts(strategies)),field('평가점','evaluation',x.evaluation,'number'),...['speed','stamina','power','guts','wisdom'].map((k,i)=>field(['스피드','스태미나','파워','근성','지능'][i],k,x.stats?.[k],'number')),...['surface','distance','strategy'].map((k,i)=>field(['마장 적성','거리 적성','각질 적성'][i],'apt_'+k,x.aptitudes?.[k],'text',opts(Object.fromEntries('SABCDEFG'.split('').map(c=>[c,c]))))),field('시나리오 ID','scenarioId',x.scenarioId),field('패치 ID','patchId',x.patchId),field('데이터셋 ID','datasetId',x.datasetId),field('스킬 ID (쉼표/줄바꿈)','skillIds',x.skillIds?.join(', '),'textarea'),field('스킬 이름','skillLabels',x.skillLabels?.join(', '),'textarea'),field('스킬 전체 확인','skillsComplete',x.skillsComplete,'checkbox'),field('서포트 ID','supportIds',x.supportIds?.join(', ')),field('부모 기록 ID','parentBuildIds',x.parentBuildIds?.join(', '))));
 if(kind==='events')form.append(fgrid(field('대회명','title',x.title),field('모드','mode',x.mode||'CM','text',opts({CM:'챔미',LOH:'말오스'},false)),field('시작일','startsOn',x.startsOn,'date'),field('종료일','endsOn',x.endsOn,'date'),field('상태','status',x.status||'unknown','text',opts({planned:'예정',completed:'종료',unknown:'미상'},false)),field('게임 이벤트 ID','gameEventId',x.gameEventId)),contextFields(x.context));
 if(kind==='sessions')form.append(fgrid(field('세션명','title',x.title),field('종류','kind',x.kind||'ROOM','text',opts(modes,false)),field('관련 대회 (선택)','eventId',x.eventId,'text',[['','독립 세션'],...archive.events.map(v=>[v.id,v.title])]),field('시작 시각','startedAt',localDT(x.startedAt),'datetime-local'),field('표본 유형','sampling',x.sampling||'historical','text',opts({historical:'과거',exploratory:'탐색',controlled:'통제'},false)),field('검증 분리','split',x.split||'none','text',opts({none:'없음',calibration:'보정',holdout:'독립 검증'},false)),field('실험 계획','plan',x.plan,'textarea')),note('관련 대회가 있으면 해당 대회 조건을 사용한다.'),contextFields(x.context));
 let entries=[];
 if(kind==='races'){
  form.append(fgrid(field('세션','sessionId',x.sessionId,'text',[['','선택'],...archive.sessions.map(v=>[v.id,v.title])]),field('관측 시각','observedAt',localDT(x.observedAt),'datetime-local'),field('라운드','round',x.round),field('결과','outcome',x.outcome||'completed','text',opts({completed:'완주',abandoned:'중단',unknown:'미상'},false)),field('출전마 전원 기록','rosterComplete',x.rosterComplete,'checkbox'),field('착순 전원 기록','resultComplete',x.resultComplete,'checkbox')));
  const holder=E('div',null,'stack');const addEntry=(v={own:true})=>{const card=E('div',null,'panel'),f=fgrid(field('보관 육성마','buildId',v.buildId,'text',[['','직접 입력'],...archive.builds.map(b=>[b.id,b.characterLabel])]),field('표시 이름','characterLabel',v.characterLabel),field('캐릭터 ID','characterId',v.characterId),field('내 말','own',v.own,'checkbox'),field('팀 ID','teamId',v.teamId),field('각질','strategy',v.strategy,'text',opts(strategies)),field('컨디션','condition',v.condition,'text',opts({great:'최상',good:'양호',normal:'보통',bad:'나쁨',awful:'최악'})),field('착순','rank',v.rank,'number'),field('완주 초','finishTimeS',v.finishTimeS,'number'),field('선두와 마신','marginFromWinnerLengths',v.marginFromWinnerLengths,'number'),field('점수','points',v.points,'number'));const item={card,f,slotId:v.slotId??'slot:'+crypto.randomUUID()};entries.push(item);card.append(f,button('출전마 제거',()=>{entries=entries.filter(q=>q!==item);card.remove()},'danger'));holder.append(card)};
  (x.entries?.length?x.entries:[{own:true}]).forEach(addEntry);form.append(holder,button('출전마 추가',()=>addEntry({own:false})));
 }
 if(kind==='competitions'){
  form.append(fgrid(field('대회','eventId',x.eventId,'text',[['','선택'],...archive.events.map(v=>[v.id,v.title])]),field('기록 시각','recordedAt',localDT(x.recordedAt),'datetime-local'),field('그룹','division',x.division),field('단계','stage',x.stage),field('최종 순위','placement',x.placement,'number'),field('칭호','titleAwarded',x.titleAwarded),field('점수','points',x.points,'number'),field('경기 수','racesPlayed',x.racesPlayed,'number'),field('승리 수','racesWon',x.racesWon,'number')));
  const list=E('div',null,'stack');for(const b of archive.builds){const label=E('label'),cb=E('input');cb.type='checkbox';cb.value=b.id;cb.checked=x.buildIds?.includes(b.id)??false;label.append(cb,document.createTextNode(' '+b.characterLabel));list.append(label)}form.append(E('h3','출전 육성마'),list);form._buildList=list;
 }
 if(kind==='builds'){form.append(datasetPicker(form,'character','characterId',{single:true,labelField:'characterLabel'}),datasetPicker(form,'skill','skillIds'),datasetPicker(form,'support','supportIds',{max:6}));}
 form.append(notes,row(button(old?'수정 저장':'기록 추가',async()=>{
  const f=values(form);for(const k of ['startedAt','observedAt','recordedAt'])if(k in f)f[k]=iso(f[k]);
  if(kind==='races')f.entries=entries.map(q=>({...values(q.f.querySelectorAll?{elements:q.f.querySelectorAll('input,select,textarea')}:q.f),slotId:q.slotId}));
  if(kind==='competitions')f.buildIds=[...form._buildList.querySelectorAll('input:checked')].map(c=>c.value);
  const rec=M.makeRecord(kind,f,archive,old?.id);
  const next=M.changeArchive(archive,schema,kind,rec);await commitArchive(next);edit=null;render();
 },'primary'),button('취소',()=>{edit=null;render()})));return form;
}
const categories={builds:'육성마',events:'대회',competitions:'최종 성적',sessions:'룸매치·세션',races:'개별 레이스'};
function recTitle(kind,x){return kind==='builds'?x.characterLabel:kind==='events'||kind==='sessions'?x.title:kind==='competitions'?labelEvent(x.eventId):archive.sessions.find(s=>s.id===x.sessionId)?.title??x.id}
function recDetail(kind,x){if(kind==='builds')return (strategies[x.strategy]??'각질 미상')+' · '+(x.evaluation??'평가 미상');if(kind==='events')return modes[x.mode]+' · '+(x.startsOn??'일정 미상');if(kind==='sessions')return modes[x.kind]+' · '+x.sampling;if(kind==='competitions')return '순위 '+(x.placement??'미상')+' · 점수 '+(x.points??'미상');return x.entries.length+'명 기록 · '+x.entries.filter(e=>e.own).map(e=>e.rank??'미상').join(',')}

function coveragePanel(d){
 const p=panel('스킬 변환 지원 현황',note('개별 검토 통과 수만 집계. 실제 한섭 인증 및 전체 발동 정확도와 다름.'));
 const fieldSize=field('다인 출전 수','fieldSize','9','text',[['9','챔미 9인'],['12','말오스 12인']]),result=E('div'),filter=field('상태','state','','text',[['','전체'],['soloReady','단독·다인 검토 통과'],['multiOnly','다인 전용'],['blockedReview','검토 차단'],['unreviewed','미검토'],['conflict','조건 충돌'],['unreleased','미실장']]),q=field('이름 또는 ID','query'),stateLabels={soloReady:'단독·다인 통과',multiOnly:'다인 전용',blockedReview:'검토 차단',unreviewed:'미검토',conflict:'조건 충돌',unreleased:'미실장'};
 let offset=0;
 function draw(){
  try{const z=skillCoverage(d,researchFiles.config,Number(fieldSize.querySelector('select').value)),c=z.counts;
   const k=filter.querySelector('select').value,query=q.querySelector('input').value.trim().toLowerCase();
   const rows=z.rows.filter(x=>(!k||x.state===k)&&(!query||(x.name+' '+x.id).toLowerCase().includes(query)));
   const ready=c.soloReady+c.multiOnly,den=c.total-c.unreleased;
   const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,12);
   result.replaceChildren(grid(metric('전체 스킬 후보',c.total),metric('검토 통과',ready),metric('미검토',c.unreviewed),metric('한섭 실장 확인 후보',c.released)),note('다인 검토 통과 / 미실장 제외 후보: '+(den?((ready/den)*100).toFixed(2)+'%':'—')+' · 검토 코스 '+(z.courseId??'없음')+' · '+z.fieldSize+'인 · 미실장 '+c.unreleased+' · 충돌 '+c.conflict+' · 검토 차단 '+c.blockedReview),z.error?E('p',z.error,'error'):note('원천 실장 표기/연구 검토만 집계'),grid(panel('조건별 고유 스킬 수',table(['조건','개수'],top(z.conditionFrequency))),panel('효과별 고유 스킬 수',table(['코드','개수'],top(z.effectFrequency)))),note(rows.length+'건 · '+(rows.length?offset+1:0)+'~'+Math.min(rows.length,offset+40)),table(['스킬','상태','이유'],rows.slice(offset,offset+40).map(x=>[x.name+' ('+x.id+')',stateLabels[x.state],x.reason])),row(button('이전',()=>{offset=Math.max(0,offset-40);draw()}),button('다음',()=>{if(offset+40<rows.length)offset+=40;draw()}),button('전체 지원 현황 JSON',()=>download(z,'umaking-skill-coverage.json'))));
  }catch(e){result.replaceChildren(E('p',e.message,'error'))}
 }
 for(const el of [fieldSize,filter,q])el.querySelector('input,select').onchange=()=>{offset=0;draw()};
 p.append(fgrid(fieldSize,filter,q),result);draw();return p;
}
function roomComparisonPanel(){
 const p=panel('룸매치 예측 대조',note('실제 기록과 연구값의 차이를 별도 집계. 인증되지 않은 연구를 독립 정확도 검증으로 승격하지 않는다.'));
 const result=E('div');
 const prediction=field('기존 예측 기록','prediction','','text',[['','선택'],...archive.predictions.map(x=>[x.id,x.id+' / '+x.protocol])]);
 const session=field('통제 룸매치','session','','text',[['','선택'],...archive.sessions.filter(x=>x.kind==='ROOM'&&x.sampling==='controlled').map(x=>[x.id,x.title+' / '+x.split])]);
 function draw(out){
  roomResult=out;const fmtPct=x=>x==null?'—':(100*x).toFixed(1)+'%';
  result.replaceChildren(note(out.status+' · '+out.split+' · 승인된 실제 정확도 아님'),grid(metric('비교 가능 경기',out.sampleCount),metric('착순 절대오차',fmt(out.meanRankMAE)),metric('1착 Brier',fmt(out.winnerBrier)),metric('평균 1착 비율 오차',fmtPct(out.meanWinRateError))),table(['주자 ID','예측 1착','실측 1착','예측 평균착순','실측 평균착순','착순 MAE'],out.rows.map(x=>[x.runnerId,fmtPct(x.predictedWin),fmtPct(x.observedWin),fmt(x.predictedRank),fmt(x.observedRank),fmt(x.rankMAE)])),note('제외 '+out.excluded.length+'경기'),table(['레이스','제외 사유'],out.excluded.map(x=>[x.raceId,x.reasons.join(' / ')])),note(out.limitations.join(' · ')),button('대조 결과 백업',()=>download(out,'umaking-room-comparison.json')));
 }
 p.append(upload('P15 예측 기록 JSON (단일 객체)',async x=>{if(!x||typeof x.id!=='string')throw Error('예측 기록 객체 필요');if(archive.predictions.some(p=>p.id===x.id))throw Error('동일 예측 ID 존재');await commitArchive(M.changeArchive(archive,schema,'predictions',x))}),prediction,button('기존 예측 대조',()=>draw(compareArchivedPrediction(archive,prediction.querySelector('select').value)),'primary'),upload('T04 연구 결과 JSON',x=>{if(x?.type!=='umakingTeamResearch'||x.simulationReady!==false||x.patchId!==null)throw Error('T04 연구 보고서 필요');roomReport=x;roomResult=null}),note(roomReport?'연구 보고서 로드됨':'연구 보고서 미로드'),session,button('탐색적 연구 대조',()=>{if(!roomReport)throw Error('연구 보고서 필요');draw(compareResearchSession(archive,session.querySelector('select').value,roomReport))}),result);
 if(roomResult)draw(roomResult);return p;
}

function renderRecords(){
 if(!archive||!schema){main.append(panel('기록 모듈','스키마 초기화 실패. 새로고침 필요.'));return}
 const a=M.archiveSummary(archive);
 main.append(grid(metric('육성마',a.builds),metric('대회',a.events),metric('레이스',a.races)),panel('개인 기록 · 기기 내부',row(button('JSON 백업',()=>download(exportArchive(archive,schema),'umaking-archive.json'),'primary'),upload('JSON 복원',async x=>{const next=importArchive(JSON.stringify(x),schema);if(!confirm('현재 기록을 가져온 파일로 교체할까? 기존 기록은 먼저 백업해.'))throw Error('복원 취소');await commitArchive(next)})),note('백업을 보관해. 브라우저 데이터 삭제·기기 변경 시 기록이 사라질 수 있음.')));
 main.append(toggle(Object.entries(categories),sub,v=>{sub=v;edit=null;render()}));
 const p=panel(categories[sub],button('새 기록',()=>{edit={kind:sub,old:null};render()},'primary'));
 if(edit?.kind===sub)p.append(recordForm(sub,edit.old));
 const rows=archive[sub];if(!rows.length)p.append(note('등록된 기록 없음'));
 else p.append(table(['기록','내용','관리'],rows.slice().reverse().map(x=>[recTitle(sub,x),recDetail(sub,x),row(button('수정',()=>{edit={kind:sub,old:x};render()}),button('삭제',async()=>{if(!confirm('이 기록을 삭제할까?'))return;await commitArchive(M.changeArchive(archive,schema,sub,x,true));render()},'danger'))])));
 main.append(p);
 if(sub==='sessions')main.append(roomComparisonPanel());
 if(sub==='sessions')for(const s of archive.sessions){const z=M.sessionSummary(archive,s.id);main.append(panel(s.title+' · 실제 관측',note('완료 '+z.completedRaces+'경기 / 전원 착순 '+z.completeResults+'경기'),table(['육성마','착순 표본','승률','평균 착순'],z.builds.map(b=>[labelBuild(b.buildId),b.rankKnown,b.winRate===null?'—':(100*b.winRate).toFixed(1)+'%',fmt(b.meanRank)]))))}
}
function renderDex(){
 main.append(catalogPanel());const d=displayDataset(datasetServer);main.append(panel('데이터 도감',upload('P03 KR/JP dataset JSON',async x=>{if(activeBundle)throw Error('연결된 데이터 묶음 보호: 전체 폴더를 갱신해야 함');const ds=M.assertDataset(x);datasets[ds.server]=ds;datasetServer=ds.server;search.offset=0;await persist('dataset:'+ds.server,ds)}),note('공개 도감은 자동 로딩. 전체 엔진 데이터는 로컬 연결 우선. 미확인 실장 상태 그대로 표시.')),toggle([['KR','한섭'],['JP','일섭 미래시']],datasetServer,v=>{datasetServer=v;search.offset=0;render()}));
 if(!d){main.append(panel('데이터 없음','데이터마스터의 정규화 JSON을 가져오면 검색 가능.'));return}
 if(!d.catalogOnly)main.append(coveragePanel(d));else main.append(panel('공개 도감 전용',note('표시 및 검색 전용. 연구 엔진·공식 패치·지원율 계산에 사용하지 않음.')));
 const box=panel(d.datasetId,note('패치: '+(d.patchId??'미확정')+' · '+d.records.length+'개 · '+(d.asOf??'기준일 미상')),d.catalogOnly?null:button('기기에서 이 데이터 제거',async()=>{if(activeBundle)throw Error('연결된 데이터 묶음 보호: 개별 파일 제거 금지');if(!confirm('이 로컬 데이터만 삭제할까?'))return;await Store.remove('dataset:'+datasetServer);delete datasets[datasetServer];render()}));
 const q=field('이름 또는 ID','query',search.query),k=field('종류','kind',search.kind,'text',[['','전체'],...Object.entries(names)]),a=field('실장 상태','availability',search.availability,'text',[['','전체'],...Object.entries(avail)]);
 const results=E('div');function update(){const z=M.searchDataset(d,search);results.replaceChildren(note(z.total+'개 · '+(z.total?search.offset+1:0)+'~'+Math.min(z.total,search.offset+search.limit)),table(['이름','종류','실장 상태','상세'],z.rows.map(v=>[v.name+' ('+v.id+')',names[v.kind]??v.kind,avail[v.availability],button('보기',()=>{const detail=E('details');detail.open=true;detail.append(E('summary',v.name),E('pre',JSON.stringify({id:v.id,availability:v.availability,releasedAt:v.releasedAt,evidence:v.evidence,payload:v.payload},null,2)));results.prepend(detail)})])),row(button('이전',()=>{search.offset=Math.max(0,search.offset-search.limit);update()}),button('다음',()=>{if(search.offset+search.limit<z.total)search.offset+=search.limit;update()})))}
 for(const w of [q,k,a]){const input=w.querySelector('input,select');input.oninput=()=>{search[input.name]=input.value;search.offset=0;update()}}box.append(fgrid(q,k,a),results);update();main.append(box);
}


function externalReferencePanel({courseId=null}={}){
 const p=panel('마신표 통합 연구',note('일섭 U-tools 백색 공통 스킬 / 한섭 에뮬레이터 별도 표 / 자체 연구값. 출처와 단위가 다르므로 합산 또는 MAE 계산 금지.'));
 const course=field('코스','refCourse',courseId??'10807','text',courseId?[[courseId,events.find(e=>e.courseId===courseId)?.label??courseId]]:[['10807','교토 2000m'],['10105','삿포로 2600m']]),style=field('각질','refStyle','runner','text',[['runner','도주'],['leader','선행'],['betweener','선입'],['chaser','추입']]),result=E('div'),krBox=E('div');
 const q=field('스킬 검색','refQuery'),availability=field('실장 필터','refAvail','possible','text',[['possible','명시 미실장 제외'],['all','전체'],['released','실장 표기만']]),sort=field('정렬','refSort','jp','text',[['jp','일섭 효과값'],['sp','일섭 효과값 / 100SP'],['kr','한섭 외부값'],['own','자체 연구값']]);
 let ref=null,offset=0,selected=null,seq=0;
 const ctx=()=>({courseId:'course:'+course.querySelector('select').value,strategy:({runner:'front',leader:'pace',betweener:'late',chaser:'end'})[style.querySelector('select').value]});
 function updateKr(){const c=ctx(),matches=externalReports.filter(x=>x.meta.context.server==='KR'&&x.meta.context.courseId===c.courseId&&x.meta.context.strategy===c.strategy);
  if(!matches.some(x=>x.meta.sourceId===selected))selected=matches[0]?.meta.sourceId??null;
  const choice=field('한섭 외부표 선택','krRef',selected??'','text',[['','미선택'],...matches.map(x=>[x.meta.sourceId,x.meta.sourceId+' · '+x.rows.length+'행'])]);
  choice.querySelector('select').onchange=()=>{selected=choice.querySelector('select').value||null;offset=0;draw()};
  krBox.replaceChildren(choice,note(matches.length?matches.length+'개 로컬 한섭 참조 · 동일 코스/각질만 선택':'해당 코스·각질의 한섭 TSV 변환 보고서 없음'));
 }
 function draw(){const c=ctx(),ext=externalReports.find(x=>x.meta.sourceId===selected),query=q.querySelector('input').value.trim().toLowerCase(),filter=availability.querySelector('select').value,order=sort.querySelector('select').value;
  const rr=referenceRows(ref??{...c,rows:[]},ext,displayDataset('KR'),report);
  const value=x=>order==='sp'?(x.sp>0&&x.jp!==null?x.jp*100/x.sp:-Infinity):order==='kr'?(x.kr.length===1?x.kr[0].value:-Infinity):x[order]??-Infinity;
  const rows=rr.filter(x=>(filter==='all'||filter==='possible'&&x.availability!=='unreleased'||filter==='released'&&x.availability==='released')&&(!query||(x.name+' '+x.id).toLowerCase().includes(query))).sort((a,b)=>value(b)-value(a));
  result.replaceChildren(note(ref?'일섭 '+ref.rows.length+'/'+ref.rankedCount+'행 · '+ref.cache+' · '+ref.fetchedAt:'일섭 참조 없음'),note('한섭 실장 미확인은 후보로 표시. 한섭 ID 후보 매칭은 검토 필요. 동일 ID 복수 효과값은 모두 유지. 비교 인증 0건.'),
   ext?note('선택 한섭 표: '+ext.rows.length+'행 · '+(ext.meta.metricCandidate??'단위 미확정')+' · 출처 조건 별도'):null,
   table(['스킬','일섭 효과값','SP','일섭 효과/100SP','한섭 외부값','자체 연구 마신','한섭 상태'],rows.slice(offset,offset+40).map(x=>[x.name+' ('+x.id+')',x.jp===null?'—':fmt(x.jp),x.sp??'—',x.sp>0&&x.jp!==null?fmt(x.jp*100/x.sp):'—',x.kr.map(v=>fmt(v.value)+(v.status==='candidate'?' 후보':'')).join(' / ')||'—',x.own===null?'—':fmt(x.own),(avail[x.availability]??'미확인')+(x.conditionConflict?' · 충돌':'')])),
   note('표시 '+rows.length+'행'),row(button('이전',()=>{offset=Math.max(0,offset-40);draw()}),button('다음',()=>{if(offset+40<rows.length)offset+=40;draw()})));
 }
 async function refresh(force=false){const token=++seq;load.disabled=true;ref=null;offset=0;updateKr();result.replaceChildren(note('검증 캐시/원격 JSON 로딩 중'));try{const next=await cachedReference(course.querySelector('select').value,style.querySelector('select').value,{refresh:force});if(token!==seq)return;ref=next;draw()}catch(e){if(token===seq){draw();result.prepend(E('p','일섭 로딩 실패: '+e.message,'error'))}}finally{if(token===seq)load.disabled=false}}
 const load=button('외부표 다시 확인',()=>refresh(true),'primary');
 for(const x of [course,style])x.querySelector('select').onchange=()=>refresh();
 for(const x of [q,availability,sort])x.querySelector('input,select').onchange=()=>{offset=0;draw()};
 const a=E('a','일섭 공개 미러');a.href='https://github.com/Tsuyuchan-jp/umamusume-data';a.target='_blank';a.rel='noopener noreferrer';
 p.append(fgrid(course,style),row(load,a),krBox,fgrid(q,availability,sort),result);void refresh();return p;
}

function renderResearch(){
 main.append(externalReferencePanel());
 main.append(panel('연구용 단독 마신표',upload('J02 v0.2 연구 결과 JSON',async x=>{report=M.assertReport(x);await persist('report',report)}),note('한섭 패치 미확정. 예측 승률이 아니라 단독 비교 결과.')));if(report){const d=datasets.KR,find=id=>d?.records.find(r=>r.id===id)?.name??id;let rows=[...report.rows];if(reportRowSort==='value')rows.sort((a,b)=>(b.expectedLengths??-Infinity)-(a.expectedLengths??-Infinity));main.append(panel(report.courseId+' · '+report.trials+'쌍',note('마신 환산 '+(report.context?.metersPerLength??'미상')+'m · 외부 비교 0건 · 연구 전용'),row(button('결과 백업',()=>download(report,'umaking-research.json')),button('정렬 전환',()=>{reportRowSort=reportRowSort==='value'?'original':'value';render()})),table(['스킬','연구 마신','발동률','판정'],rows.map(r=>[find(r.skillId),fmt(r.expectedLengths),r.status==='research_calculated'?(100*r.activationRate).toFixed(1)+'%':'—',r.status==='blocked'?r.reason:'계산'])),note((report.limitations??[]).join(' · '))))}
 main.append(panel('공용 엔진 직접 연구 실행',upload('연구 config JSON',x=>{researchFiles.config=x}),note(researchFiles.config?'설정 로드됨':'J02 config 필요'),button(researchBusy?'계산 중…':'로컬 데이터로 계산',async()=>{if(researchBusy)return;if(!datasets.KR||!researchFiles.config)throw Error('한섭 dataset 및 config 필요');researchBusy=true;render();try{const [api,engine,tableModule]=await Promise.all([import('../contracts/v0.2/research.mjs'),import('../core/race-benchmark.mjs'),import('../tools/ingest/bashin_table.mjs').catch(()=>{throw Error('P07 마신표 모듈 main 병합 대기')})]);const config=researchFiles.config;if(config.engineRevision!=="8e619301de5ed3eef4cb285851455f00c789d226")throw Error('현재 UI의 엔진 연구 버전과 config 불일치');if(config.trials>64||config.cases?.length>16)throw Error('브라우저 연구 실행은 64쌍/16스킬 이하');report=M.assertReport(api.runResearch(datasets.KR,config,engine,config.engineRevision,tableModule));await persist('report',report);status('연구 계산 완료')}finally{researchBusy=false;render()}},'primary'),note('P07 모듈 및 연구 설정이 필요. 현재/미래 제품 계산, 다인 승률은 차단.')));
}

const plannerActions={
 'P09.targets':'완성마 목표 부족분','P09.research':'개별 연구 스킬 조회','P10.attempts':'인자작 기대 시행 횟수','P11.deck':'서포트 6장 편성','P11.skills':'SP 예산 스킬 조합','P11.plan':'본육성 단계 계획','P14.timeline':'KR/JP 미래시 분리','P14.budget':'날짜별 투자 예산'
};
const plannerRequirements={
 'P09.targets':'runner, targets (stats, skillIds)',
 'P09.research':'J02 연구 보고서 (report)',
 'P10.attempts':'probability, confidence, evidence',
 'P11.deck':'training, targetCardId, scenarioId, profiles, goals, weights, requiredSkills, typeLimits',
 'P11.skills':'options, budget, alreadyLearned, required',
 'P11.plan':'targetCardId, scenarioId, targets, current, deck, skills, inheritance',
 'P14.timeline':'training, extra, until',
 'P14.budget':'asOf, until, balance, reserve, income, projects, allowEstimated'
};
function renderPlanner(){
 const p=panel('육성·미래시 분석 도구',note('공용 트레이너 API를 직접 호출. 입력한 검토 지표 및 가정만 사용하며 실제 훈련/계승/승률을 보장하지 않는다.'));
 const action=field('분석 종류','action',plannerAction,'text',opts(plannerActions,false));
 action.querySelector('select').onchange=e=>{plannerAction=e.target.value;plannerResult=null;render()};
 const config=field('분석 입력 JSON','plannerInput',plannerInput?JSON.stringify(plannerInput,null,2):'','textarea');config.querySelector('textarea').rows=8;
 config.querySelector('textarea').oninput=e=>{try{plannerInput=JSON.parse(e.target.value)}catch{}};
 p.append(action,note('필요 필드: '+plannerRequirements[plannerAction]),upload('로컬 분석 입력 JSON',x=>{plannerInput=x;plannerResult=null}),config);
 if(plannerAction==='P09.research'&&report)p.append(button('계산실 연구 보고서 사용',()=>{plannerInput={report};plannerResult=null;render()}));
 p.append(button(plannerBusy?'분석 중…':'분석 실행',async()=>{if(plannerBusy)return;const raw=config.querySelector('textarea').value;if(!raw.trim())throw Error('분석 입력 JSON 필요');const input=JSON.parse(raw);if(!input||typeof input!=='object'||Array.isArray(input))throw Error('JSON 객체 필요');plannerInput=input;plannerBusy=true;plannerResult=null;render();try{plannerResult=await analyze(plannerAction,input);plannerResultAction=plannerAction;status('연구 분석 완료')}finally{plannerBusy=false;render()}},'primary'));
 if(plannerResult!==null&&plannerResultAction===plannerAction){const value=plannerResult;p.append(note('결과 · 연구 가정/제약 확인'),button('결과 JSON 백업',()=>download(value,'umaking-'+plannerAction+'.json')),E('pre',JSON.stringify(value,null,2)));}
 main.append(p);
}


const statKeys=['speed','stamina','power','guts','wisdom'],statLabels=['스피드','스태미나','파워','근성','지능'];
function renderVisualTools(){
 const b=archive?.builds??[],p=panel('완성마 비교 · 목표 스탯',note('보유 육성마와 직접 입력한 목표 비교. 레이스 성능 기준이 아니다.'));
 const form=fm(),selection=E('div',null,'picker-list'),chosen=new Set();
 const result=E('div');
 function draw(){const selected=b.filter(v=>chosen.has(v.id));result.replaceChildren(table(['항목',...selected.map(v=>v.characterLabel)],statKeys.map((k,i)=>[statLabels[i],...selected.map(v=>v.stats?.[k]??'미상')])));}
 for(const v of b){
  const lab=E('label'),cb=E('input');cb.type='checkbox';
  cb.onchange=()=>{if(cb.checked&&chosen.size>=4){cb.checked=false;status('최대 4마리 비교',true);return}if(cb.checked)chosen.add(v.id);else chosen.delete(v.id);draw()};
  lab.append(cb,document.createTextNode(' '+v.characterLabel));selection.append(lab);
 }
 const submit=button('목표 비교',async()=>{
  const v=values(form),targets={stats:Object.fromEntries(statKeys.filter(k=>v[k]!=='').map(k=>[k,Number(v[k])])),skillIds:[]};
  if(!Object.keys(targets.stats).length||!chosen.size)throw Error('육성마와 목표 스탯 선택');
  const out=await Promise.all(b.filter(x=>chosen.has(x.id)).map(async x=>({name:x.characterLabel,result:await analyze('P09.targets',{runner:{stats:x.stats??{},skillIds:x.skillIds??[]},targets})})));
  draw();result.append(table(['육성마','항목','목표','실제','부족분'],out.flatMap(x=>x.result.stats.map(v=>[x.name,statLabels[statKeys.indexOf(v.stat)],v.target,v.actual,v.shortfall]))));
 },'primary');
 form.append(selection,fgrid(...statKeys.map((k,i)=>field(statLabels[i]+' 목표',k,'','number'))),submit);p.append(form,result);main.append(p);
 const attempt=fm(fgrid(field('1회 성공 확률 (%)','prob','10','number'),field('목표 신뢰도 (%)','confidence','95','number'),field('확률 근거','evidence','사용자 입력 가정')));
 const ar=E('div');
 const calculate=button('계산',async()=>{const v=values(attempt),out=await analyze('P10.attempts',{probability:Number(v.prob)/100,confidence:Number(v.confidence)/100,evidence:v.evidence});ar.replaceChildren(grid(metric('기대 횟수',fmt(out.expectedAttempts)),metric('목표 신뢰도 도달',out.attemptsForConfidence)))},'primary');
 main.append(panel('인자작 예상 시행 횟수',note('독립 반복 시행 가정. 실제 확률을 자동 확정하지 않는다.'),attempt,calculate,ar));
 const sp=panel('SP 예산 · 스킬 후보 선택',note('사용자가 입력한 비용과 가치로 최적화. 실제 마신이나 승률 합이 아님.'));
 const spForm=fm(fgrid(field('보유 SP','budget','1800','number'))),rows=E('div',null,'stack'),items=[],sr=E('div');
 function addSkill(){
  if(items.length>=30)throw Error('최대 30개');
  const item=fgrid(field('스킬 ID','skillId'),field('SP 비용','cost','','number'),field('검토 가치','value','','number'),field('가치 근거','evidence'),field('필수','required',false,'checkbox'),field('선행 ID (쉼표)','requires'),field('배타 그룹','exclusiveGroup'));
  const picker=datasetPicker(item,'skill','skillId',{single:true}),card=panel('후보 '+(items.length+1),item,picker);
  card.append(button('후보 제거',()=>{items.splice(items.indexOf(item),1);card.remove()},'danger'));items.push(item);rows.append(card);
 }
 addSkill();
 const calculateSP=button('조합 계산',async()=>{
  const budget=Number(values(spForm).budget),vs=items.map(item=>values({elements:item.querySelectorAll('input,select,textarea')}));
  if(vs.some(v=>!v.skillId||v.cost===''||v.value===''))throw Error('스킬 ID·비용·가치 입력 필요');
  const options=vs.map(v=>({skillId:v.skillId,cost:Number(v.cost),value:Number(v.value),evidence:v.evidence,requires:v.requires.split(',').map(s=>s.trim()).filter(Boolean),...(v.exclusiveGroup?{exclusiveGroup:v.exclusiveGroup}:{})}));
  const out=await analyze('P11.skills',{options,budget,alreadyLearned:[],required:vs.filter(v=>v.required).map(v=>v.skillId)});
  sr.replaceChildren(E('pre',JSON.stringify(out,null,2)),button('결과 저장',()=>download(out,'umaking-sp-plan.json')));
 },'primary');
 spForm.append(rows,button('후보 추가',addSkill),calculateSP);sp.append(spForm,sr);main.append(sp);
}

function renderTraining(){
 main.append(toggle([['project','육성 프로젝트'],['advanced','고급 연구 도구']],trainingAdvanced?'advanced':'project',v=>{trainingAdvanced=v==='advanced';render()}));
 if(!trainingAdvanced){autoConnectTraining();main.append(renderProjects({connectData:connectOnlineData,dataMessage:onlineMessage,dataBusy:onlineBusy,events,nextEvent,scheduleSource,initialEventId:projectEventId,dataset:datasets.KR,config:researchFiles.config,archive,catalog:publicCatalogs.KR,training:trainerFiles.training,extra:trainerFiles.extra,externalReports,download,status,addBuild:async b=>{const old=archive.builds.find(x=>x.id===b.id);if(old){if(JSON.stringify(old)!==JSON.stringify(b))throw Error('동일 기록 ID 충돌');status('이미 기록됨');return}const next=M.changeArchive(archive,schema,'builds',b);if(!await persist('archive',next))throw Error('개인 기록 저장 실패');archive=next;status('개인 육성마 기록 추가 완료')},openSettings:()=>go('데이터 설정')}));projectEventId=null;return}
 main.append(renderRecommendations(recommendEnv()));
 main.append(panel('육성 준비',note('도감에서 육성마·서포트를 검색하고, 마신표에서 SP 효율 후보를 확인한 뒤 대회 전략 연구실에서 내 편성을 평가한다. 신규 추천 API 연동 대기.'),row(button('육성마·서포트 도감',()=>go('도감')),button('스킬 효율표',()=>go('계산실')),button('자동 편성 연구',()=>{eventWorkspace='strategy';go('대회')}))));
 renderVisualTools();
 const p=panel('계승·인자작 연구',note('P05/P10 공용 트레이너 코드 직접 호출. 한섭 공식 확정 아님.'));
 for(const [key,title] of [['training','kr-training.json'],['extra','training-extra.json'],['roster','roster / 계획 JSON']])p.append(upload(title,x=>{trainerFiles[key]=x}),note(trainerFiles[key]?'로드됨':'미로드'));
 p.append(row(button('부모 조합 평가',async()=>{const {training,extra,roster}=trainerFiles;if(!training||!extra||!roster)throw Error('세 파일 필요');trainerResult=optimizeParents({...roster,training,extra,mode:'research'});render()},'primary'),button('조부모 계획',()=>{const {training,extra,roster}=trainerFiles;if(!training||!extra||!roster)throw Error('세 파일 필요');trainerResult=planGrandparents({...roster,training,extra,mode:'research'});render()})));main.append(p);
 if(trainerResult){main.append(panel('연구 결과',note('실제 계승 보장 아님 · 평가 '+(trainerResult.evaluated??'미상')),button('결과 JSON 백업',()=>download(trainerResult,'umaking-inheritance.json')),table(['조합','상성','점수'],(trainerResult.results??[]).slice(0,30).map(x=>[(x.parents??x.grandparents??[]).map(v=>typeof v==='object'?v.instanceId??v.cardId??JSON.stringify(v):v).join(' / '),x.totalAffinityCandidate??x.targetTriple,fmt(x.score)])),note((trainerResult.warnings??[]).join(' · '))))}
 renderPlanner();
 main.append(panel('제품 레이스 분석','대회 탭에서 P12/P13 연구 편성 실행 가능. 인증 제품 레이스 평가는 계속 차단.'));
}

async function refreshCatalog(refresh=false){
 if(catalogBusy)return;catalogBusy=true;
 try{const next=await loadCatalogs({refresh});publicCatalogs={...publicCatalogs,...next.catalogs};catalogError=next.error}
 catch(e){catalogError=e.message}finally{catalogBusy=false;if(['홈','도감','계산실','육성','데이터 설정','미래시'].includes(active))render()}
}
function catalogPanel(){
 const local=['KR','JP'].filter(s=>datasets[s]).map(s=>s+' '+datasets[s].records.length+'건');
 const remote=['KR','JP'].filter(s=>!datasets[s]&&publicCatalogs[s]).map(s=>s+' '+publicCatalogs[s].records.length+'건');
 return panel('데이터 연결 상태',grid(metric('정규화 엔진 데이터',local.join(' / ')||'미연결'),metric('자동 공개 도감',remote.join(' / ')||(catalogBusy?'로딩 중':'미연결'))),note('자동 공개 도감은 검색 및 선택 전용. 전체 엔진 데이터는 최초 1회 폴더 연결 후 자동 읽기. 공식 패치 인증과 원천 파일 검증은 별개.'),catalogError?note(catalogError):null,row(button('공개 데이터 다시 확인',()=>refreshCatalog(true)),button('엔진 데이터 설정',()=>go('데이터 설정'))));
}

const recommendEnv=()=>({dataset:datasets.KR,training:trainerFiles.training,externalReports,download,openSettings:()=>go('데이터 설정')});

function selectEvent(id){selectedEventId=id;eventSection='reference';go('대회')}
function prepareEvent(id){projectEventId=id;trainingAdvanced=false;go('육성')}
function scheduleLink(){const a=E('a','한섭 공식 계정 · 일정 출처');a.href=scheduleSource;a.target='_blank';a.rel='noopener noreferrer';return a}
function eventCard(e,primary=false){return panel(e.name,note(e.dateLabel+' · '+eventStatus(e)),E('h2',e.label),note(e.condition),button(primary?'다음 대회 준비':'대회 상세',()=>primary?prepareEvent(e.id):selectEvent(e.id),primary?'primary':''))}
function renderHome(){
 const next=nextEvent(),current=events.filter(e=>eventStatus(e)==='진행 중'),future=events.filter(e=>eventStatus(e)==='예정'&&e.id!==next?.id);
 if(next)main.append(eventCard(next,true));else main.append(panel('다음 대회','새 일정 공지 확인 필요'));
 if(current.length)main.append(panel('진행 중 대회',...current.map(e=>row(E('span',e.label+' · '+e.dateLabel),button('보기',()=>selectEvent(e.id))))));
 main.append(panel('앞으로의 대회',table(['일정','대회','코스','준비'],future.map(e=>[e.dateLabel,e.name,e.label,button('보기',()=>selectEvent(e.id))])),scheduleLink()),panel('내 육성 준비',row(button('내 육성마',()=>{sub='builds';go('기록')}),button('육성 계획',()=>go('육성')),button('미래시',()=>go('미래시')))));
}
function renderEvents(){
 const e=events.find(x=>x.id===selectedEventId)??nextEvent()??events[0];
 const selector=field('분석할 대회','event',e.id,'text',[...events].sort((a,b)=>Number(eventStatus(b)==='예정')-Number(eventStatus(a)==='예정')||Number(b.id===nextEvent()?.id)-Number(a.id===nextEvent()?.id)).map(x=>[x.id,eventStatus(x)+' · '+x.dateLabel+' · '+x.label]));
 selector.querySelector('select').onchange=v=>{selectedEventId=v.target.value;eventSection='reference';render()};
 main.append(panel('한섭 대회 선택',selector,note('공식 계정 공지 기준 · 2026-12-07 확인 · 세부 공지 변경 가능'),scheduleLink()),panel(e.name,E('h2',e.label),note(e.dateLabel+' · '+eventStatus(e)+' · '+e.condition),button('이 대회 육성 프로젝트',()=>prepareEvent(e.id),'primary')));
 if(!e.courseId){main.append(panel('대회 준비 자료 확보 중',note('코스 ID 또는 검토 데이터가 아직 연결되지 않음. 다른 코스의 계산값을 대체해서 보여주지 않는다.'),row(button('미래시',()=>go('미래시')),button('육성 계획',()=>go('육성')))));return}
 const env={archive,dataset:datasets.KR,config:researchFiles.config,download,event:e};
 main.append(toggle([['reference','마신표'],['recommend','스킬·SP·서포트'],['race',e.mode==='CM'?'9인 레이스':'12인 레이스'],['strategy','3인 편성·목표 스탯']],eventSection,v=>{if(v==='race')configureEventRace(e);if(v==='strategy')configureEventStrategy(e);eventSection=v;render()}));
 if(eventSection==='reference')main.append(externalReferencePanel({courseId:e.courseId}));
 else if(eventSection==='recommend')main.append(renderRecommendations(recommendEnv(),{courseId:e.courseId}));
 else if(eventSection==='race')main.append(renderRaceWorkspace(env));
 else main.append(renderStrategyWorkspace(env));
}
function renderFuture(){
 main.append(panel('향후 대회 일정',table(['일정','대회','조건'],events.filter(e=>eventStatus(e)==='예정').map(e=>[e.dateLabel,button(e.label,()=>selectEvent(e.id)),e.condition])),scheduleLink()),panel('가챠·육성 투자 연구',note('한섭 예정 자료와 일섭 미래시를 구분. 미확정 일정·실장 정보는 확정하지 않음.'),row(button('미래시 타임라인 연구',()=>{plannerAction='P14.timeline';trainingAdvanced=true;go('육성')}),button('투자 예산 연구',()=>{plannerAction='P14.budget';trainingAdvanced=true;go('육성')}))));
}
function render(){document.body.dataset.page=active==='육성'?'training':active==='데이터 설정'?'data':'other';nav.replaceChildren();const primaryMobile=new Set(['홈','대회','육성','기록','데이터 설정']),moreItems=E('div',null,'mobile-more-items');moreItems.hidden=true;for(const [t,i] of tabs){const make=()=>{const b=button('',()=>go(t));b.append(E('span',i),E('span',t));b.setAttribute('aria-current',t===active?'page':'false');return b};const b=make();b.classList.add(primaryMobile.has(t)?'mobile-main-tab':'desktop-extra-tab');nav.append(b);if(!primaryMobile.has(t))moreItems.append(make())}const more=button('',()=>{moreItems.hidden=!moreItems.hidden;more.setAttribute('aria-expanded',String(!moreItems.hidden))});more.classList.add('mobile-more-toggle');more.append(E('span','⋯'),E('span','더보기'));more.setAttribute('aria-expanded','false');if(!primaryMobile.has(active))more.setAttribute('aria-current','page');nav.append(more,moreItems);main.replaceChildren(E('h2',active,'page-title'));({홈:renderHome,대회:renderEvents,미래시:renderFuture,도감:renderDex,계산실:renderResearch,육성:renderTraining,기록:renderRecords,'데이터 설정':()=>{main.append(catalogPanel(),folderPanel());main.append(panel('고급 데이터 가져오기',upload('P03 정규화 데이터',async x=>{if(activeBundle)throw Error('연결된 데이터 묶음 보호: 전체 폴더를 갱신해야 함');const ds=M.assertDataset(x);datasets[ds.server]=ds;await persist('dataset:'+ds.server,ds)}),upload('J02 연구 설정',async x=>{if(x?.purpose!=='benchmark'||x.patchId!==null||x.server!=='KR')throw Error('연구 설정만 허용');researchFiles.config=x;await persist('research-config',x)})))}}[active])()}
async function init(){
 try{const response=await fetch(new URL('../records/archive.schema.json',import.meta.url));if(!response.ok)throw Error('기록 스키마 로드 실패');schema=await response.json()}catch(e){status(e.message,true);return}
 try{const old=await Store.get('archive');archive=old?importArchive(JSON.stringify(old),schema):M.freshArchive();for(const server of ['KR','JP']){const d=await Store.get('dataset:'+server);if(d)datasets[server]=M.assertDataset(d)}const r=await Store.get('report');if(r)report=M.assertReport(r);for(const key of ['training','jpTraining','extra']){const v=await Store.get('training:'+key);if(v)trainerFiles[key]=v}activeBundle=await Store.get('active-data-bundle');researchFiles.config=await Store.get('research-config');folderHandle=await Store.get('data-folder');const ext=await Store.get('external-reports');if(Array.isArray(ext))externalReports=ext.map(validateExternal);status('로컬 저장 준비 완료 · 연구용');if(folderHandle){try{await reloadFolder(false)}catch(e){status('기존 캐시 사용 · '+e.message,true)}}}catch(e){storageOK=false;archive=archive??M.freshArchive();status('저장소 확인 필요: '+e.message+' · 기존 데이터 자동 덮어쓰기 금지',true)}
 render();
 void refreshCatalog();
}
let installEvent=null;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('install').hidden=false});$('install').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('install').hidden=true}};window.addEventListener('appinstalled',()=>{$('install').hidden=true});
if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register(new URL('../sw.js',import.meta.url)).catch(e=>status('오프라인 설치 준비 실패: '+e.message,true));
init();

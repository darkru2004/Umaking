
import {renderRaceCharts} from './race-charts.mjs';
// PC race research workspace. All runner inputs stay in browser memory.
const statKeys=['speed','stamina','power','guts','wisdom'],statLabels=['스피드','스태미나','파워','근성','지능'];
const styles={front:'도주',pace:'선행',late:'선입',end:'추입'},moods={great:'최상',good:'양호',normal:'보통',bad:'나쁨',awful:'최악'};
const grades=['S','A','B','C','D','E','F','G'];
const E=(tag,t,cls)=>{const x=document.createElement(tag);if(t!==undefined&&t!==null)x.textContent=String(t);if(cls)x.className=cls;return x};
function add(p,...x){p.append(...x.filter(Boolean));return p}
const note=t=>E('p',t,'muted');
const panel=(t,...x)=>add(E('section',null,'panel'),E('h3',t),...x);
const row=(...x)=>add(E('div',null,'row'),...x);
const grid=(...x)=>add(E('div',null,'grid'),...x);
const fmt=(v,n=2)=>Number.isFinite(v)?v.toFixed(n):'—';
const pct=v=>Number.isFinite(v)?(v*100).toFixed(1)+'%':'—';
const input=(v,type='text')=>{const x=E('input');x.type=type;x.value=v??'';return x};
const select=(pairs,v)=>{const x=E('select');for(const [id,name] of pairs){const o=E('option',name);o.value=id;x.append(o)}x.value=v;return x};
const label=(t,x)=>{const l=E('label',null,'race-field');l.append(E('span',t),x);return l};
const button=(t,fn,cls='')=>{const b=E('button',t,cls);b.type='button';b.onclick=fn;return b};
const table=(hs,rs)=>{const t=E('table'),head=E('tr'),b=E('tbody');for(const h of hs)head.append(E('th',h));t.append(add(E('thead'),head));for(const rr of rs){const tr=E('tr');for(const v of rr){const td=E('td');if(v instanceof Node)td.append(v);else td.textContent=String(v??'—');tr.append(td)}b.append(tr)}t.append(b);return add(E('div',null,'scroll'),t)};
const metric=(t,v)=>panel(t,E('div',v,'big'));
function sampleRunner(i){return {id:'runner:'+i,name:(i<3?'내 말 ':'상대 ')+(i<3?i+1:i-2),own:i<3,strategy:['front','pace','late','end'][i%4],displayed:{speed:1200,stamina:1400,power:1100,guts:600,wisdom:800},mood:'normal',aptitudes:{surface:'A',distance:'A',strategy:'A'},skillIds:[],buildId:null}}
const defaultState={mode:'CM',source:'fixture',ground:'firm',seed:'42',trials:'8',runners:Array.from({length:12},(_,i)=>sampleRunner(i)),points:Array(12).fill(''),result:null,worker:null,error:null,busy:false,showEvents:'all',mechanics:'legacy',target:null};
function invalidate(state){state.result=null;state.error=null;document.querySelectorAll('.race-results').forEach(x=>x.remove())}
function halt(state){if(state.worker){state.worker.terminate();state.worker=null}state.busy=false}
function control(node,on,state){node.addEventListener('change',()=>{invalidate(state);on(node.value)});return node}
function raceRunnerEditor(u,i,env,redraw,state){
 const card=panel((i<3?'내 팀 ':'상대 ')+(i<3?i+1:i-2));
 card.classList.toggle('race-own',i<3);
 if(env.projectState&&i<3){const mood=select(Object.entries(moods),u.mood);mood.onchange=()=>{u.mood=mood.value;invalidate(state)};card.append(E('strong',u.name),note('13단계 채택 기록 · '+u.buildId),note(styles[u.strategy]+' / '+statKeys.map((k,j)=>statLabels[j]+' '+u.displayed[k]).join(' · ')),note('적성 '+Object.values(u.aptitudes).join(' / ')+' · 전체 스킬 '+u.skillIds.length+'개'),label('연구 컨디션 (가정)',mood));return card;}
 const name=input(u.name),style=select([['','미상 · 선택 필요'],...Object.entries(styles)],u.strategy),mood=select(Object.entries(moods),u.mood);
 name.oninput=()=>{u.name=name.value;invalidate(state)};style.onchange=()=>{u.strategy=style.value;invalidate(state)};mood.onchange=()=>{u.mood=mood.value;invalidate(state)};
 card.append(add(E('div',null,'race-field-grid'),label('이름',name),label('각질',style),label('컨디션',mood)));
 const stats=E('div',null,'race-stat-grid');for(let j=0;j<statKeys.length;j++){const k=statKeys[j],x=input(u.displayed[k],'number');x.min='1';x.max='5000';x.step='1';x.oninput=()=>{u.displayed[k]=x.value===''?null:Number(x.value);invalidate(state)};stats.append(label(statLabels[j],x))}card.append(stats);
 const apt=E('div',null,'race-field-grid');for(const [k,t] of [['surface','마장 적성'],['distance','거리 적성'],['strategy','각질 적성']]){const x=select([['','미상 · 선택 필요'],...grades.map(g=>[g,g])],u.aptitudes[k]??'');x.onchange=()=>{u.aptitudes[k]=x.value;invalidate(state)};apt.append(label(t,x))}card.append(apt);
 const builds=env.archive?.builds?.filter(b=>b.server==='KR')??[];
 if(builds.length){
  const choose=select([['','직접 입력'],...builds.map(b=>[b.id,b.characterLabel])],u.buildId??'');
  choose.onchange=()=>{const b=builds.find(b=>b.id===choose.value);if(!b){u.buildId=null;invalidate(state);return}u.buildId=b.id;u.name=b.characterLabel;for(const k of statKeys)u.displayed[k]=b.stats?.[k]??null;u.strategy=Object.hasOwn(styles,b.strategy)?b.strategy:'';for(const k of ['surface','distance','strategy'])u.aptitudes[k]=grades.includes(b.aptitudes?.[k])?b.aptitudes[k]:'';u.skillIds=[...(b.skillIds??[])];u.incompleteBuild=!b.skillsComplete;invalidate(state);redraw()};
  card.append(label('보관 육성마 불러오기',choose));if(u.incompleteBuild)card.append(note('보관 스킬 목록 미완전 · 입력된 스킬만 연구 계산. 누락 스킬은 반영되지 않음.'));
 }
 if(state.source==='reviewed'){
  const cases=env.config?.cases??[],reviewed=new Set(cases.map(c=>c.skillId)),ds=env.dataset;
  const detail=E('details');detail.append(E('summary','검토 스킬 선택 · '+u.skillIds.length+'개'));
  const list=E('div',null,'race-skill-list');
  for(const c of cases){const cb=E('input');cb.type='checkbox';cb.checked=u.skillIds.includes(c.skillId);const l=E('label');const rec=ds?.records?.find(x=>x.id===c.skillId);l.append(cb,document.createTextNode(' '+(rec?.name??c.skillId)+' · '+c.skillId));cb.onchange=()=>{if(cb.checked&&!u.skillIds.includes(c.skillId))u.skillIds.push(c.skillId);if(!cb.checked)u.skillIds=u.skillIds.filter(id=>id!==c.skillId);invalidate(state);detail.querySelector('summary').textContent='검토 스킬 선택 · '+u.skillIds.length+'개'};list.append(l)}
  const unknown=u.skillIds.filter(id=>!reviewed.has(id));
  if(unknown.length){detail.append(E('p','미검토 스킬 '+unknown.length+'개 · 실행 차단','error'),button('미검토 스킬만 명시 제외',()=>{u.skillIds=u.skillIds.filter(id=>reviewed.has(id));invalidate(state);redraw()}))}
  detail.append(list);card.append(detail);
 }else if(u.skillIds.length)card.append(E('p','가상 코스 무스킬 조건과 충돌 · 현재 '+u.skillIds.length+'개','error'),button('스킬 전체 명시 제외',()=>{u.skillIds=[];invalidate(state);redraw()}));
 return card;
}
function renderResults(out,env,redraw,state){
 const labels=new Map(out.runners.map(x=>[x.id,x]));
 const titleName=id=>labels.get(id)?.name??id;
 const name=id=>(labels.get(id)?.own?'★ ':'')+titleName(id);
 const root=panel('연구 시뮬레이션 결과',E('p','실제 승률·마신 인증값 아님 · 외부 비교 0건','error'),note(out.course.id+' / '+out.course.distanceM+'m / '+out.trials+'회 · seed '+out.seed+' · '+(out.course.source==='fixture'?'가상 코스':'검토된 후보 코스')));
 root.classList.add('race-results');root.append(grid(metric('연구 팀 1착 비율',pct(out.team.teamWin)),metric('상위 3위 기대 인원',fmt(out.team.expectedTop3)),metric('말오스 순위점수 기대값',out.team.expectedPoints===null?'미입력':fmt(out.team.expectedPoints))));
 const sorted=[...out.distribution.runners].sort((a,b)=>a.meanRank-b.meanRank);
 root.append(table(['출전마','1착 비율','표본 95% 구간','평균 착순','평균 완주(초)','평균 추월','디버프 수신'],sorted.map(x=>[name(x.id),pct(x.winRate),pct(x.winRateInterval.low)+' ~ '+pct(x.winRateInterval.high),fmt(x.meanRank),fmt(x.meanFinishTimeS),fmt(x.meanOvertakes),fmt(x.meanDebuffsReceived)])));
 const n=out.runners.length;const heat=sorted.map(x=>[name(x.id),...Array.from({length:n},(_,i)=>{const p=x.rankProbabilities.find(y=>y.rank===i+1)?.probability??0;const span=E('span',pct(p),'race-prob');span.style.backgroundColor='rgba(92,173,127,'+(p*.65)+')';return span})]);
 root.append(renderRaceCharts(out));
 root.append(E('h3','착순 분포'),table(['출전마',...Array.from({length:n},(_,i)=>String(i+1))],heat));
 root.append(E('h3','대표 1경기 · 고정 seed'),note('반복 분포와 별도 시행. HP·스퍼트·추월·차단은 엔진 이벤트 관측값.'));
 root.append(table(['착순','출전마','완주(초)','선두 차이(초)','잔여 HP','스퍼트 시각','고갈 시각','추월','차단(초)','레인 변경'],out.sample.runners.map(x=>[x.rank,name(x.id),fmt(x.finishTimeS,3),fmt(x.finishTimeS-out.sample.runners[0].finishTimeS,3),fmt(x.remainingHp,1)+' / '+fmt(x.initialHp,1),fmt(x.spurtTime),fmt(x.starvedAt),x.overtakes,fmt(x.blockedTimeS),x.laneChanges])));
 const events=out.sample.events??[],types=[...new Set(events.map(e=>e.type))].sort();
 const f=select([['all','전체'],...types.map(t=>[t,t])],state.showEvents);
 const log=E('div');function draw(){const q=events.filter(e=>state.showEvents==='all'||e.type===state.showEvents);log.replaceChildren(note(q.length+'건 · 마지막 150건 표시'),table(['시각(초)','출전마','이벤트','세부'],q.slice(-150).map(e=>[fmt(e.t,3),name(e.runnerId),e.type,JSON.stringify(Object.fromEntries(Object.entries(e).filter(([k])=>!['t','runnerId','type'].includes(k))))])))}
 f.onchange=()=>{state.showEvents=f.value;draw()};draw();
 root.append(E('h3','레이스 이벤트 로그'),label('이벤트 필터',f),log,note('이벤트 기록과 시계열 데이터는 별개다.'));
 if(env.saveProjectRace){const name=input('편성 '+new Date().toLocaleDateString('ko-KR'));const feedback=E('p',null,'error');root.append(label('저장할 상대 편성 이름',name),button('육성 프로젝트에 저장',async()=>{try{await env.saveProjectRace(out,name.value)}catch(e){feedback.textContent=e.message}},'primary'),feedback);}
 root.append(button('연구 결과 JSON 백업',()=>env.download(out,'umaking-team-research.json')),note(out.limitations.join(' · ')));
 return root;
}
function renderRaceWorkspace(env){
 const state=env.projectState??defaultState;
 const root=E('div',null,'race-workspace');
 const redraw=()=>{root.replaceChildren();draw()};
 function draw(){
  const n=state.mode==='CM'?9:12,mode=select([['CM','챔피언스 미팅 · 9인'],['LOH','리그 오브 히어로즈 · 12인']],state.mode),source=select([['fixture','가상 코스 · 무스킬 연구'],['reviewed','KR 후보 코스 · J02 검토 config']],state.source);
  mode.onchange=()=>{state.mode=mode.value;invalidate(state);redraw()};source.onchange=()=>{state.source=source.value;invalidate(state);redraw()};
  const ground=control(select([['firm','양호'],['good','다습'],['soft','포화'],['heavy','불량']],state.ground),v=>state.ground=v,state);
  const seed=input(state.seed,'number'),trials=input(state.trials,'number');seed.min='0';seed.max='4294967295';trials.min='1';trials.max='32';
  seed.oninput=()=>{state.seed=seed.value;invalidate(state)};trials.oninput=()=>{state.trials=trials.value;invalidate(state)};
  const configId=env.config?.courseId;
  const mech=control(select([['legacy','기존 연구 기준'],['t05-candidate-v1','T05 후보 기믹 포함']],state.mechanics),v=>state.mechanics=v,state);
  const p=panel('대회 연구 편성',E('p','연구 전용 · 실제 한섭 패치 및 상대 스킬 미인증','error'),add(E('div',null,'race-config-grid'),label('대회',mode),label('코스 출처',source),label('마장 상태',ground),label('시드',seed),label('반복 경기 수 (최대 32)',trials),label('연구 기믹',mech)));
  if(state.source==='reviewed')p.append(note('연결된 데이터: '+(env.dataset?.datasetId??'없음')+' / 검토 코스: '+(configId??'없음')+' / config의 엔진 버전 확인 필수. 홈 데이터 폴더 또는 계산실에서 검토 config를 가져와.'));
  else p.append(note('가상 2000m 코스 · 합성 편성 · 모든 스킬 제외. 이 모드의 숫자는 실제 챔미/말오스 분석값이 아님.'));
  if(env.event){mode.disabled=true;source.disabled=true;p.append(note('선택 대회: '+env.event.label+' · 일치하는 검토 config 필요'))}
  if(env.projectState)p.append(note('채택 완성마 입력은 고정. 상대 초기값은 합성 가정이며 직접 수정 가능. 컨디션은 연구 가정.'),label('상대 편성 가정 확인',(()=>{const x=E('input');x.type='checkbox';x.checked=state.opponentsReviewed===true;x.onchange=()=>{state.opponentsReviewed=x.checked;invalidate(state)};return x})()));
  root.append(p);
  const ownGrid=E('div',null,'race-runner-grid'),oppGrid=E('div',null,'race-runner-grid');state.runners.slice(0,n).forEach((u,i)=>(i<3?ownGrid:oppGrid).append(raceRunnerEditor(u,i,env,redraw,state)));root.append(E('h3','내 팀 3명'),ownGrid);const opponents=E('details');opponents.open=true;opponents.append(E('summary','상대 편성 '+(n-3)+'명'),oppGrid);root.append(opponents);
  if(state.mode==='LOH'){
   const points=E('div',null,'race-point-grid');
   for(let i=0;i<12;i++){const x=input(state.points[i],'number');x.min='0';x.step='any';x.oninput=()=>{state.points[i]=x.value;invalidate(state)};points.append(label((i+1)+'위 점수',x))}
   root.append(panel('말오스 순위점수표 (선택)',note('공식 점수표 미확정. 12개 전부 입력하거나 전부 비워 둬. 추가 보너스 제외.'),points));
  }
  const controls=panel('연구 실행');
  if(state.busy){controls.append(note('계산 중 · 현재 페이지에서 Worker 실행'),button('계산 중단',()=>{halt(state);state.error='계산을 중단했어.';redraw()}))}
  else controls.append(row(button('연구 시뮬레이션 실행',()=>{
   try{
    if(env.projectState&&!state.opponentsReviewed)throw Error('상대 편성 가정 확인 필요');
    const pts=state.mode==='LOH'&&state.points.some(v=>v!=='')?state.points.map(v=>v===''?NaN:Number(v)):null;
    if(pts?.some(v=>!Number.isFinite(v)||v<0))throw Error('12개 점수 모두 입력하거나 비워 둬');
    if(state.seed===''||state.trials==='')throw Error('시드와 반복 횟수 입력 필요');
    if(env.event&&(state.mode!==env.event.mode||state.source!=='reviewed'||env.config?.courseId!=='course:'+env.event.courseId))throw Error('선택 대회와 일치하는 검토 설정 필요');
    const payload={mechanics:state.mechanics,distanceTrace:true,purpose:'benchmark',patchId:null,source:state.source,seed:Number(state.seed),trials:Number(state.trials),ground:state.ground,runners:JSON.parse(JSON.stringify(state.runners.slice(0,n))),rankPoints:pts,...(state.source==='reviewed'?{dataset:env.dataset,config:env.config}:{})};
    state.result=null;state.error=null;state.busy=true;
    const w=new Worker(new URL('./race-worker.mjs',import.meta.url),{type:'module'});state.worker=w;
    w.onmessage=e=>{halt(state);if(e.data.ok)state.result=e.data.result;else state.error=e.data.error;redraw()};
    w.onerror=e=>{halt(state);state.error=e.message||'Worker 실행 오류';redraw()};w.postMessage({action:state.mode==='CM'?'P12.research':'P13.research',input:payload});redraw();
   }catch(e){halt(state);state.error=e.message;redraw()}
  },'primary'),button(env.projectState?'상대 합성 입력 초기화':'합성 입력 초기화',()=>{state.runners=Array.from({length:12},(_,i)=>env.projectState&&i<3?state.runners[i]:sampleRunner(i));state.opponentsReviewed=false;state.points=Array(12).fill('');invalidate(state);redraw()})));
  if(state.error)controls.append(E('p',state.error,'error'));root.append(controls);
  if(state.busy){for(const x of root.querySelectorAll('input,select,button'))if(x.textContent!=='계산 중단')x.disabled=true}
  if(state.result)root.append(renderResults(state.result,env,redraw,state));
 }
 draw();return root;
}
function configureEventRace(e){const state=defaultState;if(state.busy)throw Error('진행 중인 연구 먼저 종료');if(state.target===e.id&&state.mode===e.mode&&state.source==='reviewed')return;state.mode=e.mode;state.source='reviewed';state.target=e.id;invalidate(state)}
function createProjectRaceState(input){return {...defaultState,mode:input.event.mode,source:'reviewed',target:input.event.id,runners:[...JSON.parse(JSON.stringify(input.runners)),...Array.from({length:9},(_,i)=>sampleRunner(i+3))],points:Array(12).fill(''),result:null,worker:null,error:null,busy:false,opponentsReviewed:false}}
export {renderRaceWorkspace,configureEventRace,createProjectRaceState};

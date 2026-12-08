
const E=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==null&&t!==undefined)n.textContent=String(t);if(cls)n.className=cls;return n};
const add=(p,...x)=>{p.append(...x.filter(Boolean));return p};
const note=t=>E('p',t,'muted'),panel=(t,...x)=>add(E('section',null,'panel'),E('h3',t),...x),row=(...x)=>add(E('div',null,'row'),...x);
const button=(t,fn,cls='')=>{const b=E('button',t,cls);b.type='button';b.onclick=fn;return b};
const select=(a,v)=>{const x=E('select');for(const [id,t] of a){const o=E('option',t);o.value=id;x.append(o)}x.value=v;return x};
const input=(v,type='text')=>{const x=E('input');x.type=type;x.value=v??'';return x};
const label=(t,x)=>add(E('label',null,'race-field'),E('span',t),x);
const fmt=x=>Number.isFinite(x)?x.toFixed(3):'—';
const table=(hs,rs)=>{const t=E('table'),head=E('tr'),b=E('tbody');hs.forEach(h=>head.append(E('th',h)));t.append(add(E('thead'),head));for(const rr of rs){const tr=E('tr');rr.forEach(x=>tr.append(E('td',x??'—')));b.append(tr)}t.append(b);return add(E('div',null,'scroll'),t)};
const styles=['front','pace','late','end'],statKeys=['speed','stamina','power','guts','wisdom'],statNames=['스피드','스태미나','파워','근성','지능'];
const styleNames={front:'도주',pace:'선행',late:'선입',end:'추입'};
const defaultPatterns=[['front','front','pace','pace','late','late','end','end','pace'],['front','pace','late','late','late','end','end','late','end'],['front','front','front','front','pace','pace','late','end','pace']];
const defaultState={action:'T05.teams',source:'reviewed',mode:'CM',target:null,mechanics:'legacy',candidates:[],baseline:[],runnerId:'',trials:'1',seed:'42',gates:'0,3',worst:'.5',maxRaces:'240',points:Array(12).fill(''),pointEvidence:'',ground:'firm',patterns:defaultPatterns.map(x=>[...x]),weights:['1','1','1'],oppStats:{speed:1200,stamina:1400,power:1100,guts:600,wisdom:800},stat:'stamina',statValues:'1000,1200,1400',maxLoss:'0',options:[{ids:'',cost:'',requires:'',evidence:''}],budget:'1800',result:null,busy:false,error:null,worker:null};
function profile(b){
 if(!b||b.server!=='KR'||!b.characterId||!b.skillsComplete||!Array.isArray(b.skillIds)||!statKeys.every(k=>Number.isFinite(b.stats?.[k])&&b.stats[k]>0)||!['surface','distance','strategy'].every(k=>['S','A','B','C','D','E','F','G'].includes(b.aptitudes?.[k]))||!styles.includes(b.strategy))throw Error('육성마 '+(b?.characterLabel??'')+'의 캐릭터 ID/스탯/적성/각질/전체 스킬 기록 필요');
 return {id:'own:'+b.id,buildId:b.id,characterId:b.characterId,name:b.characterLabel,strategy:b.strategy,displayed:{...b.stats},aptitudes:{...b.aptitudes},mood:'normal',skillIds:[...b.skillIds]};
}
function parseNums(t){if(!t.trim())throw Error('숫자 입력 필요');const a=t.split(',').map(x=>x.trim());if(a.some(x=>x===''||!Number.isFinite(Number(x))))throw Error('쉼표로 숫자 입력');return a.map(Number)}
function buildStrategyInput(s,env){
 const n=s.mode==='CM'?9:12,builds=env.archive?.builds??[];
 if(env.event&&(s.mode!==env.event.mode||s.source!=='reviewed'||env.config?.courseId!=='course:'+env.event.courseId))throw Error('선택 대회와 일치하는 검토 설정 필요');
 if(s.source==='reviewed'&&(!env.dataset||!env.config))throw Error('한섭 데이터 및 검토 config 필요');
 const base={purpose:'benchmark',patchId:null,source:s.source,mechanics:s.mechanics,trials:Number(s.trials),...(s.source==='reviewed'?{dataset:env.dataset,config:env.config}:{})};
 if(s.mode==='LOH'){if(s.points.some(x=>x==='')||!s.pointEvidence.trim())throw Error('12개 순위 점수와 근거 직접 입력');base.rankPoints=s.points.map(Number)}
 const fields=s.patterns.map((p,i)=>({id:'field:'+i,weight:Number(s.weights[i]),ground:s.ground,runners:p.slice(0,n-3).map((strategy,j)=>({id:'op:'+i+':'+j,name:'상대 '+(j+1),strategy,displayed:{...s.oppStats},mood:'normal',aptitudes:{surface:'A',distance:'A',strategy:'A'},skillIds:[]}))}));
 const q={eventMode:s.mode,base,fields,seeds:parseNums(s.seed),gateOffsets:parseNums(s.gates),worstWeight:Number(s.worst),maxRaces:Number(s.maxRaces),target:s.target||null,pointEvidence:s.pointEvidence};
 if(!Number.isInteger(q.maxRaces)||q.maxRaces<1||q.maxRaces>1200)throw Error('브라우저 연구 경기 상한 1~1200');
 if(s.action==='T05.teams'){q.candidates=s.candidates.map(id=>profile(builds.find(b=>b.id===id)));q.limit=20;q.maxTeams=35;if(q.candidates.length<3||q.candidates.length>7)throw Error('후보 3~7명 선택')}
 else {q.team=s.baseline.map(id=>profile(builds.find(b=>b.id===id)));if(q.team.length!==3)throw Error('기준 팀 3명 선택');q.runnerId='own:'+s.runnerId;
  if(s.action==='T05.stats'){q.grids={[s.stat]:parseNums(s.statValues)};q.maxFieldLoss=Number(s.maxLoss)}
  else{q.budget=Number(s.budget);q.options=s.options.map((x,i)=>({id:'bundle:'+i,skillIds:x.ids.split(',').map(x=>x.trim()).filter(Boolean),cost:Number(x.cost),requires:x.requires.split(',').map(x=>x.trim()).filter(Boolean),evidence:x.evidence}));}
 }
 return q;
}
function renderStrategyWorkspace(env){
 const state=env.projectStrategyState??defaultState;
 const root=E('div',null,'race-workspace');
 function redraw(){root.replaceChildren();draw()}
 function change(x,k){x.onchange=()=>{state[k]=x.value;state.result=null;state.error=null;redraw()};return x}
 function edit(x,k){x.oninput=()=>{state[k]=x.value;state.result=null;root.querySelector('.strategy-results')?.remove()};return x}
 function stop(){state.worker?.terminate();state.worker=null;state.busy=false}
 function draw(){
  const action=change(select([['T05.teams','자동 3인 편성'],['T05.stats','스탯 적정선'],['T05.skills','SP 대비 효율']],state.action),'action');
  const mode=change(select([['CM','챔미'],['LOH','말오스']],state.mode),'mode'),source=change(select([['fixture','가상 코스'],['reviewed','검토 후보 코스']],state.source),'source');if(env.event){mode.disabled=true;source.disabled=true}
  const p=panel('전략 최적화 연구실',E('p','연구 가정 · 실제 상대 분포, 한섭 공식 점수·패치 미인증','error'),note('현재 설정 코스: '+(env.config?.courseId??'없음')+' · 합성 상대 세 편성, 사용자가 지정한 스탯·가중치·시드로 비교.'),add(E('div',null,'race-config-grid'),label('분석',action),label('대회',mode),label('코스',source),label('기믹',change(select([['legacy','기존'],['t05-candidate-v1','T05 후보']],state.mechanics),'mechanics')),label('반복 수',edit(input(state.trials,'number'),'trials')),label('시드 (쉼표)',edit(input(state.seed),'seed')),label('게이트 이동 (쉼표)',edit(input(state.gates),'gates')),label('최악 성적 가중치',edit(input(state.worst,'number'),'worst')),label('최대 연구 경기',edit(input(state.maxRaces,'number'),'maxRaces'))));
  root.append(p);
  const builds=env.archive?.builds?.filter(b=>b.server==='KR')??[];
  const pool=state.action==='T05.teams'?state.candidates:state.baseline,box=panel(state.action==='T05.teams'?'후보 육성마 3~7명':'기준 육성마 3명');
  const list=E('div',null,'picker-list');for(const b of builds){const x=E('input');x.type='checkbox';x.checked=pool.includes(b.id);x.onchange=()=>{if(x.checked&&pool.length>=(state.action==='T05.teams'?7:3)){x.checked=false;return}if(x.checked)pool.push(b.id);else pool.splice(pool.indexOf(b.id),1);state.result=null;redraw()};list.append(add(E('label'),x,document.createTextNode(' '+b.characterLabel+' · '+(styleNames[b.strategy]??'미상'))))}
  if(!builds.length)list.append(note('기록 탭에서 한섭 육성마를 등록해야 함.'));
  box.append(list);root.append(box);
  const opponents=panel('상대 3편성 · 합성 가정',note('세 편성의 각질 분포가 서로 달라야 한다. 상대는 스킬 없음·적성 A·보통 컨디션으로 가정. 실제 표본 아님.'));
  const sg=E('div',null,'race-stat-grid');statKeys.forEach((k,i)=>{const x=input(state.oppStats[k],'number');x.oninput=()=>{state.oppStats[k]=Number(x.value);state.result=null;root.querySelector('.strategy-results')?.remove()};sg.append(label(statNames[i],x))});opponents.append(sg,label('마장',change(select([['firm','양호'],['good','다습'],['soft','포화'],['heavy','불량']],state.ground),'ground')));
  state.patterns.forEach((p,i)=>{const g=E('div',null,'race-config-grid');const weight=input(state.weights[i],'number');weight.oninput=()=>{state.weights[i]=weight.value;state.result=null;root.querySelector('.strategy-results')?.remove()};g.append(label('가중치',weight));p.slice(0,state.mode==='CM'?6:9).forEach((v,j)=>{const x=select(Object.entries(styleNames),v);x.onchange=()=>{p[j]=x.value;state.result=null;root.querySelector('.strategy-results')?.remove()};g.append(label('상대 '+(j+1),x))});opponents.append(panel('편성 '+(i+1),g))});root.append(opponents);
  if(state.mode==='LOH'){const g=E('div',null,'race-point-grid');state.points.forEach((p,i)=>{const x=input(p,'number');x.oninput=()=>{state.points[i]=x.value;state.result=null;root.querySelector('.strategy-results')?.remove()};g.append(label((i+1)+'위',x))});root.append(panel('순위 점수 연구 가정',note('보너스 미포함. 실제 공식 점수 자동 채우지 않음.'),g,label('점수표 근거',edit(input(state.pointEvidence),'pointEvidence'))))}
  if(state.action!=='T05.teams'){const choices=[['','선택'],...builds.filter(b=>state.baseline.includes(b.id)).map(b=>[b.id,b.characterLabel])];const p=panel('비교 대상',label('변경 주자',change(select(choices,state.runnerId),'runnerId')));
   if(state.action==='T05.stats')p.append(label('스탯',change(select(statKeys.map((k,i)=>[k,statNames[i]]),state.stat),'stat')),label('시험값 (쉼표)',edit(input(state.statValues),'statValues')),label('최대 상대별 손실 허용',edit(input(state.maxLoss,'number'),'maxLoss')));
   else{p.append(label('SP 예산',edit(input(state.budget,'number'),'budget')));state.options.forEach((x,i)=>{const g=E('div',null,'race-config-grid');for(const [key,title] of [['ids','스킬 ID 묶음 (쉼표)'],['cost','SP 비용'],['requires','선행 스킬 ID'],['evidence','비용 근거']]){const v=input(x[key],key==='cost'?'number':'text');v.oninput=()=>{x[key]=v.value;state.result=null;root.querySelector('.strategy-results')?.remove()};g.append(label(title,v))}p.append(panel('후보 '+(i+1),g,button('제거',()=>{state.options.splice(i,1);state.result=null;redraw()})))});p.append(button('스킬 후보 추가',()=>{if(state.options.length>=12)return;state.options.push({ids:'',cost:'',requires:'',evidence:''});state.result=null;redraw()}))}
   root.append(p)
  }
  const run=panel('전략 계산');
  if(state.busy)run.append(note('Worker 계산 중'),button('중단',()=>{stop();state.error='중단됨';redraw()}));
  else run.append(button('연구 전략 실행',()=>{try{const q=buildStrategyInput(state,env);state.error=null;state.result=null;state.busy=true;const w=new Worker(new URL('./race-worker.mjs',import.meta.url),{type:'module'});state.worker=w;w.onmessage=e=>{stop();if(e.data.ok)state.result=e.data.result;else state.error=e.data.error;redraw()};w.onerror=e=>{stop();state.error=e.message||'Worker 오류';redraw()};w.postMessage({action:state.action,input:q});redraw()}catch(e){stop();state.error=e.message;redraw()}},'primary'));
  if(state.error)run.append(E('p',state.error,'error'));root.append(run);
  if(state.busy)root.querySelectorAll('input,select,button').forEach(x=>{if(x.textContent!=='중단')x.disabled=true});
  if(state.result){const o=state.result,out=panel('전략 연구 결과',note(o.status+' · '+o.races+'경기 · '+o.metric+' · 실제 정확도 인증 아님'));out.classList.add('strategy-results');
   if(o.action==='teams')out.append(table(['팀','각질 구성','강건 점수','평균','최악','최대 후회값'],(o.results??[]).map(x=>[x.team.map(y=>y.name).join(' / '),x.composition,fmt(x.robust),fmt(x.mean),fmt(x.worst),fmt(x.maxRegret)])));
   if(o.action==='stats')out.append(table(['스탯','시험값','강건 점수 변화','최악 편성 변화','허용 충족'],(o.targets??[]).flatMap(x=>x.curve.map(v=>[x.stat,v.value,fmt(v.deltaRobust),fmt(v.worstDelta),v.meetsTolerance?'예':'아니오']))));
   if(o.action==='skills')out.append(table(['스킬','SP','강건 점수 변화','100SP당','최악 변화'],(o.results??[]).map(x=>[x.skillIds.join(', '),x.cost,fmt(x.deltaRobust),fmt(x.per100SP),fmt(x.worstDelta)])));
   out.append(note((o.failures??[]).length+'건 실패 · '+(o.limitations??[]).join(' / ')),button('전체 결과 JSON 저장',()=>env.download(o,'umaking-strategy-research.json')));root.append(out)
  }
 }
 draw();return root;
}
function configureEventStrategy(e){const state=defaultState;if(state.busy)throw Error('진행 중인 전략 연구 먼저 종료');if(state.target===e.id&&state.mode===e.mode&&state.source==='reviewed')return;state.mode=e.mode;state.source='reviewed';state.target=e.id;state.result=null;state.error=null}
function createProjectStrategyState(event,builds){const ids=builds.map(b=>b.id);return {...JSON.parse(JSON.stringify(defaultState)),mode:event.mode,source:'reviewed',target:event.id,candidates:[...ids],baseline:[...ids],runnerId:ids[0]??'',result:null,busy:false,error:null,worker:null}}
export {renderStrategyWorkspace,buildStrategyInput,configureEventStrategy,createProjectStrategyState};

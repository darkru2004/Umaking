import {validateArchive} from '../records/archive.mjs';
const $=id=>document.getElementById(id),main=$('main'),nav=$('nav');
const tabs=['홈','대회','계산실','육성','기록'];let active='홈',report=null,archive=null;
const E=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
const panel=(title,body)=>{const p=E('div',undefined,'panel');p.append(E('h3',title));if(typeof body==='string')p.append(E('p',body,'muted'));else p.append(body);return p};
const grid=(...nodes)=>{const d=E('div',undefined,'grid');d.append(...nodes);return d};
const table=(headers,rows)=>{const wrap=E('div',undefined,'scroll'),t=E('table'),h=E('thead'),b=E('tbody'),tr=E('tr');headers.forEach(x=>tr.append(E('th',x)));h.append(tr);for(const row of rows){const x=E('tr');row.forEach(y=>x.append(E('td',String(y??'미상'))));b.append(x)}t.append(h,b);wrap.append(t);return wrap};
const fmt=x=>Number.isFinite(x)?x.toFixed(3):'미상';
function upload(label,onLoad){const box=E('div'),input=E('input'),msg=E('p',label,'muted');input.type='file';input.accept='.json,application/json';input.setAttribute('aria-label',label);input.onchange=async()=>{try{const file=input.files[0];if(!file)return;if(file.size>30_000_000)throw Error('30MB 초과');await onLoad(JSON.parse(await file.text()));render()}catch(e){msg.textContent=e.message;msg.className='error'}};box.append(msg,input);return box}
function reportCheck(x){
 if(!x||x.type!=='umakingResearchReport'||x.schemaVersion!=='0.2.0'||x.server!=='KR'||x.patchId!==null||x.simulationReady!==false||x.purpose!=='benchmark'||x.externalComparison?.compared!==0||x.externalComparison?.mae!==null||!Array.isArray(x.rows)||!Number.isInteger(x.trials)||x.trials<1||x.trials>1000||x.rows.some(r=>typeof r.skillId!=='string'||!['research_calculated','blocked'].includes(r.status)||(r.status==='research_calculated'&&(!Number.isFinite(r.expectedLengths)||!Number.isFinite(r.activationRate)||r.activationRate<0||r.activationRate>1))))throw Error('지원하지 않는 연구 결과');
 return x;
}
function render(){nav.replaceChildren();for(const t of tabs){const b=E('button',t);b.setAttribute('aria-selected',String(t===active));b.onclick=()=>{active=t;render()};nav.append(b)}main.replaceChildren();const s=E('section');s.append(E('h2',active));
 if(active==='홈'){s.append(grid(panel('프로젝트 상태','J02 연구 연결 · 엔진/계승 기준선 통합'),panel('챔미 / 말오스','대회 데이터 연동 대기'),panel('한국 서버','공식 패치 확인 전 제품 계산 중지')),panel('연구용 프리뷰','연구 결과 및 대회 기록을 파일로 열 수 있다. 개인 데이터는 서버로 전송하지 않으며 새로고침 시 초기화된다.')); }
 if(active==='대회')s.append(grid(panel('챔피언스 미팅','코스·각질·스킬·3인 편성 (P12 대기)'),panel('리그 오브 히어로즈','점수·착순 안정성 (P13 대기)')),panel('미래시','일섭 미래시는 한섭 현재와 분리. 공식 일정 검증 대기.'));
 if(active==='계산실'){s.append(panel('연구 결과 불러오기',upload('J02 v0.2 연구 JSON',x=>{report=reportCheck(x)})));if(report){s.append(panel('연구 전용 · 실제 승률 아님',String(report.courseId)+' · '+report.trials+'회 · 외부 수치 비교 0건'),panel('스킬별 비교',table(['스킬 ID','상태','예시 마신','발동률'],report.rows.map(r=>[r.skillId,r.status==='blocked'?'차단: '+(r.reason??'미지원'):'연구',r.status==='blocked'?'—':fmt(r.expectedLengths),r.status==='blocked'?'—':(100*r.activationRate).toFixed(1)+'%']))));}s.append(panel('다인 레이스','P08 구현 전 승률·착순 예측 없음.'))}
 if(active==='육성')s.append(grid(panel('부모·조부모','P05/P10 연구 최적화 코드 통합. 실데이터 및 한섭 공식 검증 대기.'),panel('서포트·본육성','시나리오 공식 및 최적화 미완료'),panel('미래시·투자','확정 일정과 예측 분리 예정')));
 if(active==='기록'){s.append(panel('내 아카이브 열기',upload('P15 archive JSON',async x=>{const response=await fetch('../records/archive.schema.json');if(!response.ok)throw Error('스키마 로드 실패');const schema=await response.json();const errors=validateArchive(x,schema);if(errors.length)throw Error(errors.slice(0,3).join(' / '));archive=x})));if(archive){s.append(grid(panel('대회',String(archive.events.length)),panel('육성마',String(archive.builds.length)),panel('레이스',String(archive.races.length))),panel('대회 기록',table(['대회','모드','상태'],archive.events.map(e=>[e.title,e.mode,e.status]))))}else s.append(panel('대회 및 룸매치','개인 기록은 로컬 파일로 열기. 공개 레포에는 저장하지 않음.'))}
 main.append(s)}
render();

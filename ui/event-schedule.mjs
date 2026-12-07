// Korean announcement snapshot, checked 2026-12-07. No fabricated course IDs or dates.
const source='https://x.com/umamusume_kor';
const events=[
{id:'loh-2026-12',mode:'LOH',name:'리그 오브 히어로즈',label:'삿포로 잔디 2600m',courseId:'10105',start:'2026-12-04T12:00:00+09:00',end:'2026-12-13T11:59:59+09:00',dateLabel:'2026.12.04~13',condition:'우회전 · 여름 · 낮'},
{id:'cm-2027-01',mode:'CM',name:'챔피언스 미팅 CLASSIC',label:'교토 잔디 2000m',courseId:'10807',startDate:'2027-01-11',dateLabel:'2027.01.11 예정',condition:'우회전 · 내측 · 가을 · 맑음 · 양호 · 낮'},
{id:'cm-2027-02',mode:'CM',name:'챔피언스 미팅 SPRINT',label:'니이가타 잔디 1200m',courseId:null,startDate:'2027-02-11',dateLabel:'2027.02.11 예정',condition:'좌회전 · 내측 · 가을 · 흐림 · 양호 · 낮'},
{id:'loh-2027-03',mode:'LOH',name:'리그 오브 히어로즈',label:'더트 마일',courseId:null,month:'2027-03',dateLabel:'2027.03 중순 예정',condition:'세부 코스 미확정'},
{id:'cm-2027-04',mode:'CM',name:'챔피언스 미팅 MILE',label:'잔디 마일',courseId:null,month:'2027-04',dateLabel:'2027.04 중순 예정',condition:'세부 코스 미확정 · 디버프 없음 특수 규칙 예고'}
];
function kstDate(now){return new Date(now+9*3600000).toISOString().slice(0,10)}
function eventStatus(e,now=Date.now()){
 if(e.end&&now>Date.parse(e.end))return '종료';
 if(e.start)return now<Date.parse(e.start)?'예정':'진행 중';
 const day=kstDate(now);
 if(e.startDate)return day<e.startDate?'예정':'상세 일정 재확인';
 if(e.month)return day.slice(0,7)<=e.month?'예정':'상세 일정 재확인';
 return '미확정';
}
function nextEvent(now=Date.now()){return events.find(e=>eventStatus(e,now)==='예정')??null}
export {events,eventStatus,nextEvent,source};

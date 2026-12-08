import * as P from '../records/training-project.mjs';
import {compareResearchSession} from '../records/compare.mjs';
import {buildForesight,planBudget} from '../optimizer/training-plans.mjs';
const E=(t,v)=>{const x=document.createElement(t);if(v!=null)x.textContent=String(v);return x},add=(p,...xs)=>{p.append(...xs);return p},field=(t,x)=>add(E('label'),E('span',t+' '),x);
const input=(v='',type='text')=>{const x=E('input');x.type=type;x.value=v;return x};
const select=opts=>{const x=E('select');for(const [id,t] of opts){const o=E('option',t);o.value=id;x.append(o)}return x};
const pct=x=>Number.isFinite(x)?(100*x).toFixed(1)+'%':'미확인';
function renderHistory(p,env,update,btn,table){
 const root=E('section');root.className='panel';root.append(E('h3','저장된 상대 편성별 연구 결과'));
 const rows=P.simulationHistory(p);
 if(!rows.length)return add(root,E('p','저장된 연구 결과 없음.'));
 root.append(E('p','현재 팀의 개별 연구 결과 비교. 서로 다른 시드·마장·상대 스탯은 통제 비교가 아님.'));
 root.append(table(['편성','기록 시각','현재 팀','연구 1착률','상위3 기대','반복','시드','마장'],rows.map(x=>[x.label,x.savedAt.slice(0,16),x.current?'일치':'재검토',pct(x.report.team.teamWin),x.report.team.expectedTop3.toFixed(2),x.report.trials,x.report.seed,x.report.ground])));
 for(const x of rows){const d=E('details');d.append(E('summary',x.label+' · 상세/룸매치 비교'),table(['출전마','내 팀','각질','스탯','스킬 수'],x.report.runners.map(u=>[u.name,u.own?'내 팀':'상대',u.strategy,Object.values(u.displayed).join(' / '),u.skillIds.length])),btn('저장 결과 JSON',()=>env.download(x,'umaking-research-'+x.id+'.json')));
 const sessions=env.archive?.sessions?.filter(s=>s.kind==='ROOM'&&s.sampling==='controlled'&&s.split!=='none'&&s.plan)??[];
 if(sessions.length){const s=select(sessions.map(y=>[y.id,y.label??y.id]));d.append(field('통제 룸매치',s),btn('동일 기록 비교·저장',()=>{const result=compareResearchSession(env.archive,s.value,x.report);return update(P.saveRoomComparison(p,x.id,result))}))}
 else d.append(E('p','통제 룸매치 세션 없음. 기록 탭에서 실제 상대까지 보관해야 비교 가능.'));
 for(const y of x.comparisons??[]){const z=y.result;d.append(E('p','탐색 비교: '+z.sampleCount+'경기 / 제외 '+z.excluded.length+' / 평균 착순 MAE '+(z.meanRankMAE?.toFixed(3)??'미상')),table(['주자','연구 1착률','관측 1착률','관측 평균 순위'],z.rows.map(v=>[x.report.runners.find(u=>u.id===v.runnerId)?.name??v.runnerId,pct(v.predictedWin),pct(v.observedWin),v.observedRank?.toFixed(2)??'미상'])),E('p',z.limitations.join(' · ')))}
 root.append(d)}
 return root
}
function renderFuturePlan(p,env,btn,table){
 const root=E('section');root.className='panel';root.append(E('h3','이 대회를 위한 미래시·투자 계획'));
 const until=input((p.event.data.start??'').slice(0,10),'date'),body=E('div');
 root.append(field('준비 마감일',until),E('p','마감일 이후 카드 제외. 예측 실장일은 공식 일정이 아니며 실제 보유·천장 비용은 직접 입력.'));
 root.append(btn('미래시 후보 조회',()=>{const out=buildForesight({training:env.training,extra:env.extra,until:until.value});body.replaceChildren(E('p','기준 '+out.asOf+' / '+out.cards.length+'개 후보'));
 const opts=out.cards.filter(x=>x.date&&['source-scheduled','estimated'].includes(x.status)),selected=new Map(),cards=E('div'),budgetBody=E('div');
 const q=input(''),names=new Map((env.dataset?.records??env.catalog?.records??[]).map(x=>[x.id,x.name]));
 function draw(){cards.replaceChildren();const query=q.value.trim().toLowerCase();for(const x of opts.filter(x=>(names.get(x.id)??x.id).toLowerCase().includes(query)).slice(0,50)){cards.append(add(E('div'),E('span',(names.get(x.id)??x.id)+' · '+x.date+' · '+x.status+' '),btn('투자 후보 추가',()=>{if(selected.has(x.id))return;if(selected.size>=12)throw Error('후보 12개 한도');selected.set(x.id,{x,cost:input('','number'),priority:input('1','number')});renderSelected()})))}}q.oninput=draw;draw();
 const chosen=E('div'),balance=input('','number'),reserve=input('0','number'),allow=input('','checkbox');allow.type='checkbox';
 function renderSelected(){chosen.replaceChildren(...[...selected.values()].map(({x,cost,priority})=>add(E('div'),E('span',names.get(x.id)??x.id),field('필요 쥬얼',cost),field('우선순위',priority),btn('삭제',()=>{selected.delete(x.id);renderSelected()}))))}
 body.append(E('p','날짜 충돌/미확정 후보 '+(out.cards.length-opts.length)+'개는 예산 계산에서 제외.'),field('카드 검색',q),cards,chosen,field('현재 쥬얼',balance),field('보존 쥬얼',reserve),field('예측 일정 사용 허용',allow),btn('보유 쥬얼 투자 조합 계산',()=>{if(!balance.value||!selected.size||[...selected.values()].some(v=>!v.cost.value||!v.priority.value))throw Error('잔액·후보 비용·우선순위 입력 필요');const result=planBudget({asOf:out.asOf,until:out.until,balance:Number(balance.value),reserve:Number(reserve.value),income:[],allowEstimated:allow.checked,projects:[...selected.values()].map(({x,cost,priority})=>({id:x.id,date:x.date,status:x.status,cost:Number(cost.value),priority:Number(priority.value),evidence:'사용자 비용/우선순위 가정'}))});budgetBody.replaceChildren(E('p','추가 쥬얼 수입 미반영 · 공식 일정/획득 보장 아님'),table(['조합','비용','잔액','우선순위'],result.results.map(y=>[y.selected.map(id=>names.get(id)??id).join(' / '),y.spent,y.endingBalance,y.priority])),E('p','제외 '+result.excluded.map(x=>x.id).join(', ')))}),budgetBody);
 }),body);return root
}
export {renderHistory,renderFuturePlan};

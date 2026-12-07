
const NS='http://www.w3.org/2000/svg',palette=['#e7c47d','#91d6aa','#8fb8f3','#e5a0ab','#b4a0df','#9bc8ce','#f0a968','#b7c6d7','#82a46f','#d3a6cd','#6ab3cc','#c6c47e'];
function svgNode(tag,attrs={},text=null){const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==null)n.textContent=text;return n}
function eventTimeline(out){
 const w=920,h=65+out.runners.length*25,l=152,right=24,top=30;
 const end=Math.max(1,...out.sample.runners.map(x=>x.finishTimeS)),X=t=>l+(w-l-right)*Math.max(0,Math.min(end,t))/end;
 const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':'대표 경기 이벤트 시간축'});
 const labels=new Map(out.runners.map(x=>[x.id,x]));
 for(let i=0;i<=5;i++){const t=end*i/5,x=X(t);svg.append(svgNode('line',{x1:x,y1:top-9,x2:x,y2:h-21,stroke:'#385247','stroke-width':1}),svgNode('text',{x,y:h-5,fill:'#b3c3b8','font-size':11,'text-anchor':'middle'},t.toFixed(0)+'s'))}
 const events=(out.sample.events??[]).filter(e=>['skill','debuff','finalDuel','overtake','rankGain','spurt','finish','leadContest'].includes(e.type));
 const ordered=[...out.sample.runners].sort((a,b)=>a.rank-b.rank);
 ordered.forEach((u,i)=>{const y=top+i*25,color=palette[i%palette.length],label=labels.get(u.id);svg.append(svgNode('text',{x:4,y:y+4,fill:label?.own?'#e7c47d':'#edf4ee','font-size':11},String(label?.name??u.id).slice(0,20)),svgNode('line',{x1:l,y1:y,x2:X(u.finishTimeS),y2:y,stroke:color,'stroke-width':3,opacity:.65}),svgNode('circle',{cx:X(u.finishTimeS),cy:y,r:4,fill:color}));
  if(Number.isFinite(u.spurtTime))svg.append(svgNode('circle',{cx:X(u.spurtTime),cy:y,r:4,fill:'#fff',stroke:'#26352e'}));
  if(Number.isFinite(u.starvedAt))svg.append(svgNode('circle',{cx:X(u.starvedAt),cy:y,r:4,fill:'#ff827b'}));
  for(const e of events.filter(e=>e.runnerId===u.id&&Number.isFinite(e.t))){if(!['skill','debuff','finalDuel','leadContest'].includes(e.type))continue;const node=svgNode('circle',{cx:X(e.t),cy:y,r:3,fill:e.type==='skill'?'#8ff0b2':e.type==='debuff'?'#ff827b':'#e7c47d'});node.append(svgNode('title',{},e.type+' · '+e.t.toFixed(2)+'초'));svg.append(node)}
 });
 return svg;
}
function tracePlot(trace,metadata,metric){
 if(!trace||trace.version!=='t05-trace-v1'||!Array.isArray(trace.frames)||trace.frames.length<2||trace.frames.length>10000)return null;
 const ids=metadata.map(x=>x.id),w=920,h=260,left=52,bottom=34,top=16,right=18;
 const frames=trace.frames,valid=frames.every((f,i)=>Number.isFinite(f.t)&&f.t>=0&&(i===0||f.t>frames[i-1].t)&&Array.isArray(f.runners)&&new Set(f.runners.map(x=>x.id)).size===ids.length&&f.runners.length===ids.length&&f.runners.every(x=>ids.includes(x.id)&&Number.isFinite(x[metric])&&x[metric]>=0));
 if(!valid)return null;
 const values=frames.flatMap(f=>f.runners.map(x=>x[metric])),max=metric==='rank'?ids.length:Math.max(1,...values),min=metric==='rank'?1:0,span=Math.max(1,max-min);
 const t0=frames[0].t,t1=frames.at(-1).t,X=t=>left+(w-left-right)*(t-t0)/(t1-t0),Y=v=>top+(h-bottom-top)*(metric==='rank'?(v-min)/span:(max-v)/span);
 const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':metric+' 연구 시계열'});
 for(let i=0;i<=4;i++){const val=min+span*i/4,y=Y(val);svg.append(svgNode('line',{x1:left,y1:y,x2:w-right,y2:y,stroke:'#385247'}),svgNode('text',{x:left-6,y:y+4,fill:'#b3c3b8','font-size':11,'text-anchor':'end'},val.toFixed(1)))}
 for(let i=0;i<=5;i++){const t=t0+(t1-t0)*i/5;svg.append(svgNode('text',{x:X(t),y:h-9,fill:'#b3c3b8','font-size':11,'text-anchor':'middle'},t.toFixed(0)+'s'))}
 ids.forEach((id,i)=>{const points=frames.map(f=>X(f.t).toFixed(2)+','+Y(f.runners.find(x=>x.id===id)[metric]).toFixed(2)).join(' ');svg.append(svgNode('polyline',{points,fill:'none',stroke:palette[i%palette.length],'stroke-width':metadata[i].own?2.7:1.2,opacity:metadata[i].own?1:.55}))});
 return svg;
}

function distancePlot(trace,metadata,metric){
 if(trace?.kind!=='distance-sampled-research-trace'||!Number.isFinite(trace.distanceM)||trace.distanceM<=0||!Array.isArray(trace.runners))return null;
 const ids=metadata.map(x=>x.id),series=trace.runners;
 if(series.length!==ids.length||new Set(series.map(x=>x.id)).size!==ids.length||series.some(x=>!ids.includes(x.id)||!Array.isArray(x.points)||x.points.length<2||x.points.length>502||x.points.some((p,i)=>!Number.isFinite(p.distanceM)||p.distanceM<0||p.distanceM>trace.distanceM||(i>0&&p.distanceM<=x.points[i-1].distanceM)||!Number.isFinite(p[metric])||p[metric]<0)))return null;
 const w=920,h=280,l=58,r=20,top=16,bottom=34;
 const max=metric==='rank'?ids.length:Math.max(1,...series.flatMap(x=>x.points.map(p=>p[metric]))),min=metric==='rank'?1:0,span=Math.max(1,max-min);
 const X=x=>l+(w-l-r)*x/trace.distanceM,Y=v=>top+(h-top-bottom)*(metric==='rank'?(v-min)/span:(max-v)/span);
 const svg=svgNode('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':'거리별 '+metric});
 for(let i=0;i<=4;i++){const val=min+span*i/4,y=Y(val);svg.append(svgNode('line',{x1:l,y1:y,x2:w-r,y2:y,stroke:'#385247'}),svgNode('text',{x:l-6,y:y+4,fill:'#b3c3b8','font-size':11,'text-anchor':'end'},val.toFixed(1)))}
 for(let i=0;i<=5;i++){const m=trace.distanceM*i/5;svg.append(svgNode('text',{x:X(m),y:h-8,fill:'#b3c3b8','font-size':11,'text-anchor':'middle'},m.toFixed(0)+'m'))}
 metadata.forEach((u,i)=>{const s=series.find(x=>x.id===u.id);const poly=svgNode('polyline',{points:s.points.map(p=>X(p.distanceM).toFixed(2)+','+Y(p[metric]).toFixed(2)).join(' '),fill:'none',stroke:palette[i%palette.length],'stroke-width':u.own?2.8:1.2,opacity:u.own?1:.55});poly.append(svgNode('title',{},u.name));svg.append(poly)});
 return svg;
}

function renderRaceCharts(out){
 const root=document.createElement('div');root.className='race-chart-panel';
 const title=document.createElement('h3');title.textContent='대표 경기 시간축';root.append(title,eventTimeline(out));
 const caption=document.createElement('p');caption.className='muted';caption.textContent='선분=완주까지 시간 · 흰색=스퍼트 · 녹색=스킬 · 붉은색=고갈/디버프 · 노란색=경합. 실제 위치 그래프가 아님.';root.append(caption);
 if(out.sample.distanceTrace?.kind==='distance-sampled-research-trace'){
  const options=[['speedMps','실제 이동 속도(m/s)'],['hp','잔여 HP'],['rank','착순'],['gapLeaderM','선두 거리 차이(m)'],['timeS','누적 시간(초)']],select=document.createElement('select'),view=document.createElement('div'),legend=document.createElement('div');
  options.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)});
  out.runners.forEach((u,i)=>{const s=document.createElement('span');s.textContent=(u.own?'★ ':'')+u.name+'  ';s.style.color=palette[i%palette.length];legend.append(s)});
  function update(){const graph=distancePlot(out.sample.distanceTrace,out.runners,select.value);view.replaceChildren();if(graph)view.append(graph);else view.textContent='유효한 거리별 표본 없음'}
  select.onchange=update;const p=document.createElement('p');p.className='muted';p.textContent='100m 간격 엔진 표본. 각 주자의 해당 거리 통과 시각 기준이며 동시 시각 비교가 아님. 엔진 프레임 내 보간값.';root.append(p,select,legend,view);update();
 }else if(out.sample.trace?.version==='t05-trace-v1'){
  const options=[['distanceM','위치(m)'],['speedMps','속도(m/s)'],['hp','잔여 HP'],['rank','착순']],select=document.createElement('select'),view=document.createElement('div');
  options.forEach(([v,t])=>{const o=document.createElement('option');o.value=v;o.textContent=t;select.append(o)});
  function update(){const graph=tracePlot(out.sample.trace,out.runners,select.value);view.replaceChildren();if(graph)view.append(graph);else view.textContent='유효한 시계열 없음'}
  select.onchange=update;root.append(select,view);update();
 }else{const p=document.createElement('p');p.className='muted';p.textContent='실제 위치·속도·HP·착순 시계열: 엔진의 trace 계약 출력 대기. 임의 보간하지 않음.';root.append(p)}
 return root;
}
export {renderRaceCharts,tracePlot};

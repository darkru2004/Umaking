// Opt-in distance sampling. Interpolates the existing frame, never changes simulation.
function createDistanceTrace(stepM,d,rows){
 if(stepM===undefined||stepM===null)return null;
 if(!Number.isFinite(stepM)||stepM<10||stepM>d||d/stepM>500)throw Error("distanceTraceM must be 10m or larger, at most 500 intervals");
 const ordered=[...rows].sort((a,b)=>a.gate-b.gate);
 return {stepM,d,next:new Map(ordered.map(u=>[u.id,Math.min(stepM,d)])),series:new Map(ordered.map((u,i)=>[u.id,[{distanceM:0,timeS:0,speedMps:u.v,internalSpeedMps:u.v,hp:u.hp,hpRatio:u.hp/u.initialHp,rank:i+1,lane:u.lane??null,gapLeaderM:0}]]))};
}
function capture(rows){return rows.map(u=>({id:u.id,gate:u.gate,x:u.x,v:u.v,hp:u.hp,initialHp:u.initialHp,lane:u.lane??null,finish:u.finish??null}));}
function recordDistanceFrame(tr,before,after,t,h){
 if(!tr)return;
 const prev=new Map(before.map(u=>[u.id,u]));
 function at(u,time){const a=prev.get(u.id),span=a.finish!==null?0:u.finish!==null?Math.max(0,u.finish-t):h,alpha=span>0?Math.max(0,Math.min(1,(time-t)/span)):1;
  return {id:u.id,gate:u.gate,x:a.x+(u.x-a.x)*alpha,v:a.v+(u.v-a.v)*alpha,hp:a.hp+(u.hp-a.hp)*alpha,finish:u.finish!==null&&u.finish<=time+1e-9?u.finish:null,lane:u.lane,actual:span>0?(u.x-a.x)/span:0,initialHp:u.initialHp};}
 for(const u of after){const a=prev.get(u.id);if(a.finish!==null||u.x<=a.x)continue;let mark=tr.next.get(u.id);
  while(mark!==null&&mark<=u.x+1e-8){const span=u.finish!==null?u.finish-t:h,alpha=Math.max(0,Math.min(1,(mark-a.x)/(u.x-a.x))),time=t+span*alpha;
   const pack=after.map(v=>at(v,time));pack.sort((a,b)=>{if(a.finish!==null||b.finish!==null){if(a.finish===null)return 1;if(b.finish===null)return -1;if(a.finish!==b.finish)return a.finish-b.finish;}return b.x-a.x||a.gate-b.gate;});
   const rank=pack.findIndex(v=>v.id===u.id)+1,z=pack[rank-1];tr.series.get(u.id).push({distanceM:mark,timeS:time,speedMps:z.actual,internalSpeedMps:z.v,hp:z.hp,hpRatio:z.hp/z.initialHp,rank,lane:z.lane,gapLeaderM:Math.max(0,pack[0].x-z.x)});
   mark=mark===tr.d?null:Math.min(tr.d,mark+tr.stepM);tr.next.set(u.id,mark);
  }
 }
}
function finishDistanceTrace(tr){if(!tr)return undefined;return {kind:"distance-sampled-research-trace",stepM:tr.stepM,distanceM:tr.d,rankBasis:"interpolated pack at each runner's own crossing time",speedBasis:"frame average actual movement, internal speed separately interpolated",runners:[...tr.series].map(([id,points])=>({id,points}))};}
export {createDistanceTrace,capture,recordDistanceFrame,finishDistanceTrace};

// P06 research-only flat benchmark kernel. No live KR rules are certified.
// See P04 research PR #2 and P03 handoff PR #3. All inputs in SI units.
function positive(x,n){if(!Number.isFinite(x)||x<=0)throw new Error("Invalid "+n);return x}

function finite(x,n){if(!Number.isFinite(x))throw new Error("Invalid "+n);return x}

function baseSpeed(d){positive(d,"distance");return positive(20-(d-2000)/1000,"base speed")}

function phaseAt(x,d){return x<d/6?0:x<2*d/3?1:2}

function targetSpeed(b,s,phase,c,k){return positive(b*c+(phase===2?Math.sqrt(500*positive(s,"speed"))*k*.002:0),"target speed")}

function acceleration(p,c,ks,kd){return .0006*Math.sqrt(500*positive(p,"power"))*positive(c,"acceleration coefficient")*positive(ks,"surface coefficient")*positive(kd,"distance coefficient")}

function maxHP(d,t,c){return positive(d,"distance")+.8*positive(t,"stamina")*positive(c,"HP coefficient")}

function hpRate(v,b,g,phase,ground=1,status=1){return 20*((v-b+12)/12)**2*positive(ground,"ground HP")*positive(status,"status HP")*(phase===2?1+200/Math.sqrt(600*positive(g,"guts")):1)}

function skillRollProbability(w){return Math.max(.2,Math.min(1,1-90/positive(w,"base wisdom")))}

function duration(base,d){if(finite(base,"base duration")<0)throw new Error("negative duration");return base*positive(d,"distance")/1000}

function inspectDataset(ds,ids=[]){const issues=[];if(!ds||ds.type!=="dataset")return {ready:false,issues:["INVALID_DATASET"]};if(ds.server!=="KR")issues.push("NOT_KR");if(!ds.patchId)issues.push("PATCH_UNKNOWN");if(!Array.isArray(ds.records))return {ready:false,issues:[...issues,"MISSING_RECORDS"]};const records=new Map(ds.records.map(r=>[r.id,r]));if(records.size!==ds.records.length)issues.push("DUPLICATE_IDS");for(const id of ids){const r=records.get(id);if(!r)issues.push("MISSING:"+id);else {if(r.payload?.simulationReady!==true)issues.push("UNVERIFIED:"+id);if(r.availability!=="released")issues.push("AVAILABILITY_UNKNOWN:"+id)}}return {ready:issues.length===0,issues}}

function simulateFlatBenchmark(input){
  if(input.mode!=="benchmark")throw new Error("Research kernel supports benchmark only");
  const {distanceM:d,stats,coefficients:c}=input;
  const b=baseSpeed(d),dt=positive(input.dt??1/60,"dt");
  if(dt>1/15)throw new Error("dt too large");
  const {speed:s,stamina:st,power:p,guts:g}=stats;
  for(const [name,arr] of [["target",c.target],["accel",c.accel],["decel",c.decel]]){if(!Array.isArray(arr)||arr.length!==3)throw new Error("Invalid "+name);arr.forEach(x=>positive(x,name))}
  for(const [name,value] of Object.entries({distanceSpeed:c.distanceSpeed,distanceAccel:c.distanceAccel,surfaceAccel:c.surfaceAccel,groundHP:c.groundHP,hp:c.hp,dashAccel:c.dashAccel,starvedDecel:c.starvedDecel,starvedTarget:c.starvedTarget,initialSpeed:c.initialSpeed,dashEndSpeed:c.dashEndSpeed}))positive(value,name);
  if(c.dashEndSpeed<=c.initialSpeed)throw new Error("invalid dash thresholds");
  positive(g,"guts");
  const spurt=input.spurt??null;
  if(spurt&&(finite(spurt.startM,"spurt start")<2*d/3||spurt.startM>=d||!Number.isFinite(spurt.targetMps)||spurt.targetMps<=0))throw new Error("invalid fixed spurt");
  const initialHP=maxHP(d,st,c.hp);
  let t=0,x=0,v=c.initialSpeed,hp=initialHP,dash=true;
  let phaseTimes=[0,null,null],spurtTime=null,starvedAt=null;
  const maxT=positive(input.maxTimeS??600,"max time");
  while(x<d&&t<maxT){
    const ph=phaseAt(x,d);
    const depleted=hp<=0;
    if(depleted&&starvedAt===null)starvedAt=t;
    if(dash&&(v>=c.dashEndSpeed||depleted))dash=false;
    const sprint=spurt&&x>=spurt.startM&&!depleted;
    if(sprint&&spurtTime===null)spurtTime=t;
    const target=depleted?c.starvedTarget:dash?c.dashEndSpeed:sprint?spurt.targetMps:targetSpeed(b,s,ph,c.target[ph],c.distanceSpeed);
    const a=depleted?c.starvedDecel:v<=target?acceleration(p,c.accel[ph],c.surfaceAccel,c.distanceAccel)+(dash?c.dashAccel:0):c.decel[ph];
    const h=Math.min(dt,maxT-t);
    const nextV=v<target?Math.min(target,v+a*h):Math.max(target,v-a*h);
    const dx=(v+nextV)*.5*h;
    const fraction=Math.min(1,(d-x)/dx);
    const step=h*fraction, nx=Math.min(d,x+dx*fraction);
    const avgV=(v+(v+(nextV-v)*fraction))*.5;
    hp=Math.max(0,hp-hpRate(avgV,b,g,ph,c.groundHP)*step);
    for(let j=1;j<=2;j++){const boundary=j===1?d/6:2*d/3;if(phaseTimes[j]===null&&nx>=boundary)phaseTimes[j]=t+step*(boundary-x)/(nx-x)}
    t+=step;x=nx;v+=(nextV-v)*fraction;
  }
  if(x<d)throw new Error("benchmark did not finish");
  return {mode:"benchmark",finishTimeS:t,remainingHp:hp,initialHP,phaseTimes,spurtTime,starvedAt,finishSpeedMps:v,assumptions:["Flat track only","No opponents, skill events, RNG or grade","Fixed caller-supplied coefficients and optional spurt","Approximate numerical integration; no KR patch certification"],simulationReady:false};
}

function selfTest(){
 const check=(b,n)=>{if(!b)throw new Error("failed "+n)};
 const near=(a,b,e=1e-8)=>Math.abs(a-b)<e;
 check(near(baseSpeed(2400),19.6),"base");check(phaseAt(399,2400)===0&&phaseAt(400,2400)===1&&phaseAt(1600,2400)===2,"phases");
 check(near(maxHP(2400,1000,.95),3160),"hp");
 check(near(hpRate(19.6,19.6,600,1),20),"hp consumption");
 check(near(acceleration(1200,1,1,1),.46475800154489),"acceleration");
 check(near(skillRollProbability(600),.85)&&near(skillRollProbability(10),.2),"roll");
 check(near(duration(3,2400),7.2),"duration");
 const guard=inspectDataset({type:"dataset",server:"KR",patchId:null,records:[{id:"course:1",availability:"unknown",payload:{simulationReady:false}}]},["course:1"]);
 check(!guard.ready&&guard.issues.length===3,"guard");
 const input={mode:"benchmark",distanceM:2400,stats:{speed:1200,stamina:1200,power:1200,guts:600},coefficients:{target:[1,.98,.962],accel:[1,1,.996],decel:[1.2,.8,1],distanceSpeed:1,distanceAccel:1,surfaceAccel:1,groundHP:1,hp:.95,dashAccel:24,starvedDecel:1.2,starvedTarget:16.7,initialSpeed:3,dashEndSpeed:16.66},spurt:{startM:1600,targetMps:23}};
 const a=simulateFlatBenchmark(input),b=simulateFlatBenchmark(input),c=simulateFlatBenchmark({...input,dt:1/120});
 check(JSON.stringify(a)===JSON.stringify(b),"determinism");check(Math.abs(a.finishTimeS-c.finishTimeS)<.1,"dt convergence");check(a.phaseTimes[1]>0&&a.phaseTimes[2]>a.phaseTimes[1],"phase crossings");
 let rejected=false;try{simulateFlatBenchmark({...input,mode:"current"})}catch{rejected=true}check(rejected,"current rejected");
 return {checks:12,benchmark:a,convergenceSeconds:Math.abs(a.finishTimeS-c.finishTimeS)};
}

export {baseSpeed,phaseAt,targetSpeed,acceleration,maxHP,hpRate,skillRollProbability,duration,inspectDataset,simulateFlatBenchmark,selfTest};

import * as T from './race-mechanics.mjs';
import * as R from './race-trace.mjs';
// P06 B-F research-only benchmark. SI inputs, explicit rule profile.
function number(x,name,min=-Infinity,max=Infinity){if(!Number.isFinite(x)||x<min||x>max)throw Error("invalid "+name);return x}

function random(seed,key){let h=(seed>>>0)^2166136261;for(const c of String(key))h=Math.imul(h^c.codePointAt(0),16777619)>>>0;return ()=>{h=(h+0x6D2B79F5)>>>0;let t=h;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296}}

function compileCourse(record,gradeDecoder){
 const p=record?.payload,g=p?.geometry;if(!g||p.distanceUnit!=="m"||p.issues?.length)throw Error("unverified course geometry");
 const d=number(g.length,"distance",1,10000);
 function ranges(name,convert){if(!Array.isArray(g[name]))throw Error("missing "+name);const a=g[name].map((s,i)=>{const start=number(s.start,"start",0,d),end=number(s.end,"end",0,d);if(start>=end)throw Error("empty range");return {start,end,...convert(s,i)}}).sort((a,b)=>a.start-b.start);for(let i=1;i<a.length;i++)if(a[i].start<a[i-1].end)throw Error("overlap "+name);return a}
 const slopes=ranges("slopes",s=>{if(typeof gradeDecoder!=="function")throw Error("explicit slope decoder required");return {grade:number(gradeDecoder(s),"grade percent",-30,30)}});
 const corners=ranges("corners",(_,i)=>({index:i+1})),straights=ranges("straights",(_,i)=>({index:i+1}));
 return {id:record.id,distanceM:d,terrain:g.terrain,slopes,corners,straights,finalStraight:straights.at(-1)??null}
}

function courseAt(c,x){const inside=s=>x>=s.start&&x<s.end;return {grade:c.slopes.find(inside)?.grade??0,corner:c.corners.find(inside)?.index??0,straight:c.straights.find(inside)?.index??0,finalStraight:!!(c.finalStraight&&inside(c.finalStraight))}}

function validateRules(r){if(!r?.id||r.certified!==false)throw Error("research rules only");for(const k of ["target","accel","decel"]){if(!Array.isArray(r[k])||r[k].length!==3)throw Error("invalid "+k);r[k].forEach(v=>number(v,k,.000001,100))}
 for(const k of ["hp","distanceSpeed","distanceAccel","surfaceAccel","groundHP","dashAccel","starvedDecel","starvedTarget","initialSpeed","dashEndSpeed","uphillAccelFactor","downhillHpFactor","spurtSpeedFactor","spurtStep","maxTimeS"])number(r[k],k,.000001,1000);
 for(const k of ["uphillPenalty","downhillBase","downhillGradeFactor","downhillEnterPerWisdom","downhillExitProbability","spurtReserveM","spurtWisdomBase","spurtWisdomFactor","sectionNoiseWidth","sectionNoiseScale"])number(r[k],k,0,1e8);
 if(r.dashEndSpeed<=r.initialSpeed||r.spurtStep<.01||r.downhillExitProbability>1)throw Error("invalid rule threshold");T.validateMechanics(r.mechanics);return r}

function target(b,s,ph,r){return b*r.target[ph]+(ph===2?Math.sqrt(500*s)*r.distanceSpeed*.002:0)}

function drain(v,b,g,ph,r,down=false){return 20*((v-b+12)/12)**2*r.groundHP*(down?r.downhillHpFactor:1)*(ph===2?1+200/Math.sqrt(600*g):1)}

function planSpurt({d,x,hp,b,stats,r}){
 const late=target(b,stats.speed,2,r),cap=Math.max(late,(late+.01*b)*r.spurtSpeedFactor+Math.sqrt(500*stats.speed)*r.distanceSpeed*.002+Math.pow(450*stats.guts,.597)*.0001),remaining=Math.max(0,d-x-r.spurtReserveM),cost=(speed,dist)=>drain(speed,b,stats.guts,2,r)*dist/speed;
 // HP envelope, ignores slopes/skill changes/acceleration; not client-exact.
 for(let u=cap;u>=late;u-=r.spurtStep)if(cost(u,remaining)<=hp)return {startM:x,targetMps:u,kind:"immediate"};
 const slow=cost(late,remaining),fast=cost(cap,remaining);if(slow>hp)return {startM:d,targetMps:late,kind:"insufficient"};
 const fastDist=fast>slow?remaining*Math.max(0,Math.min(1,(hp-slow)/(fast-slow))):remaining;
 return {startM:Math.max(x,d-r.spurtReserveM-fastDist),targetMps:cap,kind:"delayed"}
}

function selectSpurt({d,x,hp,b,stats,r,draw}){
 const legacy=()=>{let plan=planSpurt({d,x,hp,b,stats,r});if(draw()>=Math.min(1,r.spurtWisdomBase+r.spurtWisdomFactor*stats.wisdom))plan={...plan,startM:Math.min(d,Math.max(plan.startM,x+d/24)),kind:plan.kind+"-wisdom-delay"};return plan};
 if(r.spurtModel!=="candidate-list-v2")return legacy();
 const late=target(b,stats.speed,2,r),cap=Math.max(late,(late+.01*b)*r.spurtSpeedFactor+Math.sqrt(500*stats.speed)*r.distanceSpeed*.002+Math.pow(450*stats.guts,.597)*.0001),remaining=Math.max(0,d-x-r.spurtReserveM);
 const costRate=u=>drain(u,b,stats.guts,2,r)/u,slow=costRate(late),budget=hp;
 if(remaining===0||costRate(cap)*remaining<=budget)return {startM:x,targetMps:cap,kind:"v2-max"};
 if(slow*remaining>=budget)return {startM:d,targetMps:late,kind:"v2-insufficient"};
 const candidates=[];
 for(let u=cap;u>late+1e-8;u-=r.spurtStep){
   const extra=costRate(u)-slow,fast=extra>0?Math.min(remaining,Math.max(0,(budget-slow*remaining)/extra)):remaining;
   const startM=Math.max(x,d-r.spurtReserveM-fast),finishEstimate=(startM-x)/late+(d-startM)/u;
   if(fast>1e-8)candidates.push({startM,targetMps:u,kind:"v2-candidate",finishEstimate});
 }
 candidates.push({startM:d,targetMps:late,kind:"v2-base-only",finishEstimate:(d-x)/late});
 candidates.sort((a,b)=>a.finishEstimate-b.finishEstimate);
 const prob=Math.max(0,Math.min(1,r.spurtWisdomBase+r.spurtWisdomFactor*stats.wisdom));
 for(const c of candidates)if(draw()<prob)return c;
 return candidates.at(-1);
}
function conditionStateExtras(x,d,env){
 return {racePhase:x<d/6?0:x<2*d/3?1:x<5*d/6?2:3,distanceRatio:x/d,remainingRatio:(d-x)/d,isCorner:env.corner>0,isStraight:env.straight>0};
}

function validateCondition(n,depth=0){if(!n||typeof n!=="object"||depth>32)throw Error("invalid condition");if(n.op==="true")return;if(["all","any"].includes(n.op)){if(!Array.isArray(n.args)||!n.args.length)throw Error("invalid group");n.args.forEach(a=>validateCondition(a,depth+1));return}if(n.op==="not"){validateCondition(n.arg,depth+1);return}
 const fields=["phase","section","distanceM","remainingM","elapsedS","hpRatio","speedMps","gradePercent","corner","straight","finalStraight","strategy","surface","spurt","racePhase","distanceRatio","remainingRatio","isCorner","isStraight","rushed","conserving","charged","staminaContest","repositioning","securingLead","pursuing"];
 if(!fields.includes(n.field)||!["eq","ne","lt","lte","gt","gte"].includes(n.op))throw Error("unsupported condition "+(n.field??n.op));
 if(["strategy","surface","finalStraight","spurt","isCorner","isStraight","rushed","conserving","charged","staminaContest","repositioning","securingLead","pursuing"].includes(n.field)){if(!["eq","ne"].includes(n.op)||(["finalStraight","spurt","isCorner","isStraight","rushed","conserving","charged","staminaContest","repositioning","securingLead","pursuing"].includes(n.field)?typeof n.value!=="boolean":typeof n.value!=="string"))throw Error("invalid literal")}else number(n.value,"condition literal")}

function matchCondition(n,s){switch(n.op){case "true":return true;case "all":return n.args.every(a=>matchCondition(a,s));case "any":return n.args.some(a=>matchCondition(a,s));case "not":return !matchCondition(n.arg,s);case "eq":return s[n.field]===n.value;case "ne":return s[n.field]!==n.value;case "lt":return s[n.field]<n.value;case "lte":return s[n.field]<=n.value;case "gt":return s[n.field]>n.value;case "gte":return s[n.field]>=n.value;default:throw Error("unknown condition")}}

function prepareSkills(skills,d,seed,w,options={}){
 const ids=new Set();return [...skills].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(k=>{
 if(typeof k.id!=="string"||!k.id||ids.has(k.id))throw Error("duplicate/invalid skill");ids.add(k.id);(options.validateCondition??validateCondition)(k.condition);
 if(!Array.isArray(k.effects)||!k.effects.length)throw Error("empty effects");
 for(const e of k.effects){if(options.validateEffect){options.validateEffect(e);continue}if(T.validateExtraEffect(e,false))continue;if(e.target!==undefined&&e.target!=="self")throw Error("opponent effect unsupported in solo");if(!["targetSpeed","acceleration","instantSpeed","recovery"].includes(e.kind))throw Error("unsupported effect "+e.kind);number(e.amount,"amount",-100,100);if(e.kind==="recovery")number(e.amount,"recovery",0,1);else number(e.durationS,"durationS",.000001,600);if(e.group!==undefined&&(typeof e.group!=="string"||!e.group||e.kind==="recovery"))throw Error("invalid group")}
 const draw=random(seed,"skill:"+k.id),prob=number(k.activationProbability??Math.max(.2,Math.min(1,1-90/w)),"prob",0,1);let window=null;
 if(k.window){const start=number(k.window.startM,"window start",0,d),end=number(k.window.endM,"window end",0,d);if(start>=end)throw Error("invalid window");window={trigger:start+draw()*(end-start),end}}
 const max=number(k.maxActivations??1,"max activations",1,100),cooldown=number(k.cooldownS??0,"cooldown",0,10000);if(!Number.isInteger(max)||max>1&&(cooldown<=0||window))throw Error("repeat requires positive cooldown and no window");
 return {k,window,max,cooldown,count:0,next:0,eligible:draw()<prob,expired:false}
 })}

function combineEffects(active){const out={targetSpeed:0,acceleration:0,instantSpeed:0},groups=new Map();for(const e of active){const kind=e.kind==="naturalSpeed"?"instantSpeed":e.kind;if(!Object.hasOwn(out,kind))continue;if(e.group===undefined)out[kind]+=e.amount;else {const key=e.kind+"\0"+e.group,old=groups.get(key);if(!old||Math.abs(e.amount)>Math.abs(old.amount))groups.set(key,e)}}for(const e of groups.values())out[e.kind]+=e.amount;return out}

function motionIntent({v,hp,dash,sprint,plan,noise,grade,down,active,b,stats,r,ph,targetDelta=0,speedCap=Infinity,accelDelta=0,decelOverride}){
 const depleted=hp<=0,fx=combineEffects(active),gradeDelta=grade>0?-r.uphillPenalty*grade/stats.power:down?r.downhillBase+Math.abs(grade)*r.downhillGradeFactor:0;
 const goal=Math.max(.1,Math.min(speedCap,depleted?r.starvedTarget:dash?r.dashEndSpeed:(sprint?plan.targetMps:target(b,stats.speed,ph,r))+noise+gradeDelta+fx.targetSpeed+targetDelta));
 const a=depleted?r.starvedDecel:v<=goal?Math.max(0,.0006*Math.sqrt(500*stats.power)*r.accel[ph]*r.distanceAccel*r.surfaceAccel*(grade>0?r.uphillAccelFactor:1)+fx.acceleration+accelDelta+(dash?r.dashAccel:0)):(decelOverride??r.decel[ph]);
 return {goal,a,instantSpeed:fx.instantSpeed};
}
function advanceMotion({v,hp,x,d,h,b,guts,ph,r,down,intent,hpMultiplier=1,hpUsesInternalSpeed=false}){
 const {goal,a,instantSpeed}=intent;
 const nv=v<=goal?Math.min(goal,v+a*h):Math.max(goal,v-a*h),actual=Math.max(.1,v+instantSpeed),nextActual=Math.max(.1,nv+instantSpeed),dx=(actual+nextActual)*.5*h;
 const fraction=Math.min(1,(d-x)/dx),step=h*fraction,nx=Math.min(d,x+dx*fraction),avg=actual+(nextActual-actual)*fraction/2;
 return {step,x:nx,v:v+(nv-v)*fraction,hp:Math.max(0,hp-drain(hpUsesInternalSpeed?v+(nv-v)*fraction/2:avg,b,guts,ph,r,down)*step*hpMultiplier),actualSpeed:avg};
}

function runRace(input){
 if(input.mode!=="benchmark")throw Error("current/future not certified");const c=input.course,d=number(c.distanceM,"distance",1,10000),r=validateRules(input.rules),stats=input.stats;
 for(const k of ["speed","stamina","power","guts","wisdom"])number(stats[k],k,1,100000);
 const seed=number(input.seed,"seed",0,4294967295);if(!Number.isInteger(seed))throw Error("integer seed");
 const dt=number(input.dt??1/60,"dt",.001,1/15),b=20-(d-2000)/1000,initialHp=d+.8*r.hp*stats.stamina;
 const skills=prepareSkills(input.skills??[],d,seed,number(stats.baseWisdom??stats.wisdom,"base wisdom",1)),downDraw=random(seed,"downhill"),sectionDraw=random(seed,"section"),spurtDraw=random(seed,"spurt");
 let t=0,x=0,v=r.initialSpeed,hp=initialHp,down=false,nextDown=0,section=-1,noise=0,dash=true,plan=null,spurtTime=null,starvedAt=null,active=[],events=[],phaseTimes=[0,null,null],trace=[{t:0,x:0,v,hp}];
 const record=e=>events.push({t,x,...e});const m=T.initMechanics(r.mechanics,stats,input.strategy??"pace",seed,random),emit=(type,extra)=>record({type,...extra});const tr=R.createDistanceTrace(input.distanceTraceM,d,[{id:"solo",gate:1,x,v,hp,initialHp}]);
 while(x<d&&t<r.maxTimeS){
 const ph=x<d/6?0:x<2*d/3?1:2,sec=Math.min(23,Math.floor(x/d*24)),env=courseAt(c,x);
 if(sec!==section){section=sec;noise=(stats.wisdom*Math.log10(stats.wisdom*.1)*r.sectionNoiseScale-r.sectionNoiseWidth*sectionDraw())*b}
 if(env.grade>=0)down=false;if(t+1e-9>=nextDown){if(env.grade<0)down=down?downDraw()>=r.downhillExitProbability:downDraw()<Math.min(1,stats.wisdom*r.downhillEnterPerWisdom);nextDown+=1}
 T.tickRush(m,{t,section:sec,hp},emit);const expiry=T.naturalExpiry(active,t);active=expiry.active;v+=expiry.delta;
 if(ph===2&&!plan){plan=selectSpurt({d,x,hp,b,stats,r,draw:spurtDraw});record({type:"spurtPlan",...plan})}
 const state={phase:ph,section:sec,distanceM:x,remainingM:d-x,elapsedS:t,hpRatio:hp/initialHp,speedMps:v,gradePercent:env.grade,corner:env.corner,straight:env.straight,finalStraight:env.finalStraight,strategy:input.strategy??"pace",surface:String(c.terrain),spurt:!!(plan&&x>=plan.startM&&hp>0),...conditionStateExtras(x,d,env),...T.mechanicsFields(m)};
 for(const a of skills){if(a.expired||!a.eligible||a.count>=a.max||t+1e-9<a.next)continue;if(a.window&&x>=a.window.end){a.expired=true;continue}if(a.window&&x<a.window.trigger||!matchCondition(a.k.condition,state))continue;
 a.count++;a.next=t+a.cooldown;let recovered=0;for(const e of a.k.effects){if(e.kind==="recovery"){const before=hp;hp=Math.min(initialHp,hp+e.amount*initialHp);recovered+=hp-before}else active.push({...e,until:t+e.durationS})}record({type:"skill",id:a.k.id,recovered,count:a.count});if(recovered>0)T.recoverMechanics(m,emit);if(recovered>0&&ph===2&&r.spurtModel==="candidate-list-v2"){plan=selectSpurt({d,x,hp,b,stats,r,draw:spurtDraw});record({type:"spurtReplan",...plan})}}
 const depleted=hp<=0;if(depleted&&starvedAt===null)starvedAt=t;if(dash&&(v>=r.dashEndSpeed||depleted)){dash=false;if(r.minimumSpeedAfterDash)v=Math.max(v,r.starvedTarget)}
 const sprint=!!(plan&&x>=plan.startM&&!depleted);if(sprint&&spurtTime===null)spurtTime=t;
 let h=Math.min(dt,r.maxTimeS-t);for(const e of active)if(e.until>t+1e-9)h=Math.min(h,e.until-t);
 const mech=T.tickMechanics(m,{t,h,d,x,v,hp,b,stats,r,strategy:input.strategy??"pace",dash,sprint,plan},{target,drain},emit);hp=Math.max(0,hp-mech.hpCost);
 const intent=motionIntent({v,hp,dash,sprint,plan,noise,grade:env.grade,down,active,b,stats,r,ph,targetDelta:mech.targetDelta,accelDelta:mech.accelDelta});
 const before=tr?R.capture([{id:"solo",gate:1,x,v,hp,initialHp}]):null;
 const next=advanceMotion({v,hp,x,d,h,b,guts:stats.guts,ph,r,down,intent,hpMultiplier:mech.hpMultiplier,hpUsesInternalSpeed:!!m}),step=next.step,nx=next.x;hp=next.hp;
 for(let j=1;j<=2;j++){const boundary=j===1?d/6:2*d/3;if(phaseTimes[j]===null&&nx>=boundary)phaseTimes[j]=t+step*(boundary-x)/(nx-x)}
 if(tr)R.recordDistanceFrame(tr,before,R.capture([{id:"solo",gate:1,x:nx,v:next.v,hp,initialHp,finish:nx>=d?t+step:null}]),t,h);
 t+=step;x=nx;v=next.v;if(input.trace)trace.push({t,x,v,hp});
 }
 if(x<d)throw Error("did not finish");
 return {mode:"benchmark",rulesId:r.id,seed,finishTimeS:t,initialHp,remainingHp:hp,phaseTimes,spurtTime,starvedAt,plan,events,trace:input.trace?trace:undefined,...(tr?{distanceTrace:R.finishDistanceTrace(tr)}:{}),...(m?{mechanics:T.mechanicsSummary(m),mechanicsProfile:m.p.id}:{}),simulationReady:false,assumptions:["candidate course, explicit grade decoder, caller-supplied coefficients","spurt HP envelope and heuristic wisdom delay","fixed-step approximate integration, no opponents or exact client ordering","no KR certification"]}
}

function distanceAt(trace,t){let lo=0,hi=trace.length-1;while(hi-lo>1){const m=(hi+lo)>>1;if(trace[m].t<=t)lo=m;else hi=m}const a=trace[lo],b=trace[hi];return t>=b.t?b.x:a.x+(b.x-a.x)*(t-a.t)/(b.t-a.t)}

function summarize(xs){const n=xs.length,mean=xs.reduce((a,b)=>a+b,0)/n,sd=n>1?Math.sqrt(xs.reduce((a,b)=>a+(b-mean)**2,0)/(n-1)):null;return {n,mean,sd,standardError:sd===null?null:sd/Math.sqrt(n),approx95:sd===null?null:[mean-1.96*sd/Math.sqrt(n),mean+1.96*sd/Math.sqrt(n)],min:Math.min(...xs),max:Math.max(...xs)}}

function compareTrials(base,variant,{seed,trials,metersPerLength}){
 if(!Number.isInteger(trials)||trials<1||trials>1000||!Number.isInteger(seed))throw Error("invalid trials/seed");number(seed,"seed",0,4294967295);
 if(JSON.stringify(base.course)!==JSON.stringify(variant.course)||JSON.stringify(base.rules)!==JSON.stringify(variant.rules)||(base.dt??1/60)!==(variant.dt??1/60))throw Error("comparison requires shared course, rules and dt");
 if(metersPerLength!==undefined)number(metersPerLength,"meters per length",.01,100);
 const draw=random(seed,"trials"),times=[],gaps=[],counts=new Map(),hits=new Map();
 for(let i=0;i<trials;i++){const s=Math.floor(draw()*4294967296),a=runRace({...base,seed:s,trace:true}),b=runRace({...variant,seed:s,trace:true}),t=Math.min(a.finishTimeS,b.finishTimeS);times.push(a.finishTimeS-b.finishTimeS);gaps.push(distanceAt(b.trace,t)-distanceAt(a.trace,t));const ids=b.events.filter(e=>e.type==="skill").map(e=>e.id);for(const id of ids)counts.set(id,(counts.get(id)??0)+1);for(const id of new Set(ids))hits.set(id,(hits.get(id)??0)+1)}
 return {mode:"paired-single-benchmark",rng:"fnv-keyed-mulberry32-v1",seed,trials,timeGainS:summarize(times),gapMetersAtFirstFinish:summarize(gaps),marginLengths:metersPerLength===undefined?null:summarize(gaps.map(g=>g/metersPerLength)),metersPerLength:metersPerLength??null,variantActivationRate:Object.fromEntries((variant.skills??[]).map(s=>[s.id,(hits.get(s.id)??0)/trials])),variantMeanActivations:Object.fromEntries((variant.skills??[]).map(s=>[s.id,(counts.get(s.id)??0)/trials])),simulationReady:false}
}

function fixture(){
 const course=compileCourse({id:"fixture:course",payload:{distanceUnit:"m",geometry:{length:2000,terrain:"turf",slopes:[{start:300,end:500,grade:2},{start:500,end:700,grade:-2}],corners:[{start:700,end:1200}],straights:[{start:0,end:700},{start:1200,end:2000}]}}},s=>s.grade);
 const rules={id:"fixture:research-v1",certified:false,target:[.978,.991,.975],accel:[.985,1,.996],decel:[1.2,.8,1],hp:.89,distanceSpeed:1,distanceAccel:1,surfaceAccel:1,groundHP:1,dashAccel:24,starvedDecel:1.2,starvedTarget:16.5,initialSpeed:3,dashEndSpeed:17,uphillAccelFactor:2/3,uphillPenalty:200,downhillBase:.3,downhillGradeFactor:.1,downhillHpFactor:.4,downhillEnterPerWisdom:.0004,downhillExitProbability:.2,spurtReserveM:60,spurtSpeedFactor:1.05,spurtStep:.1,spurtWisdomBase:.15,spurtWisdomFactor:.0005,sectionNoiseWidth:.0065,sectionNoiseScale:1/550000,maxTimeS:600};
 return {mode:"benchmark",course,rules,stats:{speed:1200,stamina:2200,power:1100,guts:600,wisdom:800},strategy:"pace",seed:42,skills:[]}
}

function tests(){
 let count=0;const check=(x,n)=>{if(!x)throw Error("FAIL "+n);count++};const rejects=(f,n)=>{let ok=false;try{f()}catch{ok=true}check(ok,n)};
 const a=fixture(),r=runRace(a);
 check(courseAt(a.course,350).grade===2&&courseAt(a.course,600).grade===-2&&courseAt(a.course,700).grade===0,"grade");
 check(courseAt(a.course,1400).finalStraight&&!courseAt(a.course,700).finalStraight,"straight");
 rejects(()=>compileCourse({payload:{distanceUnit:"m",geometry:{length:2000,slopes:[{start:1,end:2}],corners:[],straights:[]}}}),"unit guard");
 rejects(()=>compileCourse({payload:{distanceUnit:"m",issues:[{}],geometry:{length:2000}}}),"geometry guard");
 check(r.finishTimeS>0&&r.spurtTime!==null&&r.remainingHp>=0,"finish");
 check(JSON.stringify(r)===JSON.stringify(runRace(a)),"determinism");
 rejects(()=>runRace({...a,mode:"current"}),"live guard");
 rejects(()=>runRace({...a,skills:[{id:"x",condition:{op:"any",args:[{op:"true"},{op:"eq",field:"rank",value:3}]},effects:[{kind:"recovery",amount:.05}]}]}),"rank guard");
 const boost={id:"boost",condition:{op:"gte",field:"phase",value:2},effects:[{kind:"targetSpeed",amount:.35,durationS:5}],activationProbability:1};
 const s=runRace({...a,skills:[boost]});check(s.events.filter(e=>e.type==="skill").length===1,"single activation");check(Number.isFinite(s.finishTimeS),"boost finite");
 const rec={id:"heal",condition:{op:"gte",field:"distanceM",value:800},effects:[{kind:"recovery",amount:.05}],activationProbability:1};
 check(runRace({...a,skills:[rec]}).events.find(e=>e.id==="heal").recovered>0,"recovery");
 const repeat={...rec,id:"repeat",maxActivations:2,cooldownS:4};check(runRace({...a,skills:[repeat]}).events.filter(e=>e.id==="repeat").length===2,"cooldown");
 check(Math.abs(combineEffects([{kind:"targetSpeed",amount:.2,group:"a"},{kind:"targetSpeed",amount:.3,group:"a"},{kind:"targetSpeed",amount:.1}]).targetSpeed-.4)<1e-9,"stack");
 const win={...boost,id:"window",condition:{op:"true"},window:{startM:500,endM:800}};const ev=runRace({...a,skills:[win]}).events.find(e=>e.id==="window");check(ev.x>=500&&ev.x<800,"window");
 const never={...boost,id:"never",activationProbability:0};check(!runRace({...a,skills:[never]}).events.some(e=>e.id==="never"),"prob zero");
 const same=compareTrials(a,a,{seed:42,trials:3});check(same.timeGainS.mean===0&&same.gapMetersAtFirstFinish.mean===0&&same.marginLengths===null,"paired identity");
 const comp=compareTrials(a,{...a,skills:[boost]},{seed:42,trials:8,metersPerLength:2.5});check(Number.isFinite(comp.timeGainS.mean)&&comp.variantActivationRate.boost===1,"paired");
 check(JSON.stringify(comp)===JSON.stringify(compareTrials(a,{...a,skills:[boost]},{seed:42,trials:8,metersPerLength:2.5})),"paired repeat");
 rejects(()=>runRace({...a,skills:[{...boost,effects:[{kind:"unknown",amount:1}]}]}),"effect guard");
 const low=runRace({...a,stats:{...a.stats,stamina:1}});check(low.plan!==null&&low.plan.targetMps<=r.plan.targetMps,"low stamina");
 const finer=runRace({...a,dt:1/120});check(Math.abs(finer.finishTimeS-r.finishTimeS)<.3,"dt sensitivity");
 return {checks:count,baseTime:r.finishTimeS,skillTime:s.finishTimeS,baseRemainingHp:r.remainingHp,spurt:r.plan,convergenceS:Math.abs(finer.finishTimeS-r.finishTimeS),paired:comp}
}

export {compileCourse,courseAt,planSpurt,validateCondition,matchCondition,runRace,compareTrials,fixture,tests,number,random,validateRules,target,drain,prepareSkills,combineEffects,motionIntent,advanceMotion,selectSpurt,conditionStateExtras,distanceAt,summarize};

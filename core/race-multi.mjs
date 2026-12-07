// P08 synchronized research engine. Raw data conversion belongs to J01/J02.
import * as E from './race-benchmark.mjs';
import * as T from './race-mechanics.mjs';
import * as R from './race-trace.mjs';
function makeMulti(E){
 const fail=m=>{throw Error("P08: "+m)};
 const need=(b,m)=>{if(!b)fail(m)};
 const {number,random,validateRules,courseAt,selectSpurt,conditionStateExtras,prepareSkills,motionIntent,advanceMotion,drain,target,matchCondition,validateCondition}=E;
 const relativeFields=new Set(["rank","rankRatio","gapAheadM","gapLeaderM","nearbyOpponents","blocked","overtakes","lane","fieldSize","opponentsAhead","opponentsBehind","opponentFrontCount","opponentPaceCount","opponentLateCount","opponentEndCount","opponentRunawayCount","blockedContinuousS","gapBehindM","visibleOpponents"]);
 const styles=["front","pace","late","end","runaway"];
 function validateMultiCondition(n,depth=0){
  need(n&&typeof n==="object"&&depth<=32,"invalid condition");
  if(n.op==="all"||n.op==="any"){need(Array.isArray(n.args)&&n.args.length>0,"empty condition");n.args.forEach(a=>validateMultiCondition(a,depth+1));return}
  if(n.op==="not"){validateMultiCondition(n.arg,depth+1);return}
  if(!relativeFields.has(n.field)){validateCondition(n,depth);return}
  need(["eq","ne","lt","lte","gt","gte"].includes(n.op),"relative comparison");
  if(n.field==="blocked")need(["eq","ne"].includes(n.op)&&typeof n.value==="boolean","blocked boolean");else number(n.value,"relative literal");
 }
 function validateEffect(e){
  need(e&&typeof e==="object","effect required");
  const t=e.target??"self";
  need(["self","opponents","ahead","behind","nearestAhead","nearestBehind"].includes(t),"unknown target");
  const extra=T.validateExtraEffect(e,true);need(extra||["targetSpeed","acceleration","instantSpeed","recovery","hpDamage"].includes(e.kind),"unknown effect");
  if(t!=="self"){if(e.targetStrategy!==undefined)need(styles.includes(e.targetStrategy),"target strategy");number(e.rangeM,"opponent effect range",.01,10000);if(e.maxTargets!==undefined)need(Number.isInteger(e.maxTargets)&&e.maxTargets>=1&&e.maxTargets<=12,"max targets");need(e.kind!=="recovery","opponent recovery not supported");if(e.kind!=="hpDamage"&&e.kind!=="rushExtend")number(e.amount,"debuff magnitude",-20,0)}
  else {need(e.kind!=="hpDamage","self damage not supported");need(e.rangeM===undefined&&e.maxTargets===undefined&&e.targetStrategy===undefined,"self target metadata")}
  if(extra)return;
  if(e.kind==="recovery"||e.kind==="hpDamage"){number(e.amount,"HP ratio",0,1);need(e.durationS===undefined&&e.group===undefined,"instant HP metadata")}else{number(e.amount,"motion effect",-20,20);number(e.durationS,"duration",.000001,600);if(e.group!==undefined)need(typeof e.group==="string"&&e.group.length>0,"group")}
 }
 function hasRelative(n){return relativeFields.has(n.field)||(n.args??[]).some(hasRelative)||(n.arg?hasRelative(n.arg):false)}
 function validateConfig(input){
  need(input?.mode==="multi-benchmark"&&input.purpose==="benchmark"&&input.patchId===null,"research benchmark only");
  const c=input.course;need(c&&typeof c.id==="string"&&["turf","dirt"].includes(c.terrain),"J01 compiled course required");
  const d=number(c.distanceM,"distance",800,5000);for(const key of ["slopes","corners","straights"])need(Array.isArray(c[key]),"compiled "+key);
  const list=input.runners;need(Array.isArray(list),"runners");const count=list.length;
  need(input.eventMode==="CM"?count===9:input.eventMode==="LOH"?count===12:input.eventMode==="CUSTOM"?count>=1&&count<=12:false,"event field size");
  const p=input.interaction;need(p?.id&&p.certified===false,"explicit research interaction profile");
  need(Number.isInteger(p.lanes)&&p.lanes>=count&&p.lanes<=20,"lanes must cover starting gates");
  for(const k of ["spacingM","lookAheadM","nearbyM","laneCooldownS","lanePenaltyMps","lanePenaltyS","passAdvantageMps","paceGain","paceLimitMps","contestRangeM","contestBoostMps","contestHpPerS"])number(p[k],k,0,1000);
  need(p.spacingM>0&&p.lookAheadM>=p.spacingM&&p.laneCooldownS>0,"invalid spacing");
  for(const k of styles.slice(0,4))number(p.desiredGapM?.[k],"desired gap "+k,0,1000);
  if(p.model==="mechanics-v2"){number(p.positionKeepEndM,"position keep end",0,d);number(p.laneWidthM,"lane width",.1,2);number(p.courseWidthM,"course width",5,30);need(p.pacemakerPolicy==="frontmost"||p.pacemakerPolicy==="frontmost-style","explicit pacemaker policy");}else need(p.model===undefined||p.model==="legacy","unknown interaction model");
  need(Number.isInteger(input.seed),"integer seed");number(input.seed,"seed",0,4294967295);const dt=number(input.dt??1/60,"dt",.001,1/15);
  const seen=new Set(),gates=new Set(),sorted=[...list].sort((a,b)=>a.gate-b.gate);
  let maxTime;
  for(const u of sorted){
   need(typeof u.id==="string"&&u.id.length>0&&!seen.has(u.id),"duplicate/invalid runner");seen.add(u.id);
   need(Number.isInteger(u.gate)&&u.gate>=1&&u.gate<=p.lanes&&!gates.has(u.gate),"duplicate/invalid gate");gates.add(u.gate);
   need(styles.includes(u.strategy)&&u.statsKind==="adjusted-research","strategy/adjusted stats required");if(u.strategy==="runaway")need(p.model==="mechanics-v2"&&u.runawayResearch===true,"runaway opt-in");
   if(u.teamId!==undefined)need(typeof u.teamId==="string"&&u.teamId.length>0,"team");
   for(const k of ["speed","stamina","power","guts","wisdom"])number(u.stats?.[k],k,1,100000);
   const rules=validateRules(u.rules??input.rulesByStrategy?.[u.strategy]);if(rules.mechanics)need(p.model==="mechanics-v2","T05 mechanics require mechanics-v2 interaction");if(maxTime===undefined)maxTime=rules.maxTimeS;else need(maxTime===rules.maxTimeS,"shared max time");
   need(Array.isArray(u.skills??[]),"skills list");
   for(const s of u.skills??[]){validateMultiCondition(s.condition);need(Array.isArray(s.effects)&&s.effects.length>0,"effects required");s.effects.forEach(validateEffect);
    if(hasRelative(s.condition)||s.effects.some(e=>(e.target??"self")!=="self"))need(s.relativeResearch===true&&typeof s.evidence==="string"&&s.evidence.trim(),"explicit normalized relative research review required");
   }
  }
  return {c,d,p,sorted,dt,maxTime};
 }
 function rankOrder(a,b){if(a.finish!==null||b.finish!==null){if(a.finish===null)return 1;if(b.finish===null)return -1;if(a.finish!==b.finish)return a.finish-b.finish;}return b.x-a.x||a.gate-b.gate}
 function snapshot(rows,p,d,t){
  const ranked=[...rows].sort(rankOrder),live=ranked.filter(v=>v.finish===null),out=new Map(),leader=ranked[0];
  for(let i=0;i<ranked.length;i++){
   const u=ranked[i];let gapAheadM=d,gapBehindM=d,front=null,nearbyOpponents=0,opponentsAhead=0,opponentsBehind=0,visibleOpponents=0;const vision=20+u.active.filter(e=>e.kind==="visionM"&&e.until>t).reduce((n,e)=>n+e.amount,0);
   const counts={front:0,pace:0,late:0,end:0,runaway:0};
   for(const v of live){if(v.id===u.id)continue;const gap=v.x-u.x;
    if(gap>0||gap===0&&v.gate<u.gate){gapAheadM=Math.min(gapAheadM,Math.max(0,gap));if(v.lane===u.lane&&(!front||v.x<front.x||v.x===front.x&&v.gate<front.gate))front=v;}
    if(gap<0)gapBehindM=Math.min(gapBehindM,-gap);
    if(!u.teamId||u.teamId!==v.teamId){counts[v.strategy]++;if(Math.abs(gap)<=p.nearbyM)nearbyOpponents++;if(gap>0)opponentsAhead++;if(gap<0)opponentsBehind++;if(gap>=0&&gap<=vision&&Math.abs(v.lane-u.lane)<=(gap/vision*11.5+2)/2)visibleOpponents++;}
   }
   out.set(u.id,{rank:i+1,rankRatio:(i+1)/rows.length,gapAheadM,gapLeaderM:Math.max(0,leader.x-u.x),nearbyOpponents,blocked:!!(front&&front.x-u.x<=p.lookAheadM),overtakes:u.overtakes,lane:u.lane,fieldSize:rows.length,frontId:front?.id??null,opponentsAhead,opponentsBehind,opponentFrontCount:counts.front,opponentPaceCount:counts.pace,opponentLateCount:counts.late,opponentEndCount:counts.end,opponentRunawayCount:counts.runaway,blockedContinuousS:u.blockedContinuousS,gapBehindM,visibleOpponents});
  }
  return {ranked,byId:out};
 }
 function selectTargets(u,e,rows){
  const kind=e.target??"self";if(kind==="self")return [u];
  let arr=rows.filter(v=>v.id!==u.id&&v.finish===null&&(!u.teamId||u.teamId!==v.teamId)&&Math.abs(v.x-u.x)<=e.rangeM&&(e.targetStrategy===undefined||v.strategy===e.targetStrategy));
  if(kind==="ahead"||kind==="nearestAhead")arr=arr.filter(v=>v.x>u.x);
  if(kind==="behind"||kind==="nearestBehind")arr=arr.filter(v=>v.x<u.x);
  arr.sort((a,b)=>Math.abs(a.x-u.x)-Math.abs(b.x-u.x)||a.gate-b.gate);
  return arr.slice(0,kind.startsWith("nearest")?1:e.maxTargets??12);
 }
 function advancedInteraction(u,live,snap,env,t,h,d,b,p,emit){
  let delta=0,accelDelta=0,hpMultiplier=1,decelOverride,positionMode="normal";
  if(u.dash||u.hp<=0)return {delta,accelDelta,hpMultiplier,decelOverride};
  const rank=snap.byId.get(u.id).rank,ratio=u.hp/u.initialHp,keepStyle=u.m?.rushed?u.m.rushStyle:u.strategy,frontStyle=u.strategy==="front"||u.strategy==="runaway",keepFront=keepStyle==="front"||keepStyle==="runaway",gap=(a,v)=>Math.abs(a.x-v.x),laneGap=(a,v)=>Math.abs(a.lane-v.lane)*p.laneWidthM;
  const others=live.filter(v=>v.id!==u.id&&v.hp>0),leader=[...live].sort(rankOrder)[0],order={runaway:0,front:1,pace:2,late:3,end:4};
  const pacemaker=p.pacemakerPolicy==="frontmost"?leader:[...live].sort((a,b)=>order[a.strategy]-order[b.strategy]||rankOrder(a,b))[0];
  const factor=1+.0008*(d-1000),ranges={pace:[3,5*factor],late:[6.5*factor,7*factor],end:[7.5*factor,8*factor]},dist=Math.max(0,pacemaker.x-u.x),base=target(b,u.stats.speed,u.x<d/6?0:1,u.r);
  if(u.x<p.positionKeepEndM&&live.length>1){
   const stylePeers=others.filter(v=>(v.m?.rushed?v.m.rushStyle:v.strategy)===keepStyle),topPeer=[...stylePeers].sort(rankOrder)[0],second=[...others].sort(rankOrder)[0],leadLimit=u.strategy==="runaway"?17.5:stylePeers.length?4.5:12.5;
   const behindSame=topPeer&&topPeer.x>u.x,frontLead=second?u.x-second.x:Infinity;
   const range=ranges[keepStyle],skillBoost=u.active.some(e=>["targetSpeed","instantSpeed","naturalSpeed"].includes(e.kind)&&e.amount>0);
   const exit=u.x>=u.positionUntilM||u.positionMode==="paceDown"&&(u===pacemaker||dist>=(range?.[0]??0)||skillBoost)||u.positionMode==="paceUp"&&(u===pacemaker||dist<=(range?.[1]??Infinity))||u.positionMode==="leadDefend"&&(rank!==1||frontLead>=leadLimit)||u.positionMode==="positionOvertake"&&!behindSame&&frontLead>=(u.strategy==="runaway"?27.5:10);
   if(u.positionMode!=="normal"&&exit){u.positionMode="normal";u.positionNextS=t+3;emit(t,u,"positionMode",{mode:"normal"});}
   if(u.positionMode==="normal"&&t>=u.positionNextS){u.positionNextS=t+2;let mode="normal";const roll=u.positionDraw(),wit=Math.log10(Math.max(1,.1*u.stats.wisdom));
    if(keepFront){if(u.m?.rushed||roll<Math.min(1,.2*wit)){if(rank===1&&frontLead<leadLimit)mode="leadDefend";else if(behindSame)mode="positionOvertake";}}
    else if(u!==pacemaker&&range){if(dist<range[0]&&!skillBoost)mode="paceDown";else if(dist>range[1]&&(u.m?.rushed||roll<Math.min(1,.15*wit)))mode="paceUp";}
    if(mode!=="normal"){u.positionMode=mode;u.positionUntilM=u.x+Math.floor(d/24)*(u.strategy==="runaway"?3:1);emit(t,u,"positionMode",{mode});}
   }
   positionMode=u.positionMode;
   const coef={normal:1,paceDown:u.m&&u.x>=d/6?.945:.915,paceUp:1.04,leadDefend:1.04,positionOvertake:1.05}[positionMode];delta+=(coef-1)*base;
   if(positionMode==="paceDown"){hpMultiplier*=.6;decelOverride=.5;u.paceDownTimeS+=h}
   if(positionMode==="paceUp")u.paceUpTimeS+=h;
  }else u.positionMode="normal";
  if(frontStyle&&!u.leadUsed&&u.x>=150&&u.x<d/4&&others.some(v=>v.strategy===u.strategy&&gap(u,v)<(u.strategy==="runaway"?5:3.75)&&laneGap(u,v)<(u.strategy==="runaway"?.416:.165)*p.courseWidthM)){
   u.leadUsed=true;u.leadUntil=t+Math.sqrt(700*u.stats.guts)*.012;u.leadCount++;emit(t,u,"leadCompetition",{until:u.leadUntil});
  }
  if(t<u.leadUntil&&u.x<d*9/24){delta+=Math.pow(500*u.stats.guts,.6)*.0001;hpMultiplier*=u.m?.rushed?(u.strategy==="runaway"?7.7/1.6:3.6/1.6):(u.strategy==="runaway"?3.5:1.4);u.leadTimeS+=h;}
  const eligiblePeers=env.finalStraight&&snap.byId.get(u.id).rankRatio<=.5?others.filter(v=>snap.byId.get(v.id).rankRatio<=.5&&gap(u,v)<3&&laneGap(u,v)<.25*p.courseWidthM&&Math.abs(u.v-v.v)<.6):[];
  const duelPeer=eligiblePeers.find(v=>v.id===u.duelPeerId)??eligiblePeers.sort((a,b)=>gap(u,a)-gap(u,b)||a.gate-b.gate)[0];
  if(!duelPeer||ratio<.05){u.duelSince=null;u.duelPeerId=null;u.dueling=false;}
  else if(ratio>=.15||u.dueling){if(u.duelPeerId!==duelPeer.id){u.duelPeerId=duelPeer.id;u.duelSince=t;u.dueling=false;}if(u.duelSince===null)u.duelSince=t;if(!u.dueling&&t-u.duelSince>=2&&ratio>=.15){u.dueling=true;u.duelCount++;emit(t,u,"finalDuel",{peerId:duelPeer.id});}}
  if(u.dueling){delta+=Math.pow(200*u.stats.guts,.708)*.0001;accelDelta+=Math.pow(160*u.stats.guts,.59)*.0001;u.duelTimeS+=h;}
  return {delta,accelDelta,hpMultiplier,decelOverride};
 }
 function runMulti(input){
  const {c,d,p,sorted,dt,maxTime}=validateConfig(input),b=20-(d-2000)/1000,events=[],rows=[];
  const emit=(t,u,type,extra={})=>{if(input.recordEvents!==false)events.push({t,runnerId:u.id,type,...extra})};
  for(const u of sorted){const r=u.rules??input.rulesByStrategy[u.strategy],s=sorted.length===1?input.seed:Math.floor(random(input.seed,"runner:"+u.gate)()*4294967296),initialHp=d+.8*r.hp*u.stats.stamina;
   rows.push({...u,r,m:T.initMechanics(r.mechanics,u.stats,u.strategy,s,random),seed:s,x:0,v:r.initialSpeed,hp:initialHp,initialHp,lane:u.gate,finish:null,dash:true,section:-1,noise:0,down:false,nextDown:0,plan:null,spurtTime:null,starvedAt:null,active:[],skillState:prepareSkills(u.skills??[],d,s,number(u.stats.baseWisdom??u.stats.wisdom,"base wisdom",1),{validateCondition:validateMultiCondition,validateEffect}),downDraw:random(s,"downhill"),sectionDraw:random(s,"section"),spurtDraw:random(s,"spurt"),overtakes:0,rankGains:0,laneChanges:0,blockedTimeS:0,blockedContinuousS:0,contestTimeS:0,laneReady:0,lanePenaltyUntil:0,rank:u.gate,activationCounts:new Map(),debuffsReceived:0,positionMode:"normal",positionUntilM:0,positionNextS:2,positionDraw:random(s,"position"),leadUntil:0,leadUsed:false,leadCount:0,duelSince:null,duelPeerId:null,dueling:false,duelCount:0,leadTimeS:0,duelTimeS:0,paceDownTimeS:0,paceUpTimeS:0});
  }
  const pairOrder=new Map(),tr=R.createDistanceTrace(input.distanceTraceM,d,rows);let t=0;
  while(rows.some(u=>u.finish===null)&&t<maxTime){
   const live=rows.filter(u=>u.finish===null),snap=snapshot(rows,p,d,t),st=new Map(),pending=[];
   for(const u of live){const {r,stats}=u,ph=u.x<d/6?0:u.x<2*d/3?1:2,sec=Math.min(23,Math.floor(u.x/d*24)),env=courseAt(c,u.x);
    if(sec!==u.section){u.section=sec;u.noise=(stats.wisdom*Math.log10(stats.wisdom*.1)*r.sectionNoiseScale-r.sectionNoiseWidth*u.sectionDraw())*b}
    if(env.grade>=0)u.down=false;if(t+1e-9>=u.nextDown){if(env.grade<0)u.down=u.down?u.downDraw()>=r.downhillExitProbability:u.downDraw()<Math.min(1,stats.wisdom*r.downhillEnterPerWisdom);u.nextDown+=1}
    T.tickRush(u.m,{t,section:sec,hp:u.hp},(type,extra)=>emit(t,u,type,extra));const expiry=T.naturalExpiry(u.active,t);u.active=expiry.active;u.v+=expiry.delta;
    if(ph===2&&!u.plan){u.plan=selectSpurt({d,x:u.x,hp:u.hp,b,stats,r,draw:u.spurtDraw});emit(t,u,"spurtPlan",u.plan)}
    const state={phase:ph,section:sec,distanceM:u.x,remainingM:d-u.x,elapsedS:t,hpRatio:u.hp/u.initialHp,speedMps:u.v,gradePercent:env.grade,corner:env.corner,straight:env.straight,finalStraight:env.finalStraight,strategy:u.strategy,surface:c.terrain,spurt:!!(u.plan&&u.x>=u.plan.startM&&u.hp>0),...conditionStateExtras(u.x,d,env),...T.mechanicsFields(u.m),...snap.byId.get(u.id)};
    st.set(u.id,{ph,env,state});
    for(const a of u.skillState){if(a.expired||!a.eligible||a.count>=a.max||t+1e-9<a.next)continue;if(a.window&&u.x>=a.window.end){a.expired=true;continue}if(a.window&&u.x<a.window.trigger||!matchCondition(a.k.condition,state))continue;
     a.count++;a.next=t+a.cooldown;u.activationCounts.set(a.k.id,(u.activationCounts.get(a.k.id)??0)+1);
     const ids=new Set();for(const e of a.k.effects)for(const v of selectTargets(u,e,live)){pending.push({from:u,to:v,e,skillId:a.k.id});ids.add(v.id)}
     emit(t,u,"skill",{skillId:a.k.id,rank:state.rank,targets:[...ids].sort()});
    }
   }
   // All skill conditions and recipients use the same pre-effect snapshot.
   const hpDelta=new Map(),recoveryIds=new Set();
   for(const {from,to,e,skillId} of pending){if(e.kind==="rushExtend"){if(!to.m?.rushed)continue;T.extendRush(to.m,e.amount,t,(type,extra)=>emit(t,to,type,extra));}else if(e.kind==="recovery"||e.kind==="hpDamage"){if(e.kind==="recovery"&&e.amount>0)recoveryIds.add(to.id);hpDelta.set(to.id,(hpDelta.get(to.id)??0)+(e.kind==="recovery"?1:-1)*e.amount*to.initialHp)}else to.active.push({kind:e.kind,amount:e.amount,group:e.group,until:t+e.durationS});
    if(from!==to){to.debuffsReceived++;emit(t,to,"debuff",{from:from.id,skillId,kind:e.kind,amount:e.amount})}
   }
   for(const u of live){const before=u.hp;u.hp=Math.max(0,Math.min(u.initialHp,u.hp+(hpDelta.get(u.id)??0)));if(recoveryIds.has(u.id)&&u.hp>before)T.recoverMechanics(u.m,(type,extra)=>emit(t,u,type,extra));if(recoveryIds.has(u.id)&&u.hp>before&&u.plan&&u.r.spurtModel==="candidate-list-v2"){u.plan=selectSpurt({d,x:u.x,hp:u.hp,b,stats:u.stats,r:u.r,draw:u.spurtDraw});emit(t,u,"spurtReplan",u.plan);}}
   let h=Math.min(dt,maxTime-t);
   for(const u of live)for(const e of u.active)if(e.until>t+1e-9)h=Math.min(h,e.until-t);
   const intents=new Map();
   for(const u of live){const {ph,env,state}=st.get(u.id),depleted=u.hp<=0;
    if(depleted&&u.starvedAt===null)u.starvedAt=t;if(u.dash&&(u.v>=u.r.dashEndSpeed||depleted)){u.dash=false;if(u.r.minimumSpeedAfterDash)u.v=Math.max(u.v,u.r.starvedTarget)}
    const sprint=!!(u.plan&&u.x>=u.plan.startM&&!depleted);if(sprint&&u.spurtTime===null)u.spurtTime=t;
    let delta=0;if(p.model!=="mechanics-v2"&&rows.length>1&&ph<2&&!u.dash&&!depleted&&state.rank>1)delta=Math.max(-p.paceLimitMps,Math.min(p.paceLimitMps,(state.gapLeaderM-p.desiredGapM[u.strategy])*p.paceGain));
    const advanced=p.model==="mechanics-v2"&&rows.length>1?advancedInteraction(u,live,snap,env,t,h,d,b,p,emit):{delta:0,accelDelta:0,hpMultiplier:1};delta+=advanced.delta;
    const mech=u.m?T.tickMechanics(u.m,{t,h,d,x:u.x,v:u.v,hp:u.hp,b,stats:u.stats,r:u.r,strategy:u.strategy,dash:u.dash,sprint,plan:u.plan,positionMode:u.positionMode,lead:t<u.leadUntil,pack:rows.length>1?{...state,neighbors:live.filter(v=>v!==u).map(v=>({id:v.id,gate:v.gate,gapM:v.x-u.x,v:v.v,strategy:v.strategy,laneGap:Math.abs(v.lane-u.lane)})),visionM:20+u.active.filter(e=>e.kind==="visionM").reduce((n,e)=>n+e.amount,0)}:null},E,(type,extra)=>emit(t,u,type,extra)):{hpCost:0,targetDelta:0,accelDelta:0,hpMultiplier:1};u.hp=Math.max(0,u.hp-mech.hpCost);delta+=mech.targetDelta;advanced.accelDelta+=mech.accelDelta;advanced.hpMultiplier*=mech.hpMultiplier;
    const contest=p.model!=="mechanics-v2"&&rows.length>1&&!u.dash&&!depleted&&live.some(v=>v.id!==u.id&&Math.abs(v.x-u.x)<=p.contestRangeM&&Math.abs(v.lane-u.lane)===1&&Math.abs(v.v-u.v)<=p.passAdvantageMps);
    if(contest){delta+=p.contestBoostMps;u.contestTimeS+=h;}
    const args={v:u.v,hp:u.hp,dash:u.dash,sprint,plan:u.plan,noise:u.noise,grade:env.grade,down:u.down,active:u.active,b,stats:u.stats,r:u.r,ph};
    intents.set(u.id,{args,delta,contest,advanced,goal:motionIntent({...args,targetDelta:delta,accelDelta:advanced.accelDelta,decelOverride:advanced.decelOverride}).goal});
   }
   // Leading-to-trailing lane reservations; no other runner may claim occupied space.
   const reservations=live.map(u=>({id:u.id,x:u.x,lane:u.lane}));
   if(rows.length>1)for(const u of [...live].sort(rankOrder)){const i=intents.get(u.id),state=st.get(u.id).state;
    if(u.dash||u.hp<=0||t+1e-9<u.laneReady)continue;
    const front=live.find(v=>v.id===state.frontId),pursuit=live.find(v=>v.id===u.m?.pursuitId&&v.lane===u.lane),pass=(state.blocked&&front&&i.goal>front.v+p.passAdvantageMps)||!!pursuit;
    const choices=pass?[u.lane-1,u.lane+1]:state.blocked?[]:[u.lane-1];
    const lane=choices.find(l=>l>=1&&l<=p.lanes&&reservations.every(v=>v.id===u.id||v.lane!==l||Math.abs(v.x-u.x)>=p.spacingM*1.5)&&!live.some(v=>v.id!==u.id&&v.lane===l&&v.x>u.x&&v.x-u.x<p.lookAheadM&&v.v<i.goal-p.passAdvantageMps));
    if(lane!==undefined){const from=u.lane;u.lane=lane;reservations.find(v=>v.id===u.id).lane=lane;const laneBoost=u.active.filter(e=>e.kind==="laneChangeSpeedMps").reduce((n,e)=>n+e.amount,0);u.laneReady=t+(laneBoost>0?p.laneCooldownS/(1+laneBoost*p.laneCooldownS/(p.laneWidthM??.625)):p.laneCooldownS);u.lanePenaltyUntil=t+p.lanePenaltyS;u.laneChanges++;emit(t,u,"laneChange",{from,to:lane,reason:pass?"pass":"inside"})}
   }
   const proposed=new Map();
   for(const u of live){const i=intents.get(u.id),front=live.filter(v=>v.id!==u.id&&v.lane===u.lane&&(v.x>u.x||v.x===u.x&&v.gate<u.gate)).sort((a,b)=>a.x-b.x||a.gate-b.gate)[0];
    const blocked=!!(front&&front.x-u.x<=p.lookAheadM),cap=blocked?Math.max(.1,front.v+Math.max(0,(front.x-u.x-p.spacingM)/Math.max(h,.2))):Infinity;
    if(blocked){u.blockedTimeS+=h;u.blockedContinuousS+=h;}else u.blockedContinuousS=0;
    const intent=motionIntent({...i.args,targetDelta:i.delta-(t<u.lanePenaltyUntil?p.lanePenaltyMps:0),speedCap:cap,accelDelta:i.advanced.accelDelta,decelOverride:i.advanced.decelOverride});
    const next=advanceMotion({v:u.v,hp:u.hp,x:u.x,d,h,b,guts:u.stats.guts,ph:i.args.ph,r:u.r,down:u.down,intent,hpMultiplier:i.advanced.hpMultiplier,hpUsesInternalSpeed:!!u.m});
    if(i.contest)next.hp=Math.max(0,next.hp-p.contestHpPerS*next.step);
    proposed.set(u.id,{next,front});
   }
   const before=tr?R.capture(rows):null;
   // Clamp same-lane longitudinal overlap using already resolved leader positions.
   for(const u of [...live].sort(rankOrder)){const {next,front}=proposed.get(u.id);
    if(front){const ahead=proposed.get(front.id)?.next;const maxX=Math.max(u.x,(ahead?.x??front.x)-p.spacingM);if(next.x>maxX&&maxX<d){next.x=maxX;next.step=h;const actual=Math.max(0,(next.x-u.x)/h),i=intents.get(u.id);next.v=Math.min(next.v,Math.max(.1,actual));next.hp=Math.max(0,u.hp-drain(actual,b,u.stats.guts,i.args.ph,u.r,u.down)*h*i.advanced.hpMultiplier-(i.contest?p.contestHpPerS*h:0));}}
    u.x=next.x;u.v=next.v;u.hp=next.hp;if(u.x>=d){u.finish=t+next.step;emit(u.finish,u,"finish")}
   }
   for(let i=0;i<live.length;i++)for(let j=i+1;j<live.length;j++){
    const a=live[i],b=live[j];if(a.finish!==null||b.finish!==null)continue;
    const gap=a.x-b.x;if(Math.abs(gap)<.0001)continue;
    const key=a.gate+":"+b.gate,sign=Math.sign(gap),previous=pairOrder.get(key);
    if(previous!==undefined&&previous!==sign){const passer=sign>0?a:b,passed=sign>0?b:a;passer.overtakes++;emit(t+h,passer,"overtake",{passed:passed.id});}
    pairOrder.set(key,sign);
   }
   const post=[...rows].sort(rankOrder);
   for(let i=0;i<post.length;i++){const u=post[i],old=snap.byId.get(u.id).rank,newRank=i+1;if(newRank<old){u.rankGains+=old-newRank;emit(t+h,u,"rankGain",{from:old,to:newRank})}u.rank=newRank}
   if(tr)R.recordDistanceFrame(tr,before,R.capture(rows),t,h);
   t+=h;
  }
  need(rows.every(u=>u.finish!==null),"race exceeded max time");
  const ordered=[...rows].sort(rankOrder);
  return {type:"multiResearchRace",mode:"multi-benchmark",eventMode:input.eventMode,seed:input.seed,simulationReady:false,patchId:null,courseId:c.id,interactionId:p.id,sourceDatasetId:input.sourceDatasetId??null,sourceEngineRevision:input.sourceEngineRevision??null,runners:ordered.map((u,i)=>({id:u.id,gate:u.gate,strategy:u.strategy,rank:i+1,finishTimeS:u.finish,remainingHp:u.hp,initialHp:u.initialHp,overtakes:u.overtakes,rankGains:u.rankGains,laneChanges:u.laneChanges,blockedTimeS:u.blockedTimeS,contestTimeS:u.contestTimeS,leadCount:u.leadCount,leadTimeS:u.leadTimeS,duelCount:u.duelCount,duelTimeS:u.duelTimeS,paceDownTimeS:u.paceDownTimeS,paceUpTimeS:u.paceUpTimeS,debuffsReceived:u.debuffsReceived,spurtTime:u.spurtTime,starvedAt:u.starvedAt,activationCounts:Object.fromEntries(u.activationCounts),...(u.m?{mechanics:T.mechanicsSummary(u.m),mechanicsProfile:u.m.p.id}:{})})),events,...(tr?{distanceTrace:R.finishDistanceTrace(tr)}:{}),assumptions:["Research-only synchronized snapshot; same-lane spacing and deterministic gate tie-break","Position/lane/contest heuristics are not verified game formulas","Rank ratio = rank / field size, not verified raw order_rate mapping","Opponent selection uses explicit SI range and excludes same team when teamId given","Uses shared P06 motion, HP, spurt and skill timing; no KR patch or external validation"]};
 }
 function attachReviewedPlan(input,runnerId,plan,skillIds){
  const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
  const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
  need(input.mode==="multi-benchmark"&&input.purpose==="benchmark"&&input.patchId===null,"research input only");
  const u=input.runners.find(r=>r.id===runnerId);need(u&&plan?.context?.server==="KR"&&plan.context.patchId===null&&plan.base?.mode==="benchmark"&&plan.base.rules?.certified===false,"J02 research plan required");
  need(typeof plan.datasetId==="string"&&/^[a-f0-9]{40}$/.test(plan.engineRevision??""),"J02 provenance required");
  need((input.sourceDatasetId===undefined||input.sourceDatasetId===plan.datasetId)&&(input.sourceEngineRevision===undefined||input.sourceEngineRevision===plan.engineRevision),"mixed J02 provenance");
  need(same(input.course,plan.base.course)&&same(u.stats,plan.base.stats)&&u.strategy===plan.base.strategy&&same(u.rules??input.rulesByStrategy[u.strategy],plan.base.rules)&&(input.dt??1/60)===(plan.base.dt??1/60),"runner/course/rules must match reviewed context");
  need(Array.isArray(skillIds)&&new Set(skillIds).size===skillIds.length,"skill IDs required");
  const skills=skillIds.map(id=>{const c=plan.cases.filter(c=>c.skillId===id);need(c.length===1&&c[0].skill?.id===id&&c[0].normalizationEvidence?.researchOnly===true,"unreviewed/blocked J02 skill "+id);return c[0].skill;});
  return {...input,runners:input.runners.map(r=>r.id===runnerId?{...r,skills:[...(r.skills??[]),...skills]}:r),sourceDatasetId:plan.datasetId,sourceEngineRevision:plan.engineRevision};
 }
 function wilson(k,n){const z=1.96,q=k/n,den=1+z*z/n,center=(q+z*z/(2*n))/den,half=z*Math.sqrt(q*(1-q)/n+z*z/(4*n*n))/den;return {low:Math.max(0,center-half),high:Math.min(1,center+half)}}
 function simulateMulti(input,{trials,seed=input.seed}={}){
  need(Number.isInteger(trials)&&trials>=1&&trials<=1000,"trials");need(Number.isInteger(seed),"seed");number(seed,"seed",0,4294967295);
  const draw=random(seed,"multi-trials"),ids=[...input.runners].sort((a,b)=>a.gate-b.gate).map(u=>u.id),n=ids.length,counts=new Map(ids.map(id=>[id,{ranks:Array(n).fill(0),time:0,pass:0,debuff:0}]));
  for(let i=0;i<trials;i++){const result=runMulti({...input,seed:Math.floor(draw()*4294967296),recordEvents:false,distanceTraceM:undefined});for(const u of result.runners){const a=counts.get(u.id);a.ranks[u.rank-1]++;a.time+=u.finishTimeS;a.pass+=u.overtakes;a.debuff+=u.debuffsReceived}}
  return {type:"multiResearchDistribution",mode:"multi-benchmark",eventMode:input.eventMode,patchId:null,simulationReady:false,seed,trials,rng:"fnv-keyed-mulberry32-v1",courseId:input.course.id,interactionId:input.interaction.id,sourceDatasetId:input.sourceDatasetId??null,sourceEngineRevision:input.sourceEngineRevision??null,runners:ids.map(id=>{const a=counts.get(id);return {id,winRate:a.ranks[0]/trials,winRateInterval:wilson(a.ranks[0],trials),rankProbabilities:a.ranks.map((k,i)=>({rank:i+1,probability:k/trials})),meanRank:a.ranks.reduce((s,k,i)=>s+k*(i+1),0)/trials,meanFinishTimeS:a.time/trials,meanOvertakes:a.pass/trials,meanDebuffsReceived:a.debuff/trials,sampleCount:trials}}),warnings:["Synthetic research distributions, not actual CM/LoH predictions or approved J02 product results","Wilson intervals quantify sampling noise only, not model error"]};
 }
 function fixture(n=9){
  const a=E.fixture(),rulesByStrategy={front:{...a.rules,id:"front-research",target:[1,.98,.962],accel:[1,1,.996],hp:.95},pace:{...a.rules,id:"pace-research"},late:{...a.rules,id:"late-research",target:[.93,.998,.994],accel:[.975,1,1],hp:1},end:{...a.rules,id:"end-research",target:[.931,1,1],accel:[.945,1,.967],hp:.995}};
  return {mode:"multi-benchmark",purpose:"benchmark",patchId:null,eventMode:n===9?"CM":n===12?"LOH":"CUSTOM",course:a.course,rulesByStrategy,seed:42,dt:1/60,interaction:{id:"synthetic-pack-v1",certified:false,lanes:n,spacingM:1.5,lookAheadM:7,nearbyM:8,laneCooldownS:.8,lanePenaltyMps:.12,lanePenaltyS:.3,passAdvantageMps:.15,paceGain:.025,paceLimitMps:.35,desiredGapM:{front:0,pace:4,late:10,end:16},contestRangeM:2,contestBoostMps:.06,contestHpPerS:.8},runners:Array.from({length:n},(_,i)=>({id:"fixture:"+i,gate:i+1,strategy:n===1?"pace":styles[i%4],statsKind:"adjusted-research",stats:{...a.stats,speed:a.stats.speed+(n===1?0:(i%3)*60),power:a.stats.power+(n===1?0:(i%4)*30)},skills:[]}))};
 }
 function tests(){
  let checks=0;const check=(b,m)=>{need(b,"test "+m);checks++},reject=(fn,m)=>{let ok=false;try{fn()}catch{ok=true}check(ok,m)};
  const one=fixture(1),solo=E.runRace({...E.fixture(),seed:one.seed}),single=runMulti(one);
  check(Math.abs(solo.finishTimeS-single.runners[0].finishTimeS)<1e-8,"solo parity");check(Math.abs(solo.remainingHp-single.runners[0].remainingHp)<1e-8,"HP parity");
  const cm=fixture(9),a=runMulti(cm),loh=runMulti(fixture(12));
  check(a.runners.length===9&&a.runners.every((u,i)=>u.rank===i+1),"CM ranks");check(loh.runners.length===12&&loh.runners.every((u,i)=>u.rank===i+1),"LoH ranks");
  check(a.runners.every(u=>Number.isFinite(u.finishTimeS)&&u.remainingHp>=0&&u.remainingHp<=u.initialHp),"physical bounds");
  check(JSON.stringify(a)===JSON.stringify(runMulti(cm)),"seed determinism");check(JSON.stringify(a)===JSON.stringify(runMulti({...cm,runners:[...cm.runners].reverse()})),"array order independence");
  check(a.runners.some(u=>u.laneChanges>0)&&a.runners.some(u=>u.blockedTimeS>0),"lane and blocking");check(a.runners.some(u=>u.overtakes>0),"actual pair overtakes");check(a.events.filter(e=>e.type==="overtake").length===a.runners.reduce((n,u)=>n+u.overtakes,0),"overtake event accounting");
  const debuff={id:"fixture:debuff",relativeResearch:true,evidence:"synthetic only",condition:{op:"all",args:[{op:"gte",field:"elapsedS",value:1},{op:"lte",field:"rank",value:9},{op:"gte",field:"nearbyOpponents",value:1}]},effects:[{kind:"hpDamage",amount:.05,target:"opponents",rangeM:20,maxTargets:2},{kind:"targetSpeed",amount:-.4,durationS:3,target:"opponents",rangeM:20,maxTargets:2}],activationProbability:1};
  const runners=cm.runners.map((u,i)=>i===0?{...u,teamId:"same",skills:[debuff]}:i===1?{...u,teamId:"same"}:u),b=runMulti({...cm,runners});
  const hit=b.events.filter(e=>e.type==="debuff");
  check(hit.length===4&&hit.every(e=>e.runnerId!=="fixture:0"&&e.runnerId!=="fixture:1"),"debuff target/team");
  check(b.events.some(e=>e.type==="skill"&&e.skillId===debuff.id&&e.rank<=9),"rank condition");
  check(b.runners.reduce((s,u)=>s+u.debuffsReceived,0)===4,"received accounting");
  const impossible={...debuff,id:"fixture:impossible",condition:{op:"gt",field:"rank",value:9}};
  check(!runMulti({...cm,runners:cm.runners.map((u,i)=>i===0?{...u,skills:[impossible]}:u)}).events.some(e=>e.skillId===impossible.id),"false rank condition");
  reject(()=>runMulti({...cm,purpose:"current"}),"live blocked");reject(()=>runMulti({...cm,eventMode:"LOH"}),"field count");reject(()=>runMulti({...cm,runners:cm.runners.map((u,i)=>i===0?{...u,skills:[{...debuff,relativeResearch:false}]}:u)}),"relative review");reject(()=>runMulti({...cm,runners:cm.runners.map((u,i)=>i===0?{...u,skills:[{...debuff,condition:{op:"eq",field:"unknown",value:1}}]}:u)}),"unknown condition");
  reject(()=>E.runRace({...E.fixture(),skills:[{id:"x",condition:{op:"true"},effects:[{kind:"targetSpeed",target:"ahead",amount:-.2,durationS:1}]}]}),"solo opponent effect blocked");
  const reviewed={id:"fixture:reviewed",condition:{op:"true"},effects:[{kind:"targetSpeed",amount:.1,durationS:1}],activationProbability:1};
  const plan={datasetId:"fixture:dataset",engineRevision:"a".repeat(40),context:{server:"KR",patchId:null},base:{mode:"benchmark",course:cm.course,stats:cm.runners[0].stats,strategy:cm.runners[0].strategy,rules:cm.rulesByStrategy[cm.runners[0].strategy],dt:cm.dt},cases:[{skillId:reviewed.id,skill:reviewed,normalizationEvidence:{researchOnly:true}},{skillId:"fixture:blocked",reason:"unsupported"}]};
  const attached=attachReviewedPlan(cm,cm.runners[0].id,plan,[reviewed.id]);
  check(runMulti(attached).events.some(e=>e.skillId===reviewed.id),"J02 plan attachment");reject(()=>attachReviewedPlan(cm,cm.runners[0].id,plan,["fixture:blocked"]),"J02 blocked");reject(()=>attachReviewedPlan(cm,cm.runners[1].id,plan,[reviewed.id]),"J02 context mismatch");
  const styleDebuff={...debuff,id:"fixture:style-debuff",condition:{op:"gte",field:"opponentPaceCount",value:1},effects:[{kind:"hpDamage",amount:.05,target:"opponents",targetStrategy:"pace",rangeM:100,maxTargets:2}]};
  const styleRun=runMulti({...cm,runners:cm.runners.map((u,i)=>i===0?{...u,skills:[styleDebuff]}:u)});
  check(styleRun.events.filter(e=>e.type==="debuff").length===2&&styleRun.events.filter(e=>e.type==="debuff").every(e=>cm.runners.find(u=>u.id===e.runnerId).strategy==="pace"),"style-targeted opponent debuff");
  const advanced={...cm,interaction:{...cm.interaction,model:"mechanics-v2",positionKeepEndM:cm.course.distanceM*10/24,laneWidthM:.625,courseWidthM:11.25,pacemakerPolicy:"frontmost"},rulesByStrategy:{...cm.rulesByStrategy,runaway:{...cm.rulesByStrategy.front,id:"runaway",target:[1.063,.962,.95],accel:[1.17,.94,.956],hp:.86}},runners:cm.runners.map((u,i)=>i===0||i===4?{...u,strategy:"runaway",runawayResearch:true}:u)};
  const advancedRun=runMulti(advanced);
  check(advancedRun.runners.filter(u=>u.strategy==="runaway").length===2,"runaway field");
  check(advancedRun.runners.some(u=>u.leadCount>0)&&advancedRun.runners.some(u=>u.leadTimeS>0),"lead competition");
  check(advancedRun.runners.some(u=>u.paceDownTimeS>0||u.paceUpTimeS>0),"position modes");
  check(advancedRun.runners.some(u=>u.duelCount>0),"final duel");
  reject(()=>runMulti({...advanced,runners:advanced.runners.map(u=>({...u,runawayResearch:false}))}),"runaway explicit gate");
  const dist=simulateMulti(cm,{trials:6,seed:7});check(Math.abs(dist.runners.reduce((s,u)=>s+u.winRate,0)-1)<1e-9,"win sum");
  check(dist.runners.every(u=>Math.abs(u.rankProbabilities.reduce((s,k)=>s+k.probability,0)-1)<1e-9&&u.winRateInterval.low<=u.winRate&&u.winRateInterval.high>=u.winRate),"probability/interval");
  check(JSON.stringify(dist)===JSON.stringify(simulateMulti(cm,{trials:6,seed:7})),"distribution replay");
  return {checks,cm:a.runners,loh:loh.runners,interactionEvents:{cmLaneChanges:a.runners.reduce((s,u)=>s+u.laneChanges,0),cmOvertakes:a.runners.reduce((s,u)=>s+u.overtakes,0),debuffEffects:hit.length},distribution:dist.runners.map(u=>({id:u.id,winRate:u.winRate,meanRank:u.meanRank}))};
 }
 return {runMulti,simulateMulti,validateMultiCondition,attachReviewedPlan,fixture,tests};
}
const {runMulti,simulateMulti,validateMultiCondition,attachReviewedPlan,fixture,tests}=makeMulti(E);
export {runMulti,simulateMulti,validateMultiCondition,attachReviewedPlan,fixture,tests};

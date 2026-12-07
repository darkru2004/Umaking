// T05 focused research tests; synthetic inputs only.
import * as E from './race-benchmark.mjs';
import * as T from './race-mechanics.mjs';
import * as M from './race-multi.mjs';
import * as A from './race-analysis.mjs';
const assert=(ok,msg)=>{if(!ok)throw Error("T05 test "+msg)};
const fixtureCourse=d=>E.compileCourse({id:"synthetic:"+d,payload:{distanceUnit:"m",geometry:{length:d,terrain:"turf",slopes:[{start:d*.15,end:d*.22,grade:1},{start:d*.25,end:d*.31,grade:-1}],corners:[{start:d*.35,end:d*.55},{start:d*.65,end:d*.8}],straights:[{start:0,end:d*.35},{start:d*.55,end:d*.65},{start:d*.8,end:d}]}}},s=>s.grade);
function multiFixture(n,d=2000,low=false){
 const a=M.fixture(n),c=fixtureCourse(d),b=20-(d-2000)/1000;
 return {...a,course:c,dt:1/30,interaction:{...a.interaction,id:"t05-test-pack",model:"mechanics-v2",positionKeepEndM:d*10/24,laneWidthM:.625,courseWidthM:11.25,pacemakerPolicy:"frontmost"},runners:a.runners.map((u,i)=>({...u,stats:{...u.stats,stamina:low&&i%2===0?200:2200,power:1300,wisdom:low?1200:u.stats.wisdom},rules:{...a.rulesByStrategy[u.strategy],id:"t05-test:"+u.strategy+":"+i,dashEndSpeed:b*.85,starvedTarget:b*.85+.35,spurtModel:"candidate-list-v2",mechanics:T.candidateMechanics({powerForCharge:1500,staminaForContest:1600,conserveChanceScale:low?10:1})}}))};
}
function tests(table){
 let checks=0;const c=(ok,msg)=>{assert(ok,msg);checks++},reject=(f,msg)=>{let ok=false;try{f()}catch{ok=true}c(ok,msg)};
 c(Math.abs(T.rushProbability(300)-.18995938090740097)<1e-12&&Math.abs(T.rushProbability(1200)-.09739522748550539)<1e-12,"rush probability");
 c(T.rushProbability(1200,1)===0,"rush reduction");
 reject(()=>T.candidateMechanics({powerForCharge:1500,staminaForContest:1500,certified:true}),"uncertified guard");
 const p=T.candidateMechanics({powerForCharge:1500,staminaForContest:1500}),a=E.fixture(),seed=Array.from({length:200},(_,i)=>i).find(i=>T.initMechanics(p,a.stats,"late",i,E.random).willRush);
 c(seed!==undefined,"rush seed");const m=T.initMechanics(p,a.stats,"late",seed,E.random),events=[],emit=(type,extra)=>events.push({type,...extra});
 T.tickRush(m,{t:10,section:m.rushSection,hp:1000},emit);c(m.rushed&&m.rushSection>=1&&m.rushSection<=8,"rush start");T.extendRush(m,5,10,emit);c(m.rushUntil===27,"rush extension");T.tickRush(m,{t:28,section:12,hp:1000},emit);c(!m.rushed,"rush end");
 const natural=T.naturalExpiry([{kind:"naturalSpeed",amount:.3,until:2},{kind:"targetSpeed",amount:.1,until:1},{kind:"instantSpeed",amount:.2,until:3}],2);
 c(natural.delta===.3&&natural.active.length===1,"natural expiry");c(E.combineEffects([{kind:"naturalSpeed",amount:.3}]).instantSpeed===.3,"natural during active");
 reject(()=>E.runRace({...a,skills:[{id:"vision",condition:{op:"true"},effects:[{kind:"visionM",amount:5,durationS:3}]}]}),"solo vision rejected");
 const solo=E.runRace({...a,seed,distanceTraceM:100,rules:{...a.rules,mechanics:p}});
 c(solo.mechanics.rushCount===1&&solo.mechanics.rushSeconds>0&&solo.mechanics.rushSeconds<=12.07,"solo rushed");
 c(solo.mechanics.powerReleaseAccelMps2>0,"power release");
 const below=E.runRace({...a,rules:{...a.rules,mechanics:T.candidateMechanics({powerForCharge:1200,staminaForContest:1500})}});
 c(below.mechanics.powerReleaseAccelMps2===0,"power threshold");c(solo.mechanics.staminaContestCount===0,"short contest threshold");
 const long=multiFixture(12,2600),l=M.runMulti({...long,distanceTraceM:100});c(l.runners.length===12,"long pack complete");c(l.runners.some(u=>u.mechanics.staminaContestCount>0),"stamina contest long");c(l.runners.every(u=>u.remainingHp>=0&&u.remainingHp<=u.initialHp),"HP range");
 const short=multiFixture(9),r=M.runMulti({...short,distanceTraceM:100}),r2=M.runMulti({...short,distanceTraceM:100});
 c(JSON.stringify(r)===JSON.stringify(r2),"deterministic trace");c(r.runners.some(u=>u.mechanics.repositionCount>0),"reposition");
 c(r.runners.some(u=>u.mechanics.secureLeadCount>0),"secure lead");c(r.runners.some(u=>u.mechanics.pursuitSeconds>0),"pursuit");
 c(r.runners.every(u=>u.mechanics.staminaContestCount===0),"short pack contest threshold");
 const low=multiFixture(9,2600,true),q=M.runMulti(low);c(q.runners.some(u=>u.mechanics.conserveCount>0),"stamina conservation");
 const v=T.initMechanics(p,a.stats,"pace",seed,E.random);v.conserving=true;T.recoverMechanics(v,emit);c(!v.conserving,"recovery resets conservation");
 for(const out of [r,l]){const by=new Map(out.runners.map(u=>[u.id,u]));c(out.distanceTrace.runners.every(u=>{const p=u.points,z=p.at(-1);return p[0].distanceM===0&&z.distanceM===out.distanceTrace.distanceM&&z.rank===by.get(u.id).rank&&Math.abs(z.timeS-by.get(u.id).finishTimeS)<1e-7&&p.every((x,i)=>Number.isFinite(x.speedMps)&&x.hp>=0&&x.hpRatio<=1+1e-8&&x.rank>=1&&x.rank<=by.size&&(i===0||x.distanceM>p[i-1].distanceM&&x.timeS>p[i-1].timeS));}),"trace invariants "+out.eventMode);}
 const rush=r.events.find(e=>e.type==="rushedStart");c(!!rush,"multi rushed");
 const caster=short.runners.find(u=>u.id!==rush.runnerId);const deb={id:"synthetic:extend",relativeResearch:true,evidence:"normalized test",activationProbability:1,condition:{op:"gte",field:"elapsedS",value:rush.t+.1},effects:[{kind:"rushExtend",amount:5,target:"opponents",rangeM:2000}]};
 const ext=M.runMulti({...short,runners:short.runners.map(u=>u.id===caster.id?{...u,skills:[deb]}:u)});c(ext.events.some(e=>e.type==="rushedExtended"&&e.runnerId===rush.runnerId),"rush extension applied to active opponent");
 const nav={id:"synthetic:nav",condition:{op:"gte",field:"distanceM",value:400},effects:[{kind:"visionM",amount:10,durationS:5},{kind:"laneChangeSpeedMps",amount:.05,durationS:5}],activationProbability:1};
 c(M.runMulti({...short,runners:short.runners.map((u,i)=>i===0?{...u,skills:[nav]}:u)}).events.some(e=>e.skillId===nav.id),"navigation effects executed");
 const stratum=A.makeDisplayedStratum({id:"test",course:fixtureCourse(1600),strategy:"late",displayed:{speed:1500,stamina:1000,power:1300,guts:800,wisdom:1000},mechanics:true,mechanicsEvidence:"synthetic",dt:1/30});
 const sweep=A.soloSweep({strata:[stratum],seed:4,trials:3,metersPerLength:2.5});c(sweep.rows.length===5&&sweep.rows.every(x=>Number.isFinite(x.timeGainS.mean)&&x.timeGainS.n===3),"stat sensitivity");
 reject(()=>A.soloSweep({strata:[{...stratum,variants:[{id:"bad",input:{...stratum.base,course:fixtureCourse(2000)}}]}],trials:2}),"cross-course comparison blocked");
 const focal=short.runners[0],variant={...short,runners:short.runners.map(u=>u.id===focal.id?{...u,stats:{...u.stats,speed:u.stats.speed+100}}:u)};
 const ms=A.multiSweep({base:short,focalId:focal.id,variants:[{id:"speed",input:variant}],trials:2,seed:4});c(ms.rows.length===1&&ms.rows[0].rankGain.n===2,"paired multi sensitivity");
 if(table){const ref={kind:"external-bashin-reference",datasetId:"fixture",datasetPatchId:null,meta:{sourceId:"fixture",context:{server:"KR",patchId:null}},rows:[{rowId:"1",resolvedSkillId:null}]},gen={datasetId:"fixture",context:{server:"KR",patchId:null},base:{},engineRevision:"fixture",rows:[]};
 const ext=A.externalReadiness(ref,gen,{contextVerified:false},table);c(ext.compared===0&&ext.metrics===null&&ext.blockers.length>0&&!ext.accuracyValidated,"P07 guard");}
 return {checks,solo:{finishTimeS:solo.finishTimeS,rushSeconds:solo.mechanics.rushSeconds,powerRelease:solo.mechanics.powerReleaseAccelMps2},cm:{runners:r.runners.length,reposition:r.runners.reduce((n,u)=>n+u.mechanics.repositionCount,0),secureLead:r.runners.reduce((n,u)=>n+u.mechanics.secureLeadCount,0),pursuitSeconds:r.runners.reduce((n,u)=>n+u.mechanics.pursuitSeconds,0)},loh:{runners:l.runners.length,contest:l.runners.filter(u=>u.mechanics.staminaContestCount).length},low:{conserve:q.runners.reduce((n,u)=>n+u.mechanics.conserveCount,0)},tracePoints:r.distanceTrace.runners.reduce((n,u)=>n+u.points.length,0)+l.distanceTrace.runners.reduce((n,u)=>n+u.points.length,0),sweep:sweep.rows.map(x=>({stat:x.changedStat,meanTimeGainS:x.timeGainS.mean,meanHpDelta:x.remainingHpDelta.mean}))};
}
function stress({start=0,count=100,seed=20261207}={}){
 assert(Number.isInteger(start)&&start>=0&&Number.isInteger(count)&&count>=1&&count<=1000,"stress batch");const out={start,count,seed,completed:0,runnerFinishes:0,cm:0,loh:0,failures:[],rush:0,powerRelease:0,contest:0,conserve:0,reposition:0,secureLead:0,pursuit:0,traceRaces:0};
 for(let i=start;i<start+count;i++){try{const rs=Math.floor(E.random(seed,"t05-stress:"+i)()*4294967296),draw=E.random(rs,"stats"),n=i%2?12:9,d=[1200,1600,2000,2600,3200][Math.floor(i/2)%5],a=multiFixture(n,d),moods=["great","good","normal","bad","awful"],grades=["S","A","B"];
  const runners=a.runners.map((u,j)=>{const strategy=i%10===0&&(j===0||j===4)?"runaway":u.strategy;
   const s=A.makeDisplayedStratum({id:"stress:"+i+":"+j,course:a.course,strategy,displayed:{speed:900+Math.floor(draw()*850),stamina:350+Math.floor(draw()*1350),power:950+Math.floor(draw()*800),guts:350+Math.floor(draw()*850),wisdom:350+Math.floor(draw()*850)},mood:moods[Math.floor(draw()*5)],aptitudes:{distance:grades[Math.floor(draw()*3)],surface:grades[Math.floor(draw()*3)],strategy:grades[Math.floor(draw()*3)]},ground:["firm","good","soft","heavy"][i%4],mechanics:true,mechanicsEvidence:"synthetic stress explicit displayed stats",dt:1/15}).base,skills=[];
   if(j%3===0)skills.push({id:"synthetic:natural",condition:{op:"eq",field:"racePhase",value:2},activationProbability:.9,effects:[{kind:"naturalSpeed",amount:.2,durationS:2*d/1000}]});
   if(j%3===1)skills.push({id:"synthetic:recover",condition:{op:"eq",field:"racePhase",value:1},activationProbability:.9,effects:[{kind:"recovery",amount:.055}]});
   if(j%4===2)skills.push({id:"synthetic:nav",condition:{op:"gte",field:"distanceRatio",value:.45},activationProbability:.9,effects:[{kind:"visionM",amount:8,durationS:3},{kind:"laneChangeSpeedMps",amount:.04,durationS:3}]});
   return {...u,strategy,runawayResearch:strategy==="runaway",stats:s.stats,rules:s.rules,skills,teamId:n===9?"team:"+Math.floor(j/3):j<3?"player":"npc:"+j};});
  const trace=i%10===0,run=M.runMulti({...a,seed:rs,dt:1/15,runners,recordEvents:false,distanceTraceM:trace?100:undefined});
  assert(run.runners.length===n&&new Set(run.runners.map(u=>u.id)).size===n&&run.runners.every((u,j)=>u.rank===j+1&&Number.isFinite(u.finishTimeS)&&u.remainingHp>=0&&u.remainingHp<=u.initialHp&&(!j||u.finishTimeS>=run.runners[j-1].finishTimeS))&&run.simulationReady===false,"stress invariant");
  if(trace){const by=new Map(run.runners.map(u=>[u.id,u]));assert(run.distanceTrace.runners.every(u=>u.points.at(-1).rank===by.get(u.id).rank&&Math.abs(u.points.at(-1).timeS-by.get(u.id).finishTimeS)<1e-7),"stress trace rank");out.traceRaces++;}
  out.completed++;out.runnerFinishes+=n;out[n===9?"cm":"loh"]++;
  for(const u of run.runners){const m=u.mechanics;out.rush+=m.rushCount;out.powerRelease+=Number(m.powerReleaseAccelMps2>0);out.contest+=m.staminaContestCount;out.conserve+=m.conserveCount;out.reposition+=m.repositionCount;out.secureLead+=m.secureLeadCount;out.pursuit+=Number(m.pursuitSeconds>0);}
 }catch(e){out.failures.push({index:i,reason:String(e.message??e)})}}return out;
}
export {fixtureCourse,multiFixture,tests,stress};

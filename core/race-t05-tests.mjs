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
export {fixtureCourse,multiFixture,tests};

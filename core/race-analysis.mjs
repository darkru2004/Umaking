// T05-D: normalized inputs only; no raw converter or duplicate bashin generator.
import * as E from './race-benchmark.mjs';
import * as M from './race-multi.mjs';
import * as P from './race-profile.mjs';
import * as T from './race-mechanics.mjs';
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const ensure=(ok,message)=>{if(!ok)throw Error("T05 analysis: "+message)};
const stats=["speed","stamina","power","guts","wisdom"];
function seeds(seed,trials){ensure(Number.isInteger(seed)&&seed>=0&&seed<=4294967295&&Number.isInteger(trials)&&trials>=2&&trials<=1000,"seed/trials");const draw=E.random(seed,"t05:sensitivity");return Array.from({length:trials},()=>Math.floor(draw()*4294967296))}
function soloSweep({strata,seed=42,trials=16,metersPerLength=null}){
 ensure(Array.isArray(strata)&&strata.length>0&&strata.length<=100&&new Set(strata.map(s=>s.id)).size===strata.length,"unique strata");
 if(metersPerLength!==null)ensure(Number.isFinite(metersPerLength)&&metersPerLength>0&&metersPerLength<=100,"explicit illustrative margin");
 const draws=seeds(seed,trials),rows=[];
 for(const s of strata){const a=s.base;ensure(typeof s.id==="string"&&a?.mode==="benchmark"&&a.rules?.certified===false&&Array.isArray(s.variants)&&s.variants.length>0&&s.variants.length<=30&&new Set(s.variants.map(v=>v.id)).size===s.variants.length,"research stratum");
  for(const v of s.variants)ensure(v.input?.mode==="benchmark"&&v.input.rules?.certified===false&&same(a.course,v.input.course)&&a.strategy===v.input.strategy&&(a.dt??1/60)===(v.input.dt??1/60),"within-stratum same course/style/time step");
  const reference=draws.map(seed=>E.runRace({...a,seed,trace:true,distanceTraceM:undefined}));const baseline={meanTimeS:E.summarize(reference.map(r=>r.finishTimeS)).mean,meanRemainingHp:E.summarize(reference.map(r=>r.remainingHp)).mean,starvationRate:reference.filter(r=>r.starvedAt!==null).length/trials};
  for(const v of s.variants){const paired=draws.map((seed,i)=>{const r=E.runRace({...v.input,seed,trace:true,distanceTraceM:undefined}),b=reference[i],t=Math.min(b.finishTimeS,r.finishTimeS);return {time:b.finishTimeS-r.finishTimeS,gap:E.distanceAt(r.trace,t)-E.distanceAt(b.trace,t),hp:r.remainingHp-b.remainingHp,starved:Number(r.starvedAt!==null)-Number(b.starvedAt!==null)};});
   const get=k=>E.summarize(paired.map(p=>p[k]));
   rows.push({stratumId:s.id,courseId:a.course.id,distanceM:a.course.distanceM,strategy:a.strategy,variantId:v.id,changedStat:v.changedStat??null,displayedDelta:v.displayedDelta??null,adjustedDelta:v.adjustedDelta??null,baseline,timeGainS:get("time"),gapMetersAtFirstFinish:get("gap"),marginLengths:metersPerLength===null?null:E.summarize(paired.map(p=>p.gap/metersPerLength)),remainingHpDelta:get("hp"),starvationRateDelta:get("starved")});
  }
 }
 return {type:"t05SoloSensitivity",seed,trials,metersPerLength,simulationReady:false,patchId:null,rows,warnings:["Paired synthetic or explicitly reviewed normalized cases; no independent accuracy validation.","Compare deltas within a course/style stratum, not raw finish times across distances.","Confidence intervals describe sampling noise, not structural model uncertainty."]};
}
function makeDisplayedStratum({id,course,strategy,displayed,delta=100,mood="normal",aptitudes={surface:"A",distance:"A",strategy:"A"},ground="firm",thresholdStats=[],passiveBonuses={},baseRules=E.fixture().rules,mechanics=false,mechanicsEvidence,dt=1/60}){
 ensure(Number.isFinite(delta)&&delta>0&&delta<=1000&&typeof id==="string"&&course?.id&&["front","pace","late","end","runaway"].includes(strategy),"displayed stratum");
 const profile={id:"p06-stats-candidate-v1",certified:false,evidence:"T05 displayed-stat sensitivity profile"};
 function build(values){const adj=P.adjustResearchStats({displayed:values,mood,aptitudes,surface:course.terrain,ground,thresholdStats,passiveBonuses},profile),rules=P.makeResearchRules(baseRules,{strategy,courseDistanceM:course.distanceM,adjustment:adj});
  if(mechanics){ensure(typeof mechanicsEvidence==="string"&&mechanicsEvidence.trim(),"explicit unhalved-stat evidence");const moodCoef={great:1.04,good:1.02,normal:1,bad:.98,awful:.96}[mood];rules.mechanics=T.candidateMechanics({powerForCharge:values.power*moodCoef+(passiveBonuses.power??0),staminaForContest:values.stamina*moodCoef+(passiveBonuses.stamina??0),evidence:mechanicsEvidence});}
  return {mode:"benchmark",course,rules,stats:adj.stats,strategy,dt,skills:[]};
 }
 const base=build(displayed),variants=stats.map(k=>{const input=build({...displayed,[k]:displayed[k]+delta});return {id:k+"+"+delta,changedStat:k,displayedDelta:delta,adjustedDelta:input.stats[k]-base.stats[k],input};});
 return {id,base,variants};
}
function multiSweep({base,focalId,variants,seed=42,trials=16}){
 ensure(base?.mode==="multi-benchmark"&&base.patchId===null&&Array.isArray(variants)&&variants.length&&variants.length<=30&&new Set(variants.map(v=>v.id)).size===variants.length,"multi sweep input");
 const focal=base.runners.find(u=>u.id===focalId);ensure(focal,"focal runner");const draw=seeds(seed,trials);
 for(const v of variants){const b=v.input;ensure(b?.mode===base.mode&&b.eventMode===base.eventMode&&b.purpose===base.purpose&&b.patchId===null&&same(b.course,base.course)&&same(b.interaction,base.interaction)&&same(b.rulesByStrategy,base.rulesByStrategy)&&(b.dt??1/60)===(base.dt??1/60),"same pack context/rules");const x=b.runners.find(u=>u.id===focalId);ensure(x&&x.gate===focal.gate&&x.teamId===focal.teamId&&same(b.runners.filter(u=>u.id!==focalId).sort((a,b)=>a.gate-b.gate),base.runners.filter(u=>u.id!==focalId).sort((a,b)=>a.gate-b.gate)),"only focal runner may change");}
 const run=(input,seed)=>M.runMulti({...input,seed,recordEvents:false,distanceTraceM:undefined}).runners.find(u=>u.id===focalId);
 const ref=draw.map(s=>run(base,s));
 const rows=variants.map(v=>{const result=draw.map((s,i)=>{const a=ref[i],b=run(v.input,s);return {rankGain:a.rank-b.rank,timeGain:a.finishTimeS-b.finishTimeS,winDelta:Number(b.rank===1)-Number(a.rank===1),hpDelta:b.remainingHp-a.remainingHp};});
 return {id:v.id,strategy:v.input.runners.find(u=>u.id===focalId).strategy,rankGain:E.summarize(result.map(r=>r.rankGain)),timeGainS:E.summarize(result.map(r=>r.timeGain)),winRateDelta:E.summarize(result.map(r=>r.winDelta)),remainingHpDelta:E.summarize(result.map(r=>r.hpDelta))};});
 return {type:"t05MultiSensitivity",courseId:base.course.id,focalId,seed,trials,simulationReady:false,patchId:null,baseline:{meanRank:E.summarize(ref.map(r=>r.rank)).mean,winRate:ref.filter(r=>r.rank===1).length/trials},rows,warnings:["Same-seed paired pack sensitivity; simulated probabilities are not real-game predictions."]};
}
// Reuse the data-owned comparison function. Never infer external settings or convert time metric to lengths.
function externalReadiness(reference,generated,review,table){
 ensure(typeof table?.compareTables==="function","canonical P07 compareTables required");
 const result=table.compareTables(reference,generated,review);
 return {type:"t05ExternalComparisonReadiness",simulationReady:false,compared:result.compared,metrics:result.metrics,blockers:result.blockers,comparison:result,accuracyValidated:false};
}
export {soloSweep,makeDisplayedStratum,multiSweep,externalReadiness};

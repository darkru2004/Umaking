import {evaluateRunner,rankTeams,assessTargets,reviewResearchReport} from './race-analysis.mjs';
function assert(ok,msg){if(!ok)throw Error(msg)}
function near(a,b){return Math.abs(a-b)<=1e-6}
const fixture={"type":"dataset","schemaVersion":"0.1.0","server":"KR","datasetId":"demo","patchId":"demo-patch","simulationReady":false,"records":[{"id":"course","kind":"course","availability":"released"},{"id":"c0","kind":"character","availability":"released"},{"id":"c1","kind":"character","availability":"released"},{"id":"c2","kind":"character","availability":"released"},{"id":"c3","kind":"character","availability":"released"},{"id":"c4","kind":"character","availability":"released"},{"id":"c5","kind":"character","availability":"released"},{"id":"c6","kind":"character","availability":"released"},{"id":"c7","kind":"character","availability":"released"},{"id":"c8","kind":"character","availability":"released"},{"id":"c9","kind":"character","availability":"released"},{"id":"c10","kind":"character","availability":"released"},{"id":"c11","kind":"character","availability":"released"},{"id":"c12","kind":"character","availability":"released"}]};
const context={"purpose":"benchmark","courseId":"course","seed":42,"trials":10,"settings":{}};
const runner=i=>({runnerId:"r"+i,characterId:"c"+i,stats:{speed:1200,stamina:900,power:1000,guts:700,wisdom:900},aptitudes:{surface:"A",distance:"A",strategy:"A"},strategy:"late",condition:"normal",skillIds:[]});
const engine={capabilities:{"contractVersion":"0.1.0","modes":["comparison","race"]},simulate:async req=>{const n=req.runners.length;return {type:"simulationResult",schemaVersion:"0.1.0",requestId:req.requestId,server:req.server,patchId:req.patchId,datasetId:req.datasetId,engineVersion:"synthetic-test",mode:req.mode,seed:req.seed,trialsCompleted:req.trials,assumptions:[],warnings:["synthetic"],uncertainty:{method:"synthetic",limitations:[]},replay:{requestHash:"test",rngVersion:"test",configurationHash:"test"},...(req.mode==="comparison"?{comparison:req.runners.map((r,i)=>({runnerId:r.runnerId,meanMarginLengths:i,sampleCount:req.trials}))}:{race:req.runners.map(r=>({runnerId:r.runnerId,winRate:1/n,winRateInterval:{low:0,high:1},rankProbabilities:Array.from({length:n},(_,i)=>({rank:i+1,probability:1/n})),sampleCount:req.trials}))})}}};
async function testRace(){
 const ev=await evaluateRunner({dataset:fixture,context,runner:runner(1),baseline:runner(0),engine});
 assert(ev.status==="research"&&ev.evaluation.meanMarginLengths===1,"P09");
 const off=await evaluateRunner({dataset:fixture,context:{...context,purpose:"current"},runner:runner(1),baseline:runner(0),engine});assert(off.status==="blocked","current gate");
 const nul=await evaluateRunner({dataset:{...fixture,patchId:null},context,runner:runner(1),baseline:runner(0),engine});assert(nul.status==="blocked","patch gate");
 const bad=await evaluateRunner({dataset:fixture,context,runner:runner(1),baseline:runner(0),engine:{...engine,simulate:async q=>({...await engine.simulate(q),seed:0})}});assert(bad.status==="blocked","invalid seed");
 const input={dataset:fixture,context,candidates:[0,1,2,3].map(runner),opponentFields:[{id:"f",weight:1,runners:[4,5,6,7,8,9].map(runner)}],eventMode:"CM"};
 const cm=await rankTeams({...input,engine});assert(cm.evaluated===4&&near(cm.results[0].teamWin,1/3),"CM");
 const no=await rankTeams(input);assert(no.status==="blocked"&&no.plannedRequests===4,"CM unavailable");
 const loh=await rankTeams({...input,engine,eventMode:"LOH",opponentFields:[{id:"f",weight:1,runners:[4,5,6,7,8,9,10,11,12].map(runner)}],rankPoints:Array.from({length:12},(_,i)=>120-i*10)});assert(near(loh.results[0].expectedPoints,195),"LOH");
 const tg=assessTargets({runner:runner(0),targets:{stats:{speed:1300,stamina:800},skillIds:["skill1"]}});assert(tg.stats[0].shortfall===100&&!tg.met,"targets");
 const j=reviewResearchReport({type:"umakingResearchReport",schemaVersion:"0.2.0",server:"KR",patchId:null,simulationReady:false,externalComparison:{compared:0,mae:null},rows:[],limitations:[]});assert(j.winRate===null&&j.totalBuildMargin===null,"J02");
 return "9 race/planning cases passed";
}
console.log(await testRace());

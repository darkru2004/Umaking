// P08 synthetic stress scenarios; no game data or live certification.
import * as E from './race-benchmark.mjs';
import * as M from './race-multi.mjs';
import * as P from './race-profile.mjs';
function makeStress(E,M,P){
 function build(index,masterSeed){
  if(!Number.isInteger(index)||index<0)throw Error("index");
  const seed=Math.floor(E.random(masterSeed,"stress:"+index)()*4294967296),draw=E.random(seed,"scenario"),n=index%2===0?9:12,distances=[800,1200,1600,2000,2600,3200],d=distances[Math.floor(index/2)%distances.length];
  const a=M.fixture(n),course=E.compileCourse({id:"stress:"+d,kind:"course",payload:{distanceUnit:"m",geometry:{length:d,terrain:index%11===0?"dirt":"turf",slopes:[{start:d*.38,end:d*.45,grade:2},{start:d*.48,end:d*.55,grade:-2}],corners:[{start:d*.15,end:d*.35},{start:d*.58,end:d*.78}],straights:[{start:0,end:d*.15},{start:d*.35,end:d*.58},{start:d*.78,end:d}]}}},s=>s.grade);
  const profile={id:"p06-stats-candidate-v1",certified:false,evidence:"synthetic stress profile; community formula candidate"};
  const names=["front","pace","late","end"],grade=["S","A","B"],mood=["great","good","normal","bad","awful"],ground=["firm","good","soft","heavy"];
  const runners=a.runners.map((u,i)=>{
   const strategy=index%10===0&&(i===0||i===4)?"runaway":names[i%4];
   const x=P.adjustResearchStats({displayed:{speed:900+Math.floor(draw()*850),stamina:250+Math.floor(draw()*1500),power:800+Math.floor(draw()*800),guts:350+Math.floor(draw()*850),wisdom:350+Math.floor(draw()*850)},mood:mood[Math.floor(draw()*mood.length)],aptitudes:{distance:grade[Math.floor(draw()*grade.length)],surface:grade[Math.floor(draw()*grade.length)],strategy:grade[Math.floor(draw()*grade.length)]},surface:course.terrain,ground:ground[index%4],thresholdStats:[]},profile);
   const rules=P.makeResearchRules(a.rulesByStrategy[u.strategy],{strategy,courseDistanceM:d,adjustment:x}),skills=[];
   if(i%3===0)skills.push({id:"synthetic-heal",condition:{op:"gte",field:"racePhase",value:2},effects:[{kind:"recovery",amount:.055}],activationProbability:.85});
   if(i%4===1)skills.push({id:"synthetic-boost",condition:{op:"gte",field:"racePhase",value:2},effects:[{kind:"targetSpeed",amount:.2,durationS:2*d/1000},{kind:"acceleration",amount:.1,durationS:d/1000}],activationProbability:.9});
   if(i===2&&index%3===0)skills.push({id:"synthetic-debuff",relativeResearch:true,evidence:"synthetic normalized test only",condition:{op:"all",args:[{op:"gte",field:"racePhase",value:1},{op:"gte",field:"opponentPaceCount",value:1}]},effects:[{kind:"hpDamage",amount:.025,target:"opponents",targetStrategy:"pace",rangeM:60,maxTargets:2},{kind:"instantSpeed",amount:-.12,durationS:2,target:"opponents",rangeM:40,maxTargets:2}],activationProbability:1});
   return {...u,strategy,runawayResearch:strategy==="runaway",stats:x.stats,rules,skills,teamId:n===9?"team:"+Math.floor(i/3):i<3?"player":"npc:"+i};
  });
  return {...a,seed,dt:1/15,recordEvents:false,course,runners,interaction:{...a.interaction,id:"mechanics-v2-stress",model:"mechanics-v2",positionKeepEndM:d*10/24,laneWidthM:.625,courseWidthM:11.25,pacemakerPolicy:index%2===0?"frontmost":"frontmost-style"}};
 }
 function stressBatch({start=0,count=100,seed=20261207}={}){
  if(!Number.isInteger(start)||start<0||!Number.isInteger(count)||count<1||count>1000||!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error("invalid batch");
  const result={start,count,seed,completed:0,failures:[],cm:0,loh:0,runnerFinishes:0,starved:0,leadCompetitions:0,duels:0,overtakes:0,laneChanges:0,debuffs:0,distanceCounts:{},maxTimeS:0,minTimeS:null};
  for(let index=start;index<start+count;index++){try{
   const input=build(index,seed),o=M.runMulti(input),n=input.runners.length;
   if(o.runners.length!==n||new Set(o.runners.map(u=>u.id)).size!==n||o.runners.some((u,i)=>u.rank!==i+1||!Number.isFinite(u.finishTimeS)||u.finishTimeS<=0||!Number.isFinite(u.remainingHp)||u.remainingHp<0||u.remainingHp>u.initialHp+1e-8||i>0&&u.finishTimeS<o.runners[i-1].finishTimeS)||o.simulationReady!==false)throw Error("invariant");
   result.completed++;result[n===9?"cm":"loh"]++;result.runnerFinishes+=n;result.distanceCounts[input.course.distanceM]=(result.distanceCounts[input.course.distanceM]??0)+1;
   for(const u of o.runners){result.starved+=u.starvedAt!==null?1:0;result.leadCompetitions+=u.leadCount;result.duels+=u.duelCount;result.overtakes+=u.overtakes;result.laneChanges+=u.laneChanges;result.debuffs+=u.debuffsReceived;result.maxTimeS=Math.max(result.maxTimeS,u.finishTimeS);result.minTimeS=result.minTimeS===null?u.finishTimeS:Math.min(result.minTimeS,u.finishTimeS)}
  }catch(e){result.failures.push({index,reason:String(e.message??e)})}}
  return result;
 }
 return {build,stressBatch};
}
const {build,stressBatch}=makeStress(E,M,P);
export {build,stressBatch};

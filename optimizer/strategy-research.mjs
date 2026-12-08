import {MAX_RESEARCH_SKILLS} from '../contracts/research-limits.mjs';
// T05 strategy search: aggregation only, T04 is the sole race authority.
const STYLES=["front","pace","late","end"], STATS=["speed","stamina","power","guts","wisdom"];
function need(v,m){if(!v)throw Error("T05: "+m)}

function finite(x){return typeof x==="number"&&Number.isFinite(x)}

function uniq(a){return new Set(a).size===a.length}

function profile(x){
 need(x&&typeof x.id==="string"&&x.id&&typeof x.name==="string"&&x.name.trim(),"runner identity");
 need(STYLES.includes(x.strategy)&&STATS.every(k=>finite(x.displayed?.[k])&&x.displayed[k]>0&&x.displayed[k]<=5000),"runner strategy/stats");
 need(["great","good","normal","bad","awful"].includes(x.mood)&&["surface","distance","strategy"].every(k=>["S","A","B","C","D","E","F","G"].includes(x.aptitudes?.[k])),"runner aptitude/mood");
 need(Array.isArray(x.skillIds)&&x.skillIds.length<=MAX_RESEARCH_SKILLS&&uniq(x.skillIds)&&x.skillIds.every(k=>typeof k==="string"&&k),"runner skills");return x
}

function composition(rows){return STYLES.map(s=>rows.filter(x=>x.strategy===s).length).join("-")}

function optionsFor(input){
 const {eventMode,base,fields,seeds,gateOffsets=[0,1,2],worstWeight=.5,maxRaces=10000}=input;
 need(["CM","LOH"].includes(eventMode)&&base?.purpose==="benchmark"&&base.patchId===null&&["fixture","reviewed"].includes(base.source),"benchmark only");
 need(base.source!=="reviewed"||base.dataset?.server==="KR","KR research dataset required");
 if(input.target==="sapporo2600")need(eventMode==="LOH"&&base.source==="reviewed"&&base.config?.courseId==="course:10105","Sapporo requires reviewed course:10105 LOH");
 need(Number.isInteger(base.trials)&&base.trials>=1&&base.trials<=32,"T04 trials 1–32");
 need(Array.isArray(seeds)&&seeds.length>=1&&seeds.length<=16&&uniq(seeds)&&seeds.every(s=>Number.isInteger(s)&&s>=0&&s<=4294967295),"explicit unique seeds");
 const n=eventMode==="CM"?9:12;
 need(Array.isArray(gateOffsets)&&gateOffsets.length>=1&&gateOffsets.length<=n&&uniq(gateOffsets)&&gateOffsets.every(g=>Number.isInteger(g)&&g>=0&&g<n),"gate offsets");
 need(Array.isArray(fields)&&fields.length>=3&&fields.length<=20&&uniq(fields.map(f=>f.id)),"at least three opponent fields");
 for(const f of fields){need(typeof f.id==="string"&&f.id&&finite(f.weight)&&f.weight>0&&Array.isArray(f.runners)&&f.runners.length===n-3&&["firm","good","soft","heavy"].includes(f.ground),"opponent field/weight/ground");f.runners.forEach(profile);need(uniq(f.runners.map(r=>r.id)),"duplicate opponent IDs");}
 need(new Set(fields.map(f=>composition(f.runners))).size>=3,"three distinct opponent style distributions required");
 need(finite(worstWeight)&&worstWeight>=0&&worstWeight<=1,"worst weight 0–1");
 need(Number.isInteger(maxRaces)&&maxRaces>0&&maxRaces<=100000,"max race budget");
 if(eventMode==="LOH")need(Array.isArray(base.rankPoints)&&base.rankPoints.length===12&&base.rankPoints.every(v=>finite(v)&&v>=0)&&typeof input.pointEvidence==="string"&&input.pointEvidence.trim(),"explicit LoH rank score table and evidence");
 else need(base.rankPoints==null,"CM has no LoH rank scores");
 return {eventMode,base,fields,seeds,gateOffsets,worstWeight,maxRaces,n,metric:eventMode==="CM"?"teamWin":"expectedPoints",target:input.target??null,pointEvidence:input.pointEvidence??null}
}

function makeField(team,field,offset,n){
 // Own positions shift, while opponent relative order (and T04 opponent teams) is preserved.
 const gates=new Map(team.map((r,i)=>[(offset+i*Math.floor(n/3))%n,r]));
 let j=0;return Array.from({length:n},(_,i)=>gates.has(i)?{...gates.get(i),own:true}:{...field.runners[j++],own:false})
}

function scoreRows(rows,worstWeight){
 const total=rows.reduce((s,r)=>s+r.weight,0);need(finite(total)&&total>0,"invalid total weight");const mean=rows.reduce((s,r)=>s+r.value*r.weight,0)/total;
 const worst=Math.min(...rows.map(r=>r.value)),best=Math.max(...rows.map(r=>r.value));
 return {mean,worst,best,spread:best-worst,weightedSD:Math.sqrt(rows.reduce((s,r)=>s+r.weight*(r.value-mean)**2,0)/total),robust:(1-worstWeight)*mean+worstWeight*worst}
}

function createSession(input,runTeamResearch){
 const o=optionsFor(input);need(typeof runTeamResearch==="function","T04 API required");
 const cache=new Map();let races=0,calls=0,course=null,revisions=null;
 const perTeam=o.fields.length*o.seeds.length*o.gateOffsets.length*(o.base.trials+1); // T04 also runs a representative race.
 function checkBudget(n){need(Number.isInteger(n)&&n>=1&&races+n*perTeam<=o.maxRaces,"race budget exceeded: "+(races+n*perTeam)+" > "+o.maxRaces)}
 function evaluate(team){
  need(Array.isArray(team)&&team.length===3,"three own runners required");team.forEach(profile);need(uniq(team.map(x=>x.id)),"duplicate own runner IDs");
  need(team.every(x=>typeof x.characterId==="string"&&x.characterId)&&uniq(team.map(x=>x.characterId)),"distinct own character IDs required");
  for(const f of o.fields)need(!f.runners.some(r=>team.some(x=>x.id===r.id)),"own/opponent IDs collide");
  const key=JSON.stringify(team.map(x=>[x.id,x.characterId,x.strategy,x.displayed,x.aptitudes,x.mood,x.skillIds,x.name,x.buildId??null]));
  if(cache.has(key))return cache.get(key);
  checkBudget(1);
  const rows=[];
  for(const field of o.fields){
   const blocks=[];
   for(const seed of o.seeds)for(const gateOffset of o.gateOffsets){
    const runners=makeField(team,field,gateOffset,o.n),req={...o.base,seed,ground:field.ground,runners};
    const r=runTeamResearch(req,o.eventMode);calls++;races+=o.base.trials+1;
    need(r?.type==="umakingTeamResearch"&&r.purpose==="benchmark"&&r.patchId===null&&r.simulationReady===false&&r.eventMode===o.eventMode&&r.seed===seed&&r.trials===o.base.trials,"invalid T04 research response");
    need(r.distribution?.trials===o.base.trials&&r.distribution.seed===seed&&Array.isArray(r.distribution.runners)&&r.distribution.runners.length===o.n,"invalid distribution");
    need(r.course&&finite(r.course.distanceM)&&typeof r.course.id==="string","missing course");
    if(o.target==="sapporo2600")need(r.course.id==="course:10105"&&r.course.distanceM===2600&&r.course.terrain==="turf"&&r.course.source==="reviewed","Sapporo identity mismatch");
    const rev={engineRevision:r.engineRevision,multiRevision:r.multiRevision,profileRevision:r.profileRevision,datasetId:r.datasetId};
    if(!course){course=r.course;revisions=rev}else need(JSON.stringify(course)===JSON.stringify(r.course)&&JSON.stringify(revisions)===JSON.stringify(rev),"mixed course or engine revisions");
    const val=r.team?.[o.metric];need(finite(val)&&val>=0&&(o.metric!=="teamWin"||val<=1+1e-9)&&finite(r.team.expectedTop3),"invalid T04 objective");
    const ownRows=team.map(u=>{const d=r.distribution.runners.find(v=>v.id===u.id);need(d&&d.sampleCount===o.base.trials&&finite(d.winRate)&&finite(d.meanRank)&&finite(d.meanFinishTimeS),"missing runner distribution");return {id:u.id,winRate:d.winRate,meanRank:d.meanRank,meanFinishTimeS:d.meanFinishTimeS,winRateInterval:d.winRateInterval}});
    blocks.push({seed,gateOffset,value:val,teamWin:r.team.teamWin,expectedTop3:r.team.expectedTop3,own:ownRows,samples:o.base.trials,limitations:r.limitations??[]});
   }
   const avg=k=>blocks.reduce((s,b)=>s+b[k],0)/blocks.length;
   rows.push({id:field.id,weight:field.weight,composition:composition(field.runners),ground:field.ground,value:avg("value"),teamWin:avg("teamWin"),expectedTop3:avg("expectedTop3"),blocks,samples:blocks.length*o.base.trials});
  }
  const result={team:team.map(x=>({id:x.id,characterId:x.characterId,name:x.name,strategy:x.strategy,buildId:x.buildId??null})),composition:composition(team),...scoreRows(rows,o.worstWeight),fields:rows};cache.set(key,result);return result
 }
 function envelope(action,body){return {type:"umakingStrategyResearch",version:"0.1.0",action,purpose:"benchmark",certification:"research-only",patchId:null,simulationReady:false,eventMode:o.eventMode,target:o.target,course,revisions,metric:o.metric,rankPoints:o.base.rankPoints??null,pointEvidence:o.pointEvidence,worstWeight:o.worstWeight,seeds:o.seeds,gateOffsets:o.gateOffsets,trialsPerBlock:o.base.trials,opponentFields:o.fields.map(f=>({id:f.id,weight:f.weight,composition:composition(f.runners),ground:f.ground})),calls,races,distributionRaces:calls*o.base.trials,representativeRaces:calls,externalComparison:{compared:0,mae:null},limitations:["Only T04 engine output; no own race formula.","Field weights, strengths, gate offsets, skill availability and rank points are caller assumptions.","Finite samples and tested fields only; no calibrated confidence interval or KR certification.","T04 excludes unreviewed skills/passive/course threshold adjustments and LoH special scoring.","Score is weighted mean plus worst-field preference, not an actual game rule."],...body}}
 return {o,evaluate,envelope,checkBudget}
}

function buildTeams(candidates,maxTeams){
 need(Array.isArray(candidates)&&candidates.length>=3&&candidates.length<=100&&uniq(candidates.map(x=>x.id)),"unique candidate profiles");candidates.forEach(profile);
 need(candidates.every(x=>typeof x.characterId==="string"&&x.characterId),"explicit canonical character ID required");
 need(Number.isInteger(maxTeams)&&maxTeams>=1&&maxTeams<=10000,"team bound");
 const teams=[];let rejected=0;
 for(let i=0;i<candidates.length-2;i++)for(let j=i+1;j<candidates.length-1;j++)for(let k=j+1;k<candidates.length;k++){
  const t=[candidates[i],candidates[j],candidates[k]];if(!uniq(t.map(x=>x.characterId))){rejected++;continue}need(teams.length<maxTeams,"team bound exceeded; narrow candidates");teams.push(t);
 }
 need(teams.length>0,"no legal team");return {teams,rejected}
}

function rankCandidateTeams(input,runTeamResearch){
 const s=createSession(input,runTeamResearch),{teams,rejected}=buildTeams(input.candidates,input.maxTeams??100),limit=input.limit??10;
 need(Number.isInteger(limit)&&limit>=1&&limit<=100,"result limit");s.checkBudget(teams.length);
 const results=[],failures=[];
 for(const t of teams){try{results.push(s.evaluate(t))}catch(e){failures.push({team:t.map(x=>x.id),reason:String(e.message??e)})}}
 // A failed field invalidates its whole team; incomplete candidate set cannot be declared optimal.
 const bestPerField=s.o.fields.map(f=>({id:f.id,value:results.length?Math.max(...results.map(r=>r.fields.find(x=>x.id===f.id).value)):null}));
 for(const r of results){r.maxRegret=Math.max(...r.fields.map(f=>bestPerField.find(x=>x.id===f.id).value-f.value))}
 results.sort((a,b)=>b.robust-a.robust||b.worst-a.worst||a.maxRegret-b.maxRegret||a.team.map(x=>x.id).join("|").localeCompare(b.team.map(x=>x.id).join("|")));
 const styles=new Map();for(const r of results){const prev=styles.get(r.composition);if(prev)prev.count++;else styles.set(r.composition,{composition:r.composition,count:1,team:r.team,robust:r.robust,mean:r.mean,worst:r.worst,maxRegret:r.maxRegret})}
 return s.envelope("teams",{status:failures.length?(results.length?"partial":"blocked"):"research",optimalWithinTestedSet:failures.length===0,candidateTeams:teams.length,duplicateCharacterTeams:rejected,evaluated:results.length,failures,bestPerField,styleRecommendations:[...styles.values()],results:results.slice(0,limit)})
}

function compareFields(base,variant){return base.fields.map(b=>{const v=variant.fields.find(x=>x.id===b.id);need(v,"missing paired field");return {id:b.id,baseline:b.value,variant:v.value,delta:v.value-b.value}})}

function exploreStats(input,runTeamResearch){
 const s=createSession(input,runTeamResearch),{team,runnerId,grids,jointProfiles=[],maxFieldLoss=0}=input;
 need(Array.isArray(team)&&team.length===3,"baseline team");const idx=team.findIndex(r=>r.id===runnerId);need(idx>=0&&grids&&typeof grids==="object"&&finite(maxFieldLoss)&&maxFieldLoss>=0,"stat target/grid/loss tolerance");
 const baseRunner=team[idx],variants=[];
 for(const [stat,values] of Object.entries(grids)){need(STATS.includes(stat)&&Array.isArray(values)&&values.length>0&&values.length<=30&&uniq(values)&&values.every(v=>finite(v)&&v>0&&v<=5000),"invalid stat grid");for(const v of values)variants.push({kind:"axis",stat,value:v,displayed:{...baseRunner.displayed,[stat]:v}})}
 need(Array.isArray(jointProfiles)&&jointProfiles.length<=100&&uniq(jointProfiles.map(x=>x.id)),"joint profiles");for(const p of jointProfiles){need(typeof p.id==="string"&&p.id&&STATS.every(k=>finite(p.displayed?.[k])&&p.displayed[k]>0&&p.displayed[k]<=5000),"invalid joint stats");variants.push({kind:"joint",id:p.id,displayed:p.displayed})}
 need(variants.length>0,"stat variants required");s.checkBudget(1+variants.length);
 const base=s.evaluate(team),rows=[],failures=[];
 for(const v of variants){try{const result=s.evaluate(team.map((r,i)=>i===idx?{...r,displayed:v.displayed}:r)),paired=compareFields(base,result),worstDelta=Math.min(...paired.map(f=>f.delta));rows.push({...v,mean:result.mean,worst:result.worst,robust:result.robust,deltaRobust:result.robust-base.robust,worstDelta,meetsTolerance:worstDelta>=-maxFieldLoss-1e-9,paired})}catch(e){failures.push({variant:v,reason:String(e.message??e)})}}
 const targets=Object.keys(grids).map(stat=>{const axis=rows.filter(v=>v.kind==="axis"&&v.stat===stat).sort((a,b)=>a.value-b.value),incomplete=failures.some(f=>f.variant.stat===stat);return {stat,baseline:baseRunner.displayed[stat],minimumTested:incomplete?null:axis.find(v=>v.meetsTolerance)?.value??null,incomplete,curve:axis}});
 const joint=rows.filter(v=>v.kind==="joint").sort((a,b)=>b.robust-a.robust);
 return s.envelope("stats",{status:failures.length?"partial":"research",runnerId,baseline:base,maxFieldLoss,targets,joint,failures,interpretation:"Minimum tested stat retaining baseline within every field. One-at-a-time thresholds must not be combined without joint retest; no monotonicity assumed."})
}

function compareSkills(input,runTeamResearch){
 const s=createSession(input,runTeamResearch),{team,runnerId,options,budget=Infinity}=input;
 need(Array.isArray(team)&&team.length===3,"baseline team");const idx=team.findIndex(x=>x.id===runnerId);need(idx>=0&&Array.isArray(options)&&options.length>0&&options.length<=100&&uniq(options.map(x=>x.id)),"skill options");
 need(budget===Infinity||Number.isInteger(budget)&&budget>=0,"SP budget");
 const existing=team[idx].skillIds,variants=[],excluded=[];
 for(const p of options){
  need(typeof p.id==="string"&&p.id&&Array.isArray(p.skillIds)&&p.skillIds.length>0&&uniq(p.skillIds)&&p.skillIds.every(k=>typeof k==="string"&&k&&!existing.includes(k)),"invalid skill bundle");
  need(Number.isInteger(p.cost)&&p.cost>0&&typeof p.evidence==="string"&&p.evidence.trim()&&Array.isArray(p.requires??[]),"explicit reviewed SP cost/evidence");
  if(p.cost>budget||[...existing,...p.skillIds].length>MAX_RESEARCH_SKILLS||!(p.requires??[]).every(k=>existing.includes(k)||p.skillIds.includes(k))){excluded.push({id:p.id,reason:"budget, prerequisite or T04 skill count"});continue}
  variants.push(p);
 }
 need(variants.length>0,"no feasible skill variants");s.checkBudget(1+variants.length);
 const base=s.evaluate(team),rows=[],failures=[];
 for(const p of variants){try{const result=s.evaluate(team.map((r,i)=>i===idx?{...r,skillIds:[...existing,...p.skillIds]}:r)),paired=compareFields(base,result),delta=result.robust-base.robust,worstDelta=Math.min(...paired.map(f=>f.delta));rows.push({id:p.id,skillIds:p.skillIds,cost:p.cost,evidence:p.evidence,deltaRobust:delta,deltaMean:result.mean-base.mean,worstDelta,per100SP:100*delta/p.cost,worstPer100SP:100*worstDelta/p.cost,paired})}catch(e){failures.push({id:p.id,reason:String(e.message??e)})}}
 rows.sort((a,b)=>b.per100SP-a.per100SP||b.worstDelta-a.worstDelta||a.cost-b.cost||a.id.localeCompare(b.id));
 return s.envelope("skills",{status:failures.length?(rows.length?"partial":"blocked"):"research",runnerId,baseline:base,budget:budget===Infinity?null:budget,results:rows,excluded,failures,interpretation:"Marginal team objective gain per 100 SP using actual T04 reruns; bundle synergy is not additive. Negative or zero gains remain visible."})
}
export {rankCandidateTeams,exploreStats,compareSkills};

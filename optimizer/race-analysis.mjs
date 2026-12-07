function assert(ok,msg){if(!ok)throw Error(msg)}

function finite(n){return typeof n==="number"&&Number.isFinite(n)}

function id(s){return typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(s)}

function unique(a){return new Set(a).size===a.length}

function near(a,b){return Math.abs(a-b)<=1e-6}

function blocked(reason,extra={}){return {status:"blocked",reason,...extra}}

function combinations(items,k,max=10000){
 assert(Number.isInteger(max)&&max>0,"Invalid search bound");
 const out=[];let overflow=false;
 function go(start,a){if(overflow)return;if(a.length===k){if(out.length===max){overflow=true;return}out.push(a);return}for(let i=start;i<=items.length-(k-a.length);i++){go(i+1,[...a,items[i]]);if(overflow)return}}
 go(0,[]);assert(!overflow,"Search space exceeds explicit bound; narrow candidate pool");return out
}

function datasetIndex(ds){
 assert(ds?.type==="dataset"&&ds.schemaVersion==="0.1.0"&&["KR","JP"].includes(ds.server)&&id(ds.datasetId)&&Array.isArray(ds.records),"Invalid v0.1 dataset");
 const m=new Map();for(const r of ds.records){assert(id(r.id)&&!m.has(r.id),"Duplicate/invalid record ID");m.set(r.id,r)}return m;
}

function buildRequest({dataset,context,runners,mode,baselineRunnerId,requestId,eventMode="CUSTOM"}){
 const m=datasetIndex(dataset);
 assert(context&&["current","future","benchmark"].includes(context.purpose),"Explicit purpose required");
 assert(id(dataset.patchId),"Product v0.1 requires known patch; use J02 separately for null patch research");
 assert(context.purpose!=="current"||dataset.server==="KR","Current must be KR");
 assert(id(requestId)&&id(context.courseId)&&m.get(context.courseId)?.kind==="course","Unknown course/request");
 const usable=(key,kind)=>{const r=m.get(key);assert(r?.kind===kind,"Unknown "+kind+": "+key);if(context.purpose==="current")assert(r.availability==="released","Unreleased/unknown "+kind+": "+key)};
 usable(context.courseId,"course");
 assert(["race","comparison"].includes(mode)&&["CM","LOH","ROOM","CUSTOM"].includes(eventMode),"Invalid mode/event");
 assert(Array.isArray(runners)&&runners.length>=2&&unique(runners.map(r=>r.runnerId)),"Unique runners required");
 const rr=runners.map(r=>{
 assert(id(r.runnerId)&&id(r.characterId),"Invalid runner ID");usable(r.characterId,"character");
 assert(["speed","stamina","power","guts","wisdom"].every(k=>finite(r.stats?.[k])&&r.stats[k]>=0),"Invalid stats");
 assert(["surface","distance","strategy"].every(k=>["G","F","E","D","C","B","A","S"].includes(r.aptitudes?.[k])),"Invalid aptitudes");
 assert(["front","pace","late","end"].includes(r.strategy)&&["great","good","normal","bad","awful"].includes(r.condition),"Invalid strategy/condition");
 assert(Array.isArray(r.skillIds)&&unique(r.skillIds),"Invalid skill list");r.skillIds.forEach(x=>usable(x,"skill"));
 assert(r.teamId===undefined||id(r.teamId),"Invalid team");
 return {runnerId:r.runnerId,characterId:r.characterId,...(r.teamId===undefined?{}:{teamId:r.teamId}),stats:Object.fromEntries(["speed","stamina","power","guts","wisdom"].map(k=>[k,r.stats[k]])),aptitudes:Object.fromEntries(["surface","distance","strategy"].map(k=>[k,r.aptitudes[k]])),strategy:r.strategy,condition:r.condition,skillIds:[...r.skillIds]};
 });
 assert(Number.isInteger(context.seed)&&context.seed>=0&&context.seed<=4294967295&&Number.isInteger(context.trials)&&context.trials>0&&context.settings&&typeof context.settings==="object"&&!Array.isArray(context.settings),"Invalid seed/trials/settings");
 if(mode==="comparison")assert(rr.some(r=>r.runnerId===baselineRunnerId),"Missing baseline");
 return {type:"simulationRequest",schemaVersion:"0.1.0",requestId,server:dataset.server,patchId:dataset.patchId,datasetId:dataset.datasetId,purpose:context.purpose,courseId:context.courseId,mode,eventMode,runners:rr,...(mode==="comparison"?{baselineRunnerId}:{}),seed:context.seed,trials:context.trials,settings:context.settings};
}

function validateResult(req,res){
 assert(res?.type==="simulationResult"&&res.schemaVersion==="0.1.0","Invalid engine result");
 for(const k of ["requestId","server","patchId","datasetId","mode","seed"])assert(res[k]===req[k],"Engine result mismatch: "+k);
 assert(typeof res.engineVersion==="string"&&res.engineVersion.length>0&&Number.isInteger(res.trialsCompleted)&&res.trialsCompleted>0&&res.trialsCompleted<=req.trials,"Invalid result version/sample count");
 assert(Array.isArray(res.assumptions)&&Array.isArray(res.warnings)&&typeof res.uncertainty?.method==="string"&&Array.isArray(res.uncertainty.limitations)&&["requestHash","rngVersion","configurationHash"].every(k=>typeof res.replay?.[k]==="string"&&res.replay[k].length>0),"Missing engine provenance");
 const rows=res[req.mode];assert(Array.isArray(rows)&&rows.length===req.runners.length&&unique(rows.map(r=>r.runnerId))&&rows.every(r=>req.runners.some(x=>x.runnerId===r.runnerId)),"Result runner set mismatch");
 const n=req.runners.length;
 const interval=(v,min,max)=>assert(v&&finite(v.low)&&finite(v.high)&&v.low>=min&&v.high<=max&&v.low<=v.high,"Invalid confidence interval");
 for(const r of rows){
 assert(r.sampleCount===res.trialsCompleted,"Sample mismatch");
 if(req.mode==="comparison"){assert(finite(r.meanMarginLengths),"Invalid margin");if(r.marginInterval)interval(r.marginInterval,-Infinity,Infinity)}
 else{
 assert(finite(r.winRate)&&r.winRate>=0&&r.winRate<=1,"Invalid win rate");interval(r.winRateInterval,0,1);
 assert(r.winRateInterval.low<=r.winRate&&r.winRate<=r.winRateInterval.high,"Win rate outside interval");
 assert(Array.isArray(r.rankProbabilities)&&r.rankProbabilities.length>0&&unique(r.rankProbabilities.map(x=>x.rank))&&r.rankProbabilities.every(x=>Number.isInteger(x.rank)&&x.rank>=1&&x.rank<=n&&finite(x.probability)&&x.probability>=0&&x.probability<=1),"Invalid rank probabilities");
 assert(near(r.rankProbabilities.reduce((s,x)=>s+x.probability,0),1)&&near(r.rankProbabilities.find(x=>x.rank===1)?.probability??0,r.winRate),"Inconsistent rank distribution");
 }}
 if(req.mode==="race")for(let k=1;k<=n;k++)assert(near(rows.reduce((s,r)=>s+(r.rankProbabilities.find(x=>x.rank===k)?.probability??0),0),1),"Rank occupancy mismatch");
 return res;
}

async function callEngine({dataset,request,engine}){
 if(!engine||typeof engine.simulate!=="function"||!engine.capabilities?.modes?.includes(request.mode))return blocked("Engine product API/mode not available",{request});
 if(request.purpose==="current"&&(dataset.simulationReady!==true||engine.capabilities.currentKR!==true))return blocked("Current KR dataset/engine not certified",{request});
 if(engine.capabilities.contractVersion!=="0.1.0")return blocked("Engine contract not supported",{request});
 try{const result=validateResult(request,await engine.simulate(request));return {status:request.purpose==="current"?"evaluated":"research",request,result}}catch(e){return blocked("Engine response rejected: "+e.message,{request})}
}

async function evaluateRunner({dataset,context,runner,baseline,engine,requestId="p09",eventMode="CUSTOM"}){
 if(!dataset?.patchId)return blocked("Unknown patch: product comparison unavailable; J02 is skill research only");
 const request=buildRequest({dataset,context,runners:[baseline,runner],mode:"comparison",baselineRunnerId:baseline.runnerId,requestId,eventMode});
 const out=await callEngine({dataset,request,engine});if(out.status==="blocked")return out;
 const row=out.result.comparison.find(r=>r.runnerId===runner.runnerId);
 return {...out,evaluation:{runnerId:runner.runnerId,baselineRunnerId:baseline.runnerId,meanMarginLengths:row.meanMarginLengths,marginInterval:row.marginInterval??null,sampleCount:row.sampleCount,winRate:null}};
}

function reviewResearchReport(report){
 assert(report?.type==="umakingResearchReport"&&report.schemaVersion==="0.2.0"&&report.server==="KR"&&report.patchId===null&&report.simulationReady===false&&report.externalComparison?.compared===0&&report.externalComparison?.mae===null,"Not supported J02 research report");
 assert(Array.isArray(report.rows)&&Array.isArray(report.limitations),"Missing research report rows");
 return {status:"research",scope:"individual-skill-only",datasetId:report.datasetId,courseId:report.courseId,engineRevision:report.engineRevision,rows:report.rows.map(r=>r.status==="research_calculated"?{skillId:r.skillId,expectedLengths:r.expectedLengths,confidenceInterval:r.confidenceInterval??null,activationRate:r.activationRate}:{skillId:r.skillId,status:"blocked",reason:r.reason}),totalBuildMargin:null,winRate:null,limitations:[...report.limitations,"Do not sum individual skill margins into a runner evaluation."]};
}

function assessTargets({runner,targets}){
 assert(runner?.stats&&targets?.stats,"Stats/targets required");
 const stats=Object.entries(targets.stats).map(([k,target])=>{assert(["speed","stamina","power","guts","wisdom"].includes(k)&&finite(target)&&target>=0&&finite(runner.stats[k]),"Invalid target");return {stat:k,target,actual:runner.stats[k],shortfall:Math.max(0,target-runner.stats[k])}});
 const skills=(targets.skillIds??[]).map(skillId=>({skillId,met:runner.skillIds.includes(skillId)}));
 return {status:"planning",stats,skills,met:stats.every(x=>x.shortfall===0)&&skills.every(x=>x.met),note:"User-defined targets; not race performance thresholds."};
}

async function rankTeams({dataset,context,candidates,opponentFields,engine,eventMode,rankPoints,limit=10,maxTeams=100,maxRequests=300}){
 assert(["CM","LOH"].includes(eventMode),"CM/LOH required");
 assert(Array.isArray(candidates)&&candidates.length>=3&&unique(candidates.map(x=>x.runnerId)),"Unique candidate runners required");
 assert(Array.isArray(opponentFields)&&opponentFields.length>0&&unique(opponentFields.map(x=>x.id)),"Explicit opponent fields required");
 assert(Number.isInteger(limit)&&limit>=1&&limit<=100&&Number.isInteger(maxRequests)&&maxRequests>0,"Invalid limits");
 const expected=eventMode==="CM"?6:9;
 for(const f of opponentFields){assert(id(f.id)&&Array.isArray(f.runners)&&f.runners.length===expected&&finite(f.weight)&&f.weight>0,"Invalid opponent field");assert(unique(f.runners.map(r=>r.runnerId))&&!f.runners.some(r=>r.teamId==="our"||candidates.some(c=>c.runnerId===r.runnerId)),"Conflicting opponents");}
 if(eventMode==="LOH"){assert(Array.isArray(rankPoints)&&rankPoints.length===12&&rankPoints.every(x=>finite(x)&&x>=0),"Explicit 12-rank point table required");}
 const teams=combinations(candidates,3,maxTeams).filter(t=>unique(t.map(x=>x.characterId)));
 assert(teams.length*opponentFields.length<=maxRequests,"Request budget exceeded");
 if(!dataset?.patchId)return blocked("Unknown patch; no team probabilities",{candidateTeams:teams.length,plannedRequests:teams.length*opponentFields.length});
 if(!engine?.capabilities?.modes?.includes("race")||typeof engine.simulate!=="function")return blocked("Multiplayer engine not available",{candidateTeams:teams.length,plannedRequests:teams.length*opponentFields.length});
 const weight=opponentFields.reduce((a,f)=>a+f.weight,0),results=[],failures=[];
 for(const [i,t] of teams.entries()){
 const fields=[];let failure=null;const ownIds=new Set(t.map(x=>x.runnerId));
 for(const [j,f] of opponentFields.entries()){
 const req=buildRequest({dataset,context,runners:[...t.map(x=>({...x,teamId:"our"})),...f.runners],mode:"race",requestId:"p"+(eventMode==="CM"?"12":"13")+"-"+i+"-"+j,eventMode});
 const out=await callEngine({dataset,request:req,engine});if(out.status==="blocked"){failure=out.reason;break}
 const rr=out.result.race.filter(x=>ownIds.has(x.runnerId));
 const teamWin=rr.reduce((s,x)=>s+x.winRate,0);
 const expectedPoints=eventMode==="LOH"?rr.reduce((s,x)=>s+x.rankProbabilities.reduce((a,p)=>a+p.probability*rankPoints[p.rank-1],0),0):null;
 const expectedTop3=rr.reduce((s,x)=>s+x.rankProbabilities.filter(p=>p.rank<=3).reduce((a,p)=>a+p.probability,0),0);
 fields.push({id:f.id,weight:f.weight,teamWin,expectedPoints,expectedTop3,individual:rr,engineVersion:out.result.engineVersion,samples:out.result.trialsCompleted,replay:out.result.replay,warnings:out.result.warnings,assumptions:out.result.assumptions,uncertainty:out.result.uncertainty});
 }
 if(failure){failures.push({team:[...ownIds],reason:failure});continue}
 const mean=k=>fields.reduce((s,f)=>s+f[k]*f.weight,0)/weight;
 results.push({team:[...ownIds],strategies:t.map(x=>x.strategy),teamWin:mean("teamWin"),expectedPoints:eventMode==="LOH"?mean("expectedPoints"):null,expectedTop3:mean("expectedTop3"),fields,teamWinInterval:null,pointsInterval:null});
 }
 const key=eventMode==="CM"?"teamWin":"expectedPoints";
 results.sort((a,b)=>b[key]-a[key]||b.expectedTop3-a.expectedTop3||a.team.join("|").localeCompare(b.team.join("|")));
 return {status:results.length?(failures.length?"partial":context.purpose==="current"?"evaluated":"research"):"blocked",eventMode,candidateTeams:teams.length,evaluated:results.length,failed:failures,results:results.slice(0,limit),rankingMetric:key,limitations:["Opponent field weights are provided assumptions.","Team win is the sum of mutually exclusive individual first places, not independent chances.","LOH points are linear rank points only; bonuses, tickets, hero skills, and joint threshold probabilities are not inferred.","No combined confidence interval without joint engine samples."]};
}
export {buildRequest,validateResult,callEngine,evaluateRunner,reviewResearchReport,assessTargets,rankTeams};

// J01 narrow, explicitly reviewed research adapter. No raw data embedded.
function createJ01(engine){
 const fail=s=>{throw Error(s)},valid=(v,n)=>Number.isFinite(v)?v:fail("INVALID:"+n);
 const get=(ds,id,kind)=>{const hits=ds.records.filter(r=>r.id===id);if(hits.length!==1||hits[0].kind!==kind)fail("RECORD:"+id);if(hits[0].availability==="unreleased")fail("UNRELEASED:"+id);return hits[0]};
 function course(record,profile){
  if(profile.slopeDivisor!==10000||!profile.slopeEvidence)fail("SLOPE_MAPPING_REQUIRED");
  const c=engine.compileCourse(record,s=>valid(s.slope,"slope")/profile.slopeDivisor),g=record.payload.geometry;
  if(g.terrain!==1&&g.terrain!==2)fail("SURFACE_UNKNOWN");
  return {...c,terrain:g.terrain===1?"turf":"dirt",sourceGeometryVersion:"unverified"};
 }
 function skill(record,c,profile){
  const p=record.payload,k=p.candidate,a=profile.skills?.[record.id];
  if(p.conditionConflict||p.standaloneKrConditionGroups&&JSON.stringify(p.standaloneKrConditionGroups)!==JSON.stringify(k.condition_groups))fail("KR_CONFLICT");
  if(!a?.evidence||a.selfTarget!==true||a.activation!==k.activation||a.maxActivations!==1)fail("SKILL_METADATA_UNREVIEWED");
  if(!Array.isArray(k.condition_groups)||k.condition_groups.length!==1)fail("MULTI_GROUP_UNSUPPORTED");
  const g=k.condition_groups[0];
  if(g.precondition||Object.keys(g).some(x=>!["base_time","condition","effects"].includes(x)))fail("PRECONDITION_OR_GROUP_UNSUPPORTED");
  if(g.condition!==a.condition)fail("CONDITION_REVIEW_MISMATCH");
  if(k.activation!==1||!Array.isArray(g.effects)||g.effects.length!==1)fail("ACTIVATION_OR_EFFECT_GROUP_UNSUPPORTED");
  const e=g.effects[0];
  if(e.type!==27||Object.keys(e).some(x=>!["type","value"].includes(x))||e.value!==a.rawValue||g.base_time!==a.rawBaseTime)fail("EFFECT_REVIEW_MISMATCH");
  const d=c.distanceM;let condition,window;
  if(g.condition==="phase_random==1"){condition={op:"eq",field:"phase",value:1};window={startM:d/6,endM:2*d/3}}
  else if(g.condition==="is_last_straight==1")condition={op:"eq",field:"finalStraight",value:true};
  else fail("CONDITION_UNSUPPORTED:"+g.condition);
  if(profile.effectDivisor!==10000||profile.durationDivisor!==10000)fail("SI_MAPPING_REQUIRED");
  const cooldown=valid(a.baseCooldownS,"cooldown");if(cooldown<0)fail("INVALID_COOLDOWN");
  return {id:record.id,condition,...(window?{window}:{}),effects:[{kind:"targetSpeed",amount:e.value/10000,durationS:g.base_time/10000*d/1000}],maxActivations:1,cooldownS:cooldown*d/1000};
 }
 function runCandidate(ds,req,profile){
  if(ds.type!=="dataset"||ds.server!=="KR"||!Array.isArray(ds.records)||req.purpose!=="benchmark"||req.mode!=="comparison")fail("BENCHMARK_ONLY");
  if(req.datasetId!==ds.datasetId||req.server!==ds.server||req.patchId!==ds.patchId)fail("VERSION_MISMATCH");
  if(profile.certified!==false||!profile.id||!profile.evidence||profile.strategy!=="late"||profile.condition!=="normal")fail("RULE_PROFILE_REQUIRED");
  if(!Array.isArray(req.runners)||req.runners.length!==2||req.runners[0].runnerId===req.runners[1].runnerId)fail("TWO_DISTINCT_RUNNERS_REQUIRED");
  const base=req.runners.find(r=>r.runnerId===req.baselineRunnerId),variant=req.runners.find(r=>r.runnerId!==req.baselineRunnerId);if(!base||!variant)fail("BASELINE_REQUIRED");
  const c=course(get(ds,req.courseId,"course"),profile);if(c.terrain!=="turf")fail("PROFILE_SURFACE_MISMATCH");
  function input(r){
   if(r.strategy!=="late"||r.condition!=="normal"||r.aptitudes?.surface!=="A"||r.aptitudes?.distance!=="A"||r.aptitudes?.strategy!=="A")fail("ONLY_LATE_NORMAL_AAA_REVIEWED");
   if(req.settings?.statsKind!=="adjusted-benchmark")fail("ADJUSTED_STATS_REQUIRED");
   if(r.characterId)get(ds,r.characterId,"character");else if(req.settings?.syntheticRunner!==true)fail("CHARACTER_REQUIRED");
   if(!Array.isArray(r.skillIds)||new Set(r.skillIds).size!==r.skillIds.length)fail("SKILL_IDS_INVALID");
   return {mode:"benchmark",course:c,rules:profile.rules,stats:r.stats,strategy:"late",skills:r.skillIds.map(id=>skill(get(ds,id,"skill"),c,profile))};
  }
  if(profile.metersPerLength!==2.5||!profile.marginEvidence)fail("MARGIN_BASIS_REQUIRED");
  const a=input(base),b=input(variant),result=engine.compareTrials(a,b,{seed:req.seed,trials:req.trials,metersPerLength:profile.metersPerLength});
  return {type:"j01ResearchResult",schemaVersion:"research-1",datasetId:ds.datasetId,server:ds.server,patchId:ds.patchId,courseId:req.courseId,requestId:req.requestId,baselineRunnerId:base.runnerId,variantRunnerId:variant.runnerId,profileId:profile.id,result,compiledSkills:b.skills,simulationReady:false,contractStatus:ds.patchId===null?"BLOCKED_UNKNOWN_PATCH":"RESEARCH_ONLY",warnings:["Adjusted synthetic stats; no character build certification","Candidate availability and patch not verified","No opponent, exact client RNG, stat threshold, or independent margin validation","Research-only; not v0.1 simulationResult"]};
 }
 function contractResult(ds,req,research,hashes){
  if(!ds.patchId||req.patchId!==ds.patchId||research.patchId!==ds.patchId)fail("V01_PATCH_REQUIRED");
  if(req.purpose!=="benchmark"||req.mode!=="comparison"||research.requestId!==req.requestId||research.datasetId!==ds.datasetId||research.server!==ds.server||research.courseId!==req.courseId||research.result.seed!==req.seed||research.result.trials!==req.trials)fail("V01_PROVENANCE_MISMATCH");
  if(req.runners.length!==2||!req.runners.every(r=>r.characterId)||research.baselineRunnerId!==req.baselineRunnerId||!req.runners.some(r=>r.runnerId===research.variantRunnerId))fail("V01_RUNNERS_REQUIRED");
  for(const [id,kind] of [[req.courseId,"course"],...req.runners.flatMap(r=>[[r.characterId,"character"],...r.skillIds.map(s=>[s,"skill"])])])get(ds,id,kind);
  if(!["requestHash","configurationHash"].every(k=>/^[a-f0-9]{64}$/.test(hashes?.[k]??"")))fail("V01_SHA256_REQUIRED");
  const m=research.result.marginLengths;if(!m||!Number.isFinite(m.mean))fail("V01_MARGIN_REQUIRED");
  return {type:"simulationResult",schemaVersion:"0.1.0",requestId:req.requestId,server:ds.server,patchId:ds.patchId,datasetId:ds.datasetId,engineVersion:"p06-j01-research.1",mode:"comparison",seed:req.seed,trialsCompleted:req.trials,assumptions:["research-only paired solo comparison; explicit 2.5m per length"],warnings:research.warnings,uncertainty:{method:"paired Monte Carlo",limitations:research.warnings},comparison:[{runnerId:req.baselineRunnerId,meanMarginLengths:0,sampleCount:req.trials},{runnerId:research.variantRunnerId,meanMarginLengths:m.mean,sampleCount:req.trials,...(m.approx95?{marginInterval:{low:m.approx95[0],high:m.approx95[1]}}:{})}],replay:{requestHash:hashes.requestHash,configurationHash:hashes.configurationHash,rngVersion:research.result.rng}};
 }
 return {course,skill,runCandidate,contractResult};
}
export {createJ01};

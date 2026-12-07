function fail(msg){throw new Error("J01: "+msg)}

function finite(v,min,max,label){if(!Number.isFinite(v)||v<min||v>max)fail("invalid "+label);return v}

function id(v,label){if(typeof v!=="string"||!v.trim())fail("missing "+label);return v}

function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}

function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}

function checkSource(source){if(!source||typeof source.key!=="string"||!/^[a-f0-9]{64}$/.test(source.sha256??""))fail("source key/full sha256 required");return source}

function compileCourseRecord(record,review,engine){
 if(record?.kind!=="course"||record.payload?.distanceUnit!=="m"||record.payload?.issues?.length||!record.payload.geometry)fail("course candidate missing/flagged");
 const g=record.payload.geometry;if(record.id!=="course:"+String(g.id))fail("course identity mismatch");
 if(!review||review.recordId!==record.id||review.gradeDivisor!==10000||review.geometryVerified!==true||!equal(review.expectedSlopes,g.slopes))fail("course-specific slope review required");
 id(review.evidence,"course evidence");checkSource(review.source);
 const terrain=({1:"turf",2:"dirt"})[g.terrain];if(!terrain)fail("unsupported terrain");
 for(const field of ["corners","straights","slopes","phases","laps","noMansLand"]){if(!Array.isArray(g[field]))fail("missing geometry "+field);for(const seg of g[field]){if(!Number.isFinite(seg.start)||!Number.isFinite(seg.end)||seg.start<0||seg.start>=seg.end||seg.end>g.length)fail("invalid geometry "+field)}}
 if((g.terrainChanges??[]).length)fail("mixed terrain unsupported");
 const compiled=engine.compileCourse({...record,payload:{...record.payload,geometry:{...g,terrain}}},s=>finite(s.slope,-300000,300000,"raw slope")/10000);
 if(review.expectedDistanceType!==undefined){if(review.expectedDistanceType!==g.distance||![1,2,3,4].includes(g.distance))fail("distance type review mismatch");compiled.distanceType=g.distance;}
 return compiled;
}

function conditionAst(raw,course=null,review=null,options={}){
 if(typeof raw!=="string"||!raw.trim())fail("empty or unsupported condition");
 const style={1:"front",2:"pace",3:"late",4:"end"};
 const parts=raw.split("&").map(t=>t.trim()).map(t=>{
  const x=/^([a-z_]+)\s*(==|>=|<=|>|<)\s*(\d+)$/.exec(t);
  if(!x)fail("unsupported condition syntax: "+t);
  const [,field,op,n]=x,v=Number(n),cmp={"==":"eq",">=":"gte","<=":"lte",">":"gt","<":"lt"}[op];
  if(field==="running_style"&&op==="=="&&style[v])return {op:"eq",field:"strategy",value:style[v]};
  if(field==="slope"&&op==="=="&&[0,1,2].includes(v))return {op:v===0?"eq":v===1?"gt":"lt",field:"gradePercent",value:0};
  if(field==="phase"&&v<=3&&review?.conditionProfile?.phaseModel==="four-phase-reviewed")return {op:cmp,field:"racePhase",value:v};
  if(field==="phase"&&v<=2)return {op:cmp,field:"phase",value:v};
  if(field==="order_rate"&&options.scope==="multi"&&[9,12].includes(options.fieldSize)&&review?.conditionProfile?.orderRate==="round-half-up-reviewed"&&v<=100)return {op:cmp,field:"rank",value:Math.round(options.fieldSize*v/100)};
  if(field==="order"&&options.scope==="multi"&&[9,12].includes(options.fieldSize)&&review?.conditionProfile?.absoluteRank==="one-based-reviewed"&&v>=1&&v<=options.fieldSize)return {op:cmp,field:"rank",value:v};
  if(field==="distance_rate"&&v<=100&&review?.conditionProfile?.distanceRate==="percent-travelled-reviewed")return {op:cmp,field:"distanceRatio",value:v/100};
  if(field==="remain_distance"&&v<=course?.distanceM&&review?.conditionProfile?.remainingDistance==="meters-reviewed")return {op:cmp,field:"remainingM",value:v};
  if(field==="is_last_straight"&&op==="=="&&v===1&&review?.finalStraightReviewed===true)return {op:"eq",field:"finalStraight",value:true};
  if(field==="distance_type"&&op==="=="&&[1,2,3,4].includes(v)&&review?.expectedDistanceType===v&&course?.distanceType===v)return {op:"true"};
  if(field==="accumulatetime")return {op:cmp,field:"elapsedS",value:v};
  fail("unsupported condition: "+t);
 });
 return parts.length===1?parts[0]:{op:"all",args:parts};
}

function normalizeSkill(record,course,review,options={}){
 if(record?.kind!=="skill"||record.availability==="unreleased"||record.payload?.conditionConflict===true||(record.payload?.standaloneKrConditionGroups!=null&&!equal(record.payload.standaloneKrConditionGroups,record.payload?.candidate?.condition_groups)))fail("skill candidate missing/unreleased/conflicted");
 const raw=record.payload?.candidate;
 if(!raw||record.id!=="skill:"+String(raw.id)||raw.activation!==1||!Array.isArray(raw.condition_groups)||raw.condition_groups.length!==1)fail("unsupported skill form");
 if(!review||review.recordId!==record.id||review.sourceVerified!==true||review.target!=="self"||review.durationScale!=="distance/1000"||review.maxActivations!==1||review.activationModel!=="explicit-research-probability"||review.cooldownPolicy!=="single-activation-only")fail("explicit single/self effect review required");
 checkSource(review.source);id(review.evidence,"skill evidence");
 const group=raw.condition_groups[0];
 if(!equal(review.expectedGroup,group))fail("skill group differs from reviewed snapshot");
 if(Object.keys(group).some(k=>!["base_time","condition","effects"].includes(k)))fail("unsupported precondition/scaling/cooldown metadata");
 if(!Array.isArray(group.effects)||group.effects.length<1||group.effects.length>4||group.effects.length!==1&&review.effectProfile?.compoundSelf!=="same-trigger-same-duration-reviewed")fail("compound effects not reviewed");
 const duration=finite(group.base_time,0,3000000,"base duration")/10000;
 const effects=group.effects.map(eff=>{
  if(Object.keys(eff).some(k=>!["type","value"].includes(k)))fail("unsupported dynamic or target effect");
  const kind=({27:"targetSpeed",31:"acceleration",9:"recovery",...(review.effectProfile?.instantSpeed==="code21-reviewed"?{21:"instantSpeed"}:{}),...(review.effectProfile?.naturalSpeed==="code22-expiry-reviewed"?{22:"naturalSpeed"}:{})})[eff.type];
  if(!kind)fail("unsupported effect code "+eff.type);
  const amount=finite(eff.value,0,10000,"nonnegative effect")/10000;
  if(kind==="recovery"&&duration!==0&&review.effectProfile?.instantRecoveryInTimedGroup!=="reviewed"||kind!=="recovery"&&duration===0)fail("unsupported time/effect");
  return kind==="recovery"?{kind,amount}:{kind,amount,durationS:duration*course.distanceM/1000};
 });
 if(new Set(effects.map(e=>e.kind)).size!==effects.length)fail("duplicate effect kind stacking not reviewed");
 let condition,window;
 if(group.condition==="phase_random==1"){
  if(review.randomWindowPolicy!=="uniform-middle-phase-research")fail("random window review required");
  condition={op:"eq",field:"phase",value:1};window={startM:course.distanceM/6,endM:2*course.distanceM/3};
 }else condition=conditionAst(group.condition,course,review,options);
 const hasRank=n=>n.field==="rank"||(n.args??[]).some(hasRank);
 return {id:record.id,condition,...(window?{window}:{}),...(hasRank(condition)?{relativeResearch:true,evidence:review.evidence}:{}),effects,activationProbability:finite(review.activationProbability,0,1,"explicit activation probability"),maxActivations:1,cooldownS:0};
}

function runJ01({dataset,courseId,skillId,courseReview,skillReview,runner,rules,seed,trials,engineRevision,metersPerLength=null},engine){
 if(dataset?.server!=="KR"||dataset.patchId!==null||dataset.schemaVersion!=="0.1.0"||dataset.simulationReady===true)fail("KR unverified research snapshot only");
 id(dataset.datasetId,"datasetId");if(!Array.isArray(dataset.records))fail("records required");
 if(!/^[a-f0-9]{40}$/.test(engineRevision??""))fail("exact engine blob revision required");
 if(rules?.certified!==false||!rules.id||runner?.statsKind!=="adjusted-research"||runner.mode!=="benchmark"||!["front","pace","late","end"].includes(runner.strategy))fail("explicit research rules and adjusted stats required");
 if(runner.skills?.length)fail("J01 baseline skill list must be empty");
 if(!Number.isInteger(seed)||seed<0||seed>4294967295||!Number.isInteger(trials)||trials<1||trials>1000)fail("invalid seed/trials");
 if(metersPerLength!==null)finite(metersPerLength,.01,100,"illustrative length factor");
 const one=(rid)=>{const rs=dataset.records.filter(r=>r.id===rid);if(rs.length!==1)fail("missing/duplicate "+rid);return rs[0]};
 const cr=one(courseId),sr=one(skillId);
 const course=compileCourseRecord(cr,courseReview,engine),skill=normalizeSkill(sr,course,skillReview);
 const base={mode:"benchmark",course,rules,stats:runner.stats,strategy:runner.strategy,skills:[],dt:runner.dt??1/60};
 const options={seed,trials,...(metersPerLength===null?{}:{metersPerLength})};
 const results=engine.compareTrials(base,{...base,skills:[skill]},options);
 if(!Number.isFinite(results.gapMetersAtFirstFinish?.mean)||!Number.isFinite(results.timeGainS?.mean)||results.trials!==trials||results.simulationReady!==false)fail("unexpected research result");
 return {type:"j01ResearchResult",version:"0.1.0",purpose:"benchmark",server:"KR",patchId:null,datasetId:dataset.datasetId,engineRevision,ruleSetId:rules.id,courseId,skillId,seed,trials,normalizedSkill:skill,sourceRefs:[courseReview.source,skillReview.source],courseReview,skillReview,input:{base,metersPerLength},result:results,simulationReady:false,warnings:["Historical/candidate source, not KR live patch","Caller-supplied adjusted stats and research coefficient profile","Single-run paired comparison, not a multi-runner race","Explicit activation probability is a research assumption","Raw skill snapshot may differ from current skill balance","Not an approved v0.1 simulationResult; no patchId","Meters-per-length, if provided, is illustrative only"]};
}
export {conditionAst,compileCourseRecord,normalizeSkill,runJ01};

// T07-3: exploratory external comparison; canonical J02/P07 and source loader remain owners.
const need=(ok,msg)=>{if(!ok)throw Error("T07: "+msg)};
function stats(rows,key){
 const es=rows.map(r=>r[key]-r.sourceEffect);
 if(!es.length)return {n:0,mae:null,rmse:null,bias:null,within025:0,maxAbs:null};
 const n=es.length,sum=f=>es.reduce((s,x)=>s+f(x),0);
 return {n,mae:sum(Math.abs)/n,rmse:Math.sqrt(sum(x=>x*x)/n),bias:sum(x=>x)/n,within025:es.filter(x=>Math.abs(x)<=.25).length,maxAbs:Math.max(...es.map(Math.abs))};
}
// Caller must use the source owner's pinned-reference loader. No raw decoder or fitting.
function probeReport(reference,report,{activationLabel,sourceVerification}={}){
 need(reference?.comparisonEligible===false&&reference?.patchId===null&&typeof reference.revision==="string"&&Array.isArray(reference.rows),"validated unverified reference required");
 need(report?.type==="umakingResearchReport"&&report.patchId===null&&report.simulationReady===false&&report.purpose==="benchmark"&&report.externalComparison?.compared===0,"canonical J02 research report required");
 need(report.courseId===reference.courseId&&report.context?.strategy===reference.strategy,"course/style mismatch");
 need(report.context.marginMetric==="gap_m_at_first_finish"&&report.context.metersPerLength===2.5,"explicit illustrative 2.5m basis");
 need(["modeled","forced"].includes(activationLabel)&&typeof sourceVerification==="string"&&sourceVerification.trim(),"activation label and provenance required");
 need(Array.isArray(report.rows)&&new Set(report.rows.map(r=>r.skillId)).size===report.rows.length&&new Set(reference.rows.map(r=>r.skillId)).size===reference.rows.length,"unique rows");
 const index=new Map(report.rows.map(r=>[r.skillId,r])),rows=[],excluded={notSelected:0,blocked:0};
 for(const ext of reference.rows){
  need(typeof ext.skillId==="string"&&Number.isFinite(ext.sourceEffect),"invalid external row");
  const own=index.get(ext.skillId);
  if(!own){excluded.notSelected++;continue;}
  if(own.status!=="research_calculated"){excluded.blocked++;continue;}
  need(Number.isFinite(own.expectedLengths)&&Number.isFinite(own.meanTimeGainS)&&Number.isFinite(own.meanGapM)&&Math.abs(own.expectedLengths-own.meanGapM/2.5)<1e-8,"own metric mismatch");
  rows.push({skillId:ext.skillId,sourceEffect:ext.sourceEffect,ownGapLengths:own.expectedLengths,ownTime10:own.meanTimeGainS*10,activationRate:own.activationRate,confidenceInterval:own.confidenceInterval??null});
 }
 return {type:"t07-exploratory-external-probe",courseId:reference.courseId,strategy:reference.strategy,sourceRevision:reference.revision,sourceVerification,sourceMetric:reference.metric??"unverified expectedEffect",sourceFetchedAt:reference.fetchedAt??null,engineRevision:report.engineRevision,datasetId:report.datasetId,ruleSetId:report.ruleSetId,context:report.context,activationLabel,seed:report.seed,trials:report.trials,referenceRows:reference.rows.length,excluded,rows,exploratory:{gap:stats(rows,"ownGapLengths"),time10:stats(rows,"ownTime10")},comparisonEligible:false,accuracyValidated:false,officialCompared:0,officialMAE:null,simulationReady:false};
}
function aggregateProbes(probes){
 need(Array.isArray(probes)&&probes.length>0,"probes required");
 const seen=new Set(),rows=[];
 for(const p of probes){need(p.type==="t07-exploratory-external-probe"&&p.comparisonEligible===false&&p.officialCompared===0&&p.simulationReady===false,"unverified probe only");
  need(p.engineRevision===probes[0].engineRevision&&p.datasetId===probes[0].datasetId&&p.sourceRevision===probes[0].sourceRevision&&p.trials===probes[0].trials&&p.seed===probes[0].seed,"mixed provenance");
  const key=[p.courseId,p.strategy,p.activationLabel].join("|");need(!seen.has(key),"duplicate probe");seen.add(key);
  for(const r of p.rows)rows.push({...r,courseId:p.courseId,strategy:p.strategy,activationLabel:p.activationLabel});
 }
 const groups=[...new Set(rows.map(r=>r.activationLabel))].map(label=>{const a=rows.filter(r=>r.activationLabel===label);return {activationLabel:label,gap:stats(a,"ownGapLengths"),time10:stats(a,"ownTime10"),bySkill:[...new Set(a.map(r=>r.skillId))].map(id=>({skillId:id,gap:stats(a.filter(r=>r.skillId===id),"ownGapLengths"),time10:stats(a.filter(r=>r.skillId===id),"ownTime10")})),byCourse:[...new Set(a.map(r=>r.courseId))].map(id=>({courseId:id,gap:stats(a.filter(r=>r.courseId===id),"ownGapLengths")})),largestDifferences:a.map(r=>({...r,difference:r.ownGapLengths-r.sourceEffect})).sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference)).slice(0,5)};});
 return {type:"t07-exploratory-aggregate",groups,comparisonEligible:false,accuracyValidated:false,officialCompared:0,officialMAE:null,simulationReady:false,warnings:["External expectedEffect unit/context/patch not established. Absolute differences are exploratory only.","Own time*10 and gap/2.5 are separate candidate metrics; neither is claimed equivalent to the external metric.","Selected easy-to-normalize subset, repeated skills across course/style, not an unbiased full-skill sample.","No parameter calibration from this sample."]};
}
function runProbe({dataset,config,reference,engine,engineRevision,research,table,activationLabel,sourceVerification}){
 need(typeof research?.runResearch==="function"&&typeof table?.generateTable==="function","canonical J02/P07 required");
 const report=research.runResearch(dataset,config,engine,engineRevision,table);
 return probeReport(reference,report,{activationLabel,sourceVerification});
}
function tests(){
 const ref={comparisonEligible:false,patchId:null,revision:"fixture",courseId:"course:1",strategy:"late",rows:[{skillId:"a",sourceEffect:.5},{skillId:"b",sourceEffect:.1},{skillId:"c",sourceEffect:0}]};
 const report={type:"umakingResearchReport",purpose:"benchmark",patchId:null,simulationReady:false,externalComparison:{compared:0,mae:null},courseId:ref.courseId,context:{strategy:"late",marginMetric:"gap_m_at_first_finish",metersPerLength:2.5},engineRevision:"fixture",datasetId:"fixture",trials:32,seed:42,rows:[{skillId:"a",status:"research_calculated",expectedLengths:.7,meanGapM:1.75,meanTimeGainS:.06},{skillId:"b",status:"blocked"}]};
 let n=0;const check=(x,m)=>{need(x,m);n++},reject=(fn,m)=>{let ok=false;try{fn()}catch{ok=true}check(ok,m)};
 const opt={activationLabel:"modeled",sourceVerification:"synthetic"};
 const a=probeReport(ref,report,opt);check(a.rows.length===1&&a.excluded.blocked===1&&a.excluded.notSelected===1,"counts");check(Math.abs(a.exploratory.gap.mae-.2)<1e-9&&Math.abs(a.exploratory.time10.mae-.1)<1e-9,"separate metric");check(a.officialCompared===0&&a.officialMAE===null&&!a.accuracyValidated,"official guard");
 reject(()=>probeReport({...ref,strategy:"front"},report,opt),"style guard");reject(()=>probeReport(ref,{...report,patchId:"known"},opt),"product guard");reject(()=>probeReport(ref,{...report,rows:[{...report.rows[0],meanGapM:20}]},opt),"own metric guard");
 const agg=aggregateProbes([a,probeReport(ref,report,{...opt,activationLabel:"forced"})]);check(agg.groups.length===2&&agg.officialMAE===null,"separate aggregate");reject(()=>aggregateProbes([a,a]),"duplicate probe guard");
 return {checks:n};
}
export {probeReport,aggregateProbes,runProbe,tests};

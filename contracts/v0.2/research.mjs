import {compileCourseRecord,normalizeSkill} from '../j01/bridge.mjs';

const fail = msg=>{throw Error('J02: '+msg)};
const same = (a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
function requireSource(ds,record,review){
 const s=review?.source;
 if(!s||typeof s.key!=='string'||!(/^[a-f0-9]{64}$/).test(s.sha256??''))fail('full source SHA256 required');
 const upstream='gametora:'+s.key;
 const source=ds.sources?.find(x=>x.id===upstream);
 if(!source||!record.sourceIds?.includes(upstream)||!String(source.notes??'').includes(s.sha256))fail('source provenance mismatch '+record.id);
}
function prepareResearchPlan(ds,config,engine,engineRevision,options={}){
 if(options.scope!==undefined&&options.scope!=='solo'&&options.scope!=='multi')fail('invalid research scope');
 if(options.scope==='multi'&&![9,12].includes(options.fieldSize))fail('invalid research field size');
 if(ds?.type!=='dataset'||ds.schemaVersion!=='0.1.0'||ds.server!=='KR'||ds.patchId!==null||ds.simulationReady===true)fail('unverified KR P03 research dataset required');
 if(typeof ds.datasetId!=='string'||!ds.datasetId||!Array.isArray(ds.records))fail('dataset identity required');
 if(config?.purpose!=='benchmark'||config?.mode!=='comparison'||config?.datasetId!==ds.datasetId||config?.server!=='KR'||config?.patchId!==null)fail('research request/version mismatch');
 if(!/^[a-f0-9]{40}$/.test(engineRevision??''))fail('engine blob SHA required');
 if(!config.rules||config.rules.certified!==false||!config.rules.id||config.runner?.statsKind!=='adjusted-research'||!['front','pace','late','end'].includes(config.runner.strategy))fail('explicit research profile required');
 if(!config.runner.stats||!['speed','stamina','power','guts','wisdom'].every(k=>Number.isFinite(config.runner.stats[k])&&config.runner.stats[k]>0))fail('invalid adjusted stats');
 if(!Number.isInteger(config.seed)||config.seed<0||config.seed>4294967295||!Number.isInteger(config.trials)||config.trials<1||config.trials>1000)fail('invalid seed/trials');
 if(!Number.isFinite(config.metersPerLength)||config.metersPerLength<=0||config.metersPerLength>100||!config.marginEvidence)fail('explicit illustrative margin basis required');
 const records=new Map();for(const r of ds.records){if(records.has(r.id))fail('duplicate record '+r.id);records.set(r.id,r)}
 const cr=records.get(config.courseId);
 if(!cr||cr.kind!=='course')fail('course missing');
 requireSource(ds,cr,config.courseReview);
 if(!config.courseReview.expectedGeometry||!same(cr.payload.geometry,config.courseReview.expectedGeometry))fail('full reviewed geometry mismatch');
 const course=compileCourseRecord(cr,config.courseReview,engine);
 if(!Array.isArray(config.cases)||!config.cases.length||new Set(config.cases.map(c=>c.skillId)).size!==config.cases.length)fail('cases missing/duplicated');
 const cases=config.cases.map(c=>{try{
  const rec=records.get(c.skillId);if(!rec||rec.kind!=='skill')fail('skill missing');
  requireSource(ds,rec,c.review);
  const skill=normalizeSkill(rec,course,c.review,options);
  return {skillId:c.skillId,skill,normalizationEvidence:{source:c.review.source,evidence:c.review.evidence,activationProbability:c.review.activationProbability,reviewedGroup:true,researchOnly:true}};
 }catch(e){return {skillId:c.skillId,reason:String(e.message??e)}}});
 const base={mode:'benchmark',course,rules:config.rules,stats:config.runner.stats,strategy:config.runner.strategy,skills:[],dt:config.runner.dt??1/60};
 return {engineRevision,datasetId:ds.datasetId,base,cases,seed:config.seed,trials:config.trials,context:{server:'KR',patchId:null,courseId:course.id,strategy:base.strategy,stats:base.stats,groundCondition:config.conditions?.groundCondition??null,weather:config.conditions?.weather??null,season:config.conditions?.season??null,aptitudes:config.conditions?.aptitudes??null,mood:config.conditions?.mood??null,baselineSkillIds:[],opponentModel:options.scope==='multi'?'explicit-multi-field':'none',activationModel:'explicit-per-skill-research',marginMetric:'gap_m_at_first_finish',metersPerLength:config.metersPerLength},limitations:['Unknown KR patch; source provenance checks are not official patch certification.','Stats and coefficient profile are caller-supplied adjusted research assumptions.',options.scope==='multi'?'Relative rank candidates only; raw opponent effects blocked.':'No opponent model; unsupported skills blocked.','Length conversion illustrative; not an external table equivalence claim.']};
}
function runResearch(ds,config,engine,engineRevision,table){
 const plan=prepareResearchPlan(ds,config,engine,engineRevision);
 const generated=table.generateTable(engine,plan);
 const rows=generated.rows.map(r=>r.status==='research_calculated'?{skillId:r.skillId,status:r.status,expectedLengths:r.expectedLengths,confidenceInterval:r.confidenceInterval??null,activationRate:r.activationRate,meanGapM:r.result.gapMetersAtFirstFinish.mean,meanTimeGainS:r.result.timeGainS.mean}:{skillId:r.skillId,status:'blocked',reason:r.reason});
 return {type:'umakingResearchReport',schemaVersion:'0.2.0',purpose:'benchmark',server:'KR',patchId:null,datasetId:ds.datasetId,engineRevision,ruleSetId:config.rules.id,courseId:config.courseId,seed:config.seed,trials:config.trials,simulationReady:false,rows,externalComparison:{status:'not-comparable',compared:0,mae:null,reason:'Unknown KR patch and unverified external context'},limitations:plan.limitations,provenance:{courseSource:config.courseReview.source,skillSources:config.cases.map(c=>({skillId:c.skillId,source:c.review?.source??null})),sourceVerification:'metadata only; local raw-byte verification separate'},context:plan.context};
}
export {prepareResearchPlan,runResearch};

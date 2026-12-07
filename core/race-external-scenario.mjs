// T07-3 reproducible 300-trial research scenario; no raw conversion, no source-unit certification.
// Inputs: P03 normalized local dataset and validated pinned references from apps/utools-public-reference.
const skills=new Map([
 ["skill:202692",{base_time:15000,condition:"distance_type==3&phase==0",effects:[{type:31,value:2000}]}],
 ["skill:202792",{base_time:18000,condition:"phase_random==1",effects:[{type:27,value:1500}]}],
 ["skill:203502",{base_time:30000,condition:"phase_random==1",effects:[{type:22,value:1500}]}],
 ["skill:203852",{base_time:24000,condition:"phase_random==1",effects:[{type:27,value:1500}]}]
]);
const courseSource={key:"racetracks",sha256:"c056cc80d9c1fcbbe863464e8a0c130abd80f788bb9438bef757e522f9131bea"};
const skillSource={key:"skills",sha256:"f2ab2c3918773f64cc943e5a62328560b38f6102947195f490a28314f5b54b9b"};
function runScenario({dataset,reference,engine,engineRevision,profile,mechanics,research,table,probe,activationLabel="modeled",trials=300,dt=1/30,sourceVerification}){
 const course=dataset.records.find(r=>r.id===reference.courseId),g=course?.payload?.geometry;
 if(!g||![10105,10807].includes(g.id)||!["modeled","forced"].includes(activationLabel))throw Error("T07 selected course/model");
 const displayed={speed:1800,stamina:1200,power:1500,guts:1200,wisdom:1200},aptitudes={distance:"S",surface:"A",strategy:"A"};
 const adj=profile.adjustResearchStats({displayed,mood:"great",aptitudes,surface:"turf",ground:"firm",thresholdStats:[]},{id:"p06-stats-candidate-v1",certified:false,evidence:"T07 #17 scenario; source context unknown; course stat threshold omitted"});
 const rules=profile.makeResearchRules(engine.fixture().rules,{strategy:reference.strategy,courseDistanceM:g.length,adjustment:adj});
 rules.mechanics=mechanics.candidateMechanics({powerForCharge:1560,staminaForContest:1248,evidence:"T07 hypothetical settings, not source context"});
 const config={purpose:"benchmark",mode:"comparison",datasetId:dataset.datasetId,server:"KR",patchId:null,courseId:course.id,courseReview:{recordId:course.id,gradeDivisor:10000,geometryVerified:true,expectedSlopes:g.slopes,expectedGeometry:g,expectedDistanceType:g.distance,source:courseSource,evidence:"Caller verifies complete local raw geometry against pinned source before execution"},runner:{statsKind:"adjusted-research",stats:adj.stats,strategy:reference.strategy,dt},rules,seed:20261207,trials,metersPerLength:2.5,marginEvidence:"Illustrative 2.5m only; external unit unverified",conditions:{groundCondition:"firm",weather:"clear",season:"winter",aptitudes,mood:"great"},cases:reference.rows.filter(r=>skills.has(r.skillId)).map(r=>({skillId:r.skillId,review:{recordId:r.skillId,source:skillSource,sourceVerified:true,target:"self",durationScale:"distance/1000",maxActivations:1,activationModel:"explicit-research-probability",cooldownPolicy:"single-activation-only",activationProbability:activationLabel==="forced"?1:Math.max(.2,Math.min(1,1-90/adj.stats.baseWisdom)),expectedGroup:skills.get(r.skillId),evidence:"Explicit four reviewed raw groups; KR candidate, no patch certification",randomWindowPolicy:"uniform-middle-phase-research",expectedDistanceType:g.distance,conditionProfile:{phaseModel:"four-phase-reviewed"},effectProfile:{naturalSpeed:"code22-expiry-reviewed"}}}))};
 return probe.runProbe({dataset,config,reference,engine,engineRevision,research,table,activationLabel,sourceVerification});
}
export {runScenario};

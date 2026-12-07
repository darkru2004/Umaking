// J01 narrow evidence-reviewed adapter; all other raw patterns fail closed.
const specs={
 "210292":{condition:"is_last_straight==1",base:24000,type:27,value:1500,kind:"targetSpeed",ast:{op:"eq",field:"finalStraight",value:true},source:"https://uma.inven.co.kr/db/skill/210292"},
 "202692":{condition:"distance_type==3&phase==0",base:15000,type:31,value:2000,kind:"acceleration",ast:{op:"eq",field:"phase",value:0},source:"https://uma.inven.co.kr/db/skill/202692"}
};
function gradePercent(segment){
 if(!Number.isInteger(segment.slope)||Math.abs(segment.slope)>300000)throw Error("unverified slope");
 return segment.slope/10000;
}
function compileSkill(record,courseRecord,probability){
 const p=record?.payload?.candidate,s=specs[String(p?.id)],g=p?.condition_groups?.[0],e=g?.effects?.[0],c=courseRecord?.payload?.geometry;
 if(record?.kind!=="skill"||!s||record.id!=="skill:"+p.id||record.availability==="unreleased")throw Error("unsupported or unavailable skill");
 if(courseRecord?.id!=="course:10807"||c?.length!==2000||c?.distance!==3||courseRecord.payload.issues?.length)throw Error("unreviewed course");
 if(p.activation!==1||p.condition_groups.length!==1||g.condition!==s.condition||g.base_time!==s.base||g.effects.length!==1||e.type!==s.type||e.value!==s.value||Object.keys(e).some(k=>!["type","value"].includes(k))||Object.keys(g).some(k=>!["base_time","condition","effects"].includes(k)))throw Error("raw skill differs from reviewed snapshot");
 if(!Number.isFinite(probability)||probability<0||probability>1)throw Error("explicit research activation assumption required");
 return {skill:{id:record.id,condition:s.ast,effects:[{kind:s.kind,amount:e.value/10000,durationS:g.base_time/10000*c.length/1000}],activationProbability:probability,maxActivations:1},evidence:{source:s.source,rawCondition:g.condition,baseDurationS:g.base_time/10000,reviewedPattern:true,cooldownSourceBaseS:500,cooldownRaw:null,scope:"one activation only; no certified scaling/target/roll metadata",patchId:null}};
}
function makePlan(ds,engine,engineRevision,{seed=42,trials=32,activation="modeled"}={}){
 if(ds?.server!=="KR"||!ds.datasetId||!Array.isArray(ds.records))throw Error("KR candidate dataset required");
 if(!["modeled","forced"].includes(activation))throw Error("invalid activation profile");
 const index=new Map(ds.records.map(r=>[r.id,r]));
 if(index.size!==ds.records.length)throw Error("duplicate records");
 const cr=index.get("course:10807");
 if(cr?.payload?.geometry?.length!==2000||cr.payload.geometry.terrain!==1||cr.payload.geometry.distance!==3||cr.payload.geometry.inout!==2)throw Error("unexpected Kyoto course");
 const course=engine.compileCourse(cr,gradePercent),fixture=engine.fixture();
 const stats={speed:1200,stamina:2200,power:1100,guts:600,wisdom:800,baseWisdom:800};
 const rules={...fixture.rules,id:"j01:late-candidate-v1",target:[.93,.998,.994],accel:[.975,1,1],hp:1,certified:false};
 const probability=activation==="forced"?1:Math.max(.2,Math.min(1,1-90/stats.baseWisdom));
 const cases=Object.keys(specs).map(id=>{const skillId="skill:"+id;try{const s=compileSkill(index.get(skillId),cr,probability);return {skillId,skill:s.skill,normalizationEvidence:s.evidence}}catch(e){return {skillId,reason:String(e.message??e)}}});
 const base={mode:"benchmark",course,rules,stats,strategy:"late",skills:[],seed,dt:1/60};
 return {engineRevision,datasetId:ds.datasetId,base,seed,trials,cases,context:{server:"KR",patchId:null,courseId:course.id,strategy:"late",stats,groundCondition:"firm",weather:"sunny",season:"autumn",aptitudes:{distance:"A",surface:"A",strategy:"A"},mood:"normal",baselineSkillIds:[],opponentModel:"none",activationModel:activation,marginMetric:"gap_m_at_first_finish",metersPerLength:2.5},limitations:["Adjusted input stats and late coefficients are chosen research assumptions, not external sheet settings.","Course stat threshold, exact phase 3/spurt, pace keep, raw stats adjustments, skill targets/scaling and KR patch not certified.","No raw cooldown value; one activation for these two skills only.","No claim of source-table numeric equivalence."]};
}
export {gradePercent,compileSkill,makePlan};

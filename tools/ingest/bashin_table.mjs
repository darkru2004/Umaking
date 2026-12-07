// D / data-side benchmark orchestration; engine and contracts remain untouched.
const clone=x=>JSON.parse(JSON.stringify(x));
function requireText(v,label){if(typeof v!=='string'||!v.trim())throw Error('missing '+label);return v}
function finite(v,label){if(typeof v!=='number'||!Number.isFinite(v))throw Error('invalid '+label);return v}
function nameKey(v){return String(v).normalize('NFKC').replace(/\s+/gu,'').toLowerCase()}
function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}
function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}
const contextFields=['server','patchId','courseId','strategy','groundCondition','weather','season','stats','aptitudes','mood','baselineSkillIds','opponentModel','activationModel','marginMetric','metersPerLength'];
function missingContext(c){return contextFields.filter(k=>c?.[k]===undefined||c[k]===null||c[k]==='')}
function ingestReference(rows,meta){
 const id=requireText(meta.sourceId,'sourceId');requireText(meta.sourceUrl,'sourceUrl');requireText(meta.retrievedAt,'retrievedAt');
 const header=['이름','기대치(마신)','가성비(마신/pt)','비고'];
 if(!equal(rows[0],header))throw Error('unexpected reference header');
 const out=[];const rejected=[];
 for(let i=1;i<rows.length;i++){
   const r=rows[i];if(r.every(v=>v===''||v==null))continue;
   if(typeof r[0]!=='string'||!r[0].trim()||typeof r[1]!=='number'||!Number.isFinite(r[1])){rejected.push(i+1);continue}
   out.push({rowId:id+':row:'+String(i+1),sourceRow:i+1,name:r[0],expectedLengths:r[1],efficiencyRaw:r[2]??null,note:r[3]??null,candidateIds:[],resolvedSkillId:null,resolutionEvidence:null});
 }
 return {kind:'external-bashin-reference',meta:clone(meta),rows:out,rejectedRows:rejected,missingContext:missingContext(meta.context),officialVerified:false};
}
function linkReference(ref,ds){
 if(ds?.server!=='KR'||!Array.isArray(ds.records))throw Error('KR dataset required');
 const byName=new Map();
 for(const r of ds.records){
   if(r.kind!=='skill')continue;
   const p=r.payload?.candidate;
   for(const s of [p,p?.gene_version]){
     if(!s||s.id==null||!s.name_ko)continue;
     const k=nameKey(s.name_ko),id='skill:'+String(s.id);
     if(!byName.has(k))byName.set(k,new Set());
     byName.get(k).add(id);
   }
 }
 const out=clone(ref);
 for(const row of out.rows){row.candidateIds=[...(byName.get(nameKey(row.name))??[])].sort();row.matchStatus=row.candidateIds.length===1?'unique_candidate':row.candidateIds.length?'ambiguous':'unmatched';row.resolvedSkillId=null;row.resolutionEvidence=null}
 out.datasetId=ds.datasetId??null;out.datasetPatchId=ds.patchId??null;
 return out;
}
function generateTable(engine,plan){
 requireText(plan.engineRevision,'engineRevision');requireText(plan.datasetId,'datasetId');
 if(plan.base?.mode!=='benchmark')throw Error('benchmark only');
 if(!Array.isArray(plan.cases)||!plan.cases.length)throw Error('missing cases');
 const mpl=finite(plan.context?.metersPerLength,'metersPerLength');if(mpl<=0)throw Error('invalid metersPerLength');
 requireText(plan.context?.marginMetric,'marginMetric');
 if(plan.context.marginMetric!=='gap_m_at_first_finish')throw Error('unsupported margin metric');
 const opts={seed:plan.seed,trials:plan.trials,metersPerLength:mpl};
 if(!Number.isInteger(opts.seed)||opts.seed<0||opts.seed>4294967295||!Number.isInteger(opts.trials)||opts.trials<1||opts.trials>1000)throw Error('invalid seed/trials');
 const ids=new Set(),out=[];
 for(const c of plan.cases){
   const skillId=requireText(c.skillId,'skillId');if(ids.has(skillId))throw Error('duplicate case '+skillId);ids.add(skillId);
   if(!c.skill||!c.normalizationEvidence){out.push({skillId,status:'blocked',reason:c.reason??'missing normalized skill or evidence'});continue}
   if(c.skill.id!==skillId||(plan.base.skills??[]).some(s=>s.id===skillId)){out.push({skillId,status:'blocked',reason:'skill identity mismatch or present in baseline'});continue}
   try{
     const result=engine.compareTrials(plan.base,{...plan.base,skills:[...(plan.base.skills??[]),c.skill]},opts);
     out.push({skillId,status:'research_calculated',normalizationEvidence:c.normalizationEvidence,expectedLengths:result.marginLengths.mean,confidenceInterval:result.marginLengths.approx95,activationRate:result.variantActivationRate[skillId],result});
   }catch(e){out.push({skillId,status:'blocked',reason:String(e.message??e)})}
 }
 return {kind:'generated-bashin',engineRevision:plan.engineRevision,datasetId:plan.datasetId,context:clone(plan.context),base:clone(plan.base),cases:clone(plan.cases),seed:plan.seed,trials:plan.trials,rows:out,researchOnly:true,simulationReady:false};
}
function compareTables(ref,generated,review={}){
 const blockers=[...missingContext(ref.meta.context).map(k=>'reference missing '+k),...missingContext(generated.context).map(k=>'generated missing '+k)];
 if(!equal(ref.meta.context,generated.context))blockers.push('contexts differ');
 if(ref.meta.context?.server!=='KR')blockers.push('KR reference not established');
 if(ref.datasetId!==generated.datasetId||!ref.datasetPatchId||ref.datasetPatchId!==ref.meta.context?.patchId)blockers.push('dataset identity/patch mismatch or unknown');
 if(review.contextVerified!==true||typeof review.evidence!=='string'||!review.evidence.trim())blockers.push('independent context review missing');
 const ctx=generated.context??{},b=generated.base??{};
 if(ctx.courseId!==b.course?.id||ctx.strategy!==b.strategy||!equal(ctx.stats,b.stats)||!equal(ctx.baselineSkillIds,[...(b.skills??[])].map(s=>s.id).sort()))blockers.push('generated context does not match actual run input');
 const index=new Map(generated.rows.map(r=>[r.skillId,r]));
 const rows=ref.rows.map(r=>{
   const id=r.resolvedSkillId;
   if(blockers.length)return {rowId:r.rowId,skillId:id,status:'context_blocked'};
   if(!id||!r.candidateIds.includes(id)||!r.resolutionEvidence)return {rowId:r.rowId,skillId:id,status:'identity_unverified'};
   const g=index.get(id);
   if(g?.status!=='research_calculated')return {rowId:r.rowId,skillId:id,status:'not_calculated'};
   return {rowId:r.rowId,skillId:id,status:'research_compared',referenceLengths:r.expectedLengths,generatedLengths:g.expectedLengths,errorLengths:g.expectedLengths-r.expectedLengths};
 });
 const es=rows.filter(r=>r.status==='research_compared').map(r=>r.errorLengths);
 return {kind:'bashin-comparison',sourceId:ref.meta.sourceId,engineRevision:generated.engineRevision,blockers,rows,compared:es.length,metrics:es.length?{mae:es.reduce((s,x)=>s+Math.abs(x),0)/es.length,rmse:Math.sqrt(es.reduce((s,x)=>s+x*x,0)/es.length),bias:es.reduce((s,x)=>s+x,0)/es.length}:null,researchOnly:true};
}
export {ingestReference,linkReference,generateTable,compareTables};

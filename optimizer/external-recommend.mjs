// T07-4: external reference recommendation only, no race formulas or source fetching here.
function check(v,m){if(!v)throw Error("T07-4: "+m)}

function num(v){return typeof v==="number"&&Number.isFinite(v)}

function textOk(v){return typeof v==="string"&&v.trim().length>0}

function unique(a){return new Set(a).size===a.length}

function skillId(v){return typeof v==="string"&&/^skill:[1-9]\d*$/.test(v)}

function rawId(v){return String(v).replace(/^(character|support|skill):/,"")}

function has(o,k){return Object.prototype.hasOwnProperty.call(o??{},k)}

function reviewedCost(v){return v&&Number.isSafeInteger(v.cost)&&v.cost>0&&textOk(v.evidence)}

function canonical(v){return Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v}

function equal(a,b){return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}

function referenceView(ref,context){
 check(ref&&context&&/^course:[1-9]\d*$/.test(context.courseId)&&["front","pace","late","end"].includes(context.strategy),"explicit course and strategy");
 if(ref.schema==="utools-public-flight/1"){
  const styles={runner:"front",leader:"pace",betweener:"late",chaser:"end"},course="course:"+ref.course?.id;
  check(course===context.courseId&&styles[ref.typeId]===context.strategy&&ref.sourceUrl==="https://xn--gck1f423k.xn--1bvt37a.tools/race/courses/"+ref.course.id+"/effects/"+ref.typeId,"original Flight identity mismatch");
  check(Number.isFinite(Date.parse(ref.sourceDateModified))&&/^[a-f0-9]{64}$/.test(ref.htmlSHA256??"")&&ref.comparisonEligible===false&&ref.simulationReady===false&&ref.patchId===null,"original Flight provenance");
  check(Array.isArray(ref.rankedSkills)&&ref.rankedSkills.length>0&&ref.rankedSkills.length<=20000,"original Flight ranked rows");
  const rows=ref.rankedSkills.map((r,i)=>{
   check(Number.isSafeInteger(r.id)&&r.id>0&&textOk(r.skillName)&&num(r.expectedEffect)&&num(r.needSkillPoint)&&r.needSkillPoint>=0,"malformed original Flight row");
   return {rowId:"flight:"+i,skillId:"skill:"+r.id,name:r.skillName,sourceEffect:r.expectedEffect,sourceSP:r.needSkillPoint,sourceGroupId:r.groupId??null,sourceGroupRate:r.groupRate??null,identityEvidence:"external numeric ID; exact local skill or unique nested inherited ID required",identityReason:null};
  });
  return {kind:"U-tools-original-flight",courseId:course,strategy:context.strategy,source:ref.sourceUrl,fetchedAt:null,sourceDateModified:ref.sourceDateModified,sourceHTMLSHA256:ref.htmlSHA256,revision:null,server:"JP",patchId:null,metric:"unverified source expectedEffect (not calibrated lengths)",subset:"captured ranked rows, completeness unverified",rankedCount:rows.length,missingContext:["source patch","baseline stats","activation/opponent model","metric equivalence","capture completeness"],rows};
 }
 if(ref.kind==="external-bashin-reference"){
  const m=ref.meta,c=m?.context;
  check(textOk(m?.sourceId)&&textOk(m.sourceUrl)&&Number.isFinite(Date.parse(m.retrievedAt))&&c?.courseId===context.courseId&&c.strategy===context.strategy,"P07 reference context mismatch");
  check(Array.isArray(ref.rows)&&ref.rows.length>0&&ref.rows.length<=20000,"reference rows missing");
  const rows=ref.rows.map(r=>{
   check(textOk(r.rowId)&&textOk(r.name)&&num(r.expectedLengths),"malformed P07 row");
   const resolved=skillId(r.resolvedSkillId)&&Array.isArray(r.candidateIds)&&r.candidateIds.includes(r.resolvedSkillId)&&textOk(r.resolutionEvidence);
   return {rowId:r.rowId,skillId:resolved?r.resolvedSkillId:null,name:r.name,sourceEffect:r.expectedLengths,sourceSP:null,sourceEfficiencyRaw:r.efficiencyRaw??null,identityEvidence:resolved?r.resolutionEvidence:null,identityReason:resolved?null:"unresolved or unreviewed P07 skill ID"};
  });
  check(unique(rows.map(r=>r.rowId)),"duplicate reference row IDs");
  return {kind:"P07",courseId:c.courseId,strategy:c.strategy,source:m.sourceUrl,sourceId:m.sourceId,fetchedAt:m.retrievedAt,revision:null,server:["KR","JP"].includes(c.server)?c.server:null,patchId:c.patchId??null,metric:"source-declared expectedLengths; not verified against engine",subset:"imported reference; coverage unknown",rankedCount:null,missingContext:ref.missingContext??[],rows};
 }
 check(ref.courseId===context.courseId&&ref.strategy===context.strategy&&ref.server==="JP"&&ref.patchId===null&&ref.comparisonEligible===false&&ref.subset==="white-common"&&textOk(ref.source)&&Number.isFinite(Date.parse(ref.fetchedAt))&&/^[0-9a-f]{40}$/.test(ref.revision??""),"U-tools normalized reference context/provenance mismatch");
 check(Array.isArray(ref.rows)&&ref.rows.length>0&&ref.rows.length<=20000&&Number.isInteger(ref.rankedCount)&&ref.rankedCount>=ref.rows.length,"mirror coverage");
 const rows=ref.rows.map(r=>{check(skillId(r.skillId)&&textOk(r.name)&&num(r.sourceEffect)&&num(r.sp)&&r.sp>=0,"malformed mirror row");return {rowId:r.skillId,skillId:r.skillId,name:r.name,sourceEffect:r.sourceEffect,sourceSP:r.sp,identityEvidence:"external numeric ID; exact local ID match still required",identityReason:null}});
 check(unique(rows.map(r=>r.skillId)),"duplicate mirror skill IDs");
 return {kind:"U-tools",courseId:ref.courseId,strategy:ref.strategy,source:ref.source,fetchedAt:ref.fetchedAt,revision:ref.revision,server:ref.server,patchId:null,metric:"unverified source expectedEffect (do not label as calibrated lengths)",subset:ref.subset,rankedCount:ref.rankedCount,missingContext:["source patch","baseline stats","activation/opponent model","metric equivalence"],rows};
}

function skillIndex(dataset){
 check(dataset?.server==="KR"&&dataset.type==="dataset"&&dataset.schemaVersion==="0.1.0"&&textOk(dataset.datasetId)&&Number.isFinite(Date.parse(dataset.asOf))&&Array.isArray(dataset.records),"KR v0.1 dataset required");
 const index=new Map();
 for(const r of dataset.records){check(textOk(r.id)&&!index.has(r.id),"duplicate dataset ID");index.set(r.id,r)}
 // Nested inherited IDs represent the inherited skill itself, never its parent effect or cost.
 const genes=new Map();
 for(const r of dataset.records){const g=r.kind==="skill"?r.payload?.candidate?.gene_version:null;if(!g||!Number.isSafeInteger(g.id)||g.id<1)continue;const key="skill:"+g.id;(genes.get(key)??(genes.set(key,[]),genes.get(key))).push({parent:r,gene:g});}
 for(const [key,entries] of genes){
  if(index.has(key))continue;
  if(entries.length!==1){index.set(key,{id:key,kind:"ambiguous-inherited",identityKind:"ambiguous-inherited",parentSkillIds:entries.map(x=>x.parent.id)});continue;}
  const {parent,gene}=entries[0];
  index.set(key,{id:key,kind:"skill",name:gene.name_ko??gene.name_en??key,availability:parent.availability==="unreleased"?"unreleased":"unknown",identityKind:"unique-nested-inherited",parentSkillIds:[parent.id],payload:{candidate:gene,conditionConflict:parent.payload?.conditionConflict===true}});
 }
 return index;
}

function isReleasedCard(c,asOf){return c?.availability==="source_released"&&typeof c.releaseDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(c.releaseDate)&&c.releaseDate<=asOf}

function acquisitionInfo(id,{training,targetCardId,deckSupportIds,supportInventory,confirmed,extra,factorMappings}){
 const sources=[],potential=[],other=[];
 if(confirmed.has(id))potential.push({type:"user-confirmed",id,evidence:"user provided current acquisition candidate"});
 if(!training)return {sources,potential,other,inheritance:null,acquisition:confirmed.has(id)?"confirmed":"unknown"};
 const key=rawId(id),target=rawId(targetCardId??"");
 for(const s of training.skillSources?.[key]??[]){
  if(typeof s.owner!=="string"||typeof s.via!=="string")continue;
  const [kind,cardId]=s.owner.split(":");if(!["character","support"].includes(kind)||!cardId)continue;
  const c=(kind==="character"?training.characters:training.supports)?.[cardId];
  if(!c||!isReleasedCard(c,training.asOf))continue;
  const item={type:kind,cardId,via:s.via,owned:kind==="support"?supportInventory.has(cardId):cardId===target,inDeck:kind==="support"&&deckSupportIds.has(cardId),evidence:"KR training index source date/link; not guaranteed acquisition"};
  sources.push(item);
  if(kind==="character"&&cardId===target||kind==="support"&&deckSupportIds.has(cardId))potential.push(item);else other.push(item);
 }
 const map=factorMappings?.[id];
 let inheritance=null;
 if(map){check(textOk(map.factorId)&&textOk(map.evidence)&&extra?.shared?.factors&&has(extra.shared.factors,map.factorId),"unreviewed factor mapping: "+id);inheritance={factorId:map.factorId,evidence:map.evidence,kind:"explicit mapping only; not guaranteed inheritance"}}
 return {sources,potential,other,inheritance,acquisition:confirmed.has(id)?"confirmed":potential.length?"potential-current-build":"unknown"};
}

function rankExternalSkills(input){
 const {reference,context,dataset,training=null,extra=null,targetCardId=null,allowCrossRegion=false,allowUnknownAvailability=false,costOverrides={},confirmedSkillIds=[],deckSupportIds=[],supportInventory=[],factorMappings={},limit=30}=input;
 const ref=referenceView(reference,context),records=skillIndex(dataset);
 check(typeof allowCrossRegion==="boolean"&&typeof allowUnknownAvailability==="boolean"&&Number.isInteger(limit)&&limit>=1&&limit<=2000,"invalid policy/limit");
 for(const a of [confirmedSkillIds,deckSupportIds,supportInventory])check(Array.isArray(a)&&unique(a),"duplicate or invalid acquisition list");
 check(confirmedSkillIds.every(skillId),"confirmed skill IDs");
 check(deckSupportIds.every(x=>/^(support:)?[1-9]\d*$/.test(String(x)))&&supportInventory.every(x=>/^(support:)?[1-9]\d*$/.test(String(x))),"invalid support card IDs");
 const confirmed=new Set(confirmedSkillIds),deck=new Set(deckSupportIds.map(rawId)),owned=new Set(supportInventory.map(rawId));
 check(deck.size===deckSupportIds.length&&owned.size===supportInventory.length,"duplicate canonical support IDs");
 if(training){
  check(training.server==="KR"&&training.asOf===dataset.asOf.slice(0,10)&&training.characters&&training.supports&&training.skillSources,"KR training index/asOf mismatch");
  if(targetCardId!==null)check(isReleasedCard(training.characters[rawId(targetCardId)],training.asOf),"target card not source-released");
  for(const cid of deck)check(isReleasedCard(training.supports[cid],training.asOf),"deck support not source-released: "+cid);
 }else check(targetCardId===null&&deck.size===0&&owned.size===0,"training index required for target/deck/inventory");
 if(extra)check(training&&extra.asOf===training.asOf,"training extra asOf mismatch");
 for(const [id,review] of Object.entries(costOverrides))check(skillId(id)&&reviewedCost(review),"invalid reviewed SP cost: "+id);
 const sourceRows=[...ref.rows].sort((a,b)=>b.sourceEffect-a.sourceEffect||a.rowId.localeCompare(b.rowId));
 const maxPositive=Math.max(0,...sourceRows.map(r=>r.sourceEffect));
 const duplicateCounts=new Map();for(const r of sourceRows)if(r.skillId)duplicateCounts.set(r.skillId,(duplicateCounts.get(r.skillId)??0)+1);
 const rows=sourceRows.map((r,i)=>{
  const local=r.skillId?records.get(r.skillId):null,raw=local?.payload?.candidate;
  const reasons=[];
  if(!r.skillId||!local||local.kind!=="skill"||String(raw?.id)!==rawId(r.skillId))reasons.push("no-exact-KR-skill-id");
  if(local?.identityKind==="ambiguous-inherited")reasons.push("ambiguous-inherited-id");
  if(r.skillId&&duplicateCounts.get(r.skillId)>1)reasons.push("duplicate-resolved-reference-id");
  if(local?.availability==="unreleased"||raw?.unreleased?.includes?.("ko"))reasons.push("KR-unreleased");
  if(local?.payload?.conditionConflict===true||(local?.payload?.standaloneKrConditionGroups!=null&&!equal(local.payload.standaloneKrConditionGroups,raw?.condition_groups)))reasons.push("KR-effect-conflict");
  const availability=local?.availability??"unknown";
  if(availability!=="released"&&availability!=="unreleased"&&!allowUnknownAvailability)reasons.push("KR-availability-unverified");
  if(ref.server!=="KR"&&!allowCrossRegion)reasons.push("foreign-or-unknown-source-region");
  if(ref.patchId!==null&&dataset.patchId!==null&&ref.patchId!==dataset.patchId)reasons.push("patch-mismatch");
  const override=r.skillId?costOverrides[r.skillId]:null;
  const candidateSP=Number.isSafeInteger(raw?.cost)&&raw.cost>0?raw.cost:null;
  const localSP=override?.cost??candidateSP;
  if(localSP===null)reasons.push("missing-KR-SP");
  if(r.sourceEffect<=0)reasons.push("nonpositive-source-effect");
  const a=r.skillId&&local?.kind==="skill"?acquisitionInfo(r.skillId,{training,targetCardId,deckSupportIds:deck,supportInventory:owned,confirmed,extra,factorMappings}):{sources:[],potential:[],other:[],inheritance:null,acquisition:"unknown"};
  const sourceRank=i>0&&r.sourceEffect===sourceRows[i-1].sourceEffect?sourceRows.findIndex(v=>v.sourceEffect===r.sourceEffect)+1:i+1;
  return {...r,label:local?.name??r.name,sourceRank,availability,identityKind:local?.identityKind??(local?.kind==="skill"?"direct-id":"unresolved"),parentSkillIds:local?.parentSkillIds??[],localNameVerified:typeof raw?.name_ko==="string"&&raw.name_ko.trim().length>0,sourcePer100SP:r.sourceSP>0?100*r.sourceEffect/r.sourceSP:null,localSP,localSPBasis:override?"reviewed-user-cost":candidateSP!==null?"KR-source-base-cost-candidate":null,localSPEvidence:override?.evidence??null,referencePer100KRSP:localSP!==null?100*r.sourceEffect/localSP:null,priorityProxy:maxPositive>0?Math.max(0,r.sourceEffect)/maxPositive:0,eligible:reasons.length===0,blockedReasons:reasons,...a};
 });
 const shortlist=rows.filter(r=>r.eligible).sort((a,b)=>b.referencePer100KRSP-a.referencePer100KRSP||a.sourceRank-b.sourceRank||a.skillId.localeCompare(b.skillId));
 const blockers={};for(const r of rows)for(const b of r.blockedReasons)blockers[b]=(blockers[b]??0)+1;
 const supports=new Map();
 for(const r of shortlist)for(const a of r.sources.filter(s=>s.type==="support"&&s.owned)){
  if(!supports.has(a.cardId))supports.set(a.cardId,{cardId:a.cardId,inDeck:a.inDeck,skills:new Map()});
  supports.get(a.cardId).skills.set(r.skillId,{skillId:r.skillId,label:r.label,priorityProxy:r.priorityProxy,via:a.via});
 }
 const supportPriorities=[...supports.values()].map(s=>({...s,skills:[...s.skills.values()],coverageProxy:[...s.skills.values()].reduce((n,x)=>n+x.priorityProxy,0)})).sort((a,b)=>b.coverageProxy-a.coverageProxy||a.cardId.localeCompare(b.cardId));
 const {rows:_,...provenance}=ref;
 return {type:"umakingExternalRecommendation",version:"0.1.0",status:shortlist.length?"research":"blocked",purpose:"external-reference-research",certification:"none",simulationReady:false,comparisonEligible:false,externalComparison:{compared:0,mae:null},datasetId:dataset.datasetId,datasetPatchId:dataset.patchId??null,datasetAsOf:dataset.asOf,provenance:{...provenance,integrity:"caller-supplied normalized reference; pinned loader verifies bytes when used"},policy:{allowCrossRegion,allowUnknownAvailability},coverage:{sourceRows:rows.length,sourceRankedCount:ref.rankedCount,eligible:shortlist.length,blocked:rows.length-shortlist.length,blockerCounts:blockers},sourceRows:rows,shortlist:shortlist.slice(0,limit),supportPriorities,inheritancePriorities:shortlist.filter(r=>r.inheritance).map(r=>({skillId:r.skillId,label:r.label,priorityProxy:r.priorityProxy,...r.inheritance})),limitations:["External reference values only; not UMAKING race output, calibrated lengths or win probabilities.","Source snapshot is incomplete and source patch/context may differ from KR. Never combine different courses/styles or sum source effects as race margin.","SP based on local candidate or explicit user review; source SP retained separately.","Training links are potential acquisition paths; support coverage proxy does not predict stats, skill acquisition or training outcomes.","Unknown KR availability and foreign source are opt-in research only."]};
}

function buildExternalPlan(input,optimizeSkills,buildTrainingPlan,optimizeSupports,optimizeParents){
 const ranked=rankExternalSkills(input),{budget,purchaseOptions,alreadyLearned=[],required=[],allowPotentialSources=false,allowBaseCostPlanning=false,trainingPlan=null,supportPlan=null,inheritancePlan=null,maxStates=100000,planLimit=10}=input;
 check(Number.isSafeInteger(budget)&&budget>=0&&Array.isArray(purchaseOptions)&&purchaseOptions.length<=30&&unique(purchaseOptions.map(p=>p.skillId)),"explicit reviewed purchase candidates and SP budget required");
 check(Array.isArray(alreadyLearned)&&unique(alreadyLearned)&&alreadyLearned.every(skillId)&&Array.isArray(required)&&unique(required)&&required.every(skillId),"learned/required IDs");
 check(typeof allowPotentialSources==="boolean"&&typeof allowBaseCostPlanning==="boolean","explicit planning policy");
 const allById=new Map(ranked.sourceRows.filter(r=>r.skillId).map(r=>[r.skillId,r]));
 const byId=new Map(ranked.sourceRows.filter(r=>r.eligible).map(r=>[r.skillId,r])),excluded=[],options=[];
 for(const p of purchaseOptions){
  check(skillId(p.skillId)&&textOk(p.reviewEvidence)&&Array.isArray(p.requires)&&unique(p.requires)&&p.requires.every(skillId)&&(!p.exclusiveGroup||textOk(p.exclusiveGroup)),"explicit prerequisite/upgrade review: "+p.skillId);
  const r=byId.get(p.skillId);
  let reason=!r?"reference or KR eligibility blocked":alreadyLearned.includes(p.skillId)?"already learned":r.acquisition==="unknown"?"acquisition unknown":r.acquisition==="potential-current-build"&&!allowPotentialSources?"potential acquisition requires opt-in":r.localSPBasis!=="reviewed-user-cost"&&!allowBaseCostPlanning?"KR purchase cost not reviewed":null;
  if(!reason&&r.sourceGroupId!=null&&alreadyLearned.some(id=>id!==p.skillId&&allById.get(id)?.sourceGroupId===r.sourceGroupId))reason="source-group upgrade marginal value unverified; rank only";
  if(!reason&&!r.localNameVerified&&!(input.confirmedSkillIds??[]).includes(p.skillId))reason="KR name/identity not independently confirmed";
  if(reason){excluded.push({skillId:p.skillId,reason});continue}
  options.push({skillId:p.skillId,cost:r.localSP,value:r.priorityProxy,evidence:p.reviewEvidence+"; "+ranked.provenance.source,requires:p.requires,exclusiveGroup:r.sourceGroupId!=null?"source-group:"+r.sourceGroupId:p.exclusiveGroup});
 }
 // Cascading unavailable prerequisites must never be silently omitted from the cost.
 let changed=true;while(changed){changed=false;const ids=new Set([...alreadyLearned,...options.map(o=>o.skillId)]);for(let i=options.length-1;i>=0;i--)if(options[i].requires.some(id=>!ids.has(id))){excluded.push({skillId:options[i].skillId,reason:"prerequisite missing or blocked"});options.splice(i,1);changed=true}}
 const available=new Set([...alreadyLearned,...options.map(o=>o.skillId)]),missingRequired=required.filter(id=>!available.has(id));
 if(missingRequired.length||!options.length)return {...ranked,plan:{status:"blocked",missingRequired,excluded,results:[],reason:missingRequired.length?"required skill unavailable":"no reviewed feasible purchase options"}};
 const plan=optimizeSkills({options,budget,alreadyLearned,required,maxStates,limit:planLimit});
 const results=plan.results.map(p=>({skillIds:p.skillIds,cost:p.cost,remaining:p.remaining,priorityProxySum:p.value,details:p.skillIds.map(id=>{const r=byId.get(id);return {skillId:id,label:r.label,sourceEffect:r.sourceEffect,referencePer100KRSP:r.referencePer100KRSP,localSP:r.localSP,acquisition:r.acquisition,identityKind:r.identityKind}})}));
 const selected=results[0]?.skillIds??[];
 let deck=null,lineage=null,training=null;
 if(results.length&&supportPlan){
  check(input.training&&input.targetCardId!==null&&textOk(supportPlan.scenarioId),"training/target/scenario required for support planning");
  // Select only skill goals that actually have an indexed support source, never assume a card grants every skill.
  const requiredSkills=selected.filter(id=>byId.get(id).sources.some(s=>s.type==="support")).map(rawId);
  const requested=(supportPlan.requiredSkills??[]).map(rawId);
  const goals=[...new Set([...requiredSkills,...requested])];
  const out=optimizeSupports({...supportPlan,training:input.training,targetCardId:rawId(input.targetCardId),requiredSkills:goals});
  deck={...out,referenceSkillGoals:goals,coverageOnly:true};
 }
 if(results.length&&inheritancePlan){
  check(input.training&&input.extra&&input.targetCardId!==null,"training extra and target required for lineage planning");
  const goals=selected.map(id=>byId.get(id)).filter(r=>r.inheritance).map(r=>({factorId:r.inheritance.factorId,type:"inherit",weight:r.priorityProxy,required:false}));
  const uniqueGoals=new Map();for(const g of goals){const old=uniqueGoals.get(g.factorId);if(!old||g.weight>old.weight)uniqueGoals.set(g.factorId,g)}
  if(uniqueGoals.size)lineage=optimizeParents({...inheritancePlan,training:input.training,extra:input.extra,targetCardId:rawId(input.targetCardId),goals:[...uniqueGoals.values()],mode:"research"});
 }
 if(results.length&&trainingPlan){
  check(input.targetCardId!==null&&textOk(trainingPlan.scenarioId),"target/scenario required");
  // Legacy P11 accepts explicit user stat targets, not inferred external race stats.
  training=buildTrainingPlan({...trainingPlan,targetCardId:rawId(input.targetCardId),deck,inheritance:lineage,skills:{results:results.map(r=>({skillIds:r.skillIds,cost:r.cost,remaining:r.remaining,priorityProxySum:r.priorityProxySum}))}});
 }
 return {...ranked,plan:{status:results.length?"research":"blocked",budget,states:plan.states,eligible:plan.eligible,excluded,missingRequired,results,deck,lineage,training,objective:"sum of normalized source-priority proxies only, not additive race effect",policy:{allowPotentialSources,allowBaseCostPlanning},limitations:["Purchase prerequisite/upgrade relationships and discounts are caller-reviewed, not decoded from raw source.","Support/lineage planning uses existing P11/P10 optimizers and explicit inputs. No estimated stat thresholds or cumulative race margin."]}};
}
export {rankExternalSkills,buildExternalPlan};

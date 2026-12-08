function check(v,m){if(!v)throw Error(m)}

function num(v){return typeof v==="number"&&Number.isFinite(v)}

function uniq(a){return new Set(a).size===a.length}

function day(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v}

function combinations(a,k,bound){
 let n=0;const out=[];
 function go(i,chosen){if(chosen.length===k){check(++n<=bound,"Search bound exceeded");out.push(chosen);return}for(let j=i;j<=a.length-(k-chosen.length);j++)go(j+1,[...chosen,a[j]])}
 go(0,[]);return out
}

function optimizeSupports({training,targetCardId,scenarioId,profiles,goals,weights,requiredSkills=[],skillWeights={},coveragePriority=false,typeLimits={},slots=6,limit=10,maxDecks=100000}){
 check(training?.server==="KR"&&day(training.asOf)&&training.characters&&training.supports,"KR training candidate index required");
 const target=training.characters[targetCardId];check(target?.availability==="source_released"&&day(target.releaseDate)&&target.releaseDate<=training.asOf,"Target not source released");
 check(typeof scenarioId==="string"&&scenarioId.length>0,"Scenario ID required");
 check(slots===6&&Number.isInteger(limit)&&limit>0&&limit<=100&&Number.isInteger(maxDecks)&&maxDecks>0,"Invalid search limits");
 check(Array.isArray(profiles)&&profiles.length>=slots&&profiles.length<=100&&uniq(profiles.map(p=>p.profileId)),"Unique support profiles required");
 check(Array.isArray(goals)&&goals.length>0&&uniq(goals),"Explicit metric keys required");
 for(const k of goals)check(num(weights?.[k])&&weights[k]>=0,"Explicit metric weight required: "+k);
 check(Array.isArray(requiredSkills)&&uniq(requiredSkills),"Duplicate required skill");
 check(typeof coveragePriority==='boolean'&&Object.values(skillWeights).every(v=>num(v)&&v>=0),"Invalid coverage weights");
 for(const v of Object.values(typeLimits))check(Number.isInteger(v.min)&&Number.isInteger(v.max)&&v.min>=0&&v.min<=v.max&&v.max<=slots,"Invalid type limits");
 const valid=[],rejected=[];
 for(const p of profiles){try{
  const c=training.supports[p.cardId];check(c&&c.availability==="source_released"&&day(c.releaseDate)&&c.releaseDate<=training.asOf,"Not source released");
  check(c.characterId!==target.characterId,"Same character as trainee");
  check(typeof p.profileId==="string"&&p.profileId&&typeof p.borrowed==="boolean"&&Number.isInteger(p.level)&&p.level>=1&&Number.isInteger(p.limitBreak)&&p.limitBreak>=0&&p.limitBreak<=4,"Invalid support profile");
  check(p.scenarioId===scenarioId&&typeof p.evidence==="string"&&p.evidence.length>0,"Scenario-specific reviewed score evidence required");
  check(goals.every(k=>num(p.metrics?.[k])&&p.metrics[k]>=0),"Missing reviewed metric");
  const skills=[...new Set(Object.values(c.skills??{}).flat().map(String))];valid.push({...p,characterId:c.characterId,type:String(c.type),skills});
 }catch(e){rejected.push({profileId:p.profileId,reason:e.message})}}
 const best=[];let evaluated=0,eligible=0;
 for(const deck of combinations(valid,slots,maxDecks)){
  evaluated++;
  if(!uniq(deck.map(p=>p.characterId))||!uniq(deck.map(p=>p.cardId))||deck.filter(p=>p.borrowed).length>1)continue;
  const counts={};for(const p of deck)counts[p.type]=(counts[p.type]||0)+1;
  if(Object.entries(typeLimits).some(([k,v])=>(counts[k]??0)<v.min||(counts[k]??0)>v.max))continue;
  const skills=[...new Set(deck.flatMap(p=>p.skills))];if(requiredSkills.some(s=>!skills.includes(s)))continue;
  const metrics=Object.fromEntries(goals.map(k=>[k,deck.reduce((s,p)=>s+p.metrics[k],0)]));
  const trainingScore=goals.reduce((s,k)=>s+weights[k]*metrics[k],0),coverageScore=skills.reduce((s,k)=>s+(Object.hasOwn(skillWeights,k)?skillWeights[k]:0),0),score=trainingScore;eligible++;
  best.push({profiles:deck.map(p=>p.profileId),cards:deck.map(p=>p.cardId),types:counts,metrics,score,trainingScore,coverageScore,skillCoverage:skills,borrowed:deck.find(p=>p.borrowed)?.profileId??null,evidence:deck.map(p=>p.evidence)});
  best.sort((a,b)=>(coveragePriority?b.coverageScore-a.coverageScore:0)||b.score-a.score||a.profiles.join("|").localeCompare(b.profiles.join("|")));if(best.length>limit)best.pop();
 }
 return {status:"planning",researchOnly:true,server:"KR",asOf:training.asOf,scenarioId,evaluated,eligible,rejected,results:best,limitations:["Source release only; official patch not certified.","Additive reviewed profile metrics are user-selected planning proxies, not training simulation or expected stats.","Skill coverage is a potential source, not guaranteed skill acquisition."]};
}

function optimizeSkills({options,budget,alreadyLearned=[],required=[],maxStates=100000,limit=10}){
 check(Number.isInteger(budget)&&budget>=0&&Number.isInteger(maxStates)&&maxStates>0&&Number.isInteger(limit)&&limit>0&&limit<=100,"Invalid skill budget/search");
 check(Array.isArray(options)&&options.length<=30&&uniq(options.map(o=>o.skillId))&&uniq(alreadyLearned)&&uniq(required),"Duplicate or excessive skill options");
 const base=new Set(alreadyLearned),known=new Set([...base,...options.map(o=>o.skillId)]);
 for(const o of options){check(typeof o.skillId==="string"&&!base.has(o.skillId)&&Number.isInteger(o.cost)&&o.cost>=0&&num(o.value)&&o.value>=0&&typeof o.evidence==="string"&&o.evidence&&Array.isArray(o.requires??[])&&(o.requires??[]).every(k=>known.has(k)&&k!==o.skillId),"Invalid skill option");}
 check(required.every(k=>known.has(k)),"Required skill missing");
 const map=new Map(options.map(x=>[x.skillId,x])),visiting=new Set(),done=new Set();
 function visit(k){if(base.has(k)||done.has(k))return;check(!visiting.has(k),"Cyclic prerequisites");visiting.add(k);for(const p of map.get(k).requires??[])visit(p);visiting.delete(k);done.add(k)}
 for(const o of options)visit(o.skillId);
 const best=[];let states=0,eligible=0;
 function go(i,items,cost,value){
  check(++states<=maxStates,"Skill search bound exceeded; narrow options");
  if(cost>budget)return;
  if(i===options.length){const selected=new Set([...base,...items.map(o=>o.skillId)]);
   if(required.some(k=>!selected.has(k))||items.some(o=>(o.requires??[]).some(k=>!selected.has(k))))return;
   const groups=items.filter(o=>o.exclusiveGroup).map(o=>o.exclusiveGroup);if(!uniq(groups))return;
   eligible++;best.push({skillIds:items.map(o=>o.skillId),cost,remaining:budget-cost,value,evidence:items.map(o=>o.evidence)});
   best.sort((a,b)=>b.value-a.value||a.cost-b.cost||a.skillIds.join("|").localeCompare(b.skillIds.join("|")));if(best.length>limit)best.pop();return;
  }
  go(i+1,items,cost,value);const o=options[i];go(i+1,[...items,o],cost+o.cost,value+o.value);
 }
 go(0,[],0,0);
 return {status:"planning",states,eligible,budget,results:best,limitations:["Costs and values supplied explicitly; hint/discount/upgrade cost must be reviewed for the current scenario.","Additive values are planning weights, not summed race margin or skill synergy."]};
}

function buildTrainingPlan({targetCardId,scenarioId,targets,current,deck,skills,inheritance,scenarioModel}){
 check(typeof targetCardId==="string"&&typeof scenarioId==="string"&&targets?.stats&&current?.stats,"Target/scenario/current stats required");
 const gaps=Object.entries(targets.stats).map(([stat,target])=>{check(["speed","stamina","power","guts","wisdom"].includes(stat)&&num(target)&&target>=0&&num(current.stats[stat]),"Invalid stat goal");return {stat,target,current:current.stats[stat],gap:Math.max(0,target-current.stats[stat])}});
 const steps=[{action:"prepare_lineage",plan:inheritance??null},{action:"choose_supports",plan:deck?.results?.[0]??null},{action:"train_to_user_targets",gaps},{action:"purchase_skills",plan:skills?.results?.[0]??null},{action:"evaluate_completed_runner",requires:"P09 certified engine"}];
 return {status:"planning",targetCardId,scenarioId,gaps,steps,forecast:null,scenarioMechanics:scenarioModel??null,limitations:["No scenario turn simulation or stat forecast until verified scenario mechanics are available.","User targets are not race-engine recommendations."]};
}

function estimateAttempts({probability,confidence,evidence}){
 check(num(probability)&&probability>0&&probability<=1&&num(confidence)&&confidence>0&&confidence<1&&typeof evidence==="string"&&evidence.length>0,"Explicit probability/confidence/evidence required");
 return {status:"research",probability,confidence,expectedAttempts:1/probability,attemptsForConfidence:probability===1?1:Math.ceil(Math.log1p(-confidence)/Math.log1p(-probability)),evidence,assumption:"Independent identical attempts; not a calibrated game probability."};
}

function buildForesight({training,extra,until}){
 check(training?.server==="KR"&&day(training.asOf)&&day(until)&&until>=training.asOf&&extra?.asOf===training.asOf,"KR matching as-of and horizon required");
 const cards=[];
 for(const [kind,index,prefix] of [["character",training.characters,"char_cards"],["support",training.supports,"support_cards"]]){
  for(const [cardId,c] of Object.entries(index??{})){
   const p=extra.KR?.predictions?.[prefix+":"+cardId];const raw=p?.raw?.release_date;
   const release=day(c.releaseDate)?c.releaseDate:null,predicted=day(raw)?raw:null;
   if(c.availability==="source_released"&&release&&release<=training.asOf)continue;
   const conflict=Boolean(release&&predicted&&release!==predicted);
   const date=conflict?null:release??predicted;
   if(date&&date>until)continue;
   cards.push({id:kind+":"+cardId,kind,cardId,date,sourceDate:release,predictedDate:predicted,status:conflict?"conflict":date&&date<=training.asOf?"stale-unconfirmed":release?"source-scheduled":predicted?"estimated":"unknown",officialVerified:false,jpReleaseDate:c.rawCard?.release??null});
  }
 }
 cards.sort((a,b)=>(a.date??"9999-12-31").localeCompare(b.date??"9999-12-31")||a.id.localeCompare(b.id));
 const timeline=(extra.KR?.timeline??[]).filter(x=>day(x.dateKST)&&x.dateKST>=training.asOf&&x.dateKST<=until).map(x=>({id:x.id,category:x.category,date:x.dateKST,status:x.sourceStatus,officialVerified:false}));
 return {status:"planning",server:"KR",asOf:training.asOf,until,cards,timeline,limitations:["Source schedule and predictions are not official dates.","JP release is informational only; never supplies current KR availability."]};
}

function planBudget({asOf,until,balance,reserve=0,income=[],projects,allowEstimated=false,limit=10,maxStates=100000}){
 check(day(asOf)&&day(until)&&until>=asOf&&Number.isInteger(balance)&&balance>=0&&Number.isInteger(reserve)&&reserve>=0&&balance>=reserve,"Invalid budget/date");
 check(Array.isArray(income)&&income.every(i=>day(i.date)&&i.date>=asOf&&i.date<=until&&Number.isInteger(i.amount)&&i.amount>=0&&typeof i.evidence==="string"&&i.evidence),"Invalid income assumptions");
 check(Array.isArray(projects)&&projects.length<=25&&uniq(projects.map(p=>p.id))&&Number.isInteger(limit)&&limit>0&&limit<=100&&Number.isInteger(maxStates)&&maxStates>0,"Invalid projects/limits");
 const valid=[],excluded=[];
 for(const p of projects){check(typeof p.id==="string"&&p.id&&Number.isInteger(p.cost)&&p.cost>=0&&num(p.priority)&&p.priority>=0&&typeof p.evidence==="string"&&p.evidence,"Invalid project");
 const allowed=["official-confirmed","source-scheduled","estimated"].includes(p.status)&& (p.status==="official-confirmed"||allowEstimated);
 if(!day(p.date)||p.date<asOf||p.date>until||!allowed)excluded.push({id:p.id,reason:"Unknown/out-of-horizon/unapproved tentative date"});else valid.push(p)}
 valid.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 const earnings=date=>income.filter(i=>i.date<=date).reduce((s,i)=>s+i.amount,0);
 const best=[];let states=0;
 function go(i,selected,spent,priority){
  check(++states<=maxStates,"Budget search bound exceeded; narrow projects");
  if(i===valid.length){
   best.push({selected:selected.map(p=>p.id),schedule:selected.map((p,j)=>({id:p.id,date:p.date,cost:p.cost,status:p.status,balanceAfter:balance+earnings(p.date)-selected.slice(0,j+1).reduce((s,x)=>s+x.cost,0)})),spent,priority,endingBalance:balance+earnings(until)-spent});
   best.sort((a,b)=>b.priority-a.priority||a.spent-b.spent||a.selected.join("|").localeCompare(b.selected.join("|")));if(best.length>limit)best.pop();return;
  }
  const p=valid[i];go(i+1,selected,spent,priority);
  if(balance+earnings(p.date)-spent-p.cost>=reserve&&(!p.exclusiveGroup||!selected.some(x=>x.exclusiveGroup===p.exclusiveGroup)))go(i+1,[...selected,p],spent+p.cost,priority+p.priority);
 }
 go(0,[],0,0);
 return {status:"planning",asOf,until,balance,reserve,states,excluded,results:best,limitations:["Currency costs, income, and priorities are user inputs; not purchase guarantees or gacha probabilities.","Income on same date assumed available before spending.","Estimated dates require explicit opt-in."]};
}
export {optimizeSupports,optimizeSkills,buildTrainingPlan,estimateAttempts,buildForesight,planBudget};

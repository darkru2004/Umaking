/* P05/P10 research-only inheritance model; no race engine dependency. */
export const RULES = {
  "id": "research-post-2nd-anniversary-v1",
  "status": "community_candidate",
  "g1Points": 3,
  "events": 2,
  "base": {
    "blue": [
      0.7,
      0.8,
      0.9
    ],
    "red": [
      0.01,
      0.03,
      0.05
    ],
    "green": [
      0.05,
      0.1,
      0.15
    ],
    "race": [
      0.01,
      0.02,
      0.03
    ],
    "white": [
      0.03,
      0.06,
      0.09
    ],
    "scenario": [
      0.03,
      0.06,
      0.09
    ]
  },
  "redAlternative": [
    0.02,
    0.03,
    0.05
  ]
};
function check(ok,msg){if(!ok)throw Error(msg)}

function own(o,k){return Object.prototype.hasOwnProperty.call(o,k)}

function sharedPoints(index,ids){
  for(const id of ids)check(own(index.membership,id),"Missing affinity character: "+id);
  if(new Set(ids).size!==ids.length)return 0;
  const groups=ids.map(id=>new Set(index.membership[id]));
  return [...groups[0]].filter(g=>groups.every(s=>s.has(g))).reduce((sum,g)=>{
    const n=index.relationWeights[g];check(Number.isFinite(n),"Missing group weight: "+g);return sum+n;
  },0);
}

function commonWins(a,b){
  check(Array.isArray(a.g1Wins)&&Array.isArray(b.g1Wins),"G1 wins missing; explicit [] required for known none");
  const bs=new Set(b.g1Wins);return [...new Set(a.g1Wins)].filter(x=>bs.has(x)).sort();
}

function startAptitude(initial,stars){
  check("GFEDCBAS".includes(initial)&&initial.length===1,"Invalid aptitude");
  check(Number.isInteger(stars)&&stars>=0&&stars<=18,"Invalid red star total");
  const i="GFEDCBAS".indexOf(initial);
  return "GFEDCBAS"[i===7?7:Math.min(6,i+Math.min(4,Math.ceil(stars/3)))];
}

function procChance(kind,stars,affinity,redVariant="one"){
  check(own(RULES.base,kind)&&Number.isInteger(stars)&&stars>=1&&stars<=3,"Unknown factor category/star");
  check(Number.isFinite(affinity),"Unknown affinity");
  check(["one","two"].includes(redVariant),"Unknown red variant");
  const rates=kind==="red"&&redVariant==="two"?RULES.redAlternative:RULES.base[kind];
  return Math.max(0,Math.min(1,rates[stars-1]*(1+affinity/100)));
}

function factorGeneration(kind,{stat,rating,eligibleCount,copies,learnedTier}={}){
  if(kind==="blue"){
    check(Number.isFinite(stat)&&stat>=0,"Missing stat");
    return {selection:0.2,stars:stat>=1100?[.20,.70,.10]:stat>=600?[.45,.50,.05]:[.90,.10,0],status:"research_boundary_assumption"};
  }
  if(kind==="red"){
    check(Number.isInteger(eligibleCount)&&eligibleCount>0,"Eligible A/S count required");
    return {selection:1/eligibleCount,stars:[.20,.70,.10],status:"research"};
  }
  check(["white","race","scenario","green"].includes(kind),"Unknown factor category");
  check(Number.isFinite(rating)&&rating>=6500,"Rating outside researched range");
  const stars=rating>=28800?[.175,.70,.125]:rating>=17500?[.20,.70,.10]:[.45,.50,.05];
  if(kind==="green")return {selection:null,stars,status:"green_unlock_not_modeled"};
  check(Number.isInteger(copies)&&copies>=0&&copies<=6,"Existing ancestor copies required");
  const base=kind==="white"&&learnedTier==="gold"?.40:kind==="white"&&learnedTier==="double"?.25:.20;
  return {selection:base+copies*(base===.40?.05:.025),stars,status:"conditional_on_eligibility_research"};
}

function evaluateLineage({training,extra,mode="research",targetCardId,parents,goals,redVariant="one"}){
  check(mode==="research","Current/future product use disabled: KR patch not certified");
  check(["KR","JP"].includes(training.server)&&training.asOf===extra.asOf,"Dataset mismatch");
  const index=extra[training.server];check(index&&index.membership&&index.relationWeights,"Missing server-specific affinity");
  check(Array.isArray(parents)&&parents.length===2,"Two parents required");
  const card=id=>{check(typeof id==="string"&&own(training.characters,id),"Unknown card ID: "+id);const c=training.characters[id];check(c.availability==="source_released"&&typeof c.releaseDate==="string"&&c.releaseDate<=training.asOf,"Card not source-released: "+id);return c;};
  const target=card(targetCardId).characterId;
  const seen=new Set();
  function node(n,grand=false){
    check(n&&typeof n.instanceId==="string"&&n.instanceId.length>0,"Instance ID required");
    const c=card(n.cardId);
    check(Array.isArray(n.factors)&&Array.isArray(n.g1Wins),"Missing factor or G1 history");
    check(n.g1Wins.every(x=>typeof x==="string"&&x.length>0),"Invalid G1 ID");
    const fids=new Set();
    for(const f of n.factors){
      check(typeof f.id==="string"&&f.id.length>0&&!fids.has(f.id),"Duplicate or invalid factor ID");fids.add(f.id);
      check(own(RULES.base,f.kind)&&Number.isInteger(f.stars)&&f.stars>=1&&f.stars<=3,"Invalid factor");
      check(extra.shared&&extra.shared.factors&&own(extra.shared.factors,f.id),"Unknown catalog factor: "+f.id);
      const cat=extra.shared.factors[f.id].category;
      const aliases={blue:["blue","stat"],red:["red","aptitude"],green:["green","unique"],white:["white","skill"],race:["race"],scenario:["scenario"]};
      // Unknown source category mapping is not silently converted.
      check(aliases[f.kind].includes(cat),"Unmapped factor category: "+cat);
    }
    if(!grand){
      check(typeof n.borrowed==="boolean","Borrow status required");
      check(Array.isArray(n.grandparents)&&n.grandparents.length===2,"Two known grandparents required");
      check(!seen.has(n.instanceId),"Duplicate parent instance");seen.add(n.instanceId);
    }
    return {...n,characterId:c.characterId};
  }
  const ps=parents.map(p=>node(p));
  check(ps.filter(p=>p.borrowed).length<=1,"At most one borrowed parent");
  check(ps[0].characterId!==ps[1].characterId&&ps.every(p=>p.characterId!==target),"Invalid parent identity");
  const gs=ps.map(p=>p.grandparents.map(g=>node(g,true)));
  for(let i=0;i<2;i++)check(new Set([ps[i].characterId,...gs[i].map(g=>g.characterId)]).size===3,"Duplicate character within parent pedigree");
  const pp=sharedPoints(index,ps.map(p=>p.characterId));
  const ppWins=commonWins(...ps);
  const tps=ps.map(p=>sharedPoints(index,[target,p.characterId]));
  const triples=ps.map((p,i)=>gs[i].map(g=>sharedPoints(index,[target,p.characterId,g.characterId])));
  const wins=ps.map((p,i)=>gs[i].map(g=>commonWins(p,g)));
  const bonus=RULES.g1Points;
  const grandAff=triples.map((ts,i)=>ts.map((v,j)=>v+bonus*wins[i][j].length));
  const parentAff=ps.map((p,i)=>tps[i]+pp+bonus*ppWins.length+grandAff[i].reduce((a,b)=>a+b,0));
  const total=tps.reduce((a,b)=>a+b,0)+pp+bonus*ppWins.length+grandAff.flat().reduce((a,b)=>a+b,0);
  const slots=ps.flatMap((p,i)=>[{role:"P"+(i+1),n:p,affinity:parentAff[i]},...gs[i].map((g,j)=>({role:"G"+(i+1)+"-"+(j+1),n:g,affinity:grandAff[i][j]}))]);
  check(Array.isArray(goals)&&goals.length>0,"At least one goal required");
  const goalIds=new Set();
  let score=0,requiredMet=true;
  const results=goals.map(g=>{
    check(typeof g.factorId==="string"&&!goalIds.has(g.factorId)&&own(extra.shared.factors,g.factorId),"Invalid/duplicate goal");goalIds.add(g.factorId);
    check(Number.isFinite(g.weight)&&g.weight>=0,"Nonnegative explicit goal weight required");
    check(["inherit","startStars","parentUnique"].includes(g.type),"Unknown goal type");
    const matches=slots.flatMap(s=>s.n.factors.filter(f=>f.id===g.factorId).map(f=>({role:s.role,stars:f.stars,kind:f.kind,affinity:s.affinity,p:procChance(f.kind,f.stars,s.affinity,redVariant)})));
    const starts=matches.filter(m=>["blue","red"].includes(m.kind)).reduce((a,m)=>a+m.stars,0);
    const directUnique=matches.some(m=>m.role.startsWith("P")&&m.kind==="green");
    const failure=matches.reduce((a,m)=>a*(1-m.p),1);
    const chance=1-failure**RULES.events;
    let value;
    if(g.type==="startStars"){check(Number.isInteger(g.minStars)&&g.minStars>=1&&g.minStars<=18,"Invalid star target");value=Math.min(1,starts/g.minStars);}
    else if(g.type==="parentUnique")value=Number(directUnique);
    else value=chance;
    const met=g.type==="startStars"?starts>=g.minStars:g.type==="parentUnique"?directUnique:matches.length>0;
    if(g.required===true&&!met)requiredMet=false;
    score+=g.weight*value;
    return {factorId:g.factorId,type:g.type,weight:g.weight,value,met,startStars:starts,directUnique,oneEventEstimate:1-failure,twoEventEstimate:chance,matches};
  });
  return {researchOnly:true,server:training.server,asOf:training.asOf,patchId:training.patchId??null,ruleId:RULES.id,redVariant,score,requiredMet,totalAffinityCandidate:total,parentAffinity:parentAff,grandparentAffinity:grandAff,breakdown:{targetParent:tps,parentPair:pp,parentPairWins:ppWins,triples,grandparentWins:wins},goals:results,parents:ps.map(p=>p.instanceId),warnings:["Community model; patch not certified.","Factor rolls and both events assumed independent; no calibrated probability.","Goal weights are user priorities, not race performance.","Race wins must be canonical G1 IDs; eligibility and scenario-specific changes are not modeled."]};
}

function optimizeParents({candidates,limit=20,...input}){
  check(Array.isArray(candidates)&&candidates.length>=2&&candidates.length<=500,"2–500 parent candidates required");
  check(Number.isInteger(limit)&&limit>=1&&limit<=100,"Invalid result limit");
  check(new Set(candidates.map(p=>p.instanceId)).size===candidates.length,"Duplicate candidate instance IDs");
  let valid=0,rejected=0,unmet=0;const best=[],reasons={};
  for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
    let r;try{r=evaluateLineage({...input,parents:[candidates[i],candidates[j]]});}catch(e){rejected++;const key=e.message;reasons[key]=(reasons[key]||0)+1;continue;}
    valid++;if(!r.requiredMet){unmet++;continue;}best.push(r);
    best.sort((a,b)=>b.score-a.score||b.totalAffinityCandidate-a.totalAffinityCandidate||a.parents.join("|").localeCompare(b.parents.join("|")));if(best.length>limit)best.pop();
  }
  return {researchOnly:true,search:"exhaustive within provided parent profiles; not all hypothetical breeding trees",evaluated:valid,rejected,unmet,reasonCounts:reasons,results:best};
}
export {sharedPoints,commonWins,startAptitude,procChance,factorGeneration,evaluateLineage,optimizeParents};

function planGrandparents({training,extra,targetCardId,parentCardId,pool,goals=[],affinityWeight,limit=10,mode="research"}){
  check(mode==="research","Research only");
  check(["KR","JP"].includes(training.server)&&training.asOf===extra.asOf,"Dataset mismatch");
  check(Number.isFinite(affinityWeight)&&affinityWeight>=0,"Explicit affinity weight required");
  check(Array.isArray(pool)&&pool.length>=2&&pool.length<=500,"2–500 grandparent profiles required");
  check(Number.isInteger(limit)&&limit>=1&&limit<=100,"Invalid limit");
  const index=extra[training.server];check(index?.membership&&index?.relationWeights,"Missing server affinity");
  const char=id=>{const c=training.characters[id];check(c&&c.availability==="source_released"&&typeof c.releaseDate==="string"&&c.releaseDate<=training.asOf,"Card not source-released: "+id);return c.characterId};
  const t=char(targetCardId),p=char(parentCardId);check(t!==p,"Target and parent must differ");
  const goalIds=new Set();
  for(const g of goals){check(typeof g.factorId==="string"&&extra.shared.factors[g.factorId]&&!goalIds.has(g.factorId),"Unknown/duplicate factor goal");goalIds.add(g.factorId);check(Number.isFinite(g.weight)&&g.weight>=0,"Explicit factor weight required")}
  check(new Set(pool.map(x=>x.instanceId)).size===pool.length,"Duplicate instance");
  const usable=[],reasons={};
  for(const n of pool){
    try{
      check(typeof n.instanceId==="string"&&n.instanceId.length>0&&typeof n.borrowed==="boolean"&&Array.isArray(n.factors),"Invalid profile");
      const c=char(n.cardId);check(c!==p,"Same as future parent");
      const triple=sharedPoints(index,[t,p,c]),breedingPair=sharedPoints(index,[p,c]);
      const factors=new Map();
      for(const f of n.factors){check(extra.shared.factors[f.id]&&Number.isInteger(f.stars)&&f.stars>=1&&f.stars<=3&&!factors.has(f.id),"Invalid factor");factors.set(f.id,f.stars)}
      usable.push({n,c,triple,breedingPair,factors});
    }catch(e){reasons[e.message]=(reasons[e.message]||0)+1}
  }
  let evaluated=0;const best=[];
  for(let i=0;i<usable.length;i++)for(let j=i+1;j<usable.length;j++){
    const a=usable[i],b=usable[j];if(a.c===b.c||Number(a.n.borrowed)+Number(b.n.borrowed)>1)continue;
    evaluated++;
    const targetTriple=a.triple+b.triple;
    const breedingBase=a.breedingPair+b.breedingPair+sharedPoints(index,[a.c,b.c]);
    const factors=goals.map(g=>({id:g.factorId,stars:(a.factors.get(g.factorId)||0)+(b.factors.get(g.factorId)||0),weight:g.weight}));
    const score=affinityWeight*targetTriple+factors.reduce((s,g)=>s+g.stars*g.weight,0);
    best.push({grandparents:[a.n.instanceId,b.n.instanceId],targetTriple,breedingBaseCandidate:breedingBase,factors,score,steps:[{action:"train_parent",cardId:parentCardId,parents:[a.n.instanceId,b.n.instanceId]},{action:"record_actual_result",cardId:parentCardId},{action:"reoptimize_real_parents",targetCardId}]});
    best.sort((a,b)=>b.score-a.score||b.breedingBaseCandidate-a.breedingBaseCandidate||a.grandparents.join("|").localeCompare(b.grandparents.join("|")));if(best.length>limit)best.pop();
  }
  return {researchOnly:true,hypothetical:true,server:training.server,asOf:training.asOf,evaluated,reasons,results:best,warnings:["Future parent factors/G1 wins unknown; no proc probability or generated factor guarantee.","Breeding base excludes the grandparents' own ancestry and G1 history.","Weights compare existing grandparent stars and future target triple points only."]};
}
export {planGrandparents};

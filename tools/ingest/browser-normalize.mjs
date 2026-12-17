// Browser-side port of the three canonical Python ingest builders. No raw payload is published.
const entries=Object.entries, obj=Object.fromEntries, id=x=>String(x), sort=(a,b)=>a<b?-1:a>b?1:0;
const need=(v,m)=>{if(!v)throw Error(m)};
const merge=(a,b)=>{const x={...a};for(const [k,v] of entries(b))x[k]=v&&typeof v==='object'&&!Array.isArray(v)&&x[k]&&typeof x[k]==='object'&&!Array.isArray(x[k])?merge(x[k],v):v;return x};
const canonical=x=>JSON.stringify(x,(_k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?obj(entries(v).sort(([a],[b])=>sort(a,b))):v);
const index=(rows,key)=>{need(Array.isArray(rows),key+' 배열 필요');const out=obj(rows.map(r=>[id(r[key]),r]));need(Object.keys(out).length===rows.length&&rows.every(r=>r[key]!=null),key+' ID 중복/누락');return out};
const append=(o,k,v)=>(o[k]??=[]).push(v);
const kst=ts=>ts==null?null:new Date(ts*1000+32400000).toISOString().slice(0,10);
// Separately reviewed KR availability only. Keep raw payload and patch uncertainty intact.
const REVIEW_DAY='2026-12-17',RELEASE_DAY='2026-12-13',RELEASE_SOURCE='kakao:2026-12-11-anniversary',RELEASE_URL='https://kakaogamescorp.com/news/press/detail/2487';
const reviewedCards={'character:109701':'스틸 인 러브','support:30264':'스테이 골드','support:30265':'어드마이어 그루브','support:30266':'크로노 제네시스'};
const releaseReview=(r,kr,day)=>{const k=r.card_id!=null?'character:'+r.card_id:'support:'+r.support_id;return kr&&day>=RELEASE_DAY&&reviewedCards[k]===r.name_ko&&!r.release_ko?{date:RELEASE_DAY,sourceId:RELEASE_SOURCE,url:RELEASE_URL}:null};
const release=(r,kr,day)=>{const dt=r[kr?'release_ko':'release']??releaseReview(r,kr,day)?.date??null;need(!dt||/^\d{4}-\d{2}-\d{2}$/.test(dt),'실장일 형식');return [dt,!dt?'unknown':dt<=day?'released':'unreleased']};
const CORE=['skills','ko/skills','character-cards','support-cards','racetracks','racetracks_extended','static/skill_conditions','static/skill_condition_values','static/skill_effect_values','ko/events/champions-meeting','ko/events/league-of-heroes','ko/layout_data'];
function datasets(d,pins,day,sourceDay){
 const output={};const old=index(d['ko/skills'],'id'),tracks=index(d.racetracks_extended,'id');
 const sources=obj(CORE.map(k=>[k,{id:'gametora:'+k,title:k,url:'https://gametora.com/data/umamusume/'+k+'.'+pins[k].hash+'.json',retrievedAt:sourceDay+'T00:00:00+09:00',license:null,redistribution:'unknown',notes:'Pinned snapshot reference date, not download or official publication date; SHA256 '+pins[k].sha256}]));
 sources[RELEASE_SOURCE]={id:RELEASE_SOURCE,title:'카카오게임즈 4.5주년 캠페인 2탄 (2026-12-11)',url:RELEASE_URL,retrievedAt:REVIEW_DAY+'T00:00:00+09:00',license:null,redistribution:'unknown',notes:'Named KR cards announced for 2026-12-13; availability review only, not patch or skill effect certification.'};
 for(const server of ['KR','JP']){
  const kr=server==='KR',rows=[],courses={};
  function record(kind,ident,name,keys,payload,availability='unknown',notes='Patch and availability not certified',sourceRecordIds=null){
   const src=keys.map(k=>k===RELEASE_SOURCE?k:'gametora:'+k);rows.push({id:kind+':'+ident,kind,name:name||id(ident),sourceIds:src,sourceRecordIds:sourceRecordIds??obj(src.map(s=>[s,id(ident)])),availability,releasedAt:null,evidence:{sourceIds:src,status:'derived',notes,confidence:availability==='unknown'?'low':'medium'},payload});
  }
  for(const r of d.skills){const {loc,...base}=r,ov=kr?(loc?.ko??{}):{},eff=merge(base,ov),historic=kr?old[r.id]:null;record('skill',r.id,kr?eff.name_ko:eff.jpname,historic?['skills','ko/skills']:['skills'],{candidate:eff,overrideFields:Object.keys(ov).sort(),standaloneKrConditionGroups:historic?.condition_groups??null,conditionConflict:!!historic&&canonical(historic.condition_groups)!==canonical(eff.condition_groups),baseTimeUnit:'raw/unverified',effectUnit:'raw/unverified',simulationReady:false},kr&&r.unreleased?.includes('ko')?'unreleased':'unknown')}
  for(const [key,kind,ik] of [['character-cards','character','card_id'],['support-cards','support','support_id']])for(const r of d[key]){const [dt,status]=release(r,kr,day),review=releaseReview(r,kr,day);record(kind,r[ik],r[kr?'name_ko':'name_jp'],review?[key,RELEASE_SOURCE]:[key],{candidate:r,releaseDate:dt,datePrecision:'day',simulationReady:false,...(review?{releaseEvidence:review}:{})},status,review?'Official named card release announcement; full patch unverified':'Source date only; official release and patch unverified')}
  for(const t of d.racetracks)for(const c of t.courses){const issues=[];for(const field of ['corners','straights','slopes','phases','laps','noMansLand'])for(const x of c[field])if(!(0<=x.start&&x.start<x.end&&x.end<=c.length))issues.push({field,segment:x});courses[c.id]=[t,c];record('course',c.id,(tracks[t.id]?.[kr?'name_ko':'name_ja']??id(t.id))+' '+c.length+'m',['racetracks','racetracks_extended'],{trackId:id(t.id),geometry:c,distanceUnit:'m',slopeUnit:'raw/unverified',issues,simulationReady:false},'unknown','Shared geometry; server-specific historical version unknown',{'gametora:racetracks':t.id+'/'+c.id,'gametora:racetracks_extended':id(t.id)})}
  if(kr)for(const [key,mode] of [['ko/events/champions-meeting','CM'],['ko/events/league-of-heroes','LOH']])for(const r of d[key]){const race=r.race,[t,c]=courses[race.course_set],mismatches=[['distance','length'],['ground','terrain'],['turn','turn'],['tight_track','tight_track']].filter(([a,b])=>race[a]!==c[b]).map(([a])=>a);if(id(race.track)!==id(t.id))mismatches.push('track');const eid=mode+':'+r.id;record('event',eid,r.name||eid,[key,'racetracks'],{event:r,courseId:'course:'+c.id,mismatches,simulationReady:false},'unknown','Source schedule; historical geometry/official rules not fully verified',{['gametora:'+key]:id(r.id),'gametora:racetracks':id(c.id)})}
  for(const key of ['static/skill_conditions','static/skill_condition_values','static/skill_effect_values'])record('rule',key,key,[key],{candidate:d[key],simulationReady:false},'unknown','Reference dictionary, not executable game rules');
  need(new Set(rows.map(r=>r.id)).size===rows.length,'정규화 ID 중복');const used=new Set(rows.flatMap(r=>r.sourceIds));
  output[server]={type:'dataset',schemaVersion:'0.1.0',datasetId:'gametora:'+server+':candidate:'+day,server,patchId:null,gameVersion:null,rawSourceAsOf:sourceDay,asOf:day+'T00:00:00+09:00',unknownVersionReason:'Manifest hash identifies files, not a game patch. No official patch mapping. Research only.',sources:Object.values(sources).filter(s=>used.has(s.id)),records:rows};
 }return output;
}
function training(d,day){
 const out={},inheritanceParents={},evolutionCandidates={};
 for(const r of d.skills){if(r.gene_version?.id!=null)append(inheritanceParents,id(r.gene_version.id),id(r.id));if(Object.hasOwn(r,'evo'))evolutionCandidates[id(r.id)]=r.evo}
 for(const a of Object.values(inheritanceParents))a.sort(sort);
 for(const server of ['KR','JP']){
  const kr=server==='KR',characters={},supports={},skillSources={},timeline=[];
  function info(r,ident,kind){const [dt,s]=release(r,kr,day),availability=s==='released'?'source_released':s==='unreleased'?'source_scheduled':'unknown';timeline.push({id:kind+':'+ident,date:dt,availability,jpReleaseDate:r.release??null,name:r[kr?'name_ko':'name_jp']??null});return {characterId:id(r.char_id),releaseDate:dt,availability,...(releaseReview(r,kr,day)?{releaseEvidence:releaseReview(r,kr,day)}:{})}}
  function links(owner,groups){return obj(entries(groups).map(([k,vs])=>{need(Array.isArray(vs),owner+' '+k+' 스킬 배열 필요');const a=vs.map(id);for(const v of a)append(skillSources,v,{owner,via:k});return [k,a]}))}
  for(const r of d['character-cards']){const n=id(r.card_id);characters[n]={...info(r,n,'character'),skills:links('character:'+n,obj(['skills_unique','skills_innate','skills_awakening','skills_event'].map(k=>[k,kr?(Object.hasOwn(r,k+'_ko')?r[k+'_ko']:r[k]):r[k]]))),aptitude:r.aptitude,baseStats:r.base_stats,statBonus:r.stat_bonus,rawCard:r}}
  for(const r of d['support-cards']){const n=id(r.support_id);supports[n]={...info(r,n,'support'),type:r.type,rarity:r.rarity,skills:links('support:'+n,{event:r.event_skills,hint:r.hints.hint_skills}),effectRows:r.effects,unique:r.unique??null,rawCard:r}}
  timeline.sort((a,b)=>Number(a.date==null)-Number(b.date==null)||sort(a.date??'',b.date??'')||sort(a.id,b.id));
  out[server]={server,asOf:day,patchId:null,researchOnly:true,characters,supports,skillSources,inheritanceParents,evolutionCandidates,timeline,upcomingSource:kr?d['ko/layout_data'].right_nav_upcoming??null:null,notes:['Source release dates only; official patch unverified.','Raw support effect meanings not certified.','Inherited skill IDs are not inheritance probabilities.']};
 }return out;
}
function affinity(weightsRaw,members){
 const relationWeights=obj(weightsRaw.map(r=>[id(r.relation_type),r.relation_point])),groups={},membership={},pairSharedGroupPointsCandidate={};
 for(const r of members){const g=id(r.relation_type),c=id(r.chara_id);need(Object.hasOwn(relationWeights,g),'미확인 상성 그룹 '+g);(groups[g]??=new Set()).add(c);(membership[c]??=new Set()).add(g)}
 for(const [g,cs] of entries(groups)){const a=[...cs].sort(sort);for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const k=a[i]+'|'+a[j];pairSharedGroupPointsCandidate[k]=(pairSharedGroupPointsCandidate[k]??0)+relationWeights[g]}}
 return {relationWeights,membership:obj(entries(membership).map(([k,v])=>[k,[...v].sort(sort)])),pairSharedGroupPointsCandidate};
}
function extra(d,pins,day){
 const factors={},evolutions={},supportEffectDefinitions=index(d.support_effects,'id'),scenarios=index(d.scenarios,'id'),supportEffectsByCard={};
 for(const [category,rows] of entries(d.factors))for(const r of rows){need(!Object.hasOwn(factors,r.id),'인자 ID 중복');factors[id(r.id)]={category,raw:r}}
 for(const r of d.evolutions)for(const e of r.evolutions){need(!Object.hasOwn(evolutions,e.new),'진화 ID 중복');evolutions[id(e.new)]={owner:Object.hasOwn(r,'card_id')?'character:'+r.card_id:'scenario:'+r.scenario_id,raw:e,KR:e.servers.includes('ko')?'source_listed':Object.hasOwn(e.future??{},'ko')?'future_candidate':'not_listed',JP:e.servers.includes('ja')?'source_listed':'not_listed',krFutureDate:kst(e.future?.ko)}}
 for(const r of d['support-cards'])supportEffectsByCard[id(r.support_id)]=r.effects.map(row=>({effectId:id(row[0]),rawValues:row.slice(1),definitionId:Object.hasOwn(supportEffectDefinitions,row[0])?id(row[0]):null}));
 const KR=affinity(d['ko/db-files/succession_relation'],d['ko/db-files/succession_relation_member']),JP=affinity(d['db-files/succession_relation'],d['db-files/succession_relation_member']);
 KR.timeline=entries(d['ko/foresight/timeline']).flatMap(([k,rs])=>rs.map(r=>({id:k+':'+r.id,category:k,dateKST:kst(r.display_start),sourceStatus:r.is_estimated?'estimated':'source_not_estimated',raw:r}))).sort((a,b)=>sort(a.dateKST,b.dateKST)||sort(a.id,b.id));
 const base={char_cards:index(d['character-cards'],'card_id'),support_cards:index(d['support-cards'],'support_id'),scenarios};KR.predictions={};
 for(const [k,rs] of entries(d['ko/foresight/predicted_releases']))for(const [n,r] of entries(rs)){const card=base[k][n];KR.predictions[k+':'+n]={raw:r,sourceStatus:r.is_confirmed?'source_confirmed':'estimated_or_unspecified',isPastOrToday:r.release_date<=day,baseKrDate:card?(k==='scenarios'?kst(card.start_ko):card.release_ko??null):null,officialVerified:false}}
 const labels={1:'speed',2:'stamina',3:'power',4:'guts',5:'wisdom',6:'pt'},scenarioFactorMappings={};
 for(const r of d['static/scenario_factors'])scenarioFactorMappings[id(r.id)]={raw:r,links:r.factors.map(x=>{const fid=id(x.id),candidate=fid.endsWith('01')?fid.slice(0,-2):null,matched=candidate&&factors[candidate]?.category==='scenario',actual=matched?factors[candidate].raw.effects.map(e=>labels[e.type]??id(e.type)):[],expected=['effect_1','effect_2'].map(k=>x[k]==='wits'?'wisdom':x[k]);return {raw:x,catalogIdCandidate:matched?candidate:null,effectConflict:!!matched&&canonical(actual.sort(sort))!==canonical(expected.sort(sort)),verified:false}})};
 const keys=['factors','evolutions','support_effects','scenarios','ko/db-files/succession_relation','ko/db-files/succession_relation_member','ko/foresight/timeline','ko/foresight/predicted_releases','character-cards','support-cards','skills','db-files/succession_relation','db-files/succession_relation_member','static/scenario_factors'];
 return {asOf:day,patchId:null,researchOnly:true,sources:obj(keys.map(k=>[k,{sha256:pins[k].sha256,redistribution:'unknown'}])),shared:{factors,evolutions,supportEffectDefinitions,supportEffectsByCard,scenarios,scenarioFactorMappings},KR,JP,limitations:['Shared group sums are candidates, not inheritance probabilities.','Raw factor/evolution/support values and KR patch not certified.','Predictions do not override current release.','Scenario factor mapping is a candidate; conflicts retained.']};
}
function normalizeOnline(d,pins,sourceDay){const day=sourceDay<REVIEW_DAY?REVIEW_DAY:sourceDay,ds=datasets(d,pins,day,sourceDay),t=training(d,day),e=extra(d,pins,day);for(const v of [t.KR,t.JP,e])v.rawSourceAsOf=sourceDay;return {'kr-dataset.json':ds.KR,'jp-dataset.json':ds.JP,'kr-training.json':t.KR,'jp-training.json':t.JP,'training-extra.json':e}}
export {normalizeOnline,canonical};

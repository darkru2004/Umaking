// B02. Indexed acquisition candidates, not guaranteed acquisition or simulated training.
const need=(x,m)=>{if(!x)throw Error(m)},raw=x=>String(x??'').replace(/^(skill|character|support|scenario):/,''),sid=x=>'skill:'+raw(x),cid=x=>'character:'+raw(x),sup=x=>'support:'+raw(x);
const text=x=>typeof x==='string'&&x.trim().length>0, released=(x,t)=>x?.availability==='source_released'&&/^\d{4}-\d{2}-\d{2}$/.test(x.releaseDate??'')&&x.releaseDate<=t.asOf;
const categories={blue:['blue','stat'],red:['red','aptitude'],green:['green','unique'],white:['white','skill'],race:['race'],scenario:['scenario']};
function checkData(ds,t,e){
 need(ds?.type==='dataset'&&ds.server==='KR'&&t?.server==='KR'&&t.asOf===ds.asOf?.slice(0,10)&&t.characters&&t.supports&&t.skillSources&&t.inheritanceParents,'일치하는 한섭 P03·육성 인덱스 필요');
 need(e?.asOf===t.asOf&&e.shared?.factors&&e.shared?.scenarios,'일치하는 인자·시나리오 인덱스 필요');
}
function factorCatalog(e){return Object.entries(e.shared.factors).map(([id,f])=>({id,kind:Object.keys(categories).find(k=>categories[k].includes(f.category)),label:f.raw?.name_ko??f.raw?.name??f.raw?.name_en??f.raw?.jpname??'인자 '+id})).filter(x=>x.kind)}
function scenarioCatalog(e,t){return Object.entries(e.shared.scenarios).map(([id,s])=>{const v=s.start_ko,day=typeof v==='number'&&Number.isFinite(v)?new Date(v*1000+32400000).toISOString().slice(0,10):typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:null;return {id,label:s.name_ko??s.name_en??s.name_jp??s.name??'시나리오 '+id,available:day!==null&&day<=t.asOf}})}
function supportCandidates(ds,t,e,target,goals){
 checkData(ds,t,e);const ch=t.characters[raw(target)];need(released(ch,t),'육성 대상 실장 확인 필요');
 const rec=new Map(ds.records.filter(x=>x.kind==='support'&&x.availability==='released').map(x=>[raw(x.id),x])),weights=new Map(goals.map(g=>[raw(g.skillId),g.tier]));
 return Object.entries(t.supports).filter(([id,x])=>released(x,t)&&rec.has(id)&&x.characterId!==ch.characterId).map(([id,x])=>{const hits=[...new Set(Object.values(x.skills??{}).flat().map(String))].filter(s=>weights.has(s));return {supportId:sup(id),label:rec.get(id).name,characterId:String(x.characterId),type:String(x.type),required:hits.filter(s=>weights.get(s)==='required').length,recommended:hits.filter(s=>weights.get(s)==='recommended').length,hits:hits.map(sid)}}).sort((a,b)=>b.required-a.required||b.recommended-a.recommended||a.label.localeCompare(b.label));
}
function normalizeDeck(ds,t,e,target,deck,scenarioId,confirm){
 checkData(ds,t,e);const candidates=new Map(supportCandidates(ds,t,e,target,[]).map(x=>[x.supportId,x]));
 need(Array.isArray(deck)&&deck.length<=6&&(!confirm||deck.length===6),'본육성 서포트 6장 확정 필요');
 need((!confirm&&scenarioId===null)||scenarioCatalog(e,t).some(x=>x.id===scenarioId&&x.available),'한섭 실장 시나리오 필요');
 const chars=new Set(),ids=new Set();let borrow=0;
 const out=deck.map(x=>{const c=candidates.get(x.supportId);need(c&&!chars.has(c.characterId)&&!ids.has(c.supportId),'미실장·동일 캐릭터·중복 서포트');chars.add(c.characterId);ids.add(c.supportId);need(['owned','borrowed'].includes(x.ownership)&&Number.isInteger(x.level)&&x.level>=1&&x.level<=50&&Number.isInteger(x.limitBreak)&&x.limitBreak>=0&&x.limitBreak<=4,'레벨/돌파/보유 확인 필요');if(x.ownership==='borrowed')borrow++;const rarity=String(t.supports[raw(c.supportId)].rarity).toUpperCase(),base=({'1':20,'2':25,'3':30,R:20,SR:25,SSR:30})[rarity];if(base)need(x.level<=base+5*x.limitBreak,'돌파별 최대 레벨 초과');return {supportId:c.supportId,label:c.label,characterId:c.characterId,type:c.type,ownership:x.ownership,level:x.level,limitBreak:x.limitBreak}});
 need(borrow<=1,'대여 최대 1장');return {scenarioId,deck:out}
}
function acquisition(ds,t,e,target,main,goals,records,manual=[]){
 checkData(ds,t,e);const ch=t.characters[raw(target)],chosen=new Set(main.deck.map(x=>raw(x.supportId))),byId=new Map(records.map(x=>[x.id,x])),tasks=new Map(goals.map(x=>[x.skillId,{...x,prerequisiteFor:[]}]));
 for(const g of goals)for(const pre of g.prerequisites??[]){if(!tasks.has(pre)){const x=byId.get(pre);tasks.set(pre,{skillId:pre,label:x?.name??pre,tier:g.tier,prerequisiteFor:[]})}const x=tasks.get(pre);x.prerequisiteFor.push(g.skillId);if(g.tier==='required')x.tier='required'}
 const approved=new Map();for(const x of manual){need(tasks.has(x.skillId)&&text(x.evidence)&&['scenario','other'].includes(x.kind)&&!approved.has(x.skillId),'추가 경로 근거 필요');if(x.kind==='scenario')need(x.scenarioId===main.scenarioId,'시나리오 불일치');approved.set(x.skillId,x)}
 return [...tasks.values()].map(g=>{const id=raw(g.skillId),rec=byId.get(g.skillId),paths=[],alternatives=[],inheritedOwners=[],warnings=[];
  for(const l of t.skillSources[id]??[]){const [kind,owner]=String(l.owner).split(':');const card=kind==='character'?t.characters[owner]:kind==='support'?t.supports[owner]:null;if(!released(card,t))continue;const edge={owner:l.owner,via:l.via,certainty:kind==='character'&&['skills_innate','skills_unique'].includes(l.via)?'indexed-start':'conditional',evidence:'KR training index'};if(kind==='character'&&owner===raw(target)||kind==='support'&&chosen.has(owner))paths.push(edge);else alternatives.push(edge)}
  const parents=[...new Set(t.inheritanceParents[id]??[])];for(const parent of parents)for(const l of t.skillSources[String(parent)]??[]){const [kind,owner]=String(l.owner).split(':');const card=t.characters[owner];if(kind==='character'&&l.via==='skills_unique'&&released(card,t)&&card.characterId!==ch.characterId)inheritedOwners.push({cardId:cid(owner),parentSkillId:sid(parent),evidence:'indexed gene_version + unique'})}
  const evo=e.shared.evolutions?.[id];if(evo){const base=sid(evo.raw.old);if(evo.KR==='source_listed'&&(evo.owner===target||evo.owner==='scenario:'+main.scenarioId)&&(t.skillSources[raw(base)]??[]).some(x=>x.owner===target||x.owner?.startsWith('support:')&&chosen.has(raw(x.owner))))paths.push({owner:evo.owner,via:'evolution',certainty:'conditional',baseSkillId:base,evidence:'listed evolution + base path; conditions unverified'});else warnings.push('진화 조건/선행 경로 미확인')}
  if(approved.has(g.skillId))paths.push({owner:approved.get(g.skillId).kind,via:'user-reviewed',certainty:'conditional',evidence:approved.get(g.skillId).evidence});
  const isInherited=parents.length>0||!!rec?.payload?.inheritedFrom,isEvolution=!!evo,blocked=!rec||rec.availability==='unreleased'||rec.payload?.conditionConflict===true;
  const status=blocked?'blocked':paths.some(x=>x.certainty==='indexed-start')?'indexed-start':paths.length?'conditional':inheritedOwners.length?'inheritance-required':isInherited||isEvolution?'unverified':'no-indexed-path';
  return {skillId:g.skillId,label:g.label,tier:g.tier,prerequisiteFor:g.prerequisiteFor,availability:rec?.availability??'unknown',status,paths,alternatives,inheritedOwners,isInherited,isEvolution,warnings}
 })
}
function factorDraft(rows){return rows.filter(r=>r.status!=='indexed-start').map(r=>({skillId:r.skillId,label:r.label,priority:r.tier,kind:r.status==='inheritance-required'?'green':r.isInherited||r.isEvolution||r.status==='blocked'?'unknown':'white',decision:'pending',factorId:null,parentCardId:null,stars:null,count:null,evidence:''}))}
function validateFactors(rows,e,goals,confirm){
 need(Array.isArray(goals)&&goals.length<=300,'인자 목록 오류');const map=new Map(rows.map(x=>[x.skillId,x])),catalog=new Map(factorCatalog(e).map(x=>[x.id,x])),seen=new Set();
 const out=goals.map(g=>{const r=g.skillId?map.get(g.skillId):null;need(!g.skillId||r&&r.status!=='indexed-start','인자 대상 오류');const priority=r?.tier??g.priority;need(['required','recommended','optional'].includes(priority)&&['pending','factor','parent','skip'].includes(g.decision),'인자 판정 오류');const k=g.skillId??'factor:'+g.factorId;need(!seen.has(k),'중복 인자');seen.add(k);
 if(g.decision==='factor'){const f=catalog.get(g.factorId);need(f&&f.kind===g.kind&&Number.isInteger(g.stars)&&g.stars>=1&&g.stars<=3&&Number.isInteger(g.count)&&g.count>=1&&g.count<=6&&text(g.evidence),'인자·별수·개수·매핑 근거 필요');need(!r||!r.isInherited&&!r.isEvolution&&r.status!=='blocked'&&g.kind==='white','계승/진화/차단 스킬을 백인자로 대체 금지')}
 if(g.decision==='parent')need(r?.status==='inheritance-required'&&r.inheritedOwners.some(x=>x.cardId===g.parentCardId)&&text(g.evidence),'계승 부모 검토 필요');
 if(g.decision==='skip')need(text(g.evidence)&&(!confirm||priority!=='required'||r?.status==='conditional'),'필수 부족 스킬 제외 불가');
 if(confirm&&priority==='required'){need(g.decision!=='pending','필수 목표 미검토');if(r&&['no-indexed-path','inheritance-required','unverified','blocked'].includes(r.status))need(['factor','parent'].includes(g.decision),'필수 부족 스킬 미해결')}
 return {...g,priority,label:r?.label??catalog.get(g.factorId)?.label??g.label};
 });
 if(confirm)for(const r of rows.filter(x=>x.tier==='required'&&x.status!=='indexed-start'))need(out.some(x=>x.skillId===r.skillId&&x.decision!=='pending'),'필수 스킬 검토 누락: '+r.label);return out
}
export {checkData,factorCatalog,scenarioCatalog,supportCandidates,normalizeDeck,acquisition,factorDraft,validateFactors};

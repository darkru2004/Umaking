// U-tools text evidence only; never a raw skill/effect converter.
function key(s){return String(s??'').normalize('NFKC').replace(/\s+/gu,'').toLowerCase()}

function parseUtools(text){
 const n='[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)', sp='\\s*', sep='\\s*[、,]\\s*';
 const pat=new RegExp(`(${n})${sp}\\[バ\\]${sep}(${n})${sp}\\[バ\\s*\\/\\s*Pt\\](?:${sep}(${n})${sp}[~〜～]${sp}(${n})${sp}\\[バ\\])?(?:${sep}(${n})${sp}%)?`,'gu');
 const normalized=String(text).normalize('NFKC'), rows=[], rejected=[];let end=0;
 for(const m of normalized.matchAll(pat)){
  const prefix=normalized.slice(end,m.index).split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!/^\[Input(?::.*)?\]$/u.test(x));
  const name=prefix.at(-1),label=prefix.at(-2)??null;
  end=m.index+m[0].length;
  if(!name||name.length>160||/^\d|^\[|獲得バ身|スキルを選択/u.test(name)){rejected.push({offset:m.index,reason:'unrecognized name',metric:m[0]});continue}
  rows.push({sourceRow:rows.length+rejected.length+1,name,precedingLabel:label,expectedLengths:Number(m[1]),efficiencyRaw:Number(m[2]),range:m[3]==null?null:[Number(m[3]),Number(m[4])],percentRaw:m[5]==null?null:Number(m[5]),metricRaw:m[0],sourceOffset:m.index});
 }
 return {rows,rejected,metricMatches:rows.length+rejected.length,unparsedEfficiencyMarkers:(normalized.match(/\[バ\s*\/\s*Pt\]/gu)??[]).length-rows.length-rejected.length};
}

function indexSkills(ds){
 if(!['KR','JP'].includes(ds?.server)||!Array.isArray(ds.records))throw Error('P03 normalized dataset required');
 const map=new Map();
 function add(name,id,record,raw,kind){
  if(!name||id==null)return;const k=key(name),items=map.get(k)??new Map(),sid='skill:'+String(id),old=items.get(sid);
  const candidate={skillId:sid,kind,parentId:kind==='inherited'?record.id:null,availability:record.availability??'unknown',conditionConflict:record.payload?.conditionConflict===true,cost:typeof raw.cost==='number'?raw.cost:null};
  if(old){candidate.parentId=null;candidate.availability=old.availability===candidate.availability?candidate.availability:'unknown';candidate.conditionConflict=old.conditionConflict||candidate.conditionConflict;candidate.cost=old.cost===candidate.cost?candidate.cost:null}
  items.set(sid,candidate);map.set(k,items);
 }
 for(const r of ds.records){if(r.kind!=='skill')continue;const p=r.payload?.candidate;if(!p)continue;add(p.jpname,p.id,r,p,'base');const g=p.gene_version;if(g?.id!=null)add(g.jpname??p.jpname,g.id,r,g,'inherited')}
 return map;
}

function linkUtools(parsed,ds,sourceId){
 const idx=indexSkills(ds);return parsed.rows.map(row=>{
  const candidates=[...(idx.get(key(row.name))?.values()??[])].map(c=>({...c,efficiencyCompatible:c.cost>0?Math.abs(row.expectedLengths*100/c.cost-row.efficiencyRaw)<=.012:null}));
  return {...row,rowId:sourceId+':row:'+row.sourceRow,candidates,candidateIds:candidates.map(c=>c.skillId),eligibleCandidateIds:candidates.filter(c=>c.availability!=='unreleased').map(c=>c.skillId),matchStatus:candidates.length===1?'unique_candidate':candidates.length?'ambiguous':'unmatched',resolvedSkillId:null,resolutionEvidence:null,note:row.precedingLabel??null};
 });
}

export {parseUtools,indexSkills,linkUtools};

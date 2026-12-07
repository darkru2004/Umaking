// Import the external Korean generator TSV. No external engine fork.
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
function parseKoreanExport(input,courseId,style){
 const courses={'10105':{name:'삿포로',distance:2600,category:'장거리'},'10807':{name:'교토',distance:2000,category:'중거리'}},styles={runner:['도주','front'],leader:['선행','pace'],betweener:['선입','late'],chaser:['추입','end']};
 const c=courses[courseId],s=styles[style];if(!c||!s)throw Error('unsupported target course/style');
 const lines=String(input).replace(/^\uFEFF/,'').split(/\r?\n/);
 const m=lines.shift().split('\t');if(m.length!==16||!m[0].includes(c.name)||m[1]!=='잔디'||Number(m[2])!==c.distance||m[3]!==c.category||m[5]!==s[0])throw Error('TSV course/style/metadata mismatch');
 const statRaw=m[6].split('/');if(statRaw.length!==5||statRaw.some(x=>!/^\d+$/.test(x)||Number(x)<=0)||!/^\d+$/.test(m[12])||Number(m[12])<1||!m[4]||m.slice(7,12).some(x=>!x))throw Error('missing settings');
 while(lines.length&&lines[0].trim()==='')lines.shift();
 const header=(lines.shift()??'').split('\t');if(new Set(header).size!==header.length||!header.includes('스킬 id')||!header.includes('마신')||!header.some(h=>['스킬명(한섭)','스킬명(한섭 시뮬)'].includes(h)))throw Error('unexpected generator header');
 const rows=[],excluded=[],errors=[];
 for(let i=0;i<lines.length;i++){const line=lines[i];if(!line.trim())continue;const v=line.split('\t');if(v.length!==header.length){errors.push({row:i+1,reason:'column count mismatch'});continue}const raw=Object.fromEntries(header.map((h,j)=>[h,v[j]]));const id=raw['스킬 id']?.trim(),name=raw['스킬명(한섭)']||raw['스킬명(한섭 시뮬)'];const value=raw['마신'];
 if(!/^\d+$/.test(id??'')||!name){excluded.push({row:i+1,reason:'not a single numeric skill identity',raw});continue}
 if(!value?.trim()||!Number.isFinite(Number(value))){errors.push({row:i+1,reason:'invalid effect value'});continue}
 rows.push({sourceRow:i+1,sourceSkillId:id,name,expectedLengths:Number(value),raw,rarity:raw['희귀']??null});
 }
 if(!rows.length||errors.length)throw Error('invalid or empty TSV: '+JSON.stringify(errors.slice(0,10)));
 return {meta:{courseId:'course:'+courseId,strategy:s[1],trackRaw:m[0],surfaceRaw:m[1],distanceM:c.distance,categoryRaw:m[3],groundRaw:m[4],statValues:statRaw.map(Number),statOrder:'source UI order; not adjusted research stats',distanceAptitudeRaw:m[7],surfaceAptitudeRaw:m[8],styleAptitudeRaw:m[9],moodRaw:m[10],uniqueLevelRaw:m[11],configuredTrials:Number(m[12]),laneRaw:m[13],baselineUniqueRaw:m[14],baselineSkillsRaw:m[15],metadataColumns:m},header,rows,excluded};
}
function linkKoreanExport(parsed,ds,sourceId){
 if(ds?.server!=='KR'||!Array.isArray(ds.records))throw Error('KR P03 dataset required');
 const byId=new Map(),key=x=>String(x??'').normalize('NFKC').replace(/\s+/gu,'').replace(/○/gu,'◯').toLowerCase();
 for(const r of ds.records.filter(r=>r.kind==='skill')){
  const p=r.payload?.candidate;
  for(const [g,kind] of [[p,'base'],[p?.gene_version,'inherited']]){
   if(g?.id==null)continue;
   const id='skill:'+g.id,item={id,kind,parentId:kind==='inherited'?r.id:null,availability:r.availability??'unknown',name:g.name_ko??p.name_ko,conflict:r.payload?.conditionConflict===true};
   byId.set(id,[...(byId.get(id)??[]),item]);
  }
 }
 return parsed.rows.map(r=>{
  const id='skill:'+r.sourceSkillId,candidates=byId.get(id)??[],matches=candidates.filter(c=>key(c.name)===key(r.name)||key(c.name)===key(r.raw['스킬명(한섭 시뮬)']));
  return {...r,rowId:sourceId+':row:'+r.sourceRow,candidateIds:candidates.length?[id]:[],candidates,matchStatus:!candidates.length?'unmatched_id':matches.length?'id_and_name_candidate':'id_name_review_required',eligibleCandidateIds:candidates.some(c=>c.availability!=='unreleased')?[id]:[],resolvedSkillId:null,resolutionEvidence:null,efficiencyRaw:null,note:r.raw['비고']??null};
 });
}

const [datasetPath,tsvPath,courseId,style,outArg]=process.argv.slice(2);
if(!outArg)throw Error('node tools/ingest/import_kr_emu.mjs KR_DATASET GENERATOR_TSV COURSE_ID STYLE PRIVATE_OUT');
const out=resolve(outArg);
for(let p=out;;p=dirname(p)){try{await lstat(join(p,'.git'));throw Error('private output outside Git repository required')}catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))throw e}if(dirname(p)===p)break}
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=await readFile(tsvPath),dsBytes=await readFile(datasetPath),ds=JSON.parse(dsBytes);
const parsed=parseKoreanExport(new TextDecoder('utf-8',{fatal:true}).decode(bytes),courseId,style);
const digest=sha(bytes),sourceId='kr-emu-'+courseId+'-'+style+'-'+digest.slice(0,12);
const rows=linkKoreanExport(parsed,ds,sourceId);
const meta={sourceId,sourceUrl:'https://ravenclaw5874.github.io/uma-emu/#/champions-meeting',generatorUrl:'https://github.com/Ravenclaw5874/Auto-Bashin-Table-Generator',retrievedAt:new Date().toISOString(),sourceCreatedAt:null,emulatorRevision:null,generatorRevision:null,generatorFormatEvidence:'406111ff2c347acfaf47f442e0df8e782eb78f2b',generatorVersionEvidence:'3.0.1',fileSHA256:digest,datasetSHA256:sha(dsBytes),rawSettings:parsed.meta,metricCandidate:'time_gain_seconds_times_10',metricVerifiedForThisFile:false,context:{server:'KR',patchId:null,courseId:parsed.meta.courseId,strategy:parsed.meta.strategy,groundCondition:null,weather:null,season:null,stats:null,aptitudes:null,mood:null,baselineSkillIds:null,opponentModel:null,activationModel:null,marginMetric:null,metersPerLength:null},redistribution:'unknown'};
const report={kind:'external-bashin-reference',meta,datasetId:ds.datasetId,datasetPatchId:ds.patchId,rows,excludedRows:parsed.excluded,rejectedRows:[],rawHeader:parsed.header,officialVerified:false,comparisonEligible:false,simulationReady:false,notes:['The source code uses time gain seconds * 10; provenance of imported TSV still needs review. Not equivalent to distance gap / 2.5 m.','Configured trials not necessarily per skill: forced/instant effects and triggers differ.','Multiple variants of one skill ID are preserved as separate source rows. ID/name match is candidate only.']};
await mkdir(out,{recursive:true});
await writeFile(join(out,sourceId+'.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({sourceId,rows:rows.length,excluded:parsed.excluded.length,matchCounts:rows.reduce((o,r)=>(o[r.matchStatus]=(o[r.matchStatus]??0)+1,o),{}),compared:0,mae:null,simulationReady:false},null,2));

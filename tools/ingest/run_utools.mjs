import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseUtools,linkUtools} from './utools_reference.mjs';
const [datasetFile,outDir,...captureFiles]=process.argv.slice(2);
if(!datasetFile||!outDir||!captureFiles.length)throw Error('node tools/ingest/run_utools.mjs KR_DATASET PRIVATE_OUT_DIR CAPTURE_JSON [CAPTURE_JSON...]');
const out=resolve(outDir);
for(let p=out;;p=dirname(p)){try{await lstat(join(p,'.git'));throw Error('private output cannot be inside repository')}catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))throw e}if(dirname(p)===p)break}
const sha=x=>createHash('sha256').update(x).digest('hex');
const dsBytes=await readFile(datasetFile),ds=JSON.parse(dsBytes);
if(ds.server!=='KR')throw Error('KR candidate dataset required for release exclusion');
const styles={runner:'front',leader:'pace',betweener:'late',chaser:'end'},jpStyles={runner:'逃げ',leader:'先行',betweener:'差し',chaser:'追込'},courses={'10105':{name:'札幌',distance:2600},'10807':{name:'京都',distance:2000}};
const summaries=[],seen=new Set();
await mkdir(out,{recursive:true});
for(const capture of captureFiles){
 const bytes=await readFile(capture),bundle=JSON.parse(bytes);
 if(bundle.schema!=='utools-local-capture/1'||!Array.isArray(bundle.pages))throw Error('bad capture format');
 for(const p of bundle.pages){
  const u=new URL(p.sourceUrl),c=courses[p.courseId],style=styles[p.style];
  if(!c||!style||u.protocol!=='https:'||u.hostname!=='xn--gck1f423k.xn--1bvt37a.tools'||u.pathname!=='/race/courses/'+p.courseId+'/effects/'+p.style)throw Error('source identity mismatch');
  if(!p.title?.includes(c.name)||!p.title?.includes(String(c.distance))||!p.title?.includes(jpStyles[p.style])||!Number.isFinite(Date.parse(p.retrievedAt)))throw Error('page title or capture time mismatch');
  const id='utools-'+p.courseId+'-'+p.style;
  if(seen.has(id))throw Error('duplicate page '+id+'; supply only one snapshot per course/style');
  seen.add(id);
  const parsed=parseUtools(p.bodyText),rows=linkUtools(parsed,ds,id);
  const status=rows.reduce((o,r)=>(o[r.matchStatus]=(o[r.matchStatus]??0)+1,o),{});
  const context={server:'JP',patchId:null,courseId:'course:'+p.courseId,strategy:style,groundCondition:null,weather:null,season:null,stats:null,aptitudes:null,mood:null,baselineSkillIds:null,opponentModel:null,activationModel:null,marginMetric:null,metersPerLength:null};
  const completeness={reviewed:false,metricMatches:parsed.metricMatches,rejected:parsed.rejected.length,unparsedEfficiencyMarkers:parsed.unparsedEfficiencyMarkers,reportedMarkers:p.markerCount,zeroRows:!rows.length};
  const report={kind:'external-bashin-reference',meta:{sourceId:id,sourceUrl:p.sourceUrl,retrievedAt:p.retrievedAt,context,sourceRegion:'JP',sourcePatchUnknown:true,license:null,redistribution:'unknown',captureSHA256:sha(bytes),pageTextSHA256:sha(p.bodyText),pageHTMLSHA256:p.html?sha(p.html):null,captureMethod:p.captureMethod},datasetId:ds.datasetId,datasetPatchId:ds.patchId,rows,rejectedRows:parsed.rejected,completeness,officialVerified:false,simulationReady:false,comparisonEligible:false,notes:['Japanese source, KR dataset only for identity candidates','No automatic ID resolution; source row ID is local, not U-tools skill ID','No inferred percent meaning or margin formula','P07 compareTables must remain blocked until independently reviewed context']};
  await writeFile(join(out,id+'.json'),JSON.stringify(report,null,2)+'\n');
  summaries.push({sourceId:id,rows:rows.length,...status,completeness,krUnreleasedOnly:rows.filter(r=>r.candidateIds.length&&!r.eligibleCandidateIds.length).length});
 }
}
const summary={datasetSHA256:sha(dsBytes),pages:summaries,missing:Object.keys(courses).flatMap(c=>Object.keys(styles).map(s=>'utools-'+c+'-'+s)).filter(id=>!seen.has(id)),officialCompared:0,mae:null,simulationReady:false};
await writeFile(join(out,'utools-summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify(summary,null,2));

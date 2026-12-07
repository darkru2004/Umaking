// Data-side immutable remote mirror refresh. No engine or contract conversion.
import {readFile,writeFile,mkdir,rename,lstat} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
function validateMirror(doc,course,style){
 const source='https://xn--gck1f423k.xn--1bvt37a.tools/race/courses/'+course+'/effects/'+style;
 if(doc?.courseId!==Number(course)||doc.style!==style||doc.source!==source||!Number.isFinite(Date.parse(doc.fetchedAt))||!Array.isArray(doc.skills)||doc.whiteCommonCount!==doc.skills.length||!Number.isInteger(doc.rankedCount)||doc.rankedCount<doc.skills.length)throw Error('mirror identity/count mismatch '+course+'/'+style);
 if(!doc.skills.length||new Set(doc.skills.map(x=>x.id)).size!==doc.skills.length||doc.skills.some(x=>!Number.isSafeInteger(x.id)||x.id<1||typeof x.name!=='string'||!x.name.trim()||!Number.isFinite(x.expectedEffect)||!Number.isFinite(x.needSkillPoint)||x.needSkillPoint<0))throw Error('invalid mirror rows '+course+'/'+style);
 return {rows:doc.skills.length,rankedCount:doc.rankedCount,fetchedAt:doc.fetchedAt,missingRanked:doc.rankedCount-doc.skills.length};
}
function mirrorPlan(index,entries,manifest){
 const styles=['runner','leader','betweener','chaser'];
 if(!Array.isArray(index?.courseIds)||!index.courseIds.length||new Set(index.courseIds).size!==index.courseIds.length||index.courseIds.some(x=>!Number.isSafeInteger(x)||x<1))throw Error('invalid course index');
 const all=index.courseIds.flatMap(course=>styles.map(style=>({course,style,path:`data/effects/${course}/${style}.json`})));
 const actual=entries.filter(x=>/^data\/effects\/\d+\/(runner|leader|betweener|chaser)\.json$/.test(x.path));
 const byPath=new Map(actual.map(x=>[x.path,x]));
 const m=manifest.files?.effects;
 if(m?.courseCount!==index.courseIds.length||![all.length,all.length+1].includes(m.fileCount)||actual.length!==all.length||all.some(x=>!byPath.has(x.path)))throw Error('manifest/index/tree coverage mismatch');
 return all.map(x=>({...x,sha:byPath.get(x.path).sha}));
}

const repo='Tsuyuchan-jp/umamusume-data',api='https://api.github.com/repos/'+repo;
const [outArg,...flags]=process.argv.slice(2);
if(!outArg||flags.some(x=>x!=='--priority'))throw Error('node tools/ingest/refresh_utools.mjs PRIVATE_CACHE [--priority]');
const out=resolve(outArg),priority=flags.includes('--priority'),scope=priority?'priority':'all';
for(let p=out;;p=dirname(p)){try{await lstat(join(p,'.git'));throw Error('private cache outside Git repository required')}catch(e){if(!['ENOENT','ENOTDIR'].includes(e.code))throw e}if(dirname(p)===p)break}
const hash=(b,alg='sha256')=>createHash(alg).update(b).digest('hex');
const gitHash=b=>hash(Buffer.concat([Buffer.from('blob '+b.length+'\0'),b]),'sha1');
const get=async(url,limit=4000000)=>{
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000),headers:{'User-Agent':'UMAKING-local-reference-refresh'}});
 if(!r.ok)throw Error('HTTP '+r.status+' '+url);
 const b=Buffer.from(await r.arrayBuffer());if(b.length>limit)throw Error('oversized file');return b;
};
const readJSON=async p=>JSON.parse(await readFile(p,'utf8'));
async function atomic(p,b){await mkdir(dirname(p),{recursive:true});const tmp=p+'.'+process.pid+'.tmp';await writeFile(tmp,b,{flag:'wx'});await rename(tmp,p)}
const previous=await readJSON(join(out,'latest-'+scope+'.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e});
const commit=JSON.parse(await get(api+'/commits/main'));
const revision=commit.sha;if(!/^[a-f0-9]{40}$/.test(revision))throw Error('invalid commit');
const tree=JSON.parse(await get(api+'/git/trees/'+revision+'?recursive=1'));
if(tree.truncated||!Array.isArray(tree.tree))throw Error('truncated tree');
const entries=tree.tree.filter(x=>x.type==='blob');
const byPath=new Map(entries.map(x=>[x.path,x]));
let downloaded=0,reused=0;
const raw='https://raw.githubusercontent.com/'+repo+'/'+revision+'/';
async function blob(path){
 const e=byPath.get(path);if(!e||!/^[a-f0-9]{40}$/.test(e.sha))throw Error('missing tree blob '+path);
 const dest=join(out,'blobs',e.sha+'.json');
 let b=await readFile(dest).catch(e=>{if(e.code==='ENOENT')return null;throw e});
 if(b&&gitHash(b)===e.sha){reused++;return b}
 if(b)throw Error('corrupt cached blob '+path);
 b=await get(raw+path);if(gitHash(b)!==e.sha)throw Error('blob hash mismatch '+path);
 await atomic(dest,b);downloaded++;
 await new Promise(r=>setTimeout(r,350));return b;
}
const manifestBytes=await blob('manifest.json'),manifest=JSON.parse(manifestBytes);
if(manifest.schemaVersion!==1||manifest.files?.effects?.index!=='data/effects/available.json')throw Error('unsupported manifest');
const indexBytes=await blob('data/effects/available.json');
if(hash(indexBytes)!==manifest.files.effects.sha256)throw Error('index SHA256 mismatch');
const all=mirrorPlan(JSON.parse(indexBytes),entries,manifest);
const plan=priority?all.filter(x=>[10105,10807].includes(x.course)):all;
if(priority&&plan.length!==8)throw Error('priority courses missing');
const pages=[];
for(const x of plan){
 const bytes=await blob(x.path),doc=JSON.parse(bytes);
 pages.push({...x,...validateMirror(doc,x.course,x.style),sha256:hash(bytes),cachePath:'blobs/'+x.sha+'.json',subset:'white-common'});
}
const report={schema:'utools-mirror-cache/1',revision,scope,manifestVersion:manifest.datasetVersion,manifestGeneratedAt:manifest.generatedAt,manifestSHA256:hash(manifestBytes),indexSHA256:hash(indexBytes),checkedAt:new Date().toISOString(),pages,availableFiles:all.length,availableCourses:new Set(all.map(x=>x.course)).size,rows:pages.reduce((a,x)=>a+x.rows,0),rankedCount:pages.reduce((a,x)=>a+x.rankedCount,0),fullRankedCoverage:false,sourceRegion:'JP',patchId:null,comparisonEligible:false,simulationReady:false,redistribution:'unknown',downloaded,reused,previousRevision:previous?.revision??null};
await atomic(join(out,'snapshots',revision+'-'+scope+'.json'),JSON.stringify(report,null,2)+'\n');
await atomic(join(out,'latest-'+scope+'.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({revision,scope,files:pages.length,available:all.length,rows:report.rows,rankedCount:report.rankedCount,downloaded,reused,fullRankedCoverage:false},null,2));

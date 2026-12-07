// Local-only research benchmark: related sources, not independent validation.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const [folder,sourcePath,gamePath,outPath]=process.argv.slice(2);
if(!outPath)throw Error('node compare_related_utools.cjs PRIVATE_SIM_DIR UTOOLS_JSON GAMETORA_SKILLS PRIVATE_REPORT.json');
for(let p=path.resolve(path.dirname(outPath));;p=path.dirname(p)){if(fs.existsSync(path.join(p,'.git')))throw Error('Private report must stay outside Git');if(path.dirname(p)===p)break;}
const read=p=>JSON.parse(fs.readFileSync(p));const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const enginePath=path.resolve(folder,'engine.js');
if(hash(enginePath)!=='055b3ec2780c2a29ccaa9f0dc6b2a042ff1afb21403835fd827ba4f02c78fb94')throw Error('Unreviewed external engine; do not execute');
const B=require(enginePath),sim=read(path.join(folder,'simdata.json')),catalog=read(path.join(folder,'skills.json')),u=read(sourcePath),gt=read(gamePath);
if(u.schema!=='utools-public-flight/1'||u.course.id!==10105||u.typeId!=='runner')throw Error('Unsupported benchmark source');
const original=read(path.join(folder,'config.json'));
const C={...original,tr:'삿포로',cn:'잔디 2600m',field:12,se:'겨울',n:100};
const courses=sim.courses.filter(x=>x.tr===C.tr&&x.n===C.cn&&x.d===u.course.distance&&x.tid===u.course.raceTrackId&&x.gd===u.course.ground&&x.rot===u.course.turn);if(courses.length!==1)throw Error('Ambiguous course');
const cat=new Map(catalog.map(x=>[String(x.id),x]));if(cat.size!==catalog.length)throw Error('Duplicate catalog IDs');
const gene=new Map();for(const x of gt){const id=x.gene_version?.id;if(id!=null)gene.set(String(id),[...(gene.get(String(id))??[]),String(x.id)]);}
const ctx=B.courseCtx(courses[0]);B.setField(C.field);
const env={raw:C,se:4,we:1,gc:1},base=B.baseline(ctx,C,0);const rows=[];
for(const urow of u.rankedSkills){const id=String(urow.id),parents=gene.get(id)??[];const candidates=[];
 if(sim.sk[id]&&cat.has(id))candidates.push({kind:'base-id',key:id,blocks:sim.sk[id],wiz:cat.get(id).at==='지능 확률'});
 for(const p of parents)if(sim.inh[p]&&cat.has(p))candidates.push({kind:'gene-parent-id',key:'g'+p,blocks:sim.inh[p].blocks,wiz:cat.get(p).at==='지능 확률'});
 const row={id:urow.id,source:urow.expectedEffect,match:candidates.length===1?candidates[0].kind:candidates.length?'ambiguous':'unmatched',conditional:null,mcMean:null,why:null};
 if(candidates.length===1){const q=candidates[0];const x=B.evalSkill(q.blocks,ctx,0,env,base.base,base.cfg,base.cfgStat,ctx.D);row.conditional=Number.isFinite(x.v)?x.v:null;row.why=x.why??null;if(row.conditional!==null){const m=B.mcSkill(q.blocks,ctx,0,env,base.base,base.cfg,base.cfgStat,ctx.D,{n:C.n,wiz:q.wiz,key:q.key});row.mcMean=Number.isFinite(m?.avg)?m.avg:null;}}
 rows.push(row);
}
const stats=k=>{const p=rows.filter(x=>Number.isFinite(x.source)&&Number.isFinite(x[k]));const n=p.length;if(!n)return {n,mae:null,bias:null,within025:0};return {n,mae:p.reduce((s,x)=>s+Math.abs(x[k]-x.source),0)/n,bias:p.reduce((s,x)=>s+x[k]-x.source,0)/n,within025:p.filter(x=>Math.abs(x[k]-x.source)<=.25).length};};
const summary={rows:rows.length,matchCounts:rows.reduce((o,x)=>(o[x.match]=(o[x.match]??0)+1,o),{}),conditional:stats('conditional'),mcMean:stats('mcMean'),baselineSeconds:base.base.time,sourceBaselineSeconds:u.defaultVt.at(-1)?.[0]??null};
const report={schema:'related-source-probe/1',sourceURL:u.sourceUrl,sourceDateModified:u.sourceDateModified,hashes:{engine:hash(enginePath),simdata:hash(path.join(folder,'simdata.json')),catalog:hash(path.join(folder,'skills.json')),source:hash(sourcePath),gametora:hash(gamePath),config:hash(path.join(folder,'config.json'))},config:C,summary,rows,independent:false,identicalSettingsVerified:false,comparisonEligible:false,patchId:null,officialCompared:0,officialMAE:null,simulationReady:false};fs.writeFileSync(outPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(summary,null,2));

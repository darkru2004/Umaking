import {runJ01,conditionAst} from './bridge.mjs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const path=resolve(process.argv[2]??'core/race-benchmark.mjs'),engine=await import(pathToFileURL(path).href);
const b=await readFile(path),engineRevision=createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const fixture=engine.fixture(),source={key:'synthetic',sha256:'0'.repeat(64)};
const geometry={id:1,length:2000,terrain:1,corners:[{start:700,end:1200}],straights:[{start:0,end:700},{start:1200,end:2000}],slopes:[{start:300,end:500,slope:20000},{start:500,end:700,slope:-20000}],phases:[],laps:[],noMansLand:[],terrainChanges:[]};
const group={base_time:30000,condition:'running_style==2&slope==1',effects:[{type:27,value:1500}]};
const input={dataset:{schemaVersion:'0.1.0',datasetId:'fixture:j01',server:'KR',patchId:null,records:[{id:'course:1',kind:'course',payload:{geometry,distanceUnit:'m',issues:[]}},{id:'skill:1',kind:'skill',payload:{candidate:{id:1,activation:1,condition_groups:[group]}}}]},courseId:'course:1',skillId:'skill:1',courseReview:{recordId:'course:1',gradeDivisor:10000,geometryVerified:true,expectedSlopes:geometry.slopes,evidence:'synthetic',source},skillReview:{recordId:'skill:1',sourceVerified:true,target:'self',durationScale:'distance/1000',maxActivations:1,activationModel:'explicit-research-probability',activationProbability:1,cooldownPolicy:'single-activation-only',expectedGroup:group,evidence:'synthetic',source},runner:{mode:'benchmark',statsKind:'adjusted-research',stats:fixture.stats,strategy:'pace'},rules:fixture.rules,seed:42,trials:4,engineRevision};
const r=runJ01(input,engine);
if(r.normalizedSkill.effects[0].durationS!==6||r.simulationReady!==false||r.result.marginLengths!==null)throw Error('fixture failed');
if(JSON.stringify(r)!==JSON.stringify(runJ01(input,engine)))throw Error('non deterministic');
for(const s of ['order<=3','phase_random==1','slope==3','phase==3','slope==1@phase==1']){let failed=false;try{conditionAst(s)}catch{failed=true}if(!failed)throw Error('unsupported accepted '+s)}
console.log('J01 fixture and unsupported guards passed');

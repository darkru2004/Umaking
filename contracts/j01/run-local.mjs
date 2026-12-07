// Local-only source-file bridge. Does not write source data or output files.
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {runJ01} from './bridge.mjs';
const [manifestFile,courseFile,skillFile,engineFile,reviewFile]=process.argv.slice(2);
if(![manifestFile,courseFile,skillFile,engineFile,reviewFile].every(Boolean))throw Error('node contracts/j01/run-local.mjs MANIFEST COURSES KR_SKILLS ENGINE REVIEW');
const load=async path=>JSON.parse(await readFile(path,'utf8'));
const manifest=await load(manifestFile),config=await load(reviewFile);
async function checked(file,key,review){
 const bytes=await readFile(file),sha=createHash('sha256').update(bytes).digest('hex');
 const prefix=manifest[key];
 if(typeof prefix!=='string'||!(/^[a-f0-9]{8,64}$/).test(prefix)||!sha.startsWith(prefix)||review?.source?.key!==key||review.source.sha256!==sha)throw Error('source hash mismatch: '+key);
 return JSON.parse(bytes.toString('utf8'));
}
const courses=await checked(courseFile,'racetracks',config.courseReview),skills=await checked(skillFile,'ko/skills',config.skillReview);
const matchingCourses=courses.flatMap(t=>t.courses).filter(c=>'course:'+c.id===config.courseId),matchingSkills=skills.filter(s=>'skill:'+s.id===config.skillId);
if(matchingCourses.length!==1||matchingSkills.length!==1)throw Error('missing/ambiguous actual source record');
const engineBytes=await readFile(engineFile),sha=createHash('sha1').update('blob '+engineBytes.length+'\0').update(engineBytes).digest('hex');
if(config.engineRevision!==sha)throw Error('engine blob mismatch');
const engine=await import(pathToFileURL(resolve(engineFile)).href);
const dataset={schemaVersion:'0.1.0',server:'KR',patchId:null,simulationReady:false,datasetId:'research:ko-skill-'+manifest['ko/skills']+'-course-'+manifest.racetracks,records:[{id:config.courseId,kind:'course',availability:'unknown',payload:{distanceUnit:'m',geometry:matchingCourses[0],issues:[]}},{id:config.skillId,kind:'skill',availability:'unknown',payload:{candidate:matchingSkills[0]}}]};
console.log(JSON.stringify(runJ01({...config,dataset},engine),null,2));

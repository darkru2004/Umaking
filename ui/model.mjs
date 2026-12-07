
import {newArchive,validateArchive,sessionSummary} from '../records/archive.mjs';
const copy=x=>JSON.parse(JSON.stringify(x));
const text=x=>typeof x==='string'?x.trim():'';
const nullable=x=>text(x)||null;
const nn=x=>x===''||x===null||x===undefined?null:Number(x);
const id=()=>globalThis.crypto.randomUUID();
const now=()=>new Date().toISOString();
const list=x=>text(x)?text(x).split(/[,\n]/).map(s=>s.trim()).filter(Boolean):null;
const emptyContext=(server='KR')=>({server,patchId:null,datasetId:null,courseId:null,courseLabel:null,distanceM:null,surface:null,direction:null,weather:null,ground:null,season:null,fieldSize:null});
const freshArchive=()=>newArchive(id(),now());
function assertDataset(d){
 if(!d||d.type!=='dataset'||d.schemaVersion!=='0.1.0'||!['KR','JP'].includes(d.server)||!text(d.datasetId)||!Array.isArray(d.records)||!Array.isArray(d.sources)||!(d.patchId===null||typeof d.patchId==='string'))throw Error('P03 dataset JSON 형식이 아님');
 const ids=new Set();for(const r of d.records){if(!r||!text(r.id)||!text(r.kind)||!text(r.name)||ids.has(r.id)||!['released','unreleased','unknown'].includes(r.availability))throw Error('데이터 ID/상태 오류 또는 중복');ids.add(r.id)}
 return d;
}
function searchDataset(d,{query='',kind='',availability='',offset=0,limit=40}={}){
 const q=query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
 const rows=(d?.records??[]).filter(r=>(!kind||r.kind===kind)&&(!availability||r.availability===availability)&&q.every(w=>(r.name+' '+r.id).normalize('NFKC').toLowerCase().includes(w)));
 return {total:rows.length,rows:rows.slice(offset,offset+limit)};
}
function assertReport(x){
 if(!x||x.type!=='umakingResearchReport'||x.schemaVersion!=='0.2.0'||x.server!=='KR'||x.patchId!==null||x.simulationReady!==false||x.purpose!=='benchmark'||x.externalComparison?.compared!==0||x.externalComparison?.mae!==null||!Array.isArray(x.rows)||!Number.isInteger(x.trials)||x.trials<1||x.trials>1000||x.rows.some(r=>typeof r.skillId!=='string'||!['research_calculated','blocked'].includes(r.status)||(r.status==='research_calculated'&&(!Number.isFinite(r.expectedLengths)||!Number.isFinite(r.activationRate)||r.activationRate<0||r.activationRate>1))))throw Error('지원하지 않는 연구 결과');
 return x;
}
function makeRecord(kind,f,a,recordId=id()){
 const context={...emptyContext(f.server||'KR'),courseId:nullable(f.courseId),courseLabel:nullable(f.courseLabel),distanceM:nn(f.distanceM),surface:nullable(f.surface),direction:nullable(f.direction),weather:nullable(f.weather),ground:nullable(f.ground),season:nullable(f.season),fieldSize:nn(f.fieldSize),patchId:nullable(f.patchId),datasetId:nullable(f.datasetId)};
 const notes=text(f.notes);
 if(kind==='builds'){
  const stats=Object.fromEntries(['speed','stamina','power','guts','wisdom'].map(k=>[k,nn(f[k])]));
  const aptitudes=Object.fromEntries(['surface','distance','strategy'].map(k=>[k,nullable(f['apt_'+k])]));
  return {id:recordId,characterId:nullable(f.characterId),characterLabel:text(f.characterLabel),server:context.server,patchId:context.patchId,datasetId:context.datasetId,trainedOn:nullable(f.trainedOn),scenarioId:nullable(f.scenarioId),stats:Object.values(stats).every(x=>x===null)?null:stats,aptitudes:Object.values(aptitudes).every(x=>x===null)?null:aptitudes,strategy:nullable(f.strategy),skillIds:f.skillsComplete?list(f.skillIds)??[]:list(f.skillIds),skillLabels:list(f.skillLabels),skillsComplete:!!f.skillsComplete,evaluation:nn(f.evaluation),supportIds:list(f.supportIds),parentBuildIds:list(f.parentBuildIds),notes};
 }
 if(kind==='events')return {id:recordId,gameEventId:nullable(f.gameEventId),mode:f.mode,title:text(f.title),startsOn:nullable(f.startsOn),endsOn:nullable(f.endsOn),context,status:f.status,notes};
 if(kind==='sessions'){
  const e=a.events.find(e=>e.id===f.eventId);
  if(f.eventId&&!e)throw Error('대회 없음');
  return {id:recordId,eventId:e?.id??null,kind:f.kind,title:text(f.title),startedAt:nullable(f.startedAt),context:e?copy(e.context):context,sampling:f.sampling,split:f.split,plan:nullable(f.plan),notes};
 }
 if(kind==='races'){
  const session=a.sessions.find(s=>s.id===f.sessionId);if(!session)throw Error('세션 선택 필요');
  const raw=Array.isArray(f.entries)?f.entries:[];
  if(!raw.length)throw Error('출전마 최소 1개 필요');
  const entries=raw.map((v,i)=>{
   const b=a.builds.find(b=>b.id===v.buildId);if(v.buildId&&!b)throw Error('육성마 없음');
   return {slotId:v.slotId||'slot:'+(i+1),buildId:b?.id??null,characterId:b?.characterId??nullable(v.characterId),characterLabel:b?.characterLabel??nullable(v.characterLabel),own:!!v.own,teamId:nullable(v.teamId),strategy:nullable(v.strategy)||b?.strategy||null,condition:nullable(v.condition),rank:nn(v.rank),finishTimeS:nn(v.finishTimeS),marginFromWinnerLengths:nn(v.marginFromWinnerLengths),points:nn(v.points)};
  });
  return {id:recordId,sessionId:session.id,observedAt:nullable(f.observedAt),round:nullable(f.round),context:copy(session.context),rosterComplete:!!f.rosterComplete,resultComplete:!!f.resultComplete,outcome:f.outcome,entries,notes};
 }
 if(kind==='competitions')return {id:recordId,eventId:text(f.eventId),recordedAt:nullable(f.recordedAt),buildIds:Array.isArray(f.buildIds)?f.buildIds:list(f.buildIds)??[],division:nullable(f.division),stage:nullable(f.stage),placement:nn(f.placement),titleAwarded:nullable(f.titleAwarded),points:nn(f.points),racesPlayed:nn(f.racesPlayed),racesWon:nn(f.racesWon),notes};
 throw Error('지원하지 않는 기록');
}
function changeArchive(a,schema,kind,record,remove=false){
 if(!['events','builds','sessions','races','competitions','predictions'].includes(kind))throw Error('잘못된 기록 유형');
 const next=copy(a),index=next[kind].findIndex(v=>v.id===record.id);
 if(remove){if(index<0)throw Error('기록 없음');next[kind].splice(index,1)}
 else if(index<0)next[kind].push(record);else next[kind][index]=record;
 next.updatedAt=now();const errors=validateArchive(next,schema);if(errors.length)throw Error(errors.slice(0,5).join('\n'));return next;
}
function archiveSummary(a){const own=a.races.flatMap(r=>r.outcome==='completed'?r.entries.filter(e=>e.own&&e.rank!==null):[]);return {events:a.events.length,builds:a.builds.length,races:a.races.length,ownKnown:own.length,ownWins:own.filter(e=>e.rank===1).length,cmWins:a.competitions.filter(c=>a.events.find(e=>e.id===c.eventId)?.mode==='CM'&&c.placement===1).length,lohMax:Math.max(-1,...a.competitions.filter(c=>a.events.find(e=>e.id===c.eventId)?.mode==='LOH'&&c.points!==null).map(c=>c.points))};}
export {copy,emptyContext,freshArchive,assertDataset,searchDataset,assertReport,makeRecord,changeArchive,archiveSummary,sessionSummary};

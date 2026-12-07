export function newArchive(archiveId,updatedAt){return {type:"umakingArchive",schemaVersion:"0.1.0",archiveId,updatedAt,events:[],builds:[],sessions:[],races:[],competitions:[],predictions:[]};}

export function validateArchive(a,schema){
 const errors=[]; const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 function check(v,s,path){
  if(s.$ref){check(v,schema.$defs[s.$ref.split("/").at(-1)],path);return;}
  if(s.anyOf){const start=errors.length;for(const x of s.anyOf){check(v,x,path);if(errors.length===start)return;errors.length=start;}errors.push(path+": invalid alternative");return;}
  if(own(s,"const")&&v!==s.const)errors.push(path+": wrong constant");
  if(s.enum&&!s.enum.includes(v))errors.push(path+": invalid enum");
  if(s.type==="null"){if(v!==null)errors.push(path+": expected null");return;}
  if(s.type==="object"){if(!v||typeof v!=="object"||Array.isArray(v)){errors.push(path+": expected object");return;}for(const k of s.required??[])if(!own(v,k))errors.push(path+"."+k+": missing");for(const k of Object.keys(v)){if(own(s.properties??{},k))check(v[k],s.properties[k],path+"."+k);else if(s.additionalProperties===false)errors.push(path+"."+k+": unknown field");}return;}
  if(s.type==="array"){if(!Array.isArray(v)){errors.push(path+": expected array");return;}if(v.length<(s.minItems??0))errors.push(path+": too few items");v.forEach((x,i)=>check(x,s.items,path+"["+i+"]"));return;}
  if(s.type==="string"){if(typeof v!=="string"){errors.push(path+": expected string");return;}if(v.length<(s.minLength??0)||s.pattern&&!new RegExp(s.pattern).test(v))errors.push(path+": invalid string");if(s.format==="date"&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))errors.push(path+": invalid date");if(s.format==="date-time"&&(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(v)||!Number.isFinite(Date.parse(v))))errors.push(path+": invalid timestamp");return;}
  if(s.type==="boolean"&&typeof v!=="boolean")errors.push(path+": expected boolean");
  if(s.type==="number"||s.type==="integer"){if(typeof v!=="number"||!Number.isFinite(v)||s.type==="integer"&&!Number.isInteger(v)||v<(s.minimum??-Infinity)||v>(s.maximum??Infinity))errors.push(path+": invalid number");}
 }
 check(a,schema,"archive");if(errors.length)return errors;
 const kinds=["events","builds","sessions","races","competitions","predictions"];
 const maps={};for(const k of kinds){maps[k]=new Map();for(const x of a[k]){if(maps[k].has(x.id))errors.push(k+": duplicate "+x.id);maps[k].set(x.id,x);}}
 const get=(k,id,label)=>{const v=maps[k].get(id);if(!v)errors.push(label+": missing "+k+" "+id);return v;};
 const agrees=(x,y,fields,label)=>{for(const f of fields)if(x[f]!=null&&y[f]!=null&&x[f]!==y[f])errors.push(label+": conflicting "+f);};
 const contextFields=["server","patchId","datasetId","courseId","distanceM","surface","direction"];
 for(const e of a.events)if(e.startsOn&&e.endsOn&&e.startsOn>e.endsOn)errors.push(e.id+": event date order");
 for(const b of a.builds){if(b.skillsComplete&&b.skillIds===null)errors.push(b.id+": complete skills require IDs");for(const p of b.parentBuildIds??[])if(p===b.id)errors.push(b.id+": self parent");}
 for(const s of a.sessions){if(s.eventId){const e=get("events",s.eventId,s.id);if(e){agrees(s.context,e.context,contextFields,s.id);if(s.kind!=="ROOM"&&s.kind!==e.mode)errors.push(s.id+": event mode mismatch");}}if(s.split!=="none"&&(s.kind!=="ROOM"||s.sampling!=="controlled"||!s.plan))errors.push(s.id+": calibration/holdout requires controlled ROOM and plan");}
 for(const r of a.races){const s=get("sessions",r.sessionId,r.id);if(s)agrees(r.context,s.context,contextFields,r.id);const slots=new Set();const size=r.context.fieldSize;let ranked=0;
 for(const e of r.entries){if(slots.has(e.slotId))errors.push(r.id+": duplicate slot");slots.add(e.slotId);if(e.rank!==null){ranked++;if(size!==null&&e.rank>size)errors.push(r.id+": rank outside field");}if(e.buildId){const b=get("builds",e.buildId,r.id);if(b){agrees(b,r.context,["server"],r.id);agrees(b,e,["characterId"],r.id);}}}
 if(size!==null&&r.entries.length>size)errors.push(r.id+": too many entries");
 if(r.rosterComplete&&(size===null||r.entries.length!==size))errors.push(r.id+": complete roster count mismatch");
 if(r.resultComplete&&(!r.rosterComplete||ranked!==r.entries.length||r.outcome!=="completed"||!r.entries.some(e=>e.rank===1)))errors.push(r.id+": incomplete declared result");
 }
 for(const x of a.competitions){const e=get("events",x.eventId,x.id);for(const id of x.buildIds){const b=get("builds",id,x.id);if(b&&e)agrees(b,e.context,["server"],x.id);}if(x.racesWon!==null&&x.racesPlayed!==null&&x.racesWon>x.racesPlayed)errors.push(x.id+": wins exceed races");}
 for(const p of a.predictions){const s=get("sessions",p.sessionId,p.id);if(s)agrees(p,s.context,["server","patchId","datasetId"],p.id);const slots=new Set(), runners=new Set();for(const x of p.slotMap){if(slots.has(x.slotId)||runners.has(x.runnerId))errors.push(p.id+": duplicate mapping");slots.add(x.slotId);runners.add(x.runnerId);}const seen=new Set();for(const v of p.probabilities){if(seen.has(v.runnerId)||!runners.has(v.runnerId))errors.push(p.id+": invalid probability runner");seen.add(v.runnerId);const ranks=new Set();let total=0;for(const q of v.rankProbabilities){if(ranks.has(q.rank)||q.rank>runners.size)errors.push(p.id+": invalid rank distribution");ranks.add(q.rank);total+=q.probability;}if(ranks.size!==runners.size||Math.abs(total-1)>1e-6||Math.abs((v.rankProbabilities.find(q=>q.rank===1)?.probability??-1)-v.winRate)>1e-6)errors.push(p.id+": incomplete/inconsistent probability distribution");}if(seen.size!==runners.size)errors.push(p.id+": missing runner probabilities");if(new Set(p.raceIds).size!==p.raceIds.length)errors.push(p.id+": duplicate race link");for(const id of p.raceIds){const r=get("races",id,p.id);if(!r)continue;if(r.sessionId!==p.sessionId)errors.push(p.id+": cross-session race link");agrees(p,r.context,["server","patchId","datasetId"],p.id);if(r.rosterComplete&&(r.entries.length!==slots.size||r.entries.some(e=>!slots.has(e.slotId))))errors.push(p.id+": roster mapping mismatch");if(p.protocol==="pre_registered"&&(!r.observedAt||Date.parse(p.recordedAt)>Date.parse(r.observedAt)))errors.push(p.id+": not demonstrably pre-registered");}}
 return errors;
}

export function sessionSummary(a,id){const races=a.races.filter(r=>r.sessionId===id&&r.outcome==="completed");const byBuild=new Map();for(const r of races){for(const e of r.entries){if(!e.own||!e.buildId)continue;const x=byBuild.get(e.buildId)??{buildId:e.buildId,entries:0,rankKnown:0,wins:0,top3:0,rankTotal:0,pointsKnown:0,pointsTotal:0};x.entries++;if(e.rank!==null){x.rankKnown++;x.wins+=Number(e.rank===1);x.top3+=Number(e.rank<=3);x.rankTotal+=e.rank;}if(e.points!==null){x.pointsKnown++;x.pointsTotal+=e.points;}byBuild.set(e.buildId,x);}}return {sessionId:id,completedRaces:races.length,completeResults:races.filter(r=>r.resultComplete).length,builds:[...byBuild.values()].map(x=>({...x,winRate:x.rankKnown?x.wins/x.rankKnown:null,top3Rate:x.rankKnown?x.top3/x.rankKnown:null,meanRank:x.rankKnown?x.rankTotal/x.rankKnown:null,meanPoints:x.pointsKnown?x.pointsTotal/x.pointsKnown:null}))};}

export function comparisonEligibility(a,predictionId){
 const p=a.predictions.find(x=>x.id===predictionId);if(!p)return {eligible:[],excluded:[],reason:"prediction not found"};const s=a.sessions.find(x=>x.id===p.sessionId);const builds=new Map(a.builds.map(b=>[b.id,b]));const eligible=[],excluded=[];
 for(const id of p.raceIds){const r=a.races.find(x=>x.id===id);const reasons=[];if(!s||s.kind!=="ROOM"||s.sampling!=="controlled"||s.split==="none"||!s.plan)reasons.push("not controlled calibration/holdout");
 if(!r||!r.rosterComplete||!r.resultComplete||r.outcome!=="completed"){reasons.push("incomplete race");}else{
  if(!r.context.courseId||!r.context.patchId||!r.context.datasetId||r.context.server!==p.server||r.context.patchId!==p.patchId||r.context.datasetId!==p.datasetId)reasons.push("missing/mismatched version or course");
  if(!r.context.weather||!r.context.ground||!r.context.season)reasons.push("missing race conditions");
  if(!s||["server","patchId","datasetId","courseId","weather","ground","season","fieldSize"].some(k=>s.context[k]===null||r.context[k]!==s.context[k]))reasons.push("session/race conditions not fixed");
  if(r.entries.some(e=>{const b=builds.get(e.buildId);return !b||!b.characterId||!b.stats||Object.values(b.stats).some(v=>v===null)||!b.aptitudes||Object.values(b.aptitudes).some(v=>v===null)||!b.skillsComplete||b.skillIds===null||!e.strategy||!e.condition;}))reasons.push("incomplete runner snapshots");
  if(r.entries.some(e=>!p.slotMap.some(m=>m.slotId===e.slotId)))reasons.push("missing slot mapping");
  if(s?.split==="holdout"&&(p.protocol!=="pre_registered"||!r.observedAt||Date.parse(p.recordedAt)>Date.parse(r.observedAt)))reasons.push("holdout prediction not pre-registered");
 }
 if(reasons.length)excluded.push({raceId:id,reasons});else eligible.push(id);
 }
 return {eligible,excluded,reason:"structural eligibility only; independent protocol and input equivalence audit still required"};
}

export function importArchive(json,schema){const a=JSON.parse(json);const errors=validateArchive(a,schema);if(errors.length)throw new Error(errors.join("\n"));return a;}

export function exportArchive(a,schema){const errors=validateArchive(a,schema);if(errors.length)throw new Error(errors.join("\n"));return JSON.stringify(a,null,2)+"\n";}

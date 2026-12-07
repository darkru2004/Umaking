import {rankCandidateTeams,exploreStats,compareSkills} from './strategy-research.mjs';
import {runTeamResearch} from '../apps/multi-research.mjs';
function ok(v,m){if(!v)throw Error(m)}
function rejects(fn){let caught=false;try{fn()}catch{caught=true}ok(caught,'must reject')}
const styles=['front','pace','late','end'];
const mk=(id,strategy,stamina=1250)=>({id,characterId:id,name:id,strategy,displayed:{speed:1500,stamina,power:1200,guts:800,wisdom:1100},mood:'normal',aptitudes:{surface:'A',distance:'A',strategy:'A'},skillIds:[]});
const candidates=styles.map((s,i)=>mk('own:'+i,s));
const patterns=[['front','front','front','front','pace','pace','late','late','end'],['front','pace','pace','pace','pace','pace','late','end','end'],['front','pace','late','late','late','end','end','end','end']];
const fields=patterns.map((p,i)=>({id:'field:'+i,weight:1,ground:['firm','good','soft'][i],runners:p.map((s,j)=>mk('opp:'+i+':'+j,s,1150))}));
const input={eventMode:'LOH',base:{purpose:'benchmark',patchId:null,source:'fixture',trials:2,rankPoints:[100,80,60,50,40,30,20,10,0,0,0,0]},pointEvidence:'synthetic',fields,seeds:[42],gateOffsets:[0,1],maxRaces:200};
const fake=(q,mode)=>{
 const own=q.runners.filter(r=>r.own),val=own.reduce((n,r)=>n+r.displayed.stamina/100+r.skillIds.length*2+(r.strategy==='front'&&q.ground==='firm'?10:0),0);
 return {type:'umakingTeamResearch',purpose:'benchmark',patchId:null,simulationReady:false,eventMode:mode,seed:q.seed,trials:q.trials,course:{id:'fixture',distanceM:2000,terrain:'turf',source:'fixture'},engineRevision:'test',multiRevision:'test',profileRevision:'test',datasetId:null,team:{teamWin:.2,expectedTop3:1,expectedPoints:val},distribution:{seed:q.seed,trials:q.trials,runners:q.runners.map(r=>({id:r.id,sampleCount:q.trials,winRate:.1,meanRank:5,meanFinishTimeS:100,winRateInterval:{low:0,high:1}}))}};
};
const team=candidates.slice(0,3);
export function tests(){
 const checks=[];const t=(v,m)=>{ok(v,m);checks.push(m)};
 const res=rankCandidateTeams({...input,candidates},fake);
 t(res.status==='research'&&res.evaluated===4&&res.calls===24&&res.races===72,'team counts and race budget');
 t(res.results.every(r=>r.fields.length===3&&r.robust>=r.worst&&r.robust<=r.mean&&r.maxRegret>=0),'robustness and regret');
 t(res.styleRecommendations.length===4,'style grouping');
 t(JSON.stringify(res)===JSON.stringify(rankCandidateTeams({...input,candidates},fake)),'deterministic output');
 const duplicate={...candidates[3],characterId:candidates[0].characterId};
 t(rankCandidateTeams({...input,candidates:[...team,duplicate]},fake).duplicateCharacterTeams===2,'same-character exclusion');
 rejects(()=>rankCandidateTeams({...input,fields:[fields[0],{...fields[0],id:'another'},fields[2]],candidates},fake));checks.push('distinct opponent compositions');
 rejects(()=>rankCandidateTeams({...input,maxRaces:71,candidates},fake));checks.push('budget fail closed');
 rejects(()=>rankCandidateTeams({...input,target:'sapporo2600',candidates},fake));checks.push('fixture cannot claim Sapporo');
 rejects(()=>rankCandidateTeams({...input,pointEvidence:null,candidates},fake));checks.push('LoH score evidence');
 const fail=rankCandidateTeams({...input,candidates},(q,m)=>{if(q.runners.some(r=>r.own&&r.id==='own:3'))throw Error('unsupported');return fake(q,m)});
 t(fail.status==='partial'&&fail.evaluated===1&&!fail.optimalWithinTestedSet,'partial not optimal');
 const stats=exploreStats({...input,team,runnerId:team[0].id,grids:{stamina:[950,1250,1400]},maxFieldLoss:0,jointProfiles:[{id:'j',displayed:{...team[0].displayed,stamina:1400,speed:1450}}]},fake);
 t(stats.targets[0].minimumTested===1250&&stats.joint.length===1,'stat target and joint sweep');
 const skill=compareSkills({...input,team,runnerId:team[0].id,budget:200,options:[{id:'a',skillIds:['s:a'],cost:100,evidence:'test'},{id:'b',skillIds:['s:b'],cost:200,evidence:'test'},{id:'c',skillIds:['s:c'],cost:300,evidence:'test'},{id:'d',skillIds:['s:d'],cost:100,evidence:'test',requires:['s:missing']}]},fake);
 t(skill.results[0].id==='a'&&skill.results[0].per100SP===2&&skill.excluded.length===2,'SP marginal efficiency and constraints');
 const cm={...input,eventMode:'CM',base:{purpose:'benchmark',patchId:null,source:'fixture',trials:1},fields:fields.map(f=>({...f,runners:f.runners.slice(0,6)})),gateOffsets:[0],maxRaces:40};
 const actual=rankCandidateTeams({...cm,candidates},runTeamResearch);
 t(actual.status==='research'&&actual.evaluated===4&&actual.races===24&&actual.simulationReady===false,'actual T04 CM fixture');
 return {checks,passed:checks.length}
}
console.log(JSON.stringify(tests(),null,2));

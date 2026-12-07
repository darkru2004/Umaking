// Private local T04 dataset/config input; no game data in this file.
import {runStrategyResearch} from './strategy-research.mjs';
import {readFileSync} from 'node:fs';
const [path]=process.argv.slice(2);
if(!path){console.error('node apps/run-sapporo-strategy.mjs PRIVATE_T04_JSON');process.exit(2)}
const privateInput=JSON.parse(readFileSync(path,'utf8'));
const styles=['front','pace','late','end'];
const mk=(id,strategy,stamina=1250)=>({id,characterId:id,name:id,strategy,displayed:{speed:1500,stamina,power:1200,guts:800,wisdom:1100},mood:'normal',aptitudes:{surface:'A',distance:'A',strategy:'A'},skillIds:[]});
const candidates=styles.map((s,i)=>mk('own:'+i,s));
const patterns=[['front','front','front','front','pace','pace','late','late','end'],['front','pace','pace','pace','pace','pace','late','end','end'],['front','pace','late','late','late','end','end','end','end']];
const fields=patterns.map((p,i)=>({id:['front','pace','rear'][i],weight:1,ground:['firm','good','soft'][i],runners:p.map((s,j)=>mk('opp:'+['front','pace','rear'][i]+':'+j,s,1150))}));
const input={target:'sapporo2600',eventMode:'LOH',base:{...privateInput,purpose:'benchmark',patchId:null,source:'reviewed',trials:2,rankPoints:[100,80,60,50,40,30,20,10,0,0,0,0]},pointEvidence:'synthetic pilot score, NOT official LoH scoring',fields,seeds:[42,20261207],gateOffsets:[0],maxRaces:400,worstWeight:.5};
const teams=runStrategyResearch('T05.teams',{...input,candidates});
if(teams.status!=='research'||!teams.results.length){console.log(JSON.stringify({teams},null,2));process.exitCode=1;}
else{
 const team=teams.results[0].team.map(r=>candidates.find(c=>c.id===r.id)),runnerId=team[0].id;
 const stats=runStrategyResearch('T05.stats',{...input,team,runnerId,grids:{stamina:[950,1100,1250,1400]},maxFieldLoss:10});
 const options=[{id:'middle',skillIds:['skill:202792'],cost:160,evidence:'listed base SP, no discounts; local reviewed skill only'},{id:'finish',skillIds:['skill:210292'],cost:200,evidence:'listed base SP, no discounts; local reviewed skill only'},{id:'both',skillIds:['skill:202792','skill:210292'],cost:360,evidence:'sum of listed base SP'}];
 const skills=runStrategyResearch('T05.skills',{...input,team,runnerId,budget:360,options});
 console.log(JSON.stringify({teams,stats,skills},null,2));
}

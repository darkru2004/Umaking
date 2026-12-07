import {optimizeSupports,optimizeSkills,buildTrainingPlan,estimateAttempts,buildForesight,planBudget} from './training-plans.mjs';
function check(v,m){if(!v)throw Error(m)}
async function testPlanning(){
 const t={server:"KR",asOf:"2026-12-07",characters:{target:{characterId:"T",availability:"source_released",releaseDate:"2020-01-01"},future:{characterId:"X",availability:"source_scheduled",releaseDate:"2027-01-01"}},supports:Object.fromEntries(Array.from({length:7},(_,i)=>["s"+i,{characterId:"c"+i,type:"speed",availability:"source_released",releaseDate:"2020-01-01",skills:{hint:i===0?["x"]:[]}}]))};
 const profiles=Array.from({length:7},(_,i)=>({profileId:"p"+i,cardId:"s"+i,borrowed:i>=5,level:30,limitBreak:0,scenarioId:"sc",evidence:"synthetic",metrics:{speed:i}}));
 const d=optimizeSupports({training:t,targetCardId:"target",scenarioId:"sc",profiles,goals:["speed"],weights:{speed:1},requiredSkills:["x"]});
 check(d.eligible===2&&d.results[0].profiles.includes("p6")&&!d.results[0].profiles.includes("p5"),"deck");
 const s=optimizeSkills({budget:100,options:[{skillId:"a",cost:30,value:2,evidence:"test"},{skillId:"b",cost:60,value:7,requires:["a"],evidence:"test"},{skillId:"c",cost:70,value:8,evidence:"test"}]});
 check(s.results[0].value===10&&s.results[0].skillIds.join("")==="ac","skill budget");
 const p=buildTrainingPlan({targetCardId:"target",scenarioId:"sc",targets:{stats:{speed:1500}},current:{stats:{speed:1000}},deck:d,skills:s});check(p.gaps[0].gap===500&&p.forecast===null,"training plan");
 check(estimateAttempts({probability:.5,confidence:.95,evidence:"test"}).attemptsForConfidence===5,"attempts");
 const f=buildForesight({training:t,extra:{asOf:t.asOf,KR:{predictions:{"char_cards:future":{raw:{release_date:"2027-01-02"}}}}},until:"2027-02-01"});check(f.cards[0].status==="conflict"&&f.cards[0].date===null,"prediction conflict");
 const projects=[{id:"a",date:"2026-12-08",cost:80,priority:10,status:"official-confirmed",evidence:"test"},{id:"b",date:"2026-12-10",cost:80,priority:5,status:"official-confirmed",evidence:"test"},{id:"c",date:"2026-12-10",cost:0,priority:99,status:"estimated",evidence:"test"}];
 const b=planBudget({asOf:t.asOf,until:"2026-12-31",balance:100,reserve:30,income:[{date:"2026-12-09",amount:50,evidence:"test"}],projects});check(b.results[0].selected.join("")==="b"&&b.excluded[0].id==="c","dated budget");
 let cycle=false;try{optimizeSkills({budget:1,options:[{skillId:"a",cost:0,value:0,evidence:"t",requires:["b"]},{skillId:"b",cost:0,value:0,evidence:"t",requires:["a"]}]})}catch{cycle=true}check(cycle,"cycle gate");
 return "7 planning cases passed";
}
console.log(await testPlanning());

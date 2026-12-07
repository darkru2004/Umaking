// P06 optional research adjustment; J01 raw data conversion remains external.
function adjustResearchStats({displayed,mood,aptitudes,surface,ground,thresholdStats,passiveBonuses={},scenarioBonus=0},profile){
 const fail=m=>{throw Error("P06 stats: "+m)},check=(v,min,max,n)=>{if(!Number.isFinite(v)||v<min||v>max)fail(n);return v};
 if(profile?.id!=="p06-stats-candidate-v1"||profile.certified!==false||!profile.evidence)fail("explicit research profile");
 const names=["speed","stamina","power","guts","wisdom"],grades=["S","A","B","C","D","E","F","G"],moods={great:1.04,good:1.02,normal:1,bad:.98,awful:.96},grounds=["firm","good","soft","heavy"],gi=grounds.indexOf(ground);
 if(!Object.hasOwn(moods,mood)||!["turf","dirt"].includes(surface)||gi<0||!aptitudes||!["distance","surface","strategy"].every(k=>grades.includes(aptitudes[k])))fail("invalid mood/ground/aptitude");
 if(!Array.isArray(thresholdStats)||thresholdStats.length>2||new Set(thresholdStats).size!==thresholdStats.length||thresholdStats.some(k=>!names.includes(k)))fail("explicit reviewed threshold stats");
 check(scenarioBonus,0,0,"career bonus not allowed in multiplayer");
 for(const k of Object.keys(passiveBonuses))if(!names.includes(k))fail("unknown passive stat");
 const clamp=x=>Math.max(1,Math.min(2000,x)),base={},final={};
 for(const k of names){const x=check(displayed?.[k],1,5000,k),bonus=check(passiveBonuses[k]??0,-500,500,"passive "+k);base[k]=clamp((Math.min(x,1200)+Math.max(0,x-1200)*.5)*moods[mood]);final[k]=clamp(base[k]+bonus)}
 const factor=thresholdStats.length?1+thresholdStats.reduce((s,k)=>s+Math.min(4,Math.ceil(base[k]/300))*.05,0)/thresholdStats.length:1;
 const groundSpeed=gi===3?-50:0,groundPower=(surface==="turf"?[0,-50,-50,-50]:[-100,-50,-100,-100])[gi],style=[1.1,1,.85,.75,.6,.4,.2,.1][grades.indexOf(aptitudes.strategy)];
 final.speed=clamp(base.speed*factor+groundSpeed+(passiveBonuses.speed??0));
 final.power=clamp(base.power+groundPower+(passiveBonuses.power??0));
 final.wisdom=clamp(base.wisdom*style+(passiveBonuses.wisdom??0));
 final.baseWisdom=base.wisdom;
 const coefficients={distanceSpeed:[1.05,1,.9,.8,.6,.4,.2,.1][grades.indexOf(aptitudes.distance)],distanceAccel:[1,1,1,1,1,.6,.5,.4][grades.indexOf(aptitudes.distance)],surfaceAccel:[1.05,1,.9,.8,.7,.5,.3,.1][grades.indexOf(aptitudes.surface)],groundHP:(surface==="turf"?[1,1,1.02,1.02]:[1,1,1.01,1.02])[gi]};
 return {statsKind:"adjusted-research",stats:final,baseStats:base,coefficients,courseSpeedFactor:factor,profileId:profile.id,simulationReady:false,assumptions:["Community-derived candidate, not KR-certified; no raw course threshold ID decoding","No integer client rounding; passive additions after base and course/ground modifiers","Explicit threshold mapping and passive amounts require external review"]};
}

function makeResearchRules(base,{strategy,courseDistanceM,adjustment,advancedSpurt=true}){
 const profiles={front:{target:[1,.98,.962],accel:[1,1,.996],hp:.95},pace:{target:[.978,.991,.975],accel:[.985,1,.996],hp:.89},late:{target:[.93,.998,.994],accel:[.975,1,1],hp:1},end:{target:[.931,1,1.02],accel:[.945,1,.967],hp:.995},runaway:{target:[1.063,.962,.95],accel:[1.17,.94,.956],hp:.86}};
 if(base?.certified!==false||!Object.hasOwn(profiles,strategy)||!Number.isFinite(courseDistanceM)||courseDistanceM<800||courseDistanceM>5000||adjustment?.simulationReady!==false)throw Error("research rule profile required");
 const b=20-(courseDistanceM-2000)/1000;
 return {...base,...profiles[strategy],...adjustment.coefficients,id:"p06-candidate-v2:"+strategy+":"+courseDistanceM,certified:false,spurtModel:advancedSpurt?"candidate-list-v2":"legacy",dashEndSpeed:.85*b,starvedTarget:.85*b+Math.sqrt(200*adjustment.stats.guts)*.001,minimumSpeedAfterDash:true};
}

function tests(){
 const p={id:"p06-stats-candidate-v1",certified:false,evidence:"community formula comparison"},a={displayed:{speed:1600,stamina:1200,power:1500,guts:600,wisdom:1000},mood:"normal",aptitudes:{distance:"S",surface:"A",strategy:"S"},surface:"turf",ground:"firm",thresholdStats:[]};
 const check=(v,m)=>{if(!v)throw Error(m)};let n=0;const t=(v,m)=>{check(v,m);n++};
 const x=adjustResearchStats(a,p);t(x.stats.speed===1400,"1200 soft cap");t(x.stats.power===1350,"power cap");t(x.stats.wisdom===1100&&x.stats.baseWisdom===1000,"wit separation");t(x.coefficients.distanceSpeed===1.05,"distance S");
 t(adjustResearchStats({...a,ground:"heavy"},p).stats.speed===1350,"ground speed");t(adjustResearchStats({...a,surface:"dirt"},p).stats.power===1250,"ground power");t(adjustResearchStats({...a,thresholdStats:["power"]},p).courseSpeedFactor===1.2,"threshold");
 t(adjustResearchStats({...a,passiveBonuses:{speed:60}},p).stats.speed===1460,"green after cap");t(adjustResearchStats({...a,mood:"great"},p).stats.speed===1456,"mood");let bad=false;try{adjustResearchStats({...a,thresholdStats:[3]},p)}catch{bad=true}t(bad,"raw threshold rejected");
 return {checks:n,example:x};
}
export {adjustResearchStats,makeResearchRules,tests};

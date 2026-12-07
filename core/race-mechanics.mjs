// T05-B: opt-in mechanics; normalized SI only. No raw skill decoder.
// Community parameter-derived formulas, not certified KR rules.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=(x,a,b,n)=>{if(!Number.isFinite(x)||x<a||x>b)throw Error("T05 invalid "+n);return x};
const styles=["runaway","front","pace","late","end"];
function rushProbability(w,reduction=0){finite(w,1,100000,"wisdom");finite(reduction,0,1,"rush reduction");return clamp((6.5/Math.log10(.1*w+1))**2/100-reduction,0,1)}
function validateMechanics(p){
 if(p===undefined)return null;
 if(p?.id!=="t05-candidate-v1"||p.certified!==false||typeof p.evidence!=="string"||!p.evidence.trim())throw Error("T05 explicit research mechanics profile required");
 for(const k of ["rush","charge","staminaContest","reposition","conserve","secureLead","pursuit"])if(typeof p[k]!=="boolean")throw Error("T05 explicit flag "+k);
 finite(p.powerForCharge,1,5000,"unhalved reviewed power");finite(p.staminaForContest,1,5000,"unhalved reviewed stamina");
 finite(p.rushChanceReduction??0,0,1,"rush reduction");finite(p.chargeSecondsNeeded,0,120,"charge threshold");finite(p.chargeReleaseSeconds,.01,20,"release duration");finite(p.repositionNearM,0,100,"near range");finite(p.repositionGapScale,0,10,"gap scale");finite(p.repositionRollScale,0,10,"roll scale");finite(p.conserveChanceScale,0,10,"conserve scale");finite(p.reserveFactor,1,2,"HP reserve");finite(p.contestRandomFactor,.9,1.1,"contest random factor");
 return p;
}
function candidateMechanics({powerForCharge,staminaForContest,evidence="synthetic parameter-derived candidate",...overrides}={}){
 return validateMechanics({id:"t05-candidate-v1",certified:false,evidence,rush:true,charge:true,staminaContest:true,reposition:true,conserve:true,secureLead:true,pursuit:true,powerForCharge,staminaForContest,rushChanceReduction:0,chargeSecondsNeeded:3,chargeReleaseSeconds:3,repositionNearM:5,repositionGapScale:1,repositionRollScale:1,conserveChanceScale:1,reserveFactor:1.0375,contestRandomFactor:1,...overrides});
}
function initMechanics(p,stats,strategy,seed,random){
 p=validateMechanics(p);if(!p)return null;
 const draw=random(seed,"t05:rush"),willRush=p.rush&&draw()<rushProbability(stats.wisdom,p.rushChanceReduction??0),rushSection=1+Math.floor(draw()*8),styleDraw=draw();
 const rushStyle=strategy==="pace"?"front":strategy==="late"?(styleDraw<.75?"front":"pace"):strategy==="end"?(styleDraw<.7?"front":styleDraw<.9?"pace":"late"):strategy;
 return {p,willRush,rushSection,rushStyle,rushDraw:draw,competitionDraw:random(seed,"t05:competition"),reserveDraw:random(seed,"t05:reserve"),rushStart:null,rushUntil:0,rushNext:Infinity,rushed:false,rushSeconds:0,rushCount:0,chargeS:0,chargeUsed:false,chargeUntil:0,chargeAccel:0,chargeActivity:1,contestBoost:0,contestCount:0,conserving:false,conserveCount:0,conserveSeconds:0,nextConserve:0,nextCompetition:0,competitionUntil:0,competitionBoost:0,competitionKind:null,repositionCount:0,secureLeadCount:0,competitionHp:0,pursuitId:null,pursuitSeconds:0};
}
function tickRush(m,{t,section,hp},emit){
 if(!m)return;
 if(t>=m.competitionUntil)m.competitionKind=null;
 if(m.willRush&&m.rushStart===null&&section>=m.rushSection&&hp>0){m.rushStart=t;m.rushed=true;m.rushUntil=t+12;m.rushNext=t+3;m.rushCount++;emit("rushedStart",{section,positionStyle:m.rushStyle,until:m.rushUntil});}
 if(m.rushed){while(t+1e-9>=m.rushNext&&m.rushNext<m.rushUntil){m.rushNext+=3;if(m.rushDraw()<.55){m.rushUntil=t;break;}}if(t+1e-9>=m.rushUntil||hp<=0){m.rushed=false;emit("rushedEnd",{});}}
}
function extendRush(m,seconds,t,emit){if(m?.rushed){m.rushUntil+=seconds;emit("rushedExtended",{seconds,until:m.rushUntil});}}
function recoverMechanics(m,emit){if(m?.conserving){m.conserving=false;emit("staminaConserveEnd",{reason:"recovery"});}}
function mechanicsFields(m){return {rushed:!!m?.rushed,conserving:!!m?.conserving,charged:!!m&&m.p.charge&&m.p.powerForCharge>1200&&m.chargeS>=m.p.chargeSecondsNeeded,staminaContest:!!m?.contestCount,repositioning:m?.competitionKind==="reposition",securingLead:m?.competitionKind==="secureLead",pursuing:!!m?.pursuitId}}
function fullSpurt(E,d,b,stats,r){const late=E.target(b,stats.speed,2,r);return Math.max(late,(late+.01*b)*r.spurtSpeedFactor+Math.sqrt(500*stats.speed)*r.distanceSpeed*.002+Math.pow(450*stats.guts,.597)*.0001)}
function distanceType(d){return d<=1400?0:d<=1800?1:d<=2400?2:3}
function spendFactor(d){return d<=1800?.3:d<=2100?.5:d<=2200?.8:d<=2400?1:d<=2600?1.1:1.2}
function tickMechanics(m,{t,h,d,x,v,hp,b,stats,r,strategy,dash,sprint,plan,positionMode="normal",lead=false,pack=null},E,emit){
 const result={targetDelta:0,accelDelta:0,hpMultiplier:1,hpCost:0};
 if(!m)return result;const p=m.p,sec=Math.min(23,Math.floor(x/d*24)),end=2*d/3,late=E.target(b,stats.speed,2,r),max=fullSpurt(E,d,b,stats,r);
 if(m.rushed){result.hpMultiplier=1.6;m.rushSeconds+=h;}
 if(p.charge&&!m.chargeUsed&&p.powerForCharge>1200&&!dash&&x<end&&hp>0){if(m.rushed||lead){m.chargeS=Math.max(0,m.chargeS-h);m.chargeActivity=Math.min(m.chargeActivity,m.rushed?.8:.98);}else if(positionMode==="normal"||positionMode==="paceDown")m.chargeS+=h;}
 if(p.charge&&sprint&&!m.chargeUsed){m.chargeUsed=true;if(p.powerForCharge>1200&&m.chargeS>=p.chargeSecondsNeeded&&strategy!=="runaway"){const coef={front:[1,1,1,1],pace:[.7,.8,.8,.8],late:[.75,.7,.875,1],end:[.7,.75,.86,.9]}[strategy]?.[distanceType(d)]??0;m.chargeAccel=Math.sqrt((p.powerForCharge-1200)*130)*.001*coef*m.chargeActivity;m.chargeUntil=t+p.chargeReleaseSeconds;emit("powerRelease",{accelMps2:m.chargeAccel,chargedSeconds:m.chargeS,until:m.chargeUntil});}}
 if(t<m.chargeUntil&&hp>0)result.accelDelta+=m.chargeAccel;
 if(p.staminaContest&&!m.contestCount&&d>2100&&p.staminaForContest>1200&&sprint&&plan?.targetMps>=max-1e-6&&v>=max-.05&&hp>0){const factor=d<=2200?.5:d<=2400?1:d<=2600?1.2:1.5;m.contestBoost=Math.sqrt(p.staminaForContest-1200)*.0085*factor*p.contestRandomFactor;m.contestCount=1;emit("staminaContest",{speedMps:m.contestBoost});}
 if(sprint&&hp>0)result.targetDelta+=m.contestBoost;
 const inMiddle=sec>=10&&sec<=14&&hp>0&&!dash;
 if(!inMiddle){if(m.conserving){m.conserving=false;emit("staminaConserveEnd",{reason:"windowEnd"});}m.competitionUntil=0;m.competitionKind=null;}
 if(inMiddle&&pack){
  const needed=(Math.max(0,end-x)*E.drain(E.target(b,stats.speed,1,r),b,stats.guts,1,r)/E.target(b,stats.speed,1,r)+Math.max(0,d-Math.max(x,end)-r.spurtReserveM)*E.drain(max,b,stats.guts,2,r)/max)*p.reserveFactor;
  if(p.conserve&&!m.conserving&&t>=m.nextConserve){m.nextConserve=t+2;if(hp<needed&&m.reserveDraw()<clamp(.3*(stats.wisdom/1000+stats.wisdom**.03)*p.conserveChanceScale,0,1)){m.conserving=true;m.competitionKind=null;m.competitionUntil=0;m.conserveCount++;emit("staminaConserveStart",{estimatedRequiredHp:needed});}}
  if(m.conserving)m.conserveSeconds+=h;
  if(t>=m.competitionUntil)m.competitionKind=null;
  if(!m.conserving&&!m.competitionKind&&t>=m.nextCompetition){
   m.nextCompetition=t+2;
   const gaps={runaway:0,front:0,pace:2.5,late:5,end:10},far=pack.gapLeaderM>gaps[strategy]*(1+.0008*(d-1000))*p.repositionGapScale&&pack.rank>1;
   const peers=pack.neighbors.filter(q=>Math.abs(q.gapM)<=p.repositionNearM),same=peers.filter(q=>q.strategy===strategy).length,near=peers.length>0;
   const repositionRoll=clamp((far?stats.wisdom/2500:near?(stats.guts/3000)*(1+peers.length*.2+same*.1):0)*p.repositionRollScale,0,1);
   const lone=(strategy==="front"||strategy==="runaway")&&!pack.neighbors.some(q=>q.strategy===strategy&&Math.abs(q.gapM)<=10);
   const table={runaway:{front:2,pace:7,late:8,end:8},front:{pace:4,late:8,end:8},pace:{late:5,end:6},late:{end:3},end:{}};
   const threatened=pack.neighbors.some(q=>q.gapM<=0&&table[strategy]?.[q.strategy]!==undefined&&-q.gapM<table[strategy][q.strategy]+.0003*(d+1000));
   let boost=0,cost=0,kind=null;
   if(p.reposition&&(far||near)&&m.competitionDraw()<repositionRoll){kind="reposition";boost=(Math.sqrt(stats.power/1500)*2+(stats.guts/3000)**.2)*.1*({front:.8,runaway:.2}[strategy]??1)*(lone?(strategy==="runaway"?2:1.1):1);cost=20*(( {front:1.2,runaway:1.5}[strategy]??1)*spendFactor(d)+(far?0:.5));}
   else if(p.secureLead&&threatened&&m.competitionDraw()<clamp(.2*stats.wisdom/1000,0,1)){kind="secureLead";boost=Math.sqrt(stats.guts/2000)*.3*({runaway:.2,late:.8}[strategy]??1)*(lone?(strategy==="runaway"?7:2):1);cost=20*({runaway:1.2,pace:.8,late:.8}[strategy]??1)*spendFactor(d);}
   if(kind&&hp>cost){m.competitionKind=kind;m.competitionBoost=boost;m.competitionUntil=t+2;m.nextCompetition=t+3;m.competitionHp+=cost;result.hpCost=cost;if(kind==="reposition")m.repositionCount++;else m.secureLeadCount++;emit(kind,{speedMps:boost,hpCost:cost,until:m.competitionUntil});}
  }
  if(!m.conserving&&m.competitionKind&&t<m.competitionUntil)result.targetDelta+=m.competitionBoost;
 }
 if(p.pursuit&&pack&&hp>0&&!dash){const q=pack.neighbors.filter(q=>q.gapM>=1&&q.gapM<=Math.min(20,pack.visionM??20)&&(q.laneGap??0)<=(q.gapM/(pack.visionM??20)*11.5+2)/2&&v>q.v&&q.gapM/(v-q.v)<15).sort((a,b)=>a.gapM-b.gapM||a.gate-b.gate)[0];const id=q?.id??null;if(id!==m.pursuitId){m.pursuitId=id;emit(id?"pursuitStart":"pursuitEnd",id?{targetId:id}:{});}if(id)m.pursuitSeconds+=h;}
 return result;
}
function mechanicsSummary(m){return m?{rushCount:m.rushCount,rushSeconds:m.rushSeconds,chargedSeconds:m.chargeS,powerReleaseAccelMps2:m.chargeAccel,staminaContestCount:m.contestCount,staminaContestSpeedMps:m.contestBoost,conserveCount:m.conserveCount,conserveSeconds:m.conserveSeconds,repositionCount:m.repositionCount,secureLeadCount:m.secureLeadCount,competitionHp:m.competitionHp,pursuitSeconds:m.pursuitSeconds}:null}
function naturalExpiry(active,t){let delta=0;const kept=[],groups=new Map();for(const e of active){if(e.until>t+1e-9){kept.push(e);continue;}if(e.kind==="naturalSpeed"){if(e.group===undefined)delta+=e.amount;else{const old=groups.get(e.group);if(old===undefined||Math.abs(e.amount)>Math.abs(old))groups.set(e.group,e.amount);}}}for(const x of groups.values())delta+=x;return {active:kept,delta};}
function validateExtraEffect(e,multi=false){
 if(!["naturalSpeed","rushExtend","laneChangeSpeedMps","visionM"].includes(e.kind))return false;
 if(e.kind==="rushExtend"){if(!multi||e.target===undefined||e.target==="self"||e.durationS!==undefined||e.group!==undefined)throw Error("rushExtend requires opponent target and seconds");finite(e.amount,.01,30,"rush extension");}
 else {if(e.target!==undefined&&e.target!=="self")throw Error("extra motion effect self only");if(!multi&&["laneChangeSpeedMps","visionM"].includes(e.kind))throw Error("multi-only navigation effect");finite(e.amount,.000001,e.kind==="visionM"?50:e.kind==="laneChangeSpeedMps"?2:20,"extra effect amount");finite(e.durationS,.000001,600,"extra duration");if(e.group!==undefined)throw Error("extra effect group unsupported");}
 return true;
}
export {validateExtraEffect,rushProbability,validateMechanics,candidateMechanics,initMechanics,tickRush,extendRush,recoverMechanics,mechanicsFields,tickMechanics,mechanicsSummary,naturalExpiry};

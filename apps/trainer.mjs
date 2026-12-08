import {evaluateRunner,rankTeams,reviewResearchReport,assessTargets} from '../optimizer/race-analysis.mjs';
import {optimizeParents,planGrandparents} from '../optimizer/inheritance.mjs';
import {optimizeSupports,optimizeSkills,buildTrainingPlan,estimateAttempts,buildForesight,planBudget} from '../optimizer/training-plans.mjs';

// Private local data in, plain JSON out. UI calls these functions; no engine formulas here.
export async function analyze(action,input,{engine}={}){
 switch(action){
  case 'B06.targets': {const {makeTargetExperiment,runTargetExperiment}=await import('../optimizer/project-targets.mjs');const {runStrategyResearch}=await import('./strategy-research.mjs');return runTargetExperiment(makeTargetExperiment(input),q=>runStrategyResearch('T05.stats',q));}
  case 'T07.externalRank': case 'T07.externalPlan': {const {runExternalRecommendation}=await import('./external-recommend.mjs');return runExternalRecommendation(action,input);}
  case 'T05.teams': case 'T05.stats': case 'T05.skills': {const {runStrategyResearch}=await import('./strategy-research.mjs');return runStrategyResearch(action,input);}
  case 'P12.research': case 'P13.research': {const {runTeamResearch}=await import('./multi-research.mjs');return runTeamResearch(input,action==='P12.research'?'CM':'LOH');}
  case 'P09.evaluate': return evaluateRunner({...input,engine});
  case 'P09.targets': return assessTargets(input);
  case 'P09.research': return reviewResearchReport(input.report);
  case 'P10.parents': return optimizeParents(input);
  case 'P10.grandparents': return planGrandparents(input);
  case 'P10.attempts': return estimateAttempts(input);
  case 'P11.deck': return optimizeSupports(input);
  case 'P11.skills': return optimizeSkills(input);
  case 'P11.plan': return buildTrainingPlan(input);
  case 'P12.cm': return rankTeams({...input,engine,eventMode:'CM'});
  case 'P13.loh': return rankTeams({...input,engine,eventMode:'LOH'});
  case 'P14.timeline': return buildForesight(input);
  case 'P14.budget': return planBudget(input);
  default: throw Error('Unknown trainer action: '+action);
 }
}

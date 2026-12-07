import {runTeamResearch} from './multi-research.mjs';
import {rankCandidateTeams,exploreStats,compareSkills} from '../optimizer/strategy-research.mjs';
export function runStrategyResearch(action,input){
 switch(action){
  case 'T05.teams': return rankCandidateTeams(input,runTeamResearch);
  case 'T05.stats': return exploreStats(input,runTeamResearch);
  case 'T05.skills': return compareSkills(input,runTeamResearch);
  default: throw Error('Unknown T05 action: '+action);
 }
}

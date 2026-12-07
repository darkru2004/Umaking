import {loadReference} from './utools-public-reference.mjs';
import {rankExternalSkills,buildExternalPlan} from '../optimizer/external-recommend.mjs';
import {optimizeSkills,optimizeSupports,buildTrainingPlan} from '../optimizer/training-plans.mjs';
import {optimizeParents} from '../optimizer/inheritance.mjs';
const style={front:'runner',pace:'leader',late:'betweener',end:'chaser'};
export async function runExternalRecommendation(action,input){
 const remote=input.reference==null;
 const reference=remote?await loadReference(String(input.context?.courseId??'').replace(/^course:/,''),style[input.context?.strategy]):input.reference;
 const args={...input,reference};
 const result=action==='T07.externalRank'?rankExternalSkills(args):action==='T07.externalPlan'?buildExternalPlan(args,optimizeSkills,buildTrainingPlan,optimizeSupports,optimizeParents):null;
 if(!result)throw Error('Unknown T07-4 action');
 if(remote)result.provenance.integrity='Pinned U-tools Git blob SHA1 verified by loadReference';
 return result;
}

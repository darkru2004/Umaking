import {readFileSync} from 'node:fs';
import {optimizeParents} from '../optimizer/inheritance.mjs';
const [trainingPath,extraPath,rosterPath]=process.argv.slice(2);
if(!trainingPath||!extraPath||!rosterPath){console.error('node apps/inheritance.mjs TRAINING_JSON TRAINING_EXTRA_JSON ROSTER_JSON');process.exit(2);}
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const roster=read(rosterPath);
const result=optimizeParents({...roster,training:read(trainingPath),extra:read(extraPath),mode:'research'});
console.log(JSON.stringify(result,null,2));

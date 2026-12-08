import {validateBundle} from './data-folder.mjs';
const keys=["ko/skills","skills","racetracks","racetracks_extended","ko/layout_data","ko/events/champions-meeting","ko/events/league-of-heroes","static/skill_conditions","static/skill_condition_values","static/skill_effect_values","character-cards","support-cards","support_effects","ko/db-files/succession_relation","ko/db-files/succession_relation_member","db-files/succession_relation","db-files/succession_relation_member","factors","evolutions","scenarios","static/scenario_factors","ko/foresight/timeline","ko/foresight/predicted_releases"],sha='a'.repeat(64),date='2026-12-07';
const records=[{id:'character:1',kind:'character',availability:'released'},{id:'support:2',kind:'support',availability:'unknown'},{id:'skill:3',kind:'skill',availability:'unreleased'}];
const data={KR:{server:'KR',asOf:date+'T00:00:00+09:00',patchId:null,records},training:{server:'KR',asOf:date,patchId:null,characters:{1:{}},supports:{2:{}}},extra:{asOf:date,patchId:null,shared:{},KR:{}},JP:{server:'JP',asOf:date+'T00:00:00+09:00',patchId:null,records},jpTraining:{server:'JP',asOf:date,patchId:null,characters:{1:{}},supports:{2:{}}}};
const manifest={type:'umakingDataBundle',version:1,asOf:date,patchCertified:false,manifestSha256:sha,sourceSetSha256:sha,sources:Object.fromEntries(keys.map(k=>[k,sha])),files:Object.fromEntries(['kr-dataset.json','kr-training.json','training-extra.json','jp-dataset.json','jp-training.json'].map(k=>[k,{sha256:sha,bytes:1}]))};
const tests=[];function check(n,x){if(!x)throw Error(n);tests.push(n)}function reject(n,fn){let ok=false;try{fn()}catch{ok=true}check(n,ok)}
check('legacy not certified',!validateBundle(data).verifiedBundle);
check('bundle metadata and count',validateBundle(data,manifest).sourceCount===23);
check('unknown release kept unknown',validateBundle(data,manifest).byKind.support.unknown===1);
reject('missing training',()=>validateBundle({...data,training:null}));
reject('mixed as-of',()=>validateBundle({...data,extra:{...data.extra,asOf:'2026-12-06'}}));
reject('mixed patch',()=>validateBundle({...data,training:{...data.training,patchId:'x'}}));
reject('mismatched card IDs',()=>validateBundle({...data,training:{...data.training,characters:{99:{}}}}));
reject('missing JP pair',()=>validateBundle({...data,jpTraining:null}));
reject('missing JP bundle',()=>validateBundle({...data,JP:null,jpTraining:null},manifest));
reject('fake source identity',()=>validateBundle(data,{...manifest,sources:{...Object.fromEntries(keys.slice(1).map(k=>[k,sha])),fake:sha}}));
reject('missing output hash',()=>validateBundle(data,{...manifest,files:{...manifest.files,'kr-dataset.json':{bytes:1}}}));
reject('false patch certification',()=>validateBundle(data,{...manifest,patchCertified:true}));
console.log(JSON.stringify({passed:tests.length,tests}));

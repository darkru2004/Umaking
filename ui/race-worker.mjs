import {analyze} from '../apps/trainer.mjs';
self.onmessage=async e=>{try{const {action,input}=e.data;if(!['P12.research','P13.research','T05.teams','T05.stats','T05.skills','B06.targets'].includes(action))throw Error('research actions only');const result=await analyze(action,input);self.postMessage({ok:true,result})}catch(err){self.postMessage({ok:false,error:String(err.message??err)})}};

import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {analyze} from './trainer.mjs';
const [action,inputPath,enginePath]=process.argv.slice(2);
if(!action||!inputPath){console.error('node apps/run-trainer.mjs ACTION PRIVATE_INPUT_JSON [PRODUCT_ENGINE_MODULE]');process.exit(2);}
try{
 const input=JSON.parse(readFileSync(inputPath,'utf8'));
 const engine=enginePath?(await import(pathToFileURL(resolve(enginePath)).href)).default:undefined;
 console.log(JSON.stringify(await analyze(action,input,{engine}),null,2));
}catch(e){console.error(e.message);process.exitCode=1;}

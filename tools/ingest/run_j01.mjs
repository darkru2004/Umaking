// Local integration runner. Requires separately checked out P03 data and P06/P07 modules.
import {readFile,writeFile,mkdir,lstat} from "node:fs/promises";
import {resolve,dirname,join} from "node:path";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
import {makePlan} from "./j01_adapter.mjs";
const [datasetPath,enginePath,bashinPath,outPath]=process.argv.slice(2);
if(!outPath)throw Error("node tools/ingest/run_j01.mjs KR_DATASET ENGINE_MJS BASHIN_MJS PRIVATE_OUTPUT");
const out=resolve(outPath);
for(let p=out;;p=dirname(p)){
 try{await lstat(join(p,".git"));throw Error("private output must be outside repository")}catch(e){if(e.code!=="ENOENT"&&e.code!=="ENOTDIR")throw e}
 if(dirname(p)===p)break;
}
const raw=await readFile(datasetPath),ds=JSON.parse(raw),e=await readFile(enginePath),b=await readFile(bashinPath);
const blob=x=>createHash("sha1").update("blob "+x.length+"\0").update(x).digest("hex");
const engine=await import(pathToFileURL(resolve(enginePath)).href),table=await import(pathToFileURL(resolve(bashinPath)).href);
await mkdir(out,{recursive:true});
for(const activation of ["modeled","forced"]){
 const plan=makePlan(ds,engine,blob(e),{activation});
 const result=table.generateTable(engine,plan);
 await writeFile(join(out,activation+".json"),JSON.stringify({datasetSHA256:createHash("sha256").update(raw).digest("hex"),engineBlob:blob(e),bashinBlob:blob(b),plan,result},null,2));
 console.log(activation,result.rows.map(x=>({id:x.skillId,status:x.status,mean:x.expectedLengths,reason:x.reason})));
 if(result.rows.some(x=>x.status!=="research_calculated"))process.exitCode=1;
}

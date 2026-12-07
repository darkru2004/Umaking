import {assertDataset,assertReport} from './model.mjs';
import {readExternalDirectory} from './external-local.mjs';
const files={'kr-dataset.json':'KR','jp-dataset.json':'JP','kr-training.json':'training','jp-training.json':'jpTraining','training-extra.json':'extra','research-config.json':'config','research-report.json':'report'};
function validate(key,x){
 if(key==='KR'||key==='JP'){const d=assertDataset(x);if(d.server!==key)throw Error('서버 불일치');return d}
 if(key==='training'||key==='jpTraining'){if(x?.server!==(key==='training'?'KR':'JP')||!x.characters||!x.supports)throw Error('육성 데이터 형식 오류');return x}
 if(key==='extra'){if(!x?.shared||!x.KR)throw Error('계승 데이터 형식 오류');return x}
 if(key==='report')return assertReport(x);
 if(key==='config'){if(x?.purpose!=='benchmark'||x.patchId!==null||x.server!=='KR')throw Error('연구 설정만 허용');return x}
 throw Error('알 수 없는 데이터');
}
async function readDirectory(dir,{request=false}={}){
 const mode={mode:'read'};let permission=await dir.queryPermission(mode);
 if(permission!=='granted'&&request)permission=await dir.requestPermission(mode);
 if(permission!=='granted')throw Error('폴더 읽기 권한을 다시 승인해야 함');
 const loaded={},missing=[],errors=[];
 for(const [name,key] of Object.entries(files)){
  try{const file=await (await dir.getFileHandle(name)).getFile();if(file.size>50_000_000)throw Error('50MB 초과');loaded[key]=validate(key,JSON.parse(await file.text()))}
  catch(e){if(e.name==='NotFoundError')missing.push(name);else errors.push(name+': '+e.message)}
 }
 if(!loaded.KR&&!loaded.JP)throw Error('유효한 kr-dataset.json 또는 jp-dataset.json 없음'+(errors.length?' · '+errors.join(' / '):''));
 const ext=await readExternalDirectory(dir);errors.push(...ext.errors);return {loaded,missing,errors,folder:dir.name,external:ext};
}
async function chooseDirectory(){if(typeof showDirectoryPicker!=='function')throw Error('Chrome/Edge PC에서 폴더 연결을 지원함');return showDirectoryPicker({mode:'read',id:'umaking-private-data'})}
export {readDirectory,chooseDirectory};

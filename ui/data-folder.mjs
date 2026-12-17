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
const required={'kr-dataset.json':'KR','kr-training.json':'training','training-extra.json':'extra'};
const complete={...required,'jp-dataset.json':'JP','jp-training.json':'jpTraining'};
const sourceKeys=["ko/skills","skills","racetracks","racetracks_extended","ko/layout_data","ko/events/champions-meeting","ko/events/league-of-heroes","static/skill_conditions","static/skill_condition_values","static/skill_effect_values","character-cards","support-cards","support_effects","ko/db-files/succession_relation","ko/db-files/succession_relation_member","db-files/succession_relation","db-files/succession_relation_member","factors","evolutions","scenarios","static/scenario_factors","ko/foresight/timeline","ko/foresight/predicted_releases"];
const hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const day=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x));
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
function validateBundle(loaded,manifest=null){
 if(!loaded.KR||!loaded.training||!loaded.extra)throw Error('한섭 P03·육성·인자 파일을 모두 준비해야 함');
 const k=loaded.KR,t=loaded.training,e=loaded.extra,asOf=k.asOf?.slice(0,10);
 if(!day(asOf)||t.asOf!==asOf||e.asOf!==asOf)throw Error('한섭 데이터 기준일 불일치');
 if(k.patchId!==t.patchId||k.patchId!==e.patchId)throw Error('패치 식별 불일치');
 for(const [kind,index] of [['character',t.characters],['support',t.supports]]){
  const rows=k.records.filter(r=>r.kind===kind),ids=new Set(rows.map(r=>r.id));
  if(!rows.length||Object.keys(index).length!==rows.length||Object.keys(index).some(id=>!ids.has(kind+':'+id)))throw Error(kind+' ID 집합 불일치');
 }
 if(!!loaded.JP!==!!loaded.jpTraining)throw Error('일섭 데이터·육성 파일은 한 쌍으로 연결해야 함');
 if(loaded.JP&&(loaded.JP.asOf?.slice(0,10)!==asOf||loaded.jpTraining.asOf!==asOf))throw Error('일섭 기준일 불일치');
 if(manifest){
  if(manifest.type!=='umakingDataBundle'||manifest.version!==1||manifest.asOf!==asOf||manifest.patchCertified!==false||!hash(manifest.manifestSha256)||!hash(manifest.sourceSetSha256)||Object.keys(manifest.sources??{}).length!==23||sourceKeys.some(k=>!hash(manifest.sources[k]))||Object.keys(complete).some(n=>!hash(manifest.files?.[n]?.sha256)||!Number.isSafeInteger(manifest.files[n].bytes)||manifest.files[n].bytes<1))throw Error('원천/출력 지문 목록 오류');
  if(!loaded.JP||!loaded.jpTraining)throw Error('묶음 파일 누락');
 }
 const fingerprint=manifest?.sourceSetSha256??null;
 const counts=Object.fromEntries(['skill','character','support','course','event'].map(kind=>[kind,k.records.filter(x=>x.kind===kind).length]));
 const availability=Object.fromEntries(['released','unknown','unreleased'].map(s=>[s,k.records.filter(x=>x.availability===s).length]));
 const byKind=Object.fromEntries(['skill','character','support'].map(kind=>[kind,Object.fromEntries(['released','unknown','unreleased'].map(s=>[s,k.records.filter(x=>x.kind===kind&&x.availability===s).length]))]));
 return {asOf,sourceSetSha256:fingerprint,verifiedBundle:!!manifest,sourceCount:manifest?23:null,patchCertified:false,counts,availability,byKind};
}
async function readDirectory(dir,{request=false}={}){
 const mode={mode:'read'};let permission=await dir.queryPermission(mode);
 if(permission!=='granted'&&request)permission=await dir.requestPermission(mode);
 if(permission!=='granted')throw Error('폴더 읽기 권한을 다시 승인해야 함');
 const loaded={},missing=[],errors=[];let manifest=null;
 try{const f=await (await dir.getFileHandle('data-bundle.json')).getFile();if(f.size>200000)throw Error('묶음 목록 크기 초과');manifest=JSON.parse(await f.text());if(!manifest)throw Error('묶음 목록 형식 오류')}catch(e){if(e.name!=='NotFoundError')throw Error('묶음 목록: '+e.message)}
 for(const [name,key] of Object.entries(files)){
  try{const file=await (await dir.getFileHandle(name)).getFile();if(file.size>50_000_000)throw Error('50MB 초과');if(manifest&&Object.hasOwn(complete,name)){const b=await file.arrayBuffer(),pin=manifest.files?.[name];if(!pin||b.byteLength!==pin.bytes||await digest(b)!==pin.sha256)throw Error('출력 SHA256 불일치');loaded[key]=validate(key,JSON.parse(new TextDecoder().decode(b)))}else loaded[key]=validate(key,JSON.parse(await file.text()))}
  catch(e){if(e.name==='NotFoundError')missing.push(name);else errors.push(name+': '+e.message)}
 }
 if(manifest){const canonical=JSON.stringify(Object.fromEntries(Object.entries(manifest.sources??{}).sort(([a],[b])=>a<b?-1:a>b?1:0)));if(await digest(new TextEncoder().encode(canonical))!==manifest.sourceSetSha256)throw Error('원천 세트 지문 불일치')}
 if(errors.some(x=>Object.keys(complete).some(n=>x.startsWith(n+':'))))throw Error('데이터 묶음 오류 · 기존 캐시 유지: '+errors.join(' / '));
 const bundle=validateBundle(loaded,manifest);
 if(manifest)bundle.outputSetSha256=await digest(new TextEncoder().encode(JSON.stringify(Object.fromEntries(Object.entries(manifest.files).sort(([a],[b])=>a<b?-1:a>b?1:0)))));
 const ext=await readExternalDirectory(dir);errors.push(...ext.errors);return {loaded,missing,errors,folder:dir.name,external:ext,bundle,manifest};
}
async function chooseDirectory(){if(typeof showDirectoryPicker!=='function')throw Error('Chrome/Edge PC에서 폴더 연결을 지원함');return showDirectoryPicker({mode:'read',id:'umaking-private-data'})}

/** Mobile and desktop file picker adapter. Reuses exactly the directory validation path. */
async function readSelectedFiles(selected){
 const picked=Array.from(selected??[]);
 const portable=picked.find(f=>/^umaking-data-bundle(?: ?\(\d+\))?\.json$/i.test(f.name));
 if(portable){
  if(picked.length!==1||portable.size>80_000_000)throw Error('단일 데이터 묶음 파일 하나만 선택 (80MB 이하)');
  const pack=JSON.parse(await portable.text()),expected=['data-bundle.json',...Object.keys(complete)];
  if(pack?.type!=='umakingPortableBundle'||pack.version!==1||!pack.files||Object.keys(pack.files).length!==expected.length||expected.some(n=>typeof pack.files[n]!=='string'))throw Error('단일 데이터 묶음 형식 오류');
  return readSelectedFiles(expected.map(n=>new File([pack.files[n]],n,{type:'application/json'})));
 }
 const names=new Map(),external=new Map(),known=new Set([...Object.keys(files),'data-bundle.json']);
 for(const f of Array.from(selected??[])){
  const name=f.name;if(known.has(name)){if(names.has(name))throw Error('중복 파일: '+name);names.set(name,f)}
  else if(/^(kr-emu-|utools-).+\.json$/.test(name)&&name!=='utools-summary.json'){if(external.has(name))throw Error('중복 외부 파일: '+name);external.set(name,f)}
 }
 if(!names.size)throw Error('정규화 JSON 파일을 선택해');
 const missing=()=>Object.assign(new Error('파일 없음'),{name:'NotFoundError'});
 const handle=f=>({kind:'file',getFile:async()=>f});
 const dir={name:'선택한 JSON 파일',queryPermission:async()=> 'granted',getFileHandle:async name=>{if(!names.has(name))throw missing();return handle(names.get(name))},getDirectoryHandle:async name=>{if(name!=='external'||!external.size)throw missing();return {async *entries(){for(const [n,f] of external)yield [n,handle(f)]}}}};
 return readDirectory(dir);
}
export {readDirectory,readSelectedFiles,chooseDirectory,validateBundle};

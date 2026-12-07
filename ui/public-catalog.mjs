
import * as Store from './storage.mjs';
const pins={"skills":{"hash":"f2ab2c39","sha256":"f2ab2c3918773f64cc943e5a62328560b38f6102947195f490a28314f5b54b9b"},"character-cards":{"hash":"d03a4582","sha256":"d03a4582ece2b073b20f56127f9187dd14fc39b55773d5e22f61149f1916a1fd"},"support-cards":{"hash":"0c4b7a76","sha256":"0c4b7a76764291bb73529f846a20accc0021c3406792b012bf5c938cdfa7ca75"}};
const mirrorRevision='8f6f60d94ff9e803ad1ef70643c946257d7499ea';
const mirrorPins={'skills':['ae5666b9bddc2879a3e070e1c5d930ccc26d7be1e247d3b96baaa2263e5947db','skill'],'characters':['06e42227d037e88ba3f7dbdbcd5723426959f6401889290edfb668f4c17d37e7','character'],'supports':['0b27bf1ca88ca90d598313352e55cad8333111a047a09ee44bf47ca7325a672e','support']};
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async b=>hex(await crypto.subtle.digest('SHA-256',b));
async function readPinned(url,sha,{refresh=false,fetcher=fetch,store=Store}={}){
 const key='public-source:'+sha;
 async function parse(bytes){if(!(bytes instanceof ArrayBuffer)||bytes.byteLength>12_000_000||await digest(bytes)!==sha)throw Error('원천 SHA256 불일치');const doc=JSON.parse(new TextDecoder().decode(bytes));if(!Array.isArray(doc))throw Error('원천 배열 필요');return doc}
 let cached=null;try{cached=await store.get(key);if(cached)await parse(cached)}catch{cached=null}
 if(cached&&!refresh)return parse(cached);
 try{const r=await fetcher(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('HTTP '+r.status);const bytes=await r.arrayBuffer(),doc=await parse(bytes);try{await store.set(key,bytes)}catch{}return doc}
 catch(e){if(cached)return parse(cached);throw e}
}
function projectCatalog(raw,server,asOf){
 const records=[],seen=new Set();
 function add(kind,id,name,availability,payload){
  if(!Number.isSafeInteger(Number(id))||!name)throw Error('도감 ID/이름 누락');
  const sid=kind+':'+id;if(seen.has(sid))throw Error('도감 중복 '+sid);seen.add(sid);
  records.push({id:sid,kind,name:String(name),availability,releasedAt:payload.releaseDate??null,evidence:{status:'derived',notes:'Public catalog projection only; not P03 normalized or engine approved'},payload});
 }
 const kr=server==='KR';
 for(const x of raw.skills){
  const ov=kr?(x.loc?.ko??{}):{},name=kr?(ov.name_ko??x.name_ko??x.jpname):x.jpname;
  add('skill',x.id,name,kr&&x.unreleased?.includes('ko')?'unreleased':'unknown',{jpname:x.jpname,cost:ov.cost??x.cost??null});
 }
 for(const [key,kind,idkey] of [['character-cards','character','card_id'],['support-cards','support','support_id']])for(const x of raw[key]){
  const date=kr?x.release_ko:x.release,availability=typeof date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(date)?(date<=asOf?'released':'unreleased'):'unknown';
  add(kind,x[idkey],(kr?x.name_ko:x.name_jp)??x.name_jp??String(x[idkey]),availability,{releaseDate:date??null});
 }
 return {type:'publicCatalog',catalogOnly:true,server,datasetId:'gametora:'+server+':catalog:'+asOf,patchId:null,asOf,records,source:'GameTora pinned snapshot; display only',simulationReady:false};
}
function mirrorCatalog(raw){
 const records=[],seen=new Set();for(const [key,arr] of Object.entries(raw))for(const x of arr){const kind=mirrorPins[key][1],id=kind+':'+x.id;if(!Number.isSafeInteger(x.id)||!x.name||seen.has(id))throw Error('mirror identity');seen.add(id);records.push({id,kind,name:x.name,availability:'unknown',releasedAt:null,evidence:{status:'derived',notes:'JP mirror catalog only'},payload:{cost:x.baseSp??null}})}
 return {type:'publicCatalog',catalogOnly:true,server:'JP',datasetId:'mirror:JP:'+mirrorRevision,patchId:null,asOf:'2026-10-29',records,source:'JP public mirror; support subset; no KR release status',simulationReady:false};
}
async function loadCatalogs(options={}){
 const settled=await Promise.allSettled(Object.entries(pins).map(async ([key,p])=>[key,await readPinned('https://gametora.com/data/umamusume/'+key+'.'+p.hash+'.json',p.sha256,options)]));
 if(settled.every(x=>x.status==='fulfilled')){
  const raw=Object.fromEntries(settled.map(x=>x.value));
  try{return {catalogs:{KR:projectCatalog(raw,'KR','2026-12-07'),JP:projectCatalog(raw,'JP','2026-12-07')},error:null}}
  catch(e){return {catalogs:{},error:e.message}}
 }
 const failures=settled.filter(x=>x.status==='rejected').map(x=>String(x.reason)).join(' / ');
 try{const data=Object.fromEntries(await Promise.all(Object.entries(mirrorPins).map(async ([k,p])=>[k,await readPinned('https://raw.githubusercontent.com/Tsuyuchan-jp/umamusume-data/'+mirrorRevision+'/data/'+k+'.json',p[0],options)])));return {catalogs:{JP:mirrorCatalog(data)},error:'GameTora 원천 로딩 실패 · JP 미러만 제공 · '+failures}}
 catch(e){return {catalogs:{},error:'공개 도감 로딩 실패 · '+failures+' / '+e.message}}
}
export {loadCatalogs,projectCatalog,mirrorCatalog,readPinned};

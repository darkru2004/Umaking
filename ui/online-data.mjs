import * as Store from './storage.mjs';
import {normalizeOnline,canonical} from '../tools/ingest/browser-normalize.mjs';
import {readSelectedFiles} from './data-folder.mjs';
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const digest=async b=>hex(await crypto.subtle.digest('SHA-256',b));
const enc=new TextEncoder();
const need=(x,m)=>{if(!x)throw Error(m)};
async function fetchSource(key,pin,{fetcher,store}){
 const cache='public-source:'+pin.sha256;
 const check=async b=>{need(b instanceof ArrayBuffer&&b.byteLength>0&&b.byteLength<=12_000_000&&(!pin.bytes||b.byteLength===pin.bytes)&&await digest(b)===pin.sha256,'원천 지문 불일치: '+key);return JSON.parse(new TextDecoder().decode(b))};
 try{const bytes=await store.get(cache);if(bytes)return await check(bytes)}catch{}
 const url='https://gametora.com/data/umamusume/'+key+'.'+pin.hash+'.json';
 let r;try{r=await fetcher(url,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)})}catch(e){throw Error('원천 연결 실패: '+key+' ('+e.message+')')}
 need(r.ok,'원천 다운로드 실패: '+key+' HTTP '+r.status);const b=await r.arrayBuffer(),v=await check(b);try{await store.set(cache,b)}catch{}return v;
}
async function prepareBrowserBundle({onProgress=()=>{},fetcher=fetch,store=Store}={}){
 const res=await fetcher(new URL('../data/sources.json',import.meta.url),{credentials:'omit',cache:'no-cache'});need(res.ok,'원천 목록 연결 실패');const registry=await res.json(),source=registry.sources.find(x=>x.id==='gametora'),day=registry.asOf;
 const list=source.snapshot.verifiedPayloads;need(list.length===23&&new Set(list.map(p=>p.key)).size===23&&list.every(p=>/^[a-f0-9]{8}$/.test(p.hash)&&/^[a-f0-9]{64}$/.test(p.sha256)&&p.sha256.startsWith(p.hash)),'원천 목록 오류');
 const pins=Object.fromEntries(list.map(p=>[p.key,p])),raw={};let done=0;
 onProgress('분석 데이터 준비 0/23');
 for(let i=0;i<list.length;i+=4){await Promise.all(list.slice(i,i+4).map(async p=>{raw[p.key]=await fetchSource(p.key,p,{fetcher,store});onProgress('분석 데이터 준비 '+(++done)+'/23')}))}
 onProgress('한섭·일섭 데이터 및 인자 인덱스 변환 중');
 const outputs=normalizeOnline(raw,pins,day),sources=Object.fromEntries(list.map(p=>[p.key,p.sha256])),manifestPins=Object.fromEntries(list.map(p=>[p.key,p.hash])),files={},selected=[];
 for(const [name,value] of Object.entries(outputs)){const bytes=enc.encode(JSON.stringify(value));files[name]={sha256:await digest(bytes),bytes:bytes.byteLength};selected.push(new File([bytes],name,{type:'application/json'}))}
 const manifest={type:'umakingDataBundle',version:1,asOf:outputs['kr-dataset.json'].asOf.slice(0,10),manifestSha256:await digest(enc.encode(canonical(manifestPins))),sourceSetSha256:await digest(enc.encode(canonical(sources))),sources,files,patchCertified:false};
 selected.push(new File([JSON.stringify(manifest)],'data-bundle.json',{type:'application/json'}));onProgress('파일 지문·기준일·ID 검증 중');
 const info=await readSelectedFiles(selected);info.folder='기기 자동 연결 · '+info.bundle.asOf;return info;
}
export {prepareBrowserBundle};

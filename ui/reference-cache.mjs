
import * as Store from './storage.mjs';
import {loadReference,pins,revision} from '../apps/utools-public-reference.mjs';
const pending=new Map();
async function cachedReference(course,style,{refresh=false,fetcher=fetch,store=Store}={}){
 const k=course+'/'+style,pin=pins[k];if(!pin)throw Error('지원하지 않는 참조');
 const cacheKey='utools-bytes:'+revision+':'+pin[0];
 if(pending.has(cacheKey))return pending.get(cacheKey);
 const task=(async()=>{
  let bytes=null;
  try{bytes=await store.get(cacheKey);if(bytes instanceof ArrayBuffer){const ref=await loadReference(course,style,()=>Promise.resolve(new Response(bytes)));if(!refresh)return {...ref,cache:'verified-cache'}}else bytes=null}catch{bytes=null}
  try{
   let received;
   const ref=await loadReference(course,style,async(url,options)=>{const res=await fetcher(url,{...options,signal:AbortSignal.timeout(15000)});if(!res.ok)return res;received=await res.arrayBuffer();return new Response(received)});
   if(received)try{await store.set(cacheKey,received)}catch{}
   return {...ref,cache:'network'};
  }catch(e){if(bytes)return {...await loadReference(course,style,()=>Promise.resolve(new Response(bytes))),cache:'verified-cache-fallback'};throw e}
 })();pending.set(cacheKey,task);try{return await task}finally{pending.delete(cacheKey)}
}
export {cachedReference};

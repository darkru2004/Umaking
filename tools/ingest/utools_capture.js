// Run on the public U-tools race page in the browser console.
// Downloads only to your computer; no uploads, cookies or account data requested.
(async()=>{
 const ONLY_CURRENT=false; // true: export rendered text of the current page as fallback
 const host='xn--gck1f423k.xn--1bvt37a.tools';
 if(location.hostname!==host)throw Error('Open the official U-tools race page first');
 const paths=[10105,10807].flatMap(c=>['runner','leader','betweener','chaser'].map(s=>'/race/courses/'+c+'/effects/'+s));
 const targets=ONLY_CURRENT?[location.pathname.replace(/\/$/,'')]:paths;
 if(targets.some(p=>!paths.includes(p)))throw Error('Unsupported course/style URL');
 const pages=[],errors=[];
 for(const path of targets){
  try{
   let html,bodyText,title,sourceUrl=location.origin+path;
   const retrievedAt=new Date().toISOString();
   if(ONLY_CURRENT){html=null;bodyText=document.body.innerText;title=document.title}
   else{
    const res=await fetch(sourceUrl,{credentials:'omit',cache:'no-store',redirect:'error'});
    if(!res.ok)throw Error('HTTP '+res.status);
    html=await res.text();
    const doc=new DOMParser().parseFromString(html,'text/html');
    title=doc.title;
    for(const e of doc.querySelectorAll('script,style,template,noscript,svg'))e.remove();
    const walker=doc.createTreeWalker(doc.body,NodeFilter.SHOW_TEXT),lines=[];
    while(walker.nextNode()){const t=walker.currentNode.nodeValue.trim();if(t)lines.push(t)}
    bodyText=lines.join('\n');
   }
   const markerCount=(bodyText.match(/\[\s*バ\s*\/\s*Pt\s*\]/gu)||[]).length;
   const [course,style]=path.split('/').filter(Boolean).slice(2).filter((_,i)=>i!==1);
   pages.push({sourceUrl,courseId:course,style,retrievedAt,title,bodyText,html,markerCount,captureMethod:ONLY_CURRENT?'rendered-body-text':'fetched-html-text-nodes'});
   console.log(path,markerCount);
  }catch(e){errors.push({path,error:String(e)});console.warn(path,e);break}
  if(!ONLY_CURRENT)await new Promise(r=>setTimeout(r,700));
 }
 const bundle={schema:'utools-local-capture/1',pages,errors,createdAt:new Date().toISOString()};
 const u=URL.createObjectURL(new Blob([JSON.stringify(bundle)],{type:'application/json'}));
 const a=document.createElement('a');a.href=u;a.download='utools-'+Date.now()+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000);
})();

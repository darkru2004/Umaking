// B06-6 presentation-only state helpers. Stages remain owned by training-project.
const GROUPS=[{label:'대회 준비',steps:[1,2,3,4]},{label:'육성 설계',steps:[5,6,7,8,9]},{label:'실제 육성·평가',steps:[10,11,12,13]},{label:'최종 검증',steps:[14]}];
const LABELS={empty:'미착수',draft:'작성 중',confirmed:'확정',stale:'재검토',blocked:'차단'};
const STYLES={front:'도주',pace:'선행',late:'선입',end:'추입'};
function workflowProgress(p,r){
 const stages=[p.event,...r.stages],confirmed=stages.filter(s=>s.status==='confirmed').length,first=stages.findIndex(s=>s.status!=='confirmed');
 return {confirmed,total:stages.length,next:first<0?14:first+1,stale:stages.filter(s=>s.status==='stale').length,blocked:stages.filter(s=>s.status==='blocked').length};
}
function runnerOverview(p,r){
 const progress=workflowProgress(p,r),goals=r.stages[2].data?.goals??[],deck=r.stages[3].data?.deck??[],coverage=r.stages[4].data?.rows??[],factors=r.stages[5].data?.goals??[],lineage=r.stages[6].data?.slots??[],ready=r.stages[11].status==='confirmed'&&r.stages[11].data?.ready===true;
 const required=goals.filter(g=>g.tier==='required'),missing=coverage.filter(x=>x.tier==='required'&&!['indexed-start','conditional'].includes(x.status)).length;
 return {...progress,name:r.stages[0].data?.label??'주자 미선택',style:STYLES[r.stages[1].data?.strategy]??'각질 미선택',required:required.length,goals:goals.length,deck:deck.length,missing:r.stages[4].status==='confirmed'?missing:null,factors:factors.filter(g=>g.decision==='factor'||g.decision==='parent').length,lineage:lineage.filter(x=>x.cardId).length,ready};
}
function skillGoalOverview(goals){
 const tiers={required:0,recommended:0,optional:0},phases={start:0,middle:0,late:0,finish:0,multiple:0,unknown:0};let review=0,sp=0,unknownSP=0;
 for(const g of goals){if(Object.hasOwn(tiers,g.tier))tiers[g.tier]++;if(Object.hasOwn(phases,g.phase))phases[g.phase]++;if(g.phase==='unknown'||g.conditionConflict||g.availability==='unreleased'||g.availability!=='released'&&g.evidence?.availabilityReviewed!==true)review++;if(Number.isFinite(g.sp))sp+=g.sp;else unknownSP++}
 return {tiers,phases,review,sp,unknownSP,total:goals.length};
}
export {GROUPS,LABELS,workflowProgress,runnerOverview,skillGoalOverview};

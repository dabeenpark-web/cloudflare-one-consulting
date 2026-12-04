// Pure UI state helpers: no synthetic progress or successful result assumptions.
export function scanButtonState(run, requesting=false){
  if(run?.status==='running'){
    const raw=run.progress?.percent;
    const percent=typeof raw==='number'&&Number.isFinite(raw)?Math.max(0,Math.min(99,Math.floor(raw))):null;
    return {active:true,percent,label:percent===null?'스캔 진행 중':`스캔 중 ${percent}%`};
  }
  if(requesting)return {active:true,percent:null,label:'스캔 시작 중…'};
  return {active:false,percent:null,label:'수동 스캔'};
}
export const toastDuration=kind=>kind==='error'?6500:3500;
export function reportOutcome(results,requested){
  const success=results.filter(x=>x.ok===true).length;
  const failure=results.filter(x=>x.ok!==true).length;
  return {success,failure,unconfirmed:Math.max(0,requested-results.length),kind:failure||results.length!==requested?'error':'success'};
}

// Keep the dashboard shell mounted; never expose stale findings during a scan.
export function findingsViewState(state,run,requesting=false){
  const current=mergeScanRun(state?.run,run);
  const running=!!(requesting||current?.status==='running');
  const scan=running||(current?.id&&state?.scan?.id!==current.id)||['failed','reset'].includes(current?.status)?null:state?.scan??null;
  return {running,scan,hasResults:!!scan,coverage:scan?.coverage??0,total:state?.rules?.length??0};
}

// Fixed KST date format independent of browser locale. No guessed origin for legacy runs.
export function recentScanLabel(scan){
  if(!scan||!Number.isFinite(scan.finished))return {time:'아직 없음',mode:''};
  const d=new Date(scan.finished+9*3600000);
  if(!Number.isFinite(d.getTime()))return {time:'확인 불가',mode:''};
  return {time:d.toISOString().slice(0,19).replace('T',' '),mode:({manual:'수동',auto:'자동'})[scan.mode]||'구분 미확인'};
}

// Never let a delayed poll turn an already completed scan back into a running scan.
export function mergeScanRun(previous,next){
  if(!next)return previous??null;
  if(!previous||!previous.id||!next.id)return next;
  if(previous.id!==next.id){
    if(Number.isFinite(previous.started)&&Number.isFinite(next.started)&&next.started<previous.started)return previous;
    return next;
  }
  const terminal=s=>['complete','failed','reset'].includes(s);
  if(previous.status==='reset'&&next.status==='complete')return previous;
  if(terminal(previous.status)&&next.status==='running')return previous;
  if(previous.status===next.status&&previous.status==='running'&&(previous.progress?.updated??0)>(next.progress?.updated??0))return previous;
  return next;
}

// Polling can confirm the exact run even when the POST response is delayed or lost.
export function trackScanRequest(id){
 let resolve;const finished=new Promise(r=>{resolve=r;});
 return {finished,observe(run){if(run?.id!==id)return false;if(run.status==='complete'||run.status==='reset'){resolve({id});return true;}if(run.status==='failed'){resolve({id,error:run.error||'스캔 실행 실패'});return true;}return false;}};
}

// Pure UI state helpers: no synthetic progress or successful result assumptions.
export function scanButtonState(run, requesting=false){
  if(run?.status==='running'){
    const raw=run.progress?.percent;
    const percent=typeof raw==='number'&&Number.isFinite(raw)?Math.max(0,Math.min(99,Math.floor(raw))):null;
    return {active:true,percent,label:percent===null?'스캔 진행 중':`스캔 중 ${percent}%`};
  }
  if(requesting)return {active:true,percent:null,label:'스캔 시작 중…'};
  return {active:false,percent:null,label:'지금 스캔'};
}
export const toastDuration=kind=>kind==='error'?6500:3500;
export function reportOutcome(results,requested){
  const success=results.filter(x=>x.ok===true).length;
  const failure=results.filter(x=>x.ok!==true).length;
  return {success,failure,unconfirmed:Math.max(0,requested-results.length),kind:failure||results.length!==requested?'error':'success'};
}

// Keep the dashboard shell mounted; never expose stale findings during a scan.
export function findingsViewState(state,run,requesting=false){
  const running=!!(requesting||run?.status==='running'||state?.run?.status==='running');
  const scan=running?null:state?.scan??null;
  return {running,scan,hasResults:!!scan,coverage:scan?.coverage??0,total:state?.rules?.length??0};
}

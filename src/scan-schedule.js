// Zero is the persisted, explicit disabled state. Existing positive intervals retain their meaning.
export const SCAN_INTERVALS=Object.freeze([0,5,10,15,30,60,120,180,360,720,1440]);
export const automaticScanEnabled=interval=>interval!==0&&SCAN_INTERVALS.includes(interval);
export const scanIntervalOptions=()=>SCAN_INTERVALS.map(n=>[String(n),n===0?'비활성화':n<60?n+'분':n/60+'시간']);
export const scanIntervalAuditLabel=n=>n===0?'비활성화':n+'분';

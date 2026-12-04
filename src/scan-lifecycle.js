// Claim, start attribution and running row are committed together by D1 batch.
// A fixed 15-minute lease is a safety ceiling, not a retry delay for known failures.
export const SCAN_LEASE_MS=15*60000;
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const owned="EXISTS (SELECT 1 FROM scan_lock WHERE id=1 AND owner=? AND until_ms>?)";
const absent="NOT EXISTS (SELECT 1 FROM scans WHERE id=?)";
const abandonSQL="UPDATE scans SET status='failed',finished=?,error='스캔 실행 중단 또는 잠금 만료 — 재스캔 필요' WHERE status='running' AND NOT EXISTS (SELECT 1 FROM scan_lock l WHERE l.id=1 AND l.owner=scans.id AND l.until_ms>?)";
export async function claimScan(db,{id,now=Date.now(),force=false,actor='SYSTEM',progress}){
 const statements=[
  q(db,`INSERT INTO scan_lock(id,owner,until_ms) SELECT 1,?,? WHERE ${absent}
    AND (?=1 OR EXISTS (SELECT 1 FROM settings s WHERE s.id=1 AND s.interval_min>0 AND NOT EXISTS (SELECT 1 FROM scans WHERE started>?-s.interval_min*60000)))
    ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,until_ms=excluded.until_ms WHERE scan_lock.until_ms<=? OR EXISTS (SELECT 1 FROM scans WHERE id=scan_lock.owner AND status IN ('complete','failed'))`,id,now+SCAN_LEASE_MS,id,force?1:0,now,now),
  q(db,abandonSQL,now,now),
  q(db,`INSERT INTO audit(action,actor,target,created) SELECT ?,?,?,? WHERE ${owned} AND ${absent}`,force?'scan_start_manual':'scan_start_auto',force?actor:'SYSTEM',id,now,id,now,id),
  q(db,`INSERT INTO scans(id,started,status,result) SELECT ?,?,'running',? WHERE ${owned} AND ${absent}`,id,now,JSON.stringify({progress}),id,now,id)
 ];
 if(force)statements.push(q(db,`INSERT INTO audit(action,actor,target,created) SELECT 'scan_rejected_busy',?,?,? WHERE ${absent} AND EXISTS(SELECT 1 FROM scan_lock WHERE id=1 AND until_ms>?) AND NOT EXISTS(SELECT 1 FROM audit WHERE action='scan_rejected_busy' AND target=?)`,actor,id,now,id,now,id));
 const result=await db.batch(statements);
 if(result[3].meta.changes===1)return {claimed:true};
 const existing=await q(db,'SELECT id,status,error FROM scans WHERE id=?',id).first();
 if(existing)return {existing};
 if(force){const lock=await q(db,'SELECT owner,until_ms FROM scan_lock WHERE id=1').first();return {busy:true,id:lock?.owner??null,error:'다른 스캔이 실행 중이어서 새 스캔을 시작하지 않았습니다. 진행 중인 스캔이 끝난 후 다시 시도하세요.'};}
 return {skipped:true};
}
export async function recoverAbandonedScan(db,row,now=Date.now()){
 if(row?.status!=='running')return row;
 const lock=await q(db,'SELECT owner,until_ms FROM scan_lock WHERE id=1').first();
 if(lock?.owner===row.id&&lock.until_ms>now)return row;
 // Re-check inside the write to avoid racing a new owner or a just-completed scan.
 await q(db,abandonSQL+' AND id=?',now,now,row.id).run();
 return q(db,'SELECT * FROM scans WHERE id=?',row.id).first();
}
export async function writeOwnedScan(db,id,sql,args,now=Date.now()){
 const r=await q(db,`${sql} AND ${owned}`,...args,id,now).run();
 if(r.meta.changes!==1)throw Error('스캔 잠금 만료 또는 실행 중단 — 재스캔 필요');
 return r;
}

const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
export const validReportId=id=>typeof id==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id);
export async function listReports(db){return (await q(db,`SELECT r.id,r.scan_id,r.created,t.deleted_at,t.state AS trash_state FROM reports r LEFT JOIN report_trash t ON r.id=t.report_id ORDER BY r.created DESC,r.id DESC`).all()).results;}
export async function getDownload(db,id){return q(db,'SELECT r.object_key,r.created FROM reports r LEFT JOIN report_trash t ON r.id=t.report_id WHERE r.id=? AND t.report_id IS NULL',id).first();}
export async function moveReport(env,id,action,actor){const db=env.DB;const row=await q(db,'SELECT id,object_key FROM reports WHERE id=?',id).first();if(!row)throw Error('보고서 없음');if(action==='trash'){const r=await q(db,"INSERT OR IGNORE INTO report_trash(report_id,deleted_at,state) SELECT id,?,'trash' FROM reports WHERE id=?",Date.now(),id).run();if(!r.meta.changes)throw Error('이미 휴지통에 있거나 삭제되었습니다.');}else if(action==='restore'){const r=await q(db,"DELETE FROM report_trash WHERE report_id=? AND state='trash'",id).run();if(!r.meta.changes)throw Error('복원할 수 없는 문서입니다.');}else if(action==='purge'){
 // Claim permanently before touching R2. A failed or interrupted purge can be retried but cannot be restored.
 await q(db,"UPDATE report_trash SET state='purging' WHERE report_id=? AND state='trash'",id).run();const t=await q(db,'SELECT state FROM report_trash WHERE report_id=?',id).first();if(t?.state!=='purging')throw Error('휴지통에 있는 문서만 영구삭제할 수 있습니다.');if(row.object_key!==`reports/${id}.pdf`)throw Error('저장 경로 불일치 — 관리자 확인 필요');await env.REPORTS.delete(row.object_key);
 await db.batch([q(db,'DELETE FROM reports WHERE id=?',id),q(db,'DELETE FROM report_trash WHERE report_id=?',id),q(db,"DELETE FROM audit WHERE target=? AND action IN ('report','report_trash','report_restore')",id)]);return;
 }else throw Error('지원하지 않는 작업');
 // Report state change succeeded even if audit logging fails.
 try{await q(db,'INSERT INTO audit(action,actor,target,created) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM reports WHERE id=?)','report_'+action,actor,id,Date.now(),id).run();}catch{console.error('report audit write failed');}
}

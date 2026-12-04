// Reset only the current displayed snapshot. Audit markers preserve immutable scan history.
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const resetFlag="EXISTS (SELECT 1 FROM audit a WHERE a.action='scan_reset' AND a.target=s.id) AS display_reset";
export async function latestScanRow(db,summary=false){
 const cols=summary?'s.id,s.started,s.finished,s.status,s.error':'s.*';
 return q(db,`SELECT ${cols}, ${resetFlag} FROM scans s ORDER BY s.started DESC, s.rowid DESC LIMIT 1`).first();
}
export async function currentScan(db){const row=await latestScanRow(db);return row?.status==='complete'&&!row.display_reset?row:null;}
export async function resetCurrentScan(db,id,actor,now=Date.now()){
 // The conditional insert is atomic: an old tab cannot reset a newer scan, or a running scan.
 const result=await q(db,`INSERT INTO audit(action,actor,target,created)
 SELECT 'scan_reset',?,?,? WHERE EXISTS (
 SELECT 1 FROM scans s WHERE s.id=? AND s.status='complete'
 AND s.id=(SELECT id FROM scans ORDER BY started DESC,rowid DESC LIMIT 1)
 AND NOT EXISTS (SELECT 1 FROM audit a WHERE a.action='scan_reset' AND a.target=s.id)
 ) AND NOT EXISTS (SELECT 1 FROM scan_lock WHERE until_ms>?)`,actor,id,now,id,now).run();
 return !!result.meta.changes;
}

// A batch always acts on explicit resource keys, never a rule-wide wildcard.
export const SUPPRESSION_BATCH_SIZE=20;
export function selectableTargets(items,suppress){return [...new Map(items.filter(f=>suppress?!f.sup:!!f.sup).map(f=>[f.key,f])).values()];}
export function suppressionBatches(keys){const unique=[...new Set(keys)];return Array.from({length:Math.ceil(unique.length/SUPPRESSION_BATCH_SIZE)},(_,i)=>unique.slice(i*SUPPRESSION_BATCH_SIZE,(i+1)*SUPPRESSION_BATCH_SIZE));}
export function validateSuppressionRequest(b){
 if(!b||typeof b.suppress!=='boolean'||typeof b.scanId!=='string'||!b.scanId||!Array.isArray(b.keys)||!b.keys.length||b.keys.length>SUPPRESSION_BATCH_SIZE||b.keys.some(k=>typeof k!=='string'||!k||k.length>500))throw Error('알림 변경 대상 확인');
 if(b.suppress&&(typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>500))throw Error('알림 제외 사유를 입력하세요.');
 return {keys:[...new Set(b.keys)],suppress:b.suppress,reason:b.suppress?b.reason.trim():'',scanId:b.scanId};
}
export function currentTargets(rules,keys){const available=new Set(rules.flatMap(r=>(r.findings||[]).map(f=>f.key)));return keys.every(k=>available.has(k));}
export async function writeSuppressionBatch(db,{keys,suppress,reason},actor,now=Date.now()){
 const q=(sql,...args)=>db.prepare(sql).bind(...args);const stmts=[];
 for(const key of keys){
  if(suppress){
   // Existing exclusions keep their original reason/actor, even if a concurrent request wins.
   stmts.push(q('INSERT INTO audit(action,actor,target,created) SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM suppression WHERE finding_key=?)','suppress',actor,key,now,key));
   stmts.push(q('INSERT OR IGNORE INTO suppression(finding_key,reason,actor,created) VALUES(?,?,?,?)',key,reason,actor,now));
  }else{
   stmts.push(q('INSERT INTO audit(action,actor,target,created) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM suppression WHERE finding_key=?)','restore',actor,key,now,key));
   stmts.push(q('DELETE FROM suppression WHERE finding_key=?',key));
  }
 }
 await db.batch(stmts);
}

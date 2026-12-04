import {ensureAudit} from './audit-log.js';
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
import {ROLES} from './permissions.js';
export {ROLES,roleLabel,canManageDocuments,isAdmin,canView,authorized} from './permissions.js';
export const normalizeEmail=value=>typeof value==='string'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())&&value.trim().length<=254?value.trim().toLowerCase():'';
const schemas=[`CREATE TABLE IF NOT EXISTS cocp_users (email TEXT PRIMARY KEY, role TEXT NOT NULL CHECK(role IN ('admin','document_admin','user')), created INTEGER NOT NULL, last_seen INTEGER NOT NULL)`,`CREATE TABLE IF NOT EXISTS cocp_user_settings (id INTEGER PRIMARY KEY CHECK(id=1), default_role TEXT NOT NULL DEFAULT 'user' CHECK(default_role IN ('admin','document_admin','user')))`,`INSERT OR IGNORE INTO cocp_user_settings(id,default_role) VALUES(1,'user')`,`CREATE INDEX IF NOT EXISTS cocp_users_role ON cocp_users(role)`];
const ready=new WeakSet();
export async function ensureUsers(db){if(ready.has(db))return;await ensureAudit(db);await db.batch(schemas.map(sql=>q(db,sql)));ready.add(db);}
export async function registerUser(db,email,bootstrap,now=Date.now()){
 email=normalizeEmail(email);if(!email)throw Error('인증 이메일 확인');const boot=normalizeEmail(bootstrap);
 await ensureUsers(db);
 const existing=await q(db,'SELECT email,role,created,last_seen FROM cocp_users WHERE email=?',email).first();
 if(existing&&(email!==boot||existing.role==='admin'||(await q(db,"SELECT email FROM cocp_users WHERE role='admin' LIMIT 1").first()))){if(existing.last_seen<now-60000){await q(db,'UPDATE cocp_users SET last_seen=? WHERE email=? AND last_seen<?',now,email,now).run();return q(db,'SELECT email,role,created,last_seen FROM cocp_users WHERE email=?',email).first();}return existing;}
 // New users use the configured role. Only the explicitly configured bootstrap identity may become the first admin.
 // If it registered before bootstrap was configured, promote it only while no admin exists.
 await db.batch([
 q(db,`INSERT INTO audit_events(category,action,actor,target,created,detail) SELECT 'settings','change',?, ?, ?,json_object('before',NULL,'after',CASE WHEN ?<>'' AND ?=? AND NOT EXISTS(SELECT 1 FROM cocp_users WHERE role='admin') THEN 'admin' ELSE default_role END) FROM cocp_user_settings WHERE id=1 AND NOT EXISTS(SELECT 1 FROM cocp_users WHERE email=?)`,email,'사용자 자동 등록: '+email,now,boot,email,boot,email),
 q(db,`INSERT INTO cocp_users(email,role,created,last_seen) SELECT ?,CASE WHEN ?<>'' AND ?=? AND NOT EXISTS(SELECT 1 FROM cocp_users WHERE role='admin') THEN 'admin' ELSE default_role END,?,? FROM cocp_user_settings WHERE id=1 ON CONFLICT(email) DO UPDATE SET last_seen=excluded.last_seen WHERE cocp_users.last_seen<excluded.last_seen-60000`,email,boot,email,boot,now,now),
 q(db,`INSERT INTO audit_events(category,action,actor,target,created,detail) SELECT 'settings','change',?,?,?,json_object('before',role,'after','admin') FROM cocp_users WHERE email=? AND role<>'admin' AND ?<>'' AND ?=? AND NOT EXISTS(SELECT 1 FROM cocp_users WHERE role='admin')`,email,'초기 관리자 지정: '+email,now,email,boot,email,boot),
 q(db,`UPDATE cocp_users SET role='admin' WHERE email=? AND ?<>'' AND ?=? AND NOT EXISTS(SELECT 1 FROM cocp_users WHERE role='admin')`,email,boot,email,boot)]);
 return q(db,'SELECT email,role,created,last_seen FROM cocp_users WHERE email=?',email).first();
}
export async function userSettings(db){await ensureUsers(db);return q(db,'SELECT default_role FROM cocp_user_settings WHERE id=1').first();}
export async function usersPage(db){await ensureUsers(db);return {users:(await q(db,'SELECT email,role,created,last_seen FROM cocp_users ORDER BY created,email').all()).results,...await userSettings(db)};}
export async function changeRole(db,actor,email,role,now=Date.now()){
 email=normalizeEmail(email);if(!email||!ROLES.includes(role))throw Error('사용자 또는 권한 확인');await ensureUsers(db);
 // Guard and audit in a transaction; concurrent demotions cannot remove the last administrator.
 const condition=`email=? AND role<>? AND EXISTS(SELECT 1 FROM cocp_users WHERE email=? AND role='admin') AND (role<>'admin' OR ?='admin' OR EXISTS(SELECT 1 FROM cocp_users other WHERE other.role='admin' AND other.email<>cocp_users.email))`;
 const [_,updated]=await db.batch([q(db,`INSERT INTO audit_events(category,action,actor,target,created,detail) SELECT 'settings','change',?,?,?,json_object('before',role,'after',?) FROM cocp_users WHERE ${condition}`,actor,'사용자 권한: '+email,now,role,email,role,actor,role),q(db,`UPDATE cocp_users SET role=? WHERE ${condition}`,role,email,role,actor,role)]);
 if(updated.meta.changes)return {ok:true};const target=await q(db,'SELECT role FROM cocp_users WHERE email=?',email).first();if(target?.role===role&&(await q(db,'SELECT role FROM cocp_users WHERE email=?',actor).first())?.role==='admin')return {ok:true,unchanged:true};return {ok:false,error:'권한 변경 불가 — 마지막 관리자 또는 변경 권한을 확인하세요.'};
}
export async function changeDefaultRole(db,actor,role,now=Date.now()){
 if(!ROLES.includes(role))throw Error('자동 등록 권한 확인');await ensureUsers(db);
 const guard=`id=1 AND default_role<>? AND EXISTS(SELECT 1 FROM cocp_users WHERE email=? AND role='admin')`;
 const [_,changed]=await db.batch([q(db,`INSERT INTO audit_events(category,action,actor,target,created,detail) SELECT 'settings','change',?,'default_role',?,json_object('before',default_role,'after',?) FROM cocp_user_settings WHERE ${guard}`,actor,now,role,role,actor),q(db,`UPDATE cocp_user_settings SET default_role=? WHERE ${guard}`,role,role,actor)]);
 if(changed.meta.changes)return {ok:true};const current=await userSettings(db);if(current.default_role===role&&(await q(db,'SELECT role FROM cocp_users WHERE email=?',actor).first())?.role==='admin')return {ok:true,unchanged:true};return {ok:false,error:'관리자 권한 필요'};
}

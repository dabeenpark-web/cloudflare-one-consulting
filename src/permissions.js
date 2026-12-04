export const ROLES=['admin','document_admin','user'];
export const roleLabel=role=>({admin:'관리자',document_admin:'문서 관리자',user:'사용자'})[role]||'권한 없음';
export const canManageDocuments=role=>role==='admin'||role==='document_admin';
export const isAdmin=role=>role==='admin';
export function canView(role,view){return ROLES.includes(role)&&(['findings','catalog','reports'].includes(view)||isAdmin(role)&&['users','settings','logs','audit-scan','audit-report','audit-settings'].includes(view));}
// Explicit allowlist: future endpoints are denied by default, even for administrators until classified.
export function authorized(role,method,path){if(!ROLES.includes(role))return false;if(method==='GET'&&['/api/state','/api/scan-progress'].includes(path))return true;if(method==='GET'&&(path==='/api/report-name'||/^\/api\/reports\/[a-f0-9-]{36}$/.test(path)))return canManageDocuments(role);if(method==='POST'&&['/api/report','/api/reports/action'].includes(path))return canManageDocuments(role);if(!isAdmin(role))return false;return method==='GET'&&['/api/audit-logs','/api/scan-logs','/api/scan-debug','/api/users'].includes(path)||method==='POST'&&['/api/scan','/api/scan/reset','/api/settings','/api/suppress/batch','/api/suppress','/api/users/role','/api/users/default-role'].includes(path);}

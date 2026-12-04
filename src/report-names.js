import {reportFilename} from './debug-log.js';
// Only display names; storage paths are immutable UUID keys.
export function normalizeReportName(value){
 if(typeof value!=='string')throw Error('파일명 확인');
 let n=value.trim().normalize('NFC');if(!n)return '';
 if(/[\x00-\x1f\x7f<>:"/\\|?*\u202a-\u202e\u2066-\u2069]/.test(n)||n.length>144||/[. ]$/.test(n))throw Error('파일명은 140자 이내이며 특수문자 및 경로를 사용할 수 없습니다.');
 n=n.replace(/\.pdf$/i,'').trim();if(!n||n.length>140||n==='.'||n==='..'||/[. ]$/.test(n)||/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(n))throw Error('사용할 수 없는 파일명입니다.');return n+'.pdf';
}
export const displayReportName=r=>r.filename||reportFilename(r.created);
export function reportDisposition(name,created){return `attachment; filename="${reportFilename(created)}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())}`;}
export function filenameFromHeader(header,fallback){const m=header?.match(/filename\*=UTF-8''([^;]+)/i);if(m){try{return decodeURIComponent(m[1]);}catch{}}return header?.match(/filename="([^"]+)"/)?.[1]||fallback;}
export function reportMatches(r,query,from='',to=''){const t=Number(r.created);const kst=new Date(t+9*3600000).toISOString();const q=query.trim().toLowerCase();return (!q||`${displayReportName(r)} ${kst.slice(0,10)} ${kst.slice(11,19)} ${kst.slice(0,19).replace('T',' ')}`.toLowerCase().includes(q))&&(!from||kst.slice(0,10)>=from)&&(!to||kst.slice(0,10)<=to);}

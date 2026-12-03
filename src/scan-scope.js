// Product toggles affect product rules, not common Team & Resources / network / account checks.
export const PRODUCTS=Object.freeze(['ZTNA','SWG','DLP','CASB']);
export function productsOf(settings={}){
 const v=settings.scan_products;
 if(v===undefined||v===null)return [...PRODUCTS]; // existing installations
 if(!Array.isArray(v)||v.some(x=>!PRODUCTS.includes(x))||new Set(v).size!==v.length)throw Error('스캔 제품 설정 확인');
 return PRODUCTS.filter(x=>v.includes(x));
}
export function normalizeDomains(value){
 if(typeof value!=='string'||value.length>2048)throw Error('회사 이메일 도메인 확인');
 const domains=[...new Set(value.toLowerCase().split(/[,;\s]+/).filter(Boolean))].sort();
 if(domains.length>30||domains.some(d=>d.length>253||!d.includes('.')||d.split('.').some(p=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))||!/[a-z]/.test(d.split('.').at(-1))))throw Error('회사 도메인은 example.com 형식으로 입력하세요.');
 return domains.join(',');
}
export function ruleProduct(id){if(id.startsWith('ACC-')||['SET-004','SET-005'].includes(id))return 'ZTNA';if(id.startsWith('GW-'))return 'SWG';if(id.startsWith('DLP-'))return 'DLP';if(id.startsWith('CAS-'))return 'CASB';return null;}
export function ruleInScope(id,settings){const p=ruleProduct(id);return !p||productsOf(settings).includes(p);}
export function scopedCatalog(catalog,settings){return catalog.filter(r=>ruleInScope(r.id,settings));}
// Gateway rules are shared by DLP and the always-on reusable-list reference checks.
const sourceProducts={gateway:['SWG','DLP'],tokens:['ZTNA'],idps:['ZTNA'],apps:['ZTNA'],payload:['DLP'],dlpProfiles:['DLP'],dlpEntries:['DLP'],casbFindings:['CASB']};
export function sourceInScope(key,settings){const p=sourceProducts[key];return !p||p.some(x=>productsOf(settings).includes(x));}
export function scopeLabel(settings){return productsOf(settings).join(', ')||'선택 제품 없음';}
export function scopeMatches(a,b){return !!a&&!!b&&a.scope_version===1&&a.customer===b.customer&&productsOf(a).join(',')===productsOf(b).join(',')&&normalizeDomains(a.company_email_domains??'')===normalizeDomains(b.company_email_domains??'');}
export function comparableBaseline(result,current){if(!result)return null;const oldDomains=result.settings?.scope_version===1?normalizeDomains(result.settings.company_email_domains??''):null;const currentDomains=normalizeDomains(current.company_email_domains??'');return (result.rules||[]).filter(r=>r.id!=='ADM-001'||oldDomains!==null&&oldDomains===currentDomains);}

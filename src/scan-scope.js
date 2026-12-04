// Product toggles affect product rules, not common Team & Resources / network / account checks.
export const PRODUCTS=Object.freeze(['ZTNA','SWG','DLP','CASB']);
export function productsOf(settings={}){
 const v=settings.scan_products;
 if(v===undefined||v===null)return [...PRODUCTS]; // existing installations
 if(!Array.isArray(v)||v.some(x=>!PRODUCTS.includes(x))||new Set(v).size!==v.length)throw Error('스캔 제품 설정 확인');
 return PRODUCTS.filter(x=>v.includes(x));
}
export function normalizeDomains(value,legacy=false){
 if(typeof value!=='string')throw Error('회사 이메일 도메인 확인');
 const d=value.trim().toLowerCase();if(!d)return '';
 if(d.length>253||!d.includes('.')||d.split('.').some(p=>! /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(p))||!/[a-z]/.test(d.split('.').at(-1))){if(legacy)return '';throw Error('회사 이메일 도메인은 하나만 입력하세요. 예: example.com');}
 return d;
}
export function ruleProduct(id){if(id.startsWith('ACC-')||['SET-004','SET-005'].includes(id))return 'ZTNA';if(id.startsWith('GW-'))return 'SWG';if(id.startsWith('DLP-'))return 'DLP';if(id.startsWith('CAS-'))return 'CASB';return null;}
export function ruleInScope(id,settings){const p=ruleProduct(id);return !p||productsOf(settings).includes(p);}
export function scopedCatalog(catalog,settings){return catalog.filter(r=>ruleInScope(r.id,settings));}
// Gateway rules are shared by DLP and the always-on reusable-list reference checks.
const sourceProducts={gateway:['SWG','DLP'],tokens:['ZTNA'],idps:['ZTNA'],apps:['ZTNA'],payload:['DLP'],dlpProfiles:['DLP'],dlpEntries:['DLP'],casbFindings:['CASB']};
export function sourceInScope(key,settings){const p=sourceProducts[key];return !p||p.some(x=>productsOf(settings).includes(x));}
export function scopeLabel(settings){return productsOf(settings).join(', ')||'선택 제품 없음';}
export function scopeMatches(a,b){return !!a&&!!b&&a.scope_version===1&&a.customer===b.customer&&productsOf(a).join(',')===productsOf(b).join(',')&&normalizeDomains(a.company_email_domains??'',true)===normalizeDomains(b.company_email_domains??'',true);}
export function comparableBaseline(result,current){if(!result)return null;const oldDomains=result.settings?.scope_version===1?normalizeDomains(result.settings.company_email_domains??'',true):null;const currentDomains=normalizeDomains(current.company_email_domains??'',true);return (result.rules||[]).filter(r=>(result.assessmentRevision===2||!['DEV-006','TUN-002','ADM-001'].includes(r.id))&&(r.id!=='ADM-001'||!!oldDomains&&oldDomains===currentDomains));}

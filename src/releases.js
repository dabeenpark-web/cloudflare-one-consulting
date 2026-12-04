// Public release metadata only. No account API token is sent to external hosts.
export const CLIENT_DOC='https://developers.cloudflare.com/cloudflare-one/team-and-resources/devices/cloudflare-one-client/download/';
export const CLIENT_CHANGELOG='https://developers.cloudflare.com/cloudflare-one/changelog/cloudflare-one-client/';
export const TUNNEL_RELEASES='https://api.github.com/repos/cloudflare/cloudflared/releases';
export const versionParts=v=>typeof v==='string'&&/^v?\d+(?:\.\d+){1,3}$/.test(v.trim())?v.trim().replace(/^v/,'').split('.').map(Number):null;
export function compareVersions(a,b){const x=versionParts(a),y=versionParts(b);if(!x||!y)throw Error('Stable 버전 형식 확인 필요');for(let i=0;i<Math.max(x.length,y.length);i++){const diff=(x[i]||0)-(y[i]||0);if(diff)return Math.sign(diff);}return 0;}
export function platformName(v){const x=String(v??'').toLowerCase().trim();return ({windows:'windows',win:'windows',macos:'macos',mac:'macos',darwin:'macos',linux:'linux',ios:'ios',android:'android',chromeos:'android'})[x]||null;}
const dateOK=(x,now=Date.now())=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&Date.parse(x)<=now;
function textOf(html){return String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,' ').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,' ').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ');}
export function parseClientReleases(download,change,now=Date.now()){
 const out={};const put=(os,version,date)=>{os=platformName(os);if(!os||!versionParts(version)||!dateOK(date,now))return;const rows=out[os]??=[];const prev=rows.find(x=>compareVersions(x.version,version)===0);if(!prev)rows.push({version,date});else if(Date.parse(date)<Date.parse(prev.date))prev.date=date;};
 const d=textOf(download).replace(/\*\*|`/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/\s*\|\s*/g,' ');for(const m of d.matchAll(/Version\s*:\s*(Windows|macOS|Linux|iOS|Android)\s*(\d+(?:\.\d+){1,3})\s*Date\s*:\s*(\d{4}-\d{2}-\d{2})/gi))put(m[1],m[2],m[3]);
 const c=textOf(change).replace(/\*\*|`/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1').replace(/#+\s*/g,' ');for(const m of c.matchAll(/(?:^|\s)(\d{4}-\d{2}-\d{2})\s+(?:Cloudflare One Client\s+)?Cloudflare One (?:Client|Agent) for (Windows|macOS|Linux|iOS|Android)\s*\(version\s+(\d+(?:\.\d+){1,3})\)\s+(?:A new )?(?:GA|stable) release\b/gi))put(m[2],m[3],m[1]);
 // Markdown and HTML variants: date heading followed by release title and explicit GA text.
 for(const m of c.matchAll(/(\d{4}-\d{2}-\d{2})\s*(?:#+\s*)?(?:Cloudflare One Client\s+)?(?:#+\s*)?Cloudflare One (?:Client|Agent) for (Windows|macOS|Linux|iOS|Android)\s*\(version\s+(\d+(?:\.\d+){1,3})\)[^]{0,120}?A new GA release\b/gi))put(m[2],m[3],m[1]);
 for(const rows of Object.values(out))rows.sort((a,b)=>compareVersions(b.version,a.version));return out;
}
// Public release calls have their own trace labels, never send tenant credentials or response bodies.
const GITHUB_HTML='https://github.com/cloudflare/cloudflared/releases';
const CLIENT_ALT='https://developers.cloudflare.com/changelog/product/cloudflare-one-client/';
async function publicFetch(url,fetcher,kind,record=()=>{},label='publicRelease',accept){
 const start=Date.now();let response;let u=new URL(url);
 const allowed=new Set(['developers.cloudflare.com','api.github.com','github.com']);
 try{
  // Redirects within the official HTTPS hosts are expected; avoid redirect:error and never forward authorization.
  for(let hop=0;hop<5;hop++){
   if(u.protocol!=='https:'||!allowed.has(u.hostname)||u.username||u.password)throw Error('공개 릴리스 redirect 제한');
   response=undefined;response=await fetcher(u,{headers:{Accept:accept??(kind==='json'?'application/vnd.github+json':'text/markdown, text/html;q=0.9'),'User-Agent':'Cloudflare-One-Consulting/0.8'},signal:AbortSignal.timeout(12000),redirect:'manual'});
   record(label,response.status,null,Date.now()-start);
   if([301,302,303,307,308].includes(response.status)){const location=response.headers.get('location');if(!location)throw Error('공개 릴리스 redirect 응답 오류');u=new URL(location,u);continue;}
   if(!response.ok)throw Error(`공개 릴리스 HTTP ${response.status}`);
   try{return {value:kind==='json'?await response.json():await response.text(),url:u.href};}catch{throw Error('공개 릴리스 응답 파싱 실패');}
  }
  throw Error('공개 릴리스 redirect 상한 초과');
 }catch(e){if(!response)record(label,'network_error',null,Date.now()-start);if(e?.name==='TimeoutError'||e?.name==='AbortError')throw Error('공개 릴리스 timeout');if(/^공개 릴리스 /.test(e?.message||''))throw e;throw Error('공개 릴리스 네트워크 요청 실패');}
}
const reasonOf=r=>r.status==='rejected'?r.reason.message:'공식 릴리스 목록 파싱 실패';
export async function loadClientReleases(fetcher=fetch,record){
 const read=(url,label,accept)=>publicFetch(url,fetcher,'text',record,label,accept);
 const [a,b]=await Promise.allSettled([read(CLIENT_DOC,'/public/client-stable'),read(CLIENT_CHANGELOG,'/public/client-changelog')]);
 let d=a.status==='fulfilled'?a.value.value:'',c=b.status==='fulfilled'?b.value.value:'',out=parseClientReleases(d,c);
 if(!Object.keys(out).length||!d||!c||!['windows','macos','linux','ios','android'].every(os=>out[os]?.length)){
  const [h,alt]=await Promise.allSettled([read(CLIENT_DOC,'/public/client-stable','text/html'),read(CLIENT_ALT,'/public/client-changelog')]);
  const extra=h.status==='fulfilled'?h.value.value:'',other=alt.status==='fulfilled'?alt.value.value:'';
  out=parseClientReleases(d+' '+extra,c+' '+other);
  if(!Object.keys(out).length)throw Error('Client Stable 수집 실패: '+[a,b,h,alt].map(reasonOf).join(' / '));
 }
 return out;
}
function validRelease(x){return x?.draft===false&&x?.prerelease===false&&versionParts(x.tag_name)&&dateOK(x.published_at);}
const releaseRow=x=>({version:x.tag_name.replace(/^v/,''),date:x.published_at});
// GitHub release page fallback: accept only the requested official tag, reject prereleases,
// and require an unambiguous release timestamp. No dates guessed from version numbers.
export function parseTunnelReleasePage(html,version){
 if(!versionParts(version))return null;const tag=String(version).replace(/^v/,'');
 const sections=[...(String(html).match(/<section\b[^>]*>[\s\S]*?<\/section>/gi)||[]),...(String(html).match(/<main\b[^>]*>[\s\S]*?<\/main>/gi)||[])];
 const candidates=sections.filter(s=>new RegExp('href=["\'](?:https://github\\.com)?/cloudflare/cloudflared/releases/tag/v?'+tag.replace(/\./g,'\\.')+'["\']','i').test(s));
 for(const s of candidates){const head=s.split(/<div\b[^>]*class=["'][^"']*markdown-body/i)[0];if(/>\s*(?:Pre-release|Prerelease|Draft)\s*</i.test(head))continue;const times=[...new Set([...head.matchAll(/<relative-time\b[^>]*datetime=["']([^"']+)["']/gi)].map(x=>x[1]).filter(x=>dateOK(x)))];if(times.length===1)return {version:tag,date:times[0]};}
 return null;
}
export async function loadTunnelReleases(fetcher=fetch,record,installed=[]){
 const get=(url,kind='json')=>publicFetch(url,fetcher,kind,record,kind==='json'?'/public/cloudflared-api':'/public/cloudflared-html',kind==='text'?'text/html':undefined);
 const [l,h]=await Promise.allSettled([get(TUNNEL_RELEASES+'/latest'),get(TUNNEL_RELEASES+'?per_page=100')]);
 let latest=l.status==='fulfilled'&&validRelease(l.value.value)?releaseRow(l.value.value):null;
 const releases=h.status==='fulfilled'&&Array.isArray(h.value.value)?h.value.value.filter(validRelease).map(releaseRow):[];
 if(!latest){try{const r=await get(GITHUB_HTML+'/latest','text');const match=new URL(r.url).pathname.match(/^\/cloudflare\/cloudflared\/releases\/tag\/(v?\d+(?:\.\d+){1,3})$/);if(match)latest=parseTunnelReleasePage(r.value,match[1]);}catch(e){throw Error('cloudflared 최신 Stable 수집 실패: '+reasonOf(l)+' / '+e.message);}}
 if(!latest)throw Error('cloudflared 최신 Stable 수집 실패: '+reasonOf(l));
 const byVersion=new Map([latest,...releases].map(x=>[x.version,x]));
 // Only query actual installed public versions missing from history, bounded by scan limits.
 const missing=[...new Set(installed.filter(v=>versionParts(v)).map(v=>v.replace(/^v/,'')))].filter(v=>!byVersion.has(v)&&compareVersions(v,latest.version)<0).slice(0,30);
 const missingErrors=[];
 for(let i=0;i<missing.length;i+=4)await Promise.all(missing.slice(i,i+4).map(async v=>{try{const r=await get(TUNNEL_RELEASES+'/tags/'+encodeURIComponent(v));if(validRelease(r.value)&&compareVersions(r.value.tag_name,v)===0){byVersion.set(v,releaseRow(r.value));return;}}catch(e){missingErrors.push(e.message);}try{const r=await get(GITHUB_HTML+'/tag/'+encodeURIComponent(v),'text');const parsed=parseTunnelReleasePage(r.value,v);if(parsed){byVersion.set(v,parsed);return;}}catch(e){missingErrors.push(e.message);}}));
 return {latest:latest.version,releases:[...byVersion.values()],historyWarning:missing.some(v=>!byVersion.has(v))?([...new Set(missingErrors)].join(' / ')||'공식 출시일 파싱 실패'):undefined};
}
export function outdated(version,latest,history,now){if(!versionParts(version)||!versionParts(latest))throw Error('설치 버전 또는 최신 Stable 버전 확인 필요');const cmp=compareVersions(version,latest);if(cmp>0)throw Error('설치 버전이 확인된 최신 Stable보다 높음 — 베타 또는 최신 이력 확인 필요');if(cmp===0)return null;const matches=history.filter(x=>compareVersions(x.version,version)===0&&dateOK(x.date,now));if(!matches.length)throw Error('설치 버전의 공식 Stable 출시일 확인 불가');const date=matches.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))[0].date;const days=Math.floor((now-Date.parse(date))/86400000);return days>=90?{date,days,latest}:null;}

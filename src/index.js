import { createRemoteJWKSet, jwtVerify } from 'jose';
import { collect } from './collector.js';
import { evaluate, implemented } from './engine.js';
import { catalog } from './catalog.js';
import {companyEmailDomains} from './company-policy.js';
import {debugExport,reportFilename,kstDate} from './debug-log.js';
import { reportHtml } from './report.js';
import {previousWeek,compareWeek} from './weekly.js';
import {listReports,getDownload,moveReport,validReportId} from './report-store.js';
import {newProgress,sourceDone,runDetails} from './scan-progress.js';
const RULESET='0.6';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY'};
const json=(x,status=200)=>Response.json(x,{status,headers});
const fail=(msg,status=400)=>json({error:msg},status);
const q=(db,sql,...args)=>db.prepare(sql).bind(...args);
const config=env=>q(env.DB,'SELECT * FROM settings WHERE id=1').first();
const latest=env=>q(env.DB,"SELECT * FROM scans WHERE status='complete' ORDER BY started DESC LIMIT 1").first();
const suppressions=async env=>(await q(env.DB,'SELECT * FROM suppression').all()).results;
const jwks=new Map();
async function auth(req,env){const domain=env.ACCESS_TEAM_DOMAIN;const aud=env.ACCESS_AUD;if(!/^[a-z0-9-]+\.cloudflareaccess\.com$/i.test(domain||'')||!aud)throw Error('Cloudflare Access 환경 설정 필요');const issuer='https://'+domain;const token=req.headers.get('Cf-Access-Jwt-Assertion');if(!token)throw Error('Access 인증 필요');if(!jwks.has(issuer))jwks.set(issuer,createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs')));const {payload}=await jwtVerify(token,jwks.get(issuer),{issuer,audience:aud,algorithms:['RS256'],requiredClaims:['exp','iat','sub']});if(typeof payload.email!=='string'||!payload.email)throw Error('사용자 인증 필요');return payload.email;}
async function log(env,actor,action,target){await q(env.DB,'INSERT INTO audit(action,actor,target,created) VALUES(?,?,?,?)',action,actor,target,Date.now()).run();}
async function scan(env,{force=false,actor='scheduler'}={}){
 const now=Date.now(),s=await config(env);if(!s)throw Error('D1 초기화 필요');const last=await q(env.DB,"SELECT started FROM scans ORDER BY started DESC LIMIT 1").first();if(!force&&last&&now-last.started<s.interval_min*60000)return {skipped:true};
 const id=crypto.randomUUID();const lock=await q(env.DB,'INSERT INTO scan_lock(id,owner,until_ms) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET owner=excluded.owner,until_ms=excluded.until_ms WHERE scan_lock.until_ms<?',id,now+15*60000,now).run();if(!lock.meta.changes)return {busy:true};
 const progress=newProgress();progress.apiTrace={};let writes=Promise.resolve();
 // Serial snapshots prevent concurrent collection callbacks from overwriting newer progress.
 function persist(){const snapshot=JSON.stringify({progress});writes=writes.then(()=>q(env.DB,"UPDATE scans SET result=? WHERE id=? AND status='running'",snapshot,id).run());return writes;}
 try{
  await q(env.DB,"UPDATE scans SET status='failed',finished=?,error='실행 시간 초과' WHERE status='running' AND started<?",now,now-15*60000).run();
  await q(env.DB,"INSERT INTO scans(id,started,status,result) VALUES(?,?,'running',?)",id,now,JSON.stringify({progress})).run();
  const data=await collect(env,s,fetch,async(k,v)=>{sourceDone(progress,k,v);await persist();},progress.apiTrace);
  progress.phase='evaluate';progress.updated=Date.now();await persist();
  const rules=evaluate(data,{...s,company_email_domains:env.COMPANY_EMAIL_DOMAINS||companyEmailDomains.join(',')},now);progress.checked=rules.length;progress.coverage=rules.filter(r=>['clear','finding','na'].includes(r.status)&&!r.incomplete).length;progress.phase='saving';progress.updated=Date.now();await persist();
  const lockCheck=await q(env.DB,'SELECT owner FROM scan_lock WHERE id=1').first();if(lockCheck?.owner!==id)throw Error('스캔 잠금 만료');
  progress.phase='complete';progress.updated=Date.now();const result=JSON.stringify({ruleSet:RULESET,rules,settings:s,coverage:progress.coverage,progress,seatMetrics:data.seatMetrics??null});
  if(new TextEncoder().encode(result).length>1500000)throw Error('결과 크기 상한 초과 — 분할 저장 필요');
  await q(env.DB,"UPDATE scans SET finished=?,status='complete',result=? WHERE id=? AND status='running'",Date.now(),result,id).run();
  try{await log(env,actor,'scan',id);}catch(e){console.error('scan audit write failed');}return {id};
 }catch(e){await writes.catch(()=>{});if(progress.phase==='complete')progress.phase='saving';progress.updated=Date.now();await q(env.DB,"UPDATE scans SET finished=?,status='failed',error=?,result=? WHERE id=? AND status='running'",Date.now(),String(e.message).slice(0,300),JSON.stringify({progress}),id).run();return {error:String(e.message).slice(0,300)};}
 finally{await q(env.DB,'DELETE FROM scan_lock WHERE owner=?',id).run();}}

const noCache=r=>{let h=new Headers(r.headers);for(const [k,v] of Object.entries(headers))h.set(k,v);return new Response(r.body,{status:r.status,headers:h});};
const readBody=async req=>{if(!req.headers.get('Content-Type')?.includes('application/json'))throw Error('JSON 요청 필요');return req.json();};
async function report(env,actor){const s=await latest(env);if(!s)return fail('완료된 스캔이 없습니다.',409);const result=JSON.parse(s.result);if(result.ruleSet!==RULESET)return fail('새 규칙 기준으로 스캔한 후 보고서를 생성하세요.',409);const settings=result.settings,ss=await suppressions(env),id=crypto.randomUUID();const created=Date.now();let fontData='';// Optional privately uploaded Korean WOFF2 (not included in source).
 const font=await env.REPORTS.get('assets/report-korean.woff2');if(font){if(font.size>12000000)throw Error('보고서 폰트 크기 상한 초과');const a=new Uint8Array(await font.arrayBuffer());let str='';for(let i=0;i<a.length;i+=8192)str+=String.fromCharCode(...a.subarray(i,i+8192));fontData=btoa(str);}
 const range=previousWeek(s.finished);const baseline=await q(env.DB,"SELECT finished,result FROM scans WHERE status='complete' AND started>=? AND started<? AND finished>=? AND finished<? AND json_valid(result) AND json_extract(result,'$.ruleSet')=? AND json_extract(result,'$.settings.customer')=? ORDER BY finished DESC LIMIT 1",range.from-15*60000,range.to,range.from,range.to,RULESET,settings.customer).first();const comparison=compareWeek(result.rules,baseline?JSON.parse(baseline.result).rules:null,baseline?.finished,range);const html=reportHtml({scan:s,settings,rules:result.rules,suppressions:ss,reportId:id,created,fontData,seatMetrics:result.seatMetrics??null,comparison});const pdf=await env.BROWSER.quickAction('pdf',{html,pdfOptions:{format:'a4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:'<div style="font-size:8px;width:100%;text-align:center;color:#667085">Confidential · <span class="pageNumber"></span> / <span class="totalPages"></span></div>',margin:{top:'18mm',bottom:'18mm',left:'17mm',right:'17mm'}}});if(!pdf.ok)throw Error(`PDF 생성 실패 (HTTP ${pdf.status})`);const bytes=await pdf.arrayBuffer();if(new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-')throw Error('PDF 응답 형식 오류');const key=`reports/${id}.pdf`;await env.REPORTS.put(key,bytes,{httpMetadata:{contentType:'application/pdf'}});try{await q(env.DB,'INSERT INTO reports(id,scan_id,created,object_key) VALUES(?,?,?,?)',id,s.id,created,key).run();}catch(e){await env.REPORTS.delete(key);throw e;}try{await log(env,actor,'report',id);}catch{console.error('report audit write failed');}return new Response(bytes,{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${reportFilename(created)}"`}});}
export default {
 async fetch(req,env,ctx){let actor;try{actor=await auth(req,env);}catch{return fail('Cloudflare Access 인증 또는 환경 설정이 필요합니다.',401);}const url=new URL(req.url),p=url.pathname;try{
 if(!p.startsWith('/api/'))return noCache(await env.ASSETS.fetch(req));
 if(req.method!=='GET'&&req.method!=='HEAD'&&req.headers.get('Origin')!==url.origin)return fail('동일 출처 요청만 허용합니다.',403);
 if(req.method==='GET'&&p==='/api/state'){let [settings,s,ss,run,reports]=await Promise.all([config(env),latest(env),suppressions(env),q(env.DB,'SELECT id,started,finished,status,error FROM scans ORDER BY started DESC LIMIT 1').first(),listReports(env.DB)]);let r=s?JSON.parse(s.result):null;if(r?.ruleSet!==RULESET){r=null;s=null;}return json({settings,scan:s?{id:s.id,started:s.started,finished:s.finished,coverage:r.coverage}:null,rules:r?.rules||catalog.map(x=>({...x,status:implemented.includes(x.id)?'unknown':'pending',message:'최초 스캔 필요',findings:[]})),suppressions:ss,run,reports,implemented:implemented.length,actor});}
 if(req.method==='GET'&&p==='/api/scan-progress'){const row=await q(env.DB,'SELECT * FROM scans ORDER BY started DESC LIMIT 1').first();const run=runDetails(row,false);if(run)delete run.diagnostics;return json({run});}
 if(req.method==='GET'&&p==='/api/scan-logs'){const history=(await q(env.DB,'SELECT id,started,finished,status,error FROM scans ORDER BY started DESC LIMIT 20').all()).results;const id=url.searchParams.get('id');if(id&&!/^[a-f0-9-]{36}$/i.test(id))return fail('스캔 ID 확인');const row=id?await q(env.DB,'SELECT * FROM scans WHERE id=?',id).first():await q(env.DB,'SELECT * FROM scans ORDER BY started DESC LIMIT 1').first();if(id&&!row)return fail('스캔 기록 없음',404);return json({history,run:runDetails(row)});}
 if(req.method==='GET'&&p==='/api/scan-debug'){const id=url.searchParams.get('id');if(id&&!/^[a-f0-9-]{36}$/i.test(id))return fail('스캔 ID 확인');const row=id?await q(env.DB,'SELECT * FROM scans WHERE id=?',id).first():await q(env.DB,'SELECT * FROM scans ORDER BY started DESC LIMIT 1').first();if(!row)return fail('스캔 기록 없음',404);return new Response(JSON.stringify(debugExport(row),null,2),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="Cloudflare_Consulting_Debug_${kstDate(row.started)}.json"`}});}
 if(req.method==='POST'&&p==='/api/scan'){const r=await scan(env,{force:true,actor});return json(r,r.error?502:r.busy?409:200);}
 if(req.method==='POST'&&p==='/api/settings'){const b=await readBody(req);if(![5,10,15,30,60,120,180,360,720,1440].includes(b.interval_min))return fail('지원 스캔 주기를 선택하세요.');if(typeof b.customer!=='string'||!b.customer.trim()||b.customer.length>100)return fail('고객사명 확인');await q(env.DB,"UPDATE settings SET interval_min=?,customer=?,domains='',required_datasets='',seat_allocated=NULL,seat_used=NULL,seat_updated=NULL,updated_at=? WHERE id=1",b.interval_min,b.customer.trim(),Date.now()).run();await log(env,actor,'settings','account');return json({ok:true});}
 if(req.method==='POST'&&p==='/api/suppress'){const b=await readBody(req);if(typeof b.key!=='string'||b.key.length>500)return fail('대상 확인');if(typeof b.suppress!=='boolean')return fail('상태 확인');if(b.suppress){const latestScan=await latest(env);if(!latestScan||JSON.parse(latestScan.result).ruleSet!==RULESET||!JSON.parse(latestScan.result).rules.some(r=>r.findings.some(f=>f.key===b.key)))return fail('현재 탐지 결과가 아닙니다.',404);if(typeof b.reason!=='string'||!b.reason.trim()||b.reason.length>500)return fail('알림 제외 사유를 입력하세요.');await q(env.DB,'INSERT INTO suppression(finding_key,reason,actor,created) VALUES(?,?,?,?) ON CONFLICT(finding_key) DO UPDATE SET reason=excluded.reason,actor=excluded.actor,created=excluded.created',b.key,b.reason.trim(),actor,Date.now()).run();}else await q(env.DB,'DELETE FROM suppression WHERE finding_key=?',b.key).run();await log(env,actor,b.suppress?'suppress':'restore',b.key);return json({ok:true});}
 if(req.method==='POST'&&p==='/api/report')return await report(env,actor);
 if(req.method==='POST'&&p==='/api/reports/action'){const b=await readBody(req);if(!['trash','restore','purge'].includes(b.action)||!Array.isArray(b.ids)||b.ids.length<1||b.ids.length>20||!b.ids.every(validReportId))return fail('보고서 작업 요청 확인');const results=[];for(const id of new Set(b.ids)){try{await moveReport(env,id,b.action,actor);results.push({id,ok:true});}catch(e){results.push({id,ok:false,error:String(e.message).slice(0,200)});}}return json({results});}
 if(req.method==='GET'&&/^\/api\/reports\/[a-f0-9-]{36}$/.test(p)){const id=p.split('/').at(-1),r=await getDownload(env.DB,id);if(!r)return fail('보고서 없음',404);const obj=await env.REPORTS.get(r.object_key);if(!obj)return fail('파일 없음',404);return new Response(obj.body,{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${reportFilename(r.created)}"`}});}
 return fail('지원하지 않는 요청',404);
 }catch(e){console.error('request error',p,String(e.message).slice(0,120));return fail(String(e.message).slice(0,220),500);}},
 async scheduled(event,env,ctx){ctx.waitUntil(scan(env).catch(e=>console.error('scheduled scan failed',String(e.message).slice(0,150))));}
};

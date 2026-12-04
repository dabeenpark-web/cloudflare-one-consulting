import {sourceInScope} from './scan-scope.js';
import {loadClientReleases,loadTunnelReleases} from './releases.js';
import {seatUsage,seatResult} from './seat.js';
import {addTrace} from './debug-log.js';
const base='https://api.cloudflare.com/client/v4/accounts/';
const safeId=x=>{if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(x))throw Error('리소스 ID 확인 필요');return x};
export function client(env,fetcher=fetch,trace=null){
 const account=safeId(env.CF_ACCOUNT_ID);if(!/^[a-f0-9]{32}$/i.test(account)||!env.CF_API_TOKEN)throw Error('CF_ACCOUNT_ID / CF_API_TOKEN 설정 필요');
 async function get(path,{emptyItems=false}={}){let u=new URL(base+account+path);let out=[],page=1;const seen=new Set();while(true){if(page>40)throw Error('페이지 수 상한 초과 — 부분 결과 미사용');let started=Date.now(),r,j;try{r=await fetcher(u,{headers:{Authorization:`Bearer ${env.CF_API_TOKEN}`,Accept:'application/json'},signal:AbortSignal.timeout(20000)});j=await r.json().catch(()=>null);}catch(e){if(trace)addTrace(trace,path,'network_error',null,Date.now()-started);throw e;}if(trace)addTrace(trace,path,r.status,j,Date.now()-started);if(!r.ok)throw Error(`Cloudflare API HTTP ${r.status} (${u.pathname.split('/').slice(5).join('/')})`);if(!j)throw Error('Cloudflare API JSON 응답 없음');if(j.success!==true||!Object.hasOwn(j,'result'))throw Error('Cloudflare API 응답 실패');if(!Array.isArray(j.result)){if(emptyItems&&j.result===null&&j.result_info?.total_count===0)return [];return j.result;}out.push(...j.result);const info=j.result_info||{};const cursor=info.cursors?.after||info.cursor;if(info.next){const next=new URL(info.next,u);if(next.origin!==u.origin||next.pathname!==u.pathname||seen.has(next.href))throw Error('페이지 next URL 검증 실패');seen.add(next.href);u=next;page++;continue;}if(Object.hasOwn(info,'next')&&!info.next)return out;if(cursor){if(seen.has(cursor))throw Error('페이지 커서 중복');seen.add(cursor);u.searchParams.set('cursor',cursor);page++;continue;}if(info.total_pages>page||(Number.isFinite(info.total_count)&&out.length<info.total_count)){u.searchParams.set('page',String(++page));continue;}return out;}}
 return {get};
}
export async function collect(env,settings,fetcher=fetch,onProgress=async()=>{},trace=null){
 const {get}=client(env,fetcher,trace),out={};const recordPublic=(path,status,body,ms)=>{if(trace)addTrace(trace,path,status,body,ms);};const task=async(k,fn)=>{if(!sourceInScope(k,settings))return;try{out[k]={ok:true,value:await fn()};}catch(e){out[k]={ok:false,error:String(e.message).slice(0,180)};}if(out[k].ok&&Array.isArray(out[k].value)){const partial=out[k].value.filter(v=>v?.configError||v?.splitError);if(partial.length)out[k].warning=`${partial.length}개 리소스 일부 확인 불가 · ${k==='lists'?'목록 항목 수 미반환':k==='tunnelConfigs'?'로컬 관리 또는 Tunnel 구성 API config/ingress 미반환':k==='splitRoutes'?'Split Tunnel 모드/목록 미확인':'일부 API 응답 확인 필요'}`; }if(out[k].ok&&k==='lists'&&!out[k].warning){const skipped=out[k].value.filter(v=>v.countNotRequired).length;if(skipped)out[k].message=`수집 완료 · 활성 정책 미참조 목록 ${skipped}개 항목 수 확인 생략`;}if(out[k].ok&&k==='tunnelReleases'&&out[k].value?.historyWarning)out[k].warning='cloudflared 일부 공식 출시일 미확인: '+out[k].value.historyWarning;await onProgress(k,out[k]);};
 const arr=x=>{if(!Array.isArray(x))throw Error('목록 응답 확인 필요');return x};
 const map=async(xs,fn)=>{if(xs.length>150)throw Error('MVP 리소스 조회 상한(150) 초과');const a=[];for(let i=0;i<xs.length;i+=5)a.push(...await Promise.all(xs.slice(i,i+5).map(fn)));return a;};
 await Promise.all([
 task('gateway',()=>get('/gateway/configuration')),task('rules',()=>get('/gateway/rules')),
 task('org',()=>get('/access/organizations')),task('tokens',()=>get('/access/service_tokens')),
 task('subscriptions',()=>get('/subscriptions')),task('entitlements',()=>get('/entitlements')),task('users',()=>get('/access/users')),task('registrations',()=>get('/devices/registrations')),
 task('networks',()=>get('/devices/networks')),task('integrations',()=>get('/one/integrations')),task('payload',()=>get('/dlp/payload_log')),task('members',()=>get('/members')),task('physicalDevices',()=>get('/devices/physical-devices')),task('idps',()=>get('/access/identity_providers')),task('clientReleases',()=>loadClientReleases(fetcher,recordPublic)),
 task('profiles',async()=>{let [def,custom]=await Promise.all([get('/devices/policy'),get('/devices/policies')]);let p=[{...def,id:'default',name:'Default profile'},...arr(custom).map(p=>({...p,id:safeId(p.policy_id||p.id)}))];return p;}),
 task('dlpProfiles',()=>get('/dlp/profiles')),task('dlpEntries',()=>get('/dlp/entries')),task('routes',()=>get('/teamnet/routes')),
 task('apps',async()=>map(arr(await get('/access/apps')),async a=>({...a,policies:await get(`/access/apps/${safeId(a.id)}/policies`)}))),
 task('tunnelList',async()=>arr(await get('/cfd_tunnel?is_deleted=false'))),
 task('casbFindings',async()=>{const groups=arr(await get('/data-security/posture/findings'));return map(groups,async g=>{if(typeof g.active_count!=='number')return {...g,configError:'active_count 필드 미확인'};if(g.active_count===0)return {...g,instances:[]};try{if(typeof g.id!=='string'||! /^[A-Za-z0-9+/_=-]{1,512}$/.test(g.id))throw Error('Finding ID 형식 확인 필요');const instances=arr(await get(`/data-security/posture/findings/${encodeURIComponent(g.id)}/instances?archived=false`));return {...g,instances:instances.map(x=>({id:x.id,affliction_date:x.affliction_date,is_archived:x.is_archived}))};}catch(e){return {...g,configError:String(e.message).slice(0,180)};}});}),
 ]);
 // Counts are needed only for lists referenced by active Gateway policies (REU-005).
 await task('lists',async()=>{const all=arr(await get('/gateway/lists'));const refs=new Set((out.rules?.ok?out.rules.value:[]).filter(p=>p.enabled===true&&!p.deleted_at).flatMap(p=>[...String([p.traffic,p.identity,p.device_posture].join(' ')).matchAll(/\$([0-9a-fA-F]{32}|[0-9a-fA-F-]{36})(?![0-9a-fA-F-])/g)].map(m=>m[1].replace(/-/g,'').toLowerCase())));return map(all,async l=>{
  if(Number.isSafeInteger(l.count)&&l.count>=0)return l;
  if(Array.isArray(l.items))return {...l,count:l.items.length};
  if(out.rules?.ok&&!refs.has(String(l.id).replace(/-/g,'').toLowerCase()))return {...l,countNotRequired:true};
  const root=`/gateway/lists/${safeId(l.id)}`;
  try{const detail=await get(root);if(Number.isSafeInteger(detail?.count)&&detail.count>=0)return {...l,count:detail.count};if(Array.isArray(detail?.items))return {...l,count:detail.items.length};}catch{}
  try{const items=arr(await get(root+'/items',{emptyItems:true}));return {...l,count:items.length};}catch{}
  if(typeof l.type==='string'&&/^[A-Z]+$/.test(l.type)){try{const typed=arr(await get('/gateway/lists?type='+encodeURIComponent(l.type))).find(x=>x.id===l.id);if(Number.isSafeInteger(typed?.count)&&typed.count>=0)return {...l,count:typed.count};if(Array.isArray(typed?.items))return {...l,count:typed.items.length};}catch{}}
  return {...l,configError:'목록 항목 수 미반환 (참조 중인 목록, 상세/Items/유형별 조회 후에도 미확인)'};
 });});
 if(out.profiles.ok){await task('splitRoutes',()=>map(out.profiles.value,async p=>{
  if(Array.isArray(p.include)||Array.isArray(p.exclude))return p;
  const root=p.id==='default'?'/devices/policy':`/devices/policy/${safeId(p.id)}`;
  const [inc,exc]=await Promise.allSettled([get(root+'/include'),get(root+'/exclude')]);
  const i=inc.status==='fulfilled'&&Array.isArray(inc.value)?inc.value:null,e=exc.status==='fulfilled'&&Array.isArray(exc.value)?exc.value:null;
  if(i?.length&&!e?.length&&e!==null)return {...p,include:i};if(e?.length&&!i?.length&&i!==null)return {...p,exclude:e};
  return {...p,splitError:'Split Tunnel 모드 또는 목록 확인 불가 (전용 API 결과 모호/오류)'};
 }));}else {out.splitRoutes={ok:false,error:out.profiles.error};await onProgress('splitRoutes',out.splitRoutes);}
 // Separate Connector and configuration reads; locally managed configurations may not be accessible.
 if(out.tunnelList.ok){const ts=arr(out.tunnelList.value);await Promise.all([
 task('tunnels',()=>map(ts,async t=>{const cs=arr(await get(`/cfd_tunnel/${safeId(t.id)}/connections`));const active=cs.filter(c=>Array.isArray(c.conns)&&c.conns.some(x=>x.is_pending_reconnect===false));return {...t,connectors:active.map(c=>safeId(c.id)),connectorVersions:active.map(c=>({id:safeId(c.id),version:c.version??c.conns.find(x=>x.is_pending_reconnect===false)?.client_version}))};})),
 task('tunnelConfigs',()=>map(ts,async t=>{if(['inactive','down'].includes(t.status)||out.routes?.ok&&Array.isArray(out.routes.value)&&out.routes.value.some(r=>r.tunnel_id===t.id&&!r.deleted_at))return {...t,configSkipped:true};if(t.config_src==='local'||(t.config_src!=='cloudflare'&&t.remote_config!==true))return {...t,configError:'로컬 관리 Tunnel 또는 관리 방식 미확인: 서버 설정 확인 필요'};try{const c=await get(`/cfd_tunnel/${safeId(t.id)}/configurations`);if(!c?.config||typeof c.config!=='object')throw Error('Tunnel 구성 API config 미반환 (서버 구성 확인 필요)');if(!Array.isArray(c.config.ingress))throw Error('필드 확인 필요: ingress');return {...t,config:c.config};}catch(e){return {...t,configError:String(e.message).slice(0,180)};}})),
 ]);}else{for(const k of ['tunnels','tunnelConfigs']){out[k]={ok:false,error:'Tunnel 목록 수집 실패: '+out.tunnelList.error};await onProgress(k,out[k]);}}
 await task('tunnelReleases',()=>loadTunnelReleases(fetcher,recordPublic,(out.tunnels?.ok?out.tunnels.value:[]).filter(t=>!t.tun_type||t.tun_type==='cfd_tunnel').flatMap(t=>(t.connectorVersions||[]).map(c=>c.version))));
 // Automatically obtain the allocated quantity from a supported subscription response. No manual fallback.
 try{if(!out.users.ok)throw Error('사용자 Seat 수집 실패: '+out.users.error);const used=seatUsage(out.users.value);out.seatMetrics={used,allocated:null,source:'Access 사용자 Seat 집계'};if(!out.subscriptions.ok&&!out.entitlements.ok)throw Error('구독/Entitlement API 수집 실패: '+out.subscriptions.error+' / '+out.entitlements.error+' — Billing Read / Account Read 확인');let seat;try{seat=seatResult(out.users.value,out.subscriptions.value,out.entitlements.value);}catch(e){throw Error(e.message+(!out.subscriptions.ok?' · 구독 API '+out.subscriptions.error+' — Billing Read 확인':'')+(!out.entitlements.ok?' · Entitlement API '+out.entitlements.error+' — Account Read 확인':''));}out.seat={ok:true,value:seat};out.seatMetrics=seat;}catch(e){out.seat={ok:false,error:e.message};}
 await onProgress('seat',out.seat);
 return out;
}

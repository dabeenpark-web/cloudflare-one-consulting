const base='https://api.cloudflare.com/client/v4/accounts/';
const safeId=x=>{if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(x))throw Error('리소스 ID 확인 필요');return x};
export function client(env,fetcher=fetch){
 const account=safeId(env.CF_ACCOUNT_ID);if(!/^[a-f0-9]{32}$/i.test(account)||!env.CF_API_TOKEN)throw Error('CF_ACCOUNT_ID / CF_API_TOKEN 설정 필요');
 async function get(path){let u=new URL(base+account+path);let out=[],page=1;const seen=new Set();while(true){if(page>40)throw Error('페이지 수 상한 초과 — 부분 결과 미사용');let r=await fetcher(u,{headers:{Authorization:`Bearer ${env.CF_API_TOKEN}`,Accept:'application/json'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(`Cloudflare API HTTP ${r.status} (${u.pathname.split('/').slice(5).join('/')})`);let j=await r.json();if(j.success!==true||!Object.hasOwn(j,'result'))throw Error('Cloudflare API 응답 실패');if(!Array.isArray(j.result))return j.result;out.push(...j.result);const info=j.result_info||{};const cursor=info.cursors?.after||info.cursor;if(info.next){const next=new URL(info.next,u);if(next.origin!==u.origin||next.pathname!==u.pathname||seen.has(next.href))throw Error('페이지 next URL 검증 실패');seen.add(next.href);u=next;page++;continue;}if(Object.hasOwn(info,'next')&&!info.next)return out;if(cursor){if(seen.has(cursor))throw Error('페이지 커서 중복');seen.add(cursor);u.searchParams.set('cursor',cursor);page++;continue;}if(info.total_pages>page||(Number.isFinite(info.total_count)&&out.length<info.total_count)){u.searchParams.set('page',String(++page));continue;}return out;}}
 return {get};
}
export async function collect(env,settings,fetcher=fetch,onProgress=async()=>{}){
 const {get}=client(env,fetcher),out={};const task=async(k,fn)=>{try{out[k]={ok:true,value:await fn()};}catch(e){out[k]={ok:false,error:String(e.message).slice(0,180)};}if(out[k].ok&&Array.isArray(out[k].value)){const partial=out[k].value.filter(v=>v?.configError||v?.splitError);if(partial.length)out[k].warning=`${partial.length}개 리소스 일부 확인 불가`; }await onProgress(k,out[k]);};
 const arr=x=>{if(!Array.isArray(x))throw Error('목록 응답 확인 필요');return x};
 const map=async(xs,fn)=>{if(xs.length>150)throw Error('MVP 리소스 조회 상한(150) 초과');const a=[];for(let i=0;i<xs.length;i+=5)a.push(...await Promise.all(xs.slice(i,i+5).map(fn)));return a;};
 await Promise.all([
 task('gateway',()=>get('/gateway/configuration')),task('rules',()=>get('/gateway/rules')),
 task('org',()=>get('/access/organizations')),task('tokens',()=>get('/access/service_tokens')),
 task('users',()=>get('/access/users')),task('registrations',()=>get('/devices/registrations')),
 task('networks',()=>get('/devices/networks')),task('integrations',()=>get('/one/integrations')),task('payload',()=>get('/dlp/payload_log')),task('members',()=>get('/members')),task('logpush',()=>get('/logpush/jobs')),
 task('profiles',async()=>{let [def,custom]=await Promise.all([get('/devices/policy'),get('/devices/policies')]);let p=[{...def,id:'default',name:'Default profile'},...arr(custom).map(p=>({...p,id:safeId(p.policy_id||p.id)}))];return p;}),
 task('dlpProfiles',()=>get('/dlp/profiles')),task('dlpEntries',()=>get('/dlp/entries')),task('routes',()=>get('/teamnet/routes')),task('lists',()=>get('/gateway/lists')),
 task('apps',async()=>map(arr(await get('/access/apps')),async a=>({...a,policies:await get(`/access/apps/${safeId(a.id)}/policies`)}))),
 task('tunnelList',async()=>arr(await get('/cfd_tunnel?is_deleted=false'))),
 task('casbFindings',async()=>{const groups=arr(await get('/data-security/posture/findings'));return map(groups,async g=>{if(typeof g.active_count!=='number')return {...g,configError:'active_count 필드 미확인'};if(g.active_count===0)return {...g,instances:[]};try{if(typeof g.id!=='string'||! /^[A-Za-z0-9+/_=-]{1,512}$/.test(g.id))throw Error('Finding ID 형식 확인 필요');const instances=arr(await get(`/data-security/posture/findings/${encodeURIComponent(g.id)}/instances?archived=false`));return {...g,instances:instances.map(x=>({id:x.id,affliction_date:x.affliction_date,is_archived:x.is_archived}))};}catch(e){return {...g,configError:String(e.message).slice(0,180)};}});}),
 ]);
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
 task('tunnels',()=>map(ts,async t=>{const cs=arr(await get(`/cfd_tunnel/${safeId(t.id)}/connections`));return {...t,connectors:cs.filter(c=>Array.isArray(c.conns)&&c.conns.some(x=>x.is_pending_reconnect===false)).map(c=>safeId(c.id))};})),
 task('tunnelConfigs',()=>map(ts,async t=>{if(t.config_src==='local'||(t.config_src!=='cloudflare'&&t.remote_config!==true))return {...t,configError:'로컬 관리 Tunnel 또는 관리 방식 미확인: 서버 설정 확인 필요'};try{const c=await get(`/cfd_tunnel/${safeId(t.id)}/configurations`);if(!c?.config)throw Error('config 응답 없음');return {...t,config:c.config};}catch(e){return {...t,configError:String(e.message).slice(0,180)};}})),
 ]);}else{for(const k of ['tunnels','tunnelConfigs']){out[k]={ok:false,error:'Tunnel 목록 수집 실패: '+out.tunnelList.error};await onProgress(k,out[k]);}}
 // Access user seat flags provide a deduplicated usage estimate; allocation remains manual.
 try{
  if(!(settings.seat_allocated>0))throw Error('할당 Seat 수동 입력 필요 — Overview 할당 수량 API 미확인');
  let used=null,source='';
  if(out.users.ok&&Array.isArray(out.users.value)&&out.users.value.every(u=>typeof u.access_seat==='boolean'&&typeof u.gateway_seat==='boolean'&&(!(u.access_seat||u.gateway_seat)||typeof u.seat_uid==='string'&&u.seat_uid))){used=new Set(out.users.value.filter(u=>u.access_seat||u.gateway_seat).map(u=>u.seat_uid)).size;source='Access 사용자 Seat 플래그 집계 (Overview 대조 필요)';}
  else if(Number.isInteger(settings.seat_used)&&settings.seat_used>=0&&settings.seat_updated){used=settings.seat_used;source='수동 Overview 입력';}
  else throw Error('사용 Seat 자동 집계 불가 — Seat 플래그/ID 또는 수동 사용 수량 확인');
  out.seat={ok:true,value:{allocated:settings.seat_allocated,used,source,updated:settings.seat_updated}};
 }catch(e){out.seat={ok:false,error:e.message};}
 await onProgress('seat',out.seat);
 return out;
}

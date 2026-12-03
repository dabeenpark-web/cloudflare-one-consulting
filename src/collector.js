const base='https://api.cloudflare.com/client/v4/accounts/';
const safeId=x=>{if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(x))throw Error('리소스 ID 확인 필요');return x};
export function client(env,fetcher=fetch){
 const account=safeId(env.CF_ACCOUNT_ID);if(!/^[a-f0-9]{32}$/i.test(account)||!env.CF_API_TOKEN)throw Error('CF_ACCOUNT_ID / CF_API_TOKEN 설정 필요');
 async function get(path){let u=new URL(base+account+path);let out=[],page=1;const seen=new Set();while(true){if(page>40)throw Error('페이지 수 상한 초과 — 부분 결과 미사용');let r=await fetcher(u,{headers:{Authorization:`Bearer ${env.CF_API_TOKEN}`,Accept:'application/json'},signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error(`Cloudflare API HTTP ${r.status} (${u.pathname.split('/').slice(4).join('/')})`);let j=await r.json();if(j.success!==true||!Object.hasOwn(j,'result'))throw Error('Cloudflare API 응답 실패');if(!Array.isArray(j.result))return j.result;out.push(...j.result);const info=j.result_info||{};const cursor=info.cursors?.after||info.cursor;if(cursor){if(seen.has(cursor))throw Error('페이지 커서 중복');seen.add(cursor);u.searchParams.set('cursor',cursor);page++;continue;}if(info.total_pages>page||(Number.isFinite(info.total_count)&&out.length<info.total_count)){u.searchParams.set('page',String(++page));continue;}return out;}}
 return {get};
}
export async function collect(env,settings,fetcher=fetch,onProgress=async()=>{}){
 const {get}=client(env,fetcher),out={};const task=async(k,fn)=>{try{out[k]={ok:true,value:await fn()};}catch(e){out[k]={ok:false,error:String(e.message).slice(0,180)};}await onProgress(k,out[k]);};
 const arr=x=>{if(!Array.isArray(x))throw Error('목록 응답 확인 필요');return x};
 const map=async(xs,fn)=>{if(xs.length>150)throw Error('MVP 리소스 조회 상한(150) 초과');const a=[];for(let i=0;i<xs.length;i+=5)a.push(...await Promise.all(xs.slice(i,i+5).map(fn)));return a;};
 await Promise.all([
 task('gateway',()=>get('/gateway/configuration')),task('rules',()=>get('/gateway/rules')),
 task('org',()=>get('/access/organizations')),task('tokens',()=>get('/access/service_tokens')),
 task('users',()=>get('/access/users')),task('registrations',()=>get('/devices/registrations')),
 task('networks',()=>get('/devices/networks')),task('integrations',()=>get('/one/integrations')),task('payload',()=>get('/dlp/payload_log')),task('members',()=>get('/members')),task('logpush',()=>get('/logpush/jobs')),
 task('profiles',async()=>{let [def,custom]=await Promise.all([get('/devices/policy'),get('/devices/policies')]);let p=[{...def,id:'default',name:'Default profile'},...arr(custom).map(p=>({...p,id:safeId(p.policy_id||p.id)}))];return p; }),
 task('apps',async()=>map(arr(await get('/access/apps')),async a=>({...a,policies:await get(`/access/apps/${safeId(a.id)}/policies`)}))),
 task('tunnelList',async()=>arr(await get('/cfd_tunnel?is_deleted=false'))),
 ]);
 // Separate Connector and configuration reads; locally managed configurations may not be accessible.
 if(out.tunnelList.ok){const ts=arr(out.tunnelList.value);await Promise.all([
 task('tunnels',()=>map(ts,async t=>{const cs=arr(await get(`/cfd_tunnel/${safeId(t.id)}/connections`));return {...t,connectors:cs.filter(c=>Array.isArray(c.conns)&&c.conns.some(x=>x.is_pending_reconnect===false)).map(c=>safeId(c.id))};})),
 task('tunnelConfigs',()=>{if(ts.some(t=>t.config_src!=='cloudflare'&&t.remote_config!==true))throw Error('로컬 관리 Tunnel 존재: 서버 설정 미조회');return map(ts,async t=>{const c=await get(`/cfd_tunnel/${safeId(t.id)}/configurations`);return {...t,config:c.config};});}),
 ]);}else{for(const k of ['tunnels','tunnelConfigs']){out[k]={ok:false,error:'Tunnel 목록 수집 실패: '+out.tunnelList.error};await onProgress(k,out[k]);}}
 // Public API for Overview allocation/usage pair not established. Optional manual dashboard values are explicitly identified.
 if(settings.seat_allocated>0&&settings.seat_used>=0&&settings.seat_updated){out.seat={ok:true,value:{allocated:settings.seat_allocated,used:settings.seat_used,source:'수동 Overview 입력',updated:settings.seat_updated}};}else out.seat={ok:false,error:'Overview 할당/사용 Seat API 매핑 미확인 — 설정에서 대시보드 수동 입력 가능'};
 await onProgress('seat',out.seat);
 return out;
}

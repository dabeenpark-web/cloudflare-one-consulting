const one='https://developers.cloudflare.com/cloudflare-one/';const api='https://developers.cloudflare.com/api/resources/zero_trust/';
const docs=(title,path)=>({title,url:one+path});
const device=docs('Device profiles','team-and-resources/devices/cloudflare-one-client/configure/device-profiles/');
const client=docs('Device client settings','team-and-resources/devices/cloudflare-one-client/configure/settings/');
const reg=docs('Device registration','team-and-resources/devices/device-registration/');
const seat=docs('Seat management','team-and-resources/users/seat-management/');
const policy=docs('Access policies','access-controls/policies/');
const session=docs('Session management','access-controls/access-settings/session-management/');
const mfa=docs('Independent MFA','access-controls/access-settings/independent-mfa/');
const gateway=docs('Traffic controls','traffic-controls/');const http=docs('Set up HTTP filtering','traffic-controls/get-started/http/');
const tls=docs('TLS decryption','traffic-controls/http-policies/tls-decryption/');
const dlp=docs('Data loss prevention','data-loss-prevention/');const dlpPolicy=docs('Scan HTTP traffic','data-loss-prevention/dlp-policies/');
const casb=docs('Manage security findings','cloud-and-saas-findings/manage-findings/');
const tunnel=docs('Configure a tunnel','networks/connectors/cloudflare-tunnel/configure-tunnels/');
const route=docs('Add routes','networks/routes/add-routes/');
const log=docs('Logpush integration','insights/logs/logpush/');
const token=docs('Service tokens','access-controls/service-credentials/service-tokens/');
const byPrefix={OVR:[docs('Analytics overview','insights/analytics-overview/'),seat,{title:'Account subscriptions API',url:'https://developers.cloudflare.com/api/resources/accounts/subresources/subscriptions/methods/get/'},{title:'Account Entitlements API',url:'https://developers.cloudflare.com/api/resources/accounts/subresources/entitlements/'}],DEV:[device,client],USR:[seat,reg],ACC:[policy],GW:[gateway,http],DLP:[dlp,dlpPolicy],CAS:[casb],REU:[{title:'Gateway lists API',url:api+'subresources/gateway/subresources/lists/'}],INT:[casb],SET:[session,mfa],TUN:[tunnel,route],ADM:[{title:'Account roles and permissions',url:'https://developers.cloudflare.com/fundamentals/manage-members/roles/'}]};
const overrides={
 'DEV-002':[docs('Split Tunnels','team-and-resources/devices/cloudflare-one-client/configure/route-traffic/split-tunnels/')], 'DEV-003':[docs('Managed networks','team-and-resources/devices/cloudflare-one-client/configure/managed-networks/'),docs('Split Tunnels','team-and-resources/devices/cloudflare-one-client/configure/route-traffic/split-tunnels/')], 'DEV-004':[reg,seat],'DEV-005':[reg],'DEV-011':[docs('Local Domain Fallback','team-and-resources/devices/cloudflare-one-client/configure/route-traffic/local-domains/')], 'DEV-010':[policy,device],
 'ACC-006':[session,policy],'ACC-008':[token],'ACC-009':[token], 'ACC-011':[policy], 'GW-004':[tls,docs('Gateway troubleshooting','troubleshooting/gateway/')], 'GW-005':[tls], 'GW-006':[docs('Protocol detection','traffic-controls/network-policies/protocol-detection/'),tls],'GW-007':[http,tls],'GW-008':[tls,docs('Gateway troubleshooting','troubleshooting/gateway/')], 'GW-011':[http,docs('Gateway troubleshooting','troubleshooting/gateway/')], 'GW-014':[http,tls], 'GW-017':[log], 'DLP-003':[docs('Logging options','data-loss-prevention/dlp-policies/logging-options/')],'DLP-004':[docs('Logging options','data-loss-prevention/dlp-policies/logging-options/')], 'DLP-008':[dlpPolicy,tls], 'SET-001':[seat], 'SET-002':[seat], 'SET-003':[session], 'SET-004':[mfa,docs('Enforce MFA','access-controls/policies/mfa-requirements/')], 'TUN-010':[docs('Origin parameters','networks/connectors/cloudflare-tunnel/configure-tunnels/origin-parameters/'),{title:'Tunnel configuration API',url:api+'subresources/tunnels/subresources/cloudflared/subresources/configurations/methods/get/'}], 'TUN-011':[policy,tunnel], 'ADM-004':[log], 'ADM-005':[log]};
export function ruleDocs(id){return overrides[id]||byPrefix[String(id).split('-')[0]]||[{title:'Cloudflare One documentation',url:one}];}

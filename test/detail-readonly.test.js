import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const ui=readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
const details=ui.slice(ui.indexOf('function details('),ui.indexOf('function showFinding('));
const rule={id:'CAS-003',area:'CASB',type:'Configuration',name:'Critical Finding',severity:'Critical',reason:'reason',impact:'impact',remediation:'remediation',path:'path'};
function render(f){const elements={detailBody:{innerHTML:'',insertAdjacentHTML(_,html){this.innerHTML=html+this.innerHTML;}},detail:{open:false,showModal(){this.open=true;}},prevFinding:{},nextFinding:{}};const ctx={$:id=>elements[id],e:String,severity:String,dates:String,ruleDocs:()=>[{url:'https://developers.cloudflare.com/',title:'docs'}],rule,f,detailGroup:{items:[f,f]},detailPage:0,showFinding(){},statusNames:{}};runInNewContext(details+'\ndetails(rule,f,true)',ctx);return elements.detailBody.innerHTML;}
test('detail modal is read-only for active and suppressed findings, with evidence and pagination retained',()=>{for(const sup of [undefined,{reason:'approved exception',actor:'admin',created:1}]){const html=render({key:'a',label:'resource',evidence:'evidence text',sup});assert.doesNotMatch(html,/data-suppress|다시 알리지 않음|알림 복원/);assert.match(html,/1 \/ 2/);assert.match(html,/evidence text/);assert.match(html,/Cloudflare 공식 문서/);if(sup)assert.match(html,/approved exception/);}});
test('group suppression and restore still available on list',()=>{assert.match(ui,/g\.active\?` <button class="smallbutton" data-suppress-group/);assert.match(ui,/g\.suppressed\?` <button class="smallbutton" data-restore-group/);assert.match(ui,/changeGroupSuppression\(b\.dataset\.suppressGroup,true\)/);assert.match(ui,/changeGroupSuppression\(b\.dataset\.restoreGroup,false\)/);});

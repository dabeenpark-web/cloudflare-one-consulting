import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {findingsViewState} from '../src/ui-feedback.js';
const rules=Array.from({length:55},()=>({findings:[{key:'old'}]}));
const complete={scan:{id:'old',coverage:55},run:{status:'complete'},rules};
test('manual request and automatic scan hide stale results but keep total rule count',()=>{
 const empty={running:true,scan:null,hasResults:false,coverage:0,total:55};
 assert.deepEqual(findingsViewState(complete,null,true),empty);
 assert.deepEqual(findingsViewState(complete,{status:'running'},false),empty);
 assert.deepEqual(findingsViewState({...complete,run:{status:'running'}},null),empty);
});
test('new complete results are displayed; no result and failure never imply a completed clean scan',()=>{
 assert.deepEqual(findingsViewState(complete,{status:'complete'}),{running:false,scan:complete.scan,hasResults:true,coverage:55,total:55});
 for(const status of ['failed','complete'])assert.deepEqual(findingsViewState({...complete,scan:null,run:{status}},null),{running:false,scan:null,hasResults:false,coverage:0,total:55});
});
test('dashboard template preserves cards, filter and table when results are absent',()=>{
 const ui=fs.readFileSync(new URL('../src/ui.js',import.meta.url),'utf8');
 const body=ui.slice(ui.indexOf('function render(){'),ui.indexOf("else if(view==='catalog'){c.innerHTML"));
 assert.match(body,/const display=diagnosisState\(\)/);
 assert.match(body,/class="metrics"/);assert.equal((body.match(/class="metric"/g)||[]).length,4);
 assert.match(body,/\$\{coverage\} \/ \$\{display.total\}/);
 assert.match(body,/\$\{filterBar\(\)\}<table>/);assert.match(body,/id="rows"/);
 assert.match(body,/display.hasResults&&coverage<display.total/);
 assert.doesNotMatch(body,/c\.innerHTML='';return/);
 assert.match(ui,/if\(!diagnosisState\(\)\.hasResults\)return \[\]/);
 assert.match(ui,/스캔 진행 중입니다\. 완료 후 탐지 결과가 표시됩니다/);
});

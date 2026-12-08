// 首頁右側面板分頁與 71／76 操作狀態機：分頁分配、排煙機先停機再收納、吊臂分段到位、朝向限制。
import assert from 'node:assert/strict';
import {bucketChildren} from '../dist/command-menu.js';
import {stepSmoke,stepRescue,fanSlewToward,craneSlewToward,SMOKE_OPS,RESCUE_OPS} from '../dist/home-support-ops.js';

// 1. 依標記分配面板子元素；分隔線移除；標記前的元素歸入預設分頁。
{const el=(cls,text='')=>({classList:{contains:c=>c===cls},textContent:text,removed:false,remove(){this.removed=true}});
 const pre=el('x'),patient=el('patient-panel'),fire=el('fire-controls'),status=el('firestatus'),eye=el('eyebrow','指揮操作'),sel=el('select'),div=el('divider'),vent=el('eyebrow','開口與通風情境'),note=el('note');
 const b=bucketChildren([pre,patient,fire,status,eye,sel,div,vent,note],[['patients',e=>e.classList.contains('patient-panel')],['fire',e=>e.classList.contains('fire-controls')||e.classList.contains('firestatus')],['deploy',e=>e.classList.contains('eyebrow')&&e.textContent==='指揮操作'],['vent',e=>e.classList.contains('eyebrow')&&e.textContent==='開口與通風情境']],'deploy');
 assert.deepEqual(b.patients,[patient]);assert.deepEqual(b.fire,[fire,status]);assert.deepEqual(b.deploy,[pre,eye,sel]);assert.deepEqual(b.vent,[vent,note]);assert(div.removed,'分隔線移除');}

// 2. 排煙機：展開完成後才起轉；收納時先降速到 0 才收臂。
{const s={u:0,target:1,level:0,fanOn:true};let deployed=0,at=0;
 for(let t=0;t<SMOKE_OPS.deployTime+SMOKE_OPS.spinTime+1;t+=.1){const ev=stepSmoke(s,.1);if(ev.deployed)deployed++;if(ev.atSpeed)at++;if(s.u<1)assert.equal(s.level,0,'未展開完成不得起轉');}
 assert.equal(s.u,1);assert.equal(s.level,1);assert.equal(deployed,1);assert.equal(at,1);
 s.fanOn=false;s.target=0;stepSmoke(s,1);assert.equal(s.u,1,'葉輪未停不得收臂');
 let stowed=0;for(let t=0;t<SMOKE_OPS.spinTime+SMOKE_OPS.stowTime+1;t+=.1)if(stepSmoke(s,.1).stowed)stowed++;
 assert.equal(s.u,0);assert.equal(s.level,0);assert.equal(stowed,1);}

// 3. 吊臂：先到支撐腳＋燈塔，再到吊臂作業，收車回 0；每段只回報一次到位。
{const s={u:0,target:RESCUE_OPS.lightU};let n=0;for(let t=0;t<RESCUE_OPS.fullTime;t+=.1)if(stepRescue(s,.1).reached)n++;
 assert.equal(s.u,RESCUE_OPS.lightU);assert.equal(n,1);s.target=1;for(let t=0;t<RESCUE_OPS.fullTime;t+=.1)stepRescue(s,.1);assert.equal(s.u,1);
 s.target=0;for(let t=0;t<RESCUE_OPS.fullTime+1;t+=.1)stepRescue(s,.1);assert.equal(s.u,0);}

// 4. 朝向：首頁 76、71 停在 heading π/2（車尾朝 +X）；排煙機限 ±170°，吊臂只在車尾半圈。
{const fan=fanSlewToward({x:-33,z:14.6,heading:Math.PI/2},0,4);assert(Math.abs(fan)<=170*Math.PI/180);
 assert(Math.abs(fanSlewToward({x:0,z:0,heading:Math.PI/2},10,0))<1e-9,'正後方 = 0');
 for(const [tx,tz] of [[0,0],[50,14.6],[33,-20],[33,40]]){const a=craneSlewToward({x:33,z:14.6,heading:Math.PI/2},tx,tz);assert(a>=0&&a<=Math.PI,'吊臂角度在車尾半圈');}}
console.log('home-command-menu ok');

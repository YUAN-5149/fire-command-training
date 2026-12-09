import assert from 'node:assert/strict';import * as T from 'three';
import {load} from './load-aerial.mjs';
import {createAerialRescue} from '../dist/aerial-rescue.js';
import {applyAerialModel} from '../dist/imported-aerial.js';
function person(root){const body=new T.Group();root.add(body);const boots=[-1,1].map(x=>{const b=new T.Mesh(new T.BoxGeometry(.15,.2,.3));b.position.set(x*.1,.1,0);body.add(b);return b});return {body,boots,legs:[new T.Group(),new T.Group()],arms:[new T.Group(),new T.Group()],beam:new T.Group()};}
const messages=[];const a=createAerialRescue(new T.Scene(),person,(text,stage)=>messages.push({text,stage}));applyAerialModel(a,await load());a.start();let frames=0,minZ=Infinity;
function tick(running=true){a.update(.05,running);a.updateImported();assert(!a.nativePose.blocked,JSON.stringify({t:a.elapsed,pose:a.nativePose,messages:messages.slice(-3)}));assert(a.nativePose.error<.04||a.mission&&a.mission.time<17,'end point error');minZ=Math.min(minZ,a.motion.clearance().minZ);assert(a.motion.clearance().safe,'post-gate collision');
if(frames%50===0)for(const suffix of ['','001']){
 const rod=a.importedVisual.getObjectByName('Ram_rod_root'+suffix),barrel=a.importedVisual.getObjectByName('Ram_barrel_root'+suffix);
 const direction=barrel.getWorldPosition(new T.Vector3()).sub(rod.getWorldPosition(new T.Vector3())).normalize();
 assert(new T.Vector3(1,0,0).transformDirection(rod.matrixWorld).dot(direction)>.9999,'rod stays aligned to cylinder');
 assert(new T.Vector3(1,0,0).transformDirection(barrel.matrixWorld).dot(direction)<-.9999,'barrel tracks upper mount');
}
frames++;}
while(a.elapsed<38)tick();assert(a.nativePose.ready);assert(a.accept());while(a.elapsed<70)tick();
for(const [floor,task] of [[4,'查看'],[2,'出水防護'],[3,'查看'],[2,'返回待命']]){assert(a.assignMission(floor,task));while(a.mission.time<17)tick();assert(a.mission.arrived);if(task!=='返回待命')assert(a.mission.destination.z===6.6&&a.mission.destination.x===-4,'same facade window');}
for(const floor of [5,6]){const previous=a.mission,pose=a.motion.pose;assert(!a.assignMission(floor,'查看'),'unreachable facade target is rejected');assert.equal(a.mission,previous);assert.deepEqual(a.motion.pose,pose);}
assert(a.assignMission(4,'查看'));for(let i=0;i<160;i++)tick();const p=a.nativePose.position.clone(),angles=a.motion.pose,time=a.mission.time;for(let i=0;i<20;i++)tick(false);assert(a.nativePose.position.distanceTo(p)<1e-9);assert.equal(a.mission.time,time);assert.deepEqual(a.motion.pose,angles);
assert(a.assignMission(3,'查看'));while(a.mission.time<17)tick();assert(a.mission.arrived);
console.log({frames,minZ,elapsed:a.elapsed,stages:messages.map(x=>x.stage),last:a.nativePose.position.toArray()});

// 停車位置選項：每個選項都能完成接人下降與後續任務，全程不受阻、無碰撞；救援開始後不能換位置；偏西會被拒絕且回到原位。
{const {aerialParkingOptions}=await import('../dist/staging.js');
 for(const o of aerialParkingOptions){
  const b=createAerialRescue(new T.Scene(),person,()=>{});applyAerialModel(b,await load());
  const r=b.setParking(o.x,o.z);assert(r.ok,o.key+' '+r.reason);assert.deepEqual(b.parking,{x:o.x,z:o.z});
  assert(Math.abs(b.importedVisual.position.x-o.x)<1e-9&&Math.abs(b.importedVisual.position.z-o.z)<1e-9);
  b.start();assert(!b.setParking(0,10).ok,'救援開始後鎖定位置');
  const run=n=>{for(let i=0;i<n;i++){b.update(.1,true);b.updateImported(.1);assert(!b.nativePose.blocked,o.key+' blocked at '+b.elapsed);assert(b.motion.clearance().safe,o.key+' collision');}};
  run(400);assert(b.nativePose.ready,o.key+' 籃架到位');assert(b.accept());run(1200);assert.equal(b.elapsed,70,o.key+' 完成接人下降');
  assert(Math.abs(b.groundTarget.z-(o.z>=12?12.5:15.5))<1e-9,'地面接應點依車道');
  for(const [f,task] of [[3,'查看'],[2,'返回待命']]){assert(b.assignMission(f,task),o.key+' '+f+task);run(220);assert(b.mission.arrived,o.key+' '+f+task+' 到位');}
 }
 const c=createAerialRescue(new T.Scene(),person,()=>{});applyAerialModel(c,await load());
 const bad=c.setParking(-4,10);assert(!bad.ok&&bad.miss==='二樓待救者');assert.deepEqual(c.parking,{x:0,z:10});assert(Math.abs(c.importedVisual.position.x)<1e-9,'失敗時回到原位');
 c.start();c.accept();}
console.log('aerial parking options ok');

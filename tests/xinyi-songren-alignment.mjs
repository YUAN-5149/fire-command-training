import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {alignmentRows,createSongrenAlignment,SONGREN_REVIEW,rowAt} from '../dist/xinyi-songren-alignment.js';
import {addLanesToScene} from '../dist/xinyi-lanes.js';
import {buildHeightField} from '../dist/xinyi-street-world.js';
import {buildStreetTrees} from '../dist/xinyi-street-life.js';
import {terrainTriangleHeight} from '../dist/xinyi-road-drape.js';
const j=n=>JSON.parse(fs.readFileSync(new URL('../dist/assets/'+n,import.meta.url)));
const data=j('lanes-xinyi.json'),furniture=j('street-furniture-xinyi.json'),district=j('district-xinyi.json'),features=j('xinyi-road-network.json').features;
const source=JSON.stringify({data,furniture,features}),ground=buildHeightField(district.buildings,district.bbox),scene=new T.Scene(),lanes=addLanesToScene({T,scene,data,ground});
const original=new Map(lanes.children.map(m=>[m,m.geometry])),rows=alignmentRows(features,data);
assert.equal(rows.length,31);assert.equal(rows.at(-1).z-rows[0].z,60);
for(const r of rows){assert.ok(r.lo<r.westEdge&&r.westEdge<r.westDivider&&r.westDivider<r.center&&r.center<r.eastDivider&&r.eastDivider<r.eastEdge&&r.eastEdge<r.hi);}
assert.equal(rowAt(rows,439),null);assert.equal(rowAt(rows,501),null);
assert.deepEqual(alignmentRows([],data),[],'missing source fails closed');
const junction=structuredClone(data);junction.intersections.push([280,450,310,450,310,460,280,460]);assert.deepEqual(alignmentRows(features,junction),[],'never extend continuous paint through a junction');
const detail=createSongrenAlignment({T,scene,laneMesh:lanes,laneData:data,features,ground,trees:furniture.trees});
assert.ok(detail);assert.ok(detail.changes.length>0);assert.equal(detail.stats.wells,18);
const {bays,directions,hedges}=detail.layout;
assert.equal(bays.length,8);assert.equal(detail.stats.cars,5);
assert.deepEqual(directions.map(d=>[d.east,d.turn]),[[false,-1],[false,1],[true,-1],[true,0]]);
assert.ok(hedges[0].points.length>25);
for(const bay of bays){
 for(const [,z] of [...furniture.hydrants,...furniture.busStops].filter(([x])=>x>=280&&x<=310))
  assert.ok(z<bay.start-3||z>bay.end+3);
 for(const [x,z] of furniture.trees)if(z>=bay.start&&z<=bay.end)assert.ok(Math.abs(x-bay.x)>1.7);
 for(const red of detail.layout.red)assert.ok(red[0][1]>bay.end);
 const x=detail.constrainTraffic(bay.x,bay.z,bay.east?0:Math.PI);
 assert.ok(Math.abs(x-bay.x)>2.6);
}
const cars=detail.root.getObjectByName('Songren parked cars');
for(const mesh of cars.children.filter(m=>m.isInstancedMesh)){
 const instances=bays.filter(b=>b.car&&mesh.name.endsWith(b.car[0]));
 assert.equal(mesh.count,instances.length);
 instances.forEach((b,i)=>{
  const m=new T.Matrix4();mesh.getMatrixAt(i,m);
  const box=mesh.geometry.boundingBox.clone().applyMatrix4(m);
  assert.ok(box.min.z>b.start&&box.max.z<b.end);
  const edge=rowAt(rows,b.z)[b.key];
  assert.ok(box.min.x>edge+b.left&&box.max.x<edge+b.right);
  assert.equal(Math.sign(m.elements[10]),b.east?-1:1);
 });
}
assert.equal(detail.circles().length,15);detail.setTrafficVisible(false);assert.equal(detail.circles().length,0);assert.equal(cars.visible,false);detail.setTrafficVisible(true);
const foliage=detail.root.getObjectByName('Songren hedge undergrowth');
detail.setTreesVisible(false);assert.equal(foliage.visible,false);detail.setTreesVisible(true);
for(let i=0,p=foliage.geometry.attributes.position;i<p.count;i++){
 const x=p.getX(i),z=p.getZ(i),r=rowAt(rows,z);
 assert.ok(x<r.hi&&x>r.hi-2.1,'hedge stays in east verge');
}
let shrubs=false;
detail.attachForest({addHedges(h){assert.equal(h.hedges,hedges);},setHedgeVisible(name,on){shrubs=on;}});
assert.equal(shrubs,true);detail.setVisible(false);assert.equal(shrubs,false);assert.equal(detail.circles().length,0);detail.setVisible(true);
const ray=new T.Raycaster();let checked=0;
for(const mesh of [...detail.painted,...detail.root.children.filter(m=>m.userData.lift)]){const p=mesh.geometry.attributes.position;assert.ok(p.count>0);for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=rowAt(rows,Math.max(440,Math.min(500,z)));assert.ok(z>=439.999&&z<=500.001);assert.ok(x>=r.lo-(detail.painted.includes(mesh)?.001:2.881)&&x<=r.hi+.001);assert.ok(Math.abs(y-terrainTriangleHeight(ground,x,z)-mesh.userData.lift)<.0001,'paint and soil follow the same triangle ground as asphalt');checked++;}}
// Two distinct continuous yellow stripes: downward rays across the reviewed interval.
for(let z=441;z<500;z+=3.7){const r=rowAt(rows,z);for(const sign of [-1,1]){const x=r.center+sign*SONGREN_REVIEW.display.doubleOffset;ray.set(new T.Vector3(x,ground.at(x,z)+5,z),new T.Vector3(0,-1,0));assert.ok(ray.intersectObject(detail.painted[0]).length>0);}ray.set(new T.Vector3(r.center,ground.at(r.center,z)+5,z),new T.Vector3(0,-1,0));assert.equal(ray.intersectObject(detail.painted[0]).length,0,'separate double yellow stripes');}
for(const [m,g]of original){if(!detail.changes.some(c=>c.mesh===m))assert.equal(m.geometry,g,'all road, curb, zebra and other geometry unchanged');}
detail.setVisible(false);for(const [m,g]of original)assert.equal(m.geometry,g);detail.setMarkingsVisible(true);assert.ok(detail.painted.every(m=>!m.visible),'global marking toggle cannot reenable a disabled correction');detail.setVisible(true);detail.setMarkingsVisible(false);assert.ok(detail.painted.every(m=>!m.visible));assert.equal(detail.root.visible,true);detail.setMarkingsVisible(true);
const input=[{kind:'sidewalk',width:2,paths:[features.find(f=>f.id===25878628).paths[0]]}],colliders={resolve:()=>({hit:false})};
const before=buildStreetTrees(input,ground,colliders),after=buildStreetTrees(input,ground,colliders,{accept:detail.allowSupplemental});assert.ok(before.length>after.length,'unsupported supplemental trees filtered in the reviewed span');assert.deepEqual(after,before.filter(([x,,z])=>detail.allowSupplemental(x,z)));assert.equal(detail.allowSupplemental(0,470),true);assert.equal(detail.allowSupplemental(295,550),true);
assert.equal(JSON.stringify({data,furniture,features}),source,'source coordinates, lanes and real trees unchanged');const stats=detail.stats;detail.dispose();for(const [m,g]of original)assert.equal(m.geometry,g);assert.equal(scene.children.length,1);assert.equal(lanes.children.length,original.size);console.log({stats,verticesChecked:checked,supplementalRemoved:before.length-after.length});

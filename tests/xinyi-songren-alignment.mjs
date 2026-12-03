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
assert.ok(detail);assert.ok(detail.changes.length>0);assert.ok(detail.stats.wells>0);assert.equal(detail.root.children.length,1);
const ray=new T.Raycaster();let checked=0;
for(const mesh of [...detail.painted,...detail.root.children]){const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),r=rowAt(rows,Math.max(440,Math.min(500,z)));assert.ok(z>=439.999&&z<=500.001);assert.ok(x>=r.lo-.001&&x<=r.hi+.001);assert.ok(Math.abs(y-terrainTriangleHeight(ground,x,z)-(mesh===detail.root.children[0]?.03:.046))<.0001,'paint and soil follow the same triangle ground as asphalt');checked++;}}
// Two distinct continuous yellow stripes: downward rays across the reviewed interval.
for(let z=441;z<500;z+=3.7){const r=rowAt(rows,z);for(const sign of [-1,1]){const x=r.center+sign*SONGREN_REVIEW.display.doubleOffset;ray.set(new T.Vector3(x,ground.at(x,z)+5,z),new T.Vector3(0,-1,0));assert.ok(ray.intersectObject(detail.painted[0]).length>0);}ray.set(new T.Vector3(r.center,ground.at(r.center,z)+5,z),new T.Vector3(0,-1,0));assert.equal(ray.intersectObject(detail.painted[0]).length,0,'separate double yellow stripes');}
for(const [m,g]of original){if(!detail.changes.some(c=>c.mesh===m))assert.equal(m.geometry,g,'all road, curb, zebra and other geometry unchanged');}
detail.setVisible(false);for(const [m,g]of original)assert.equal(m.geometry,g);detail.setMarkingsVisible(true);assert.ok(detail.painted.every(m=>!m.visible),'global marking toggle cannot reenable a disabled correction');detail.setVisible(true);detail.setMarkingsVisible(false);assert.ok(detail.painted.every(m=>!m.visible));assert.equal(detail.root.visible,true);detail.setMarkingsVisible(true);
const input=[{kind:'sidewalk',width:2,paths:[features.find(f=>f.id===25878628).paths[0]]}],colliders={resolve:()=>({hit:false})};
const before=buildStreetTrees(input,ground,colliders),after=buildStreetTrees(input,ground,colliders,{accept:detail.allowSupplemental});assert.ok(before.length>after.length,'unsupported supplemental trees filtered in the reviewed span');assert.deepEqual(after,before.filter(([x,,z])=>detail.allowSupplemental(x,z)));assert.equal(detail.allowSupplemental(0,470),true);assert.equal(detail.allowSupplemental(295,550),true);
assert.equal(JSON.stringify({data,furniture,features}),source,'source coordinates, lanes and real trees unchanged');const stats=detail.stats;detail.dispose();for(const [m,g]of original)assert.equal(m.geometry,g);assert.equal(scene.children.length,1);assert.equal(lanes.children.length,original.size);console.log({stats,verticesChecked:checked,supplementalRemoved:before.length-after.length});

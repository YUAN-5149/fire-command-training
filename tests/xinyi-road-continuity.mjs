import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {buildHeightField,buildStreetBase,project} from '../dist/xinyi-street-world.js';
import {conformTriangles,terrainTriangleHeight} from '../dist/xinyi-road-drape.js';
import {addLanesToScene} from '../dist/xinyi-lanes.js';
import {outerGroundGeometry,addRoadPaint} from '../dist/xinyi-road-paint.js';
import {addZebraCrossings} from '../dist/xinyi-zebra-crossings.js';
import {addYellowBoxes} from '../dist/xinyi-yellow-boxes.js';
import {roadReviewSites} from '../dist/xinyi-road-review.js';

const j=f=>JSON.parse(fs.readFileSync(new URL('../dist/assets/'+f,import.meta.url))),district=j('district-xinyi.json'),roads=j('xinyi-road-network.json'),lanes=j('lanes-xinyi.json'),g=buildHeightField(district.buildings,district.bbox);
const corners=Array.from(g.h);
for(let z=0;z<g.nz;z++)for(let x=0;x<g.nx;x++)assert.ok(Math.abs(g.at(g.x0+x*g.cell,g.z0+z*g.cell)-g.h[z*g.nx+x])<1e-6,'source terrain corner heights preserved');
const curved={x0:0,z0:0,cell:8,nx:3,nz:3,h:[0,2,0,3,-2,1,0,1,5]};curved.at=(x,z)=>terrainTriangleHeight(curved,x,z);
const source=[-3,0,-2,20,0,-2,20,0,20,-3,0,-2,20,0,20,-3,0,20];for(let i=0;i<source.length;i+=3)source[i+1]=curved.at(source[i],source[i+2])+.03;
const uv=[];for(let i=0;i<source.length;i+=3)uv.push(source[i]/10,source[i+2]/10);
const fixed=conformTriangles(source,curved,{attributes:{uv:{array:uv,itemSize:2}}});
const area=p=>{let a=0;for(let i=0;i<p.length;i+=9)a+=Math.abs((p[i+3]-p[i])*(p[i+8]-p[i+2])-(p[i+5]-p[i+2])*(p[i+6]-p[i]))/2;return a;};
assert.ok(Math.abs(area(source)-area(fixed.position))<1e-4,'no widening or hole filling');
for(let i=0;i<fixed.position.length;i+=3){assert.ok(Math.abs(fixed.attributes.uv[i/3*2]-fixed.position[i]/10)<1e-5);assert.ok(Math.abs(fixed.attributes.uv[i/3*2+1]-fixed.position[i+2]/10)<1e-5);}
function clearance(position,index=null,minimum=.02){let hidden=0,min=Infinity;for(let i=0;i<(index?.length??position.length/3);i+=3){const ids=[0,1,2].map(k=>index?index[i+k]:i+k);for(const w of [[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5]]){let x=0,y=0,z=0;for(let k=0;k<3;k++){x+=position[ids[k]*3]*w[k];y+=position[ids[k]*3+1]*w[k];z+=position[ids[k]*3+2]*w[k];}const c=y-g.at(x,z);min=Math.min(min,c);if(c<minimum-.001)hidden++;}}return {hidden,min};}
const scene=new T.Scene(),core=addLanesToScene({T,scene,data:lanes,ground:g}),report={};
for(const m of core.children){const p=m.geometry.attributes.position.array,c=clearance(p,m.geometry.index?.array);assert.equal(c.hidden,0,m.name+' remains above terrain throughout faces');report[m.name]={triangles:m.geometry.index.count/3,min:c.min};}
const outer=buildStreetBase(roads.outerFeatures.map(f=>f.kind==='sidewalk'?{...f,kind:'walk'}:f),g,()=>false);let outerTriangles=0;
for(const b of outer){const c=clearance(b.position,b.index,.024);assert.equal(c.hidden,0,'outer road/walk surfaces clear terrain');outerTriangles+=b.index.length/3;}
const terrain=outerGroundGeometry({bbox:roads.bbox,coreBbox:district.bbox,project,ground:g});
for(let i=0;i<terrain.length;i+=9){const x=(terrain[i]+terrain[i+3]+terrain[i+6])/3,z=(terrain[i+2]+terrain[i+5]+terrain[i+8])/3,y=(terrain[i+1]+terrain[i+4]+terrain[i+7])/3;assert.ok(Math.abs(y-(g.at(x,z)-.02))<.001,'outer ground uses same edge-height subdivisions');}
const paint=addRoadPaint({T,scene,data:j('xinyi-curb-markings.json'),ground:g}),zebra=addZebraCrossings({T,scene,features:roads.features,ground:g}),yellow=addYellowBoxes({T,scene,data:j('xinyi-yellow-boxes.json'),ground:g});
for(const root of [paint,zebra.root,yellow.group])root.traverse(m=>{if(m.isMesh)assert.equal(clearance(m.geometry.attributes.position.array,m.geometry.index?.array,.04).hidden,0,m.name+' stays visible above road terrain');});
const sites=roadReviewSites(roads.features,g);assert.ok(sites.length>=10);for(const s of sites){assert.ok(roads.features.some(f=>f.id===s.id&&f.tags.name===s.name));assert.ok([...s.eye,...s.target].every(Number.isFinite));}
assert.deepEqual(Array.from(g.h),corners,'no smoothing or flattening of source elevation samples');
assert.ok(Object.values(report).reduce((n,r)=>n+r.triangles,0)<800000,'bounded core tessellation');assert.ok(outerTriangles<800000,'bounded outer tessellation');assert.ok(terrain.length/9<300000,'outer terrain bounded by core axes, not full 8m district grid');
console.log(JSON.stringify({features:roads.features.length,core:report,outerTriangles,outerTerrainTriangles:terrain.length/9,reviewSites:sites.map(s=>s.name)},null,2));

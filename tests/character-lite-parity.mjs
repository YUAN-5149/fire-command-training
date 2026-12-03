// 角色輕量版（*-lite.glb）與原始 GLB 的骨架、動畫與外形一致性檢查。
// 比對：骨骼名稱、各動畫各時間點的骨骼世界位置、蒙皮後整體與靴子包圍盒、程式以名稱存取的零件。
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from 'three';
import {GLTFLoader} from '../dist/vendor/GLTFLoader.js';
import {clone} from '../dist/vendor/SkeletonUtils.js';
import {shareSkeletons} from '../dist/commander-character.js';

const PAIRS=[
 ['commander-firefighter-v21','中隊長'],
 ['crew-navy-firefighter-v03','隊員'],
 ['station-chief-navy-v01','分隊長'],
 ['division-chief-crimson-v02','大隊長'],
];
const load=async file=>{const b=await readFile(new URL(`../dist/assets/${file}.glb`,import.meta.url));return new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');};
function pose(gltf,clipName,t){
 const scene=gltf.scene;const mixer=new T.AnimationMixer(scene);
 if(clipName){const clip=gltf.animations.find(c=>c.name===clipName);mixer.clipAction(clip).play();mixer.setTime(t);}
 scene.updateMatrixWorld(true);scene.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});
 const bones={};scene.traverse(o=>{if(o.isBone)bones[o.name]=o.getWorldPosition(new T.Vector3());});
 const box=new T.Box3().setFromObject(scene,true);
 const boots=['L','R'].map(s=>{const m=scene.getObjectByName(`消防靴｜短圓一體-${s}`);return m&&new T.Box3().setFromObject(m,true);});
 mixer.stopAllAction();mixer.uncacheRoot(scene);
 return {bones,box,boots};
}
const near=(a,b,tol,msg)=>assert.ok(a.distanceTo(b)<tol,`${msg}: ${a.toArray().map(v=>v.toFixed(3))} vs ${b.toArray().map(v=>v.toFixed(3))}`);
let draws=[];
for(const [file,label] of PAIRS){
 const [orig,lite]=await Promise.all([load(file),load(file+'-lite')]);
 const height=(()=>{const b=new T.Box3().setFromObject(orig.scene,true);return b.max.y-b.min.y;})();
 const tol=height*.012; // 1.8 m 角色約 2 cm
 assert.deepEqual(lite.animations.map(c=>c.name).sort(),orig.animations.map(c=>c.name).sort(),`${label} 動畫`);
 for(const clip of orig.animations){
  const lc=lite.animations.find(c=>c.name===clip.name);assert.ok(Math.abs(lc.duration-clip.duration)<1e-3,`${label} ${clip.name} 長度`);
  for(const f of [0,.37,.71,1]){
   const t=clip.duration*f,a=pose(orig,clip.name,t),b=pose(lite,clip.name,t);
   assert.deepEqual(Object.keys(b.bones).sort(),Object.keys(a.bones).sort(),`${label} 骨骼名稱`);
   for(const n in a.bones)near(a.bones[n],b.bones[n],tol,`${label} ${clip.name}@${t.toFixed(2)} 骨骼 ${n}`);
   near(a.box.min,b.box.min,tol*2,`${label} ${clip.name}@${t.toFixed(2)} 外形下界`);near(a.box.max,b.box.max,tol*2,`${label} ${clip.name}@${t.toFixed(2)} 外形上界`);
   a.boots.forEach((bx,i)=>{if(!bx)return;assert.ok(b.boots[i],`${label} 靴子保留原名`);assert.ok(Math.abs(bx.min.y-b.boots[i].min.y)<tol,`${label} 靴底高度`);});
  }
 }
 for(const n of ['HandR','UpperArmL','UpperArmR','ThighL','ThighR'])if(orig.scene.getObjectByName(n))assert.ok(lite.scene.getObjectByName(n),`${label} 保留 ${n}`);
 const ring=o=>{let r=0;o.scene.traverse(x=>{if(x.isMesh&&x.name.includes('紅色識別袖環'))r++;});return r;};
 assert.equal(ring(lite)>0,ring(orig)>0,`${label} 識別袖環保持獨立`);
 const count=g=>{let n=0,t=0;g.scene.traverse(o=>{if(o.isMesh){n+=Array.isArray(o.material)?o.material.length:1;t+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3;}});return [n,Math.round(t)];};
 const [on,ot]=count(orig),[ln,lt]=count(lite);
 assert.ok(ln<on/3&&lt<ot/3,`${label} 輕量版應明顯減少繪製與面數`);
 // 共用骨架：同一角色的蒙皮零件只留一個 Skeleton，且姿勢與未共用時相同。
 {const a=clone(lite.scene),b=clone(lite.scene);const r=shareSkeletons(b);assert.equal(r.skeletons,1,`${label} 共用為單一骨架`);
  for(const g of [a,b]){const mx=new T.AnimationMixer(g);mx.clipAction(lite.animations.find(c=>c.name==='Wave')).play();mx.setTime(.8);g.updateMatrixWorld(true);g.traverse(o=>{if(o.isSkinnedMesh)o.skeleton.update();});}
  const ba=new T.Box3().setFromObject(a,true),bb=new T.Box3().setFromObject(b,true);near(ba.min,bb.min,1e-6,`${label} 共用骨架外形下界`);near(ba.max,bb.max,1e-6,`${label} 共用骨架外形上界`);}
 draws.push(`${label} 繪製 ${on}→${ln}、三角形 ${ot}→${lt}`);
}
console.log('Character lite parity: '+draws.join('；'));

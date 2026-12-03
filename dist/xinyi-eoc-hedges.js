import * as T from 'three';

// Separate connected volumes, including vertices duplicated along material/normal seams.
export function hedgeComponents(geometry){
 const p=geometry.attributes.position,index=geometry.index,parent=Array.from({length:p.count},(_,i)=>i),points=new Map();
 const find=i=>parent[i]===i?i:parent[i]=find(parent[i]);
 const join=(a,b)=>parent[find(a)]=find(b);
 for(let i=0;i<p.count;i++){const key=[p.getX(i),p.getY(i),p.getZ(i)].map(v=>v.toFixed(5)).join(',');if(points.has(key))join(i,points.get(key));else points.set(key,i);}
 const tris=[];for(let i=0;i<(index?.count??p.count);i+=3){const ids=[0,1,2].map(k=>index?index.getX(i+k):i+k);join(ids[0],ids[1]);join(ids[1],ids[2]);tris.push(ids);}
 const groups=new Map();for(const tri of tris){const key=find(tri[0]);if(!groups.has(key))groups.set(key,{box:new T.Box3(),indices:[]});const g=groups.get(key);g.indices.push(...tri);for(const i of tri)g.box.expandByPoint(new T.Vector3().fromBufferAttribute(p,i));}
 return [...groups.values()];
}

export function prepareEocHedges(root,models){
 const candidates=[];root.updateMatrixWorld(true);
 root.traverse(mesh=>{if(mesh.isMesh&&/^EOC[ _]hedges$/.test(mesh.parent?.name??'')&&mesh.material?.name==='Hedge')candidates.push(mesh);});
 if(candidates.length!==1||models.length!==3)return null;
 const mesh=candidates[0],parts=hedgeComponents(mesh.geometry);
 // Only the three front volumes supported by the original model and user classification.
 const front=parts.filter(({box:b})=>b.min.x>=1&&b.max.x<=36.6&&b.min.z>=.49&&b.max.z<=2.51&&b.max.x-b.min.x>2);
 if(front.length!==3)return null;
 const bounds=models.map(m=>{const b=new T.Box3();for(const l of m.levels)for(const p of l.parts)b.union(p.geometry.boundingBox);return b;});
 if(bounds.some(b=>b.isEmpty()))return null;
 const original=mesh.geometry,trimmed=original.clone(),selected=new Set(front);
 trimmed.setIndex(parts.filter(p=>!selected.has(p)).flatMap(p=>p.indices));trimmed.computeBoundingBox();trimmed.computeBoundingSphere();
 const records=[],orientation=new T.Quaternion(),worldScale=new T.Vector3();mesh.getWorldQuaternion(orientation);mesh.getWorldScale(worldScale);
 front.sort((a,b)=>a.box.min.x-b.box.min.x).forEach(({box},segment)=>{
  const size=box.getSize(new T.Vector3()),count=Math.ceil(size.x/.62),cell=size.x/count;
  for(let row=0;row<2;row++)for(let i=0;i<count;i++){
   const k=(i+segment+row)%models.length,b=bounds[k],sz=b.getSize(new T.Vector3()),turn=(i+segment)%2?Math.PI:0;
   const scale=new T.Vector3(Math.min(cell*1.6,size.x*.98)/sz.x,size.y*(.88+(i%3)*.035)/sz.y,size.z*.66/sz.z),localRotation=new T.Quaternion().setFromAxisAngle(T.Object3D.DEFAULT_UP,turn);
   const fitted=b.clone().applyMatrix4(new T.Matrix4().compose(new T.Vector3(),localRotation,scale)),center=fitted.getCenter(new T.Vector3());
   const local=new T.Vector3(Math.max(box.min.x+fitted.getSize(new T.Vector3()).x/2,Math.min(box.max.x-fitted.getSize(new T.Vector3()).x/2,box.min.x+(i+.5+row*.2)*cell))-center.x,box.min.y-fitted.min.y,box.getCenter(new T.Vector3()).z+((row===0?-.16:.16)*size.z)-center.z),world=local.clone().applyMatrix4(mesh.matrixWorld),q=orientation.clone().multiply(localRotation);
   records.push({id:'eoc-front-hedge-'+segment+'-'+row+'-'+i,x:world.x,z:world.z,fixedY:world.y,ry:new T.Euler().setFromQuaternion(q,'YXZ').y,scale:1,scale3:scale.multiply(worldScale).toArray(),kind:models[k].kind,source:'shrub',subtype:'eoc-front-hedge',segment,sourceBounds:box.clone(),sourceMesh:mesh,level:-1,tint:.9+(i%4)*.025});
  }
 });
 if(!records.length||records.length>96){trimmed.dispose();return null;}
 const soilPositions=[];for(const {box:b}of front){const x0=b.min.x+.015,x1=b.max.x-.015,z0=b.min.z+.015,z1=b.max.z-.015,y=b.min.y;soilPositions.push(x0,y,z0,x0,y,z1,x1,y,z1,x0,y,z0,x1,y,z1,x1,y,z0);}const soilGeometry=new T.BufferGeometry();soilGeometry.setAttribute('position',new T.Float32BufferAttribute(soilPositions,3));soilGeometry.computeVertexNormals();const soil=new T.Mesh(soilGeometry,new T.MeshStandardMaterial({color:'#4a4030',roughness:1,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));soil.name='EOC front hedge soil — original planter bounds';soil.receiveShadow=true;soil.visible=false;mesh.add(soil);
 return {records,segments:front.length,mesh,soil,original,trimmed,setEnabled(on){mesh.geometry=on?trimmed:original;soil.visible=!!on;}};
}

// Shared terrain triangles: keep source corner elevations; match the rendered cell diagonal.
export function terrainTriangleHeight(field,x,z){
 const {x0,z0,cell,nx,nz,h}=field;
 const fx=Math.max(0,Math.min(nx-1,(x-x0)/cell)),fz=Math.max(0,Math.min(nz-1,(z-z0)/cell));
 const i=Math.min(nx-2,Math.floor(fx)),j=Math.min(nz-2,Math.floor(fz)),u=fx-i,v=fz-j,k=j*nx+i;
 return u+v<=1?h[k]+(h[k+1]-h[k])*u+(h[k+nx]-h[k])*v:
  h[k+nx+1]+(h[k+nx]-h[k+nx+1])*(1-u)+(h[k+1]-h[k+nx+1])*(1-v);
}

function clip(poly,distance){
 const out=[];for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=distance(a),db=distance(b),inside=da>=-1e-9;
  if(inside)out.push(a);
  if(inside!==(db>=-1e-9)){const t=da/(da-db);out.push(a.map((v,k)=>v+(b[k]-v)*t));}
 }return out;
}

// Clip every source face to terrain cells and their diagonals. Never widen a road or fill a hole.
// Packed extra attributes (UV/color) are interpolated at new vertices to preserve markings/text.
export function conformTriangles(position,ground,{index=null,attributes={}}={}){
 const specs=Object.entries(attributes),output=[],extra=Object.fromEntries(specs.map(([k])=>[k,[]]));
 if(!(ground.cell>0&&Number.isFinite(ground.x0)&&Number.isFinite(ground.z0)))return {position:new Float32Array(position),attributes:Object.fromEntries(specs.map(([k,a])=>[k,new Float32Array(a.array)]))};
 const {cell,x0,z0}=ground;
 const vertex=i=>{const x=position[i*3],z=position[i*3+2],v=[x,z,position[i*3+1]-ground.at(x,z)];for(const [,a]of specs)for(let k=0;k<a.itemSize;k++)v.push(a.array[i*a.itemSize+k]);return v;};
 function emit(poly){
  for(let i=1;i<poly.length-1;i++){
   const tri=[poly[0],poly[i],poly[i+1]],area=(tri[1][0]-tri[0][0])*(tri[2][1]-tri[0][1])-(tri[1][1]-tri[0][1])*(tri[2][0]-tri[0][0]);if(Math.abs(area)<1e-9)continue;
   for(const v of tri){const x=Math.fround(v[0]),z=Math.fround(v[1]);output.push(x,ground.at(x,z)+v[2],z);let offset=3;for(const [name,a]of specs){for(let k=0;k<a.itemSize;k++)extra[name].push(v[offset++]);}}
  }
 }
 for(let k=0;k<(index?.length??position.length/3);k+=3){
  const begin=output.length,extraBegin=Object.fromEntries(specs.map(([name])=>[name,extra[name].length]));
  const tri=[0,1,2].map(i=>vertex(index?index[k+i]:k+i)),lo=Math.min(...tri.map(v=>v[1])),hi=Math.max(...tri.map(v=>v[1]));
  for(let j=Math.floor((lo-z0)/cell);j<=Math.floor((hi-z0)/cell);j++){
   const bottom=z0+j*cell,row=clip(clip(tri,v=>v[1]-bottom),v=>bottom+cell-v[1]);if(row.length<3)continue;
   const left=Math.min(...row.map(v=>v[0])),right=Math.max(...row.map(v=>v[0]));
   for(let i=Math.floor((left-x0)/cell);i<=Math.floor((right-x0)/cell);i++){
    const start=x0+i*cell,box=clip(clip(row,v=>v[0]-start),v=>start+cell-v[0]);if(box.length<3)continue;
    const diagonal=v=>cell-(v[0]-start)-(v[1]-bottom);emit(clip(box,diagonal));emit(clip(box,v=>-diagonal(v)));
   }
  }
  // Keep a face unsplit when all cell-clipped vertices prove the source plane already matches.
  // The error is affine within each terrain triangle, so checking these vertices bounds its interior too.
  const [a,b,c]=tri,den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]),ys=tri.map(v=>ground.at(v[0],v[1])+v[2]);let planar=Math.abs(den)>1e-10;
  for(let n=begin;planar&&n<output.length;n+=3){const x=output[n],z=output[n+2],u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(z-c[1]))/den,v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(z-c[1]))/den;if(Math.abs(output[n+1]-(ys[0]*u+ys[1]*v+ys[2]*(1-u-v)))>.0001)planar=false;}
  if(planar){output.length=begin;for(const [name]of specs)extra[name].length=extraBegin[name];emit(tri);}
 }
 return {position:new Float32Array(output),attributes:Object.fromEntries(specs.map(([name])=>[name,new Float32Array(extra[name])]))};
}

export function indexSurfaceData(built,specs={}){
 const p=built.position,position=[],attributes=Object.fromEntries(Object.keys(specs).map(k=>[k,[]])),index=[],seen=new Map();
 for(let i=0;i<p.length/3;i++){
  const values=[p[i*3],p[i*3+1],p[i*3+2]];for(const [name,a]of Object.entries(specs))for(let k=0;k<a.itemSize;k++)values.push(built.attributes[name][i*a.itemSize+k]);
  const key=values.join(',');let id=seen.get(key);
  if(id===undefined){id=position.length/3;seen.set(key,id);position.push(...values.slice(0,3));let offset=3;for(const [name,a]of Object.entries(specs))for(let k=0;k<a.itemSize;k++)attributes[name].push(values[offset++]);}
  index.push(id);
 }
 return {position:new Float32Array(position),index,attributes:Object.fromEntries(Object.entries(attributes).map(([k,v])=>[k,new Float32Array(v)]))};
}

export function conformRoadMesh(T,mesh,ground){
 if(!mesh?.isMesh||!ground.cell)return mesh;
 const old=mesh.geometry,attributes={};for(const [name,a]of Object.entries(old.attributes))if(!['position','normal'].includes(name))attributes[name]={array:a.array,itemSize:a.itemSize,normalized:a.normalized};
 const built=indexSurfaceData(conformTriangles(old.attributes.position.array,ground,{index:old.index?.array,attributes}),attributes),g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(built.position,3));for(const [name,array]of Object.entries(built.attributes))g.setAttribute(name,new T.BufferAttribute(array,attributes[name].itemSize,attributes[name].normalized));
 g.setIndex(built.index);
 g.computeVertexNormals();g.computeBoundingSphere();mesh.geometry=g;old.dispose();return mesh;
}

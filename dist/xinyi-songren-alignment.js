import {project} from './xinyi-street-world.js?v=roads-20261202';
import {greenMaskIndex,trimSurfaceGeometry} from './xinyi-songzhi-street.js?v=alignment-20261203';
import {curbLayout,parkedCars,hedgeName,shrubCores} from './xinyi-songren-curb.js?v=songren-curb-v1';
import {buildLaneGeometry} from './xinyi-lanes.js?v=roads-20261202';

// Three January 2025 views confirm line types/counts ONLY. Dimensions below are
// display parameters, not measured street widths. Never move source trees to fit them.
export const SONGREN_REVIEW={wayIds:[25878628,268564481],zMin:440,zMax:500,step:2,
 display:{line:.12,doubleOffset:.12,dash:4,gap:6,eastReserve:4.95},
 photos:[['oPwRJJp00OLkTkbvgcnfrQ',25.0294608,121.5683518],['rIcjytVZCRXO4Z1bUF0GGA',25.0299243,121.5683464],['1jM_akFHBXrnnSSLmnuLUA',25.0290892,121.5683525]],
 status:'photo-type-count-reviewed; positions-from-existing-polygons; dimensions-unmeasured'};
export function ringIntervals(r,z){const xs=[];for(let i=0;i<r.length;i+=2){const j=(i+2)%r.length,a=r[i+1],b=r[j+1];if((a<=z&&b>z)||(b<=z&&a>z))xs.push(r[i]+(r[j]-r[i])*(z-a)/(b-a));}xs.sort((a,b)=>a-b);const out=[];for(let i=0;i+1<xs.length;i+=2)if(xs[i+1]-xs[i]>.01)out.push([xs[i],xs[i+1]]);return out;}
function wayAt(f,z){for(const p of f?.paths??[])for(let i=1;i<p.length;i++){const a=project(...p[i-1]),b=project(...p[i]);if(z>=Math.min(a[1],b[1])&&z<=Math.max(a[1],b[1])&&a[1]!==b[1])return {x:a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1]),dir:Math.sign(b[1]-a[1])};}return null;}
export function alignmentRows(features,laneData,review=SONGREN_REVIEW){const ways=review.wayIds.map(id=>features.find(f=>Number(f.id)===id&&f.kind==='road'&&f.tags?.name==='松仁路'&&f.tags?.oneway==='yes'));const rows=[];
 for(let z=review.zMin;z<=review.zMax;z+=review.step){const centres=ways.map(f=>wayAt(f,z));if(centres.some(c=>!c)||centres[0].dir===centres[1].dir)return [];centres.sort((a,b)=>a.x-b.x);const groups=[[],[]];for(const r of laneData.lanes.Driving??[])for(const span of ringIntervals(r,z)){const x=(span[0]+span[1])/2,ds=centres.map(c=>Math.abs(c.x-x)),i=ds[0]<ds[1]?0:1;if(ds[i]<8)groups[i].push(span);}for(const g of groups)g.sort((a,b)=>a[0]-b[0]);if(groups.some(g=>g.length<2))return [];
 const [w,e]=groups,lo=w[0][0],hi=e.at(-1)[1],center=(w.at(-1)[1]+e[0][0])/2,westEdge=w[0][1],eastEdge=hi-review.display.eastReserve-Math.max(0,1-Math.min(z-review.zMin,review.zMax-z)/6)*(6-review.display.eastReserve);if(eastEdge-center<5.85||!(lo<westEdge&&westEdge<center&&center<eastEdge&&eastEdge<hi&&hi-lo<35))return [];
 // Stop rather than paint a junction or a crossing with a continuous center line.
 if([...(laneData.intersections??[]),...(laneData.markings?.stop??[])].some(r=>ringIntervals(r,z).some(([a,b])=>a<hi&&b>lo)))return [];
 rows.push({z,lo,hi,center,westEdge,eastEdge,westDivider:(westEdge+center)/2,eastDivider:(center+eastEdge)/2});}return rows;}
export function rowAt(rows,z){if(!rows.length||z<rows[0].z||z>rows.at(-1).z)return null;const b=rows.find(r=>r.z>=z),a=rows[Math.max(0,rows.indexOf(b)-1)],t=b.z===a.z?0:(z-a.z)/(b.z-a.z);return Object.fromEntries(Object.keys(a).map(k=>[k,a[k]+(b[k]-a[k])*t]));}
const quad=(a,b,l,r)=>[[a[l],a.z],[b[l],b.z],[b[r],b.z],[a[r],a.z]];
function ccw(p){return p.reduce((s,a,i)=>s+a[0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*a[1],0)<0?p.toReversed():p;}
function ribbon(a,b,key,width,offset=0){return ccw([[a[key]+offset-width/2,a.z],[b[key]+offset-width/2,b.z],[b[key]+offset+width/2,b.z],[a[key]+offset+width/2,a.z]]);}
function paintMesh(T,rings,ground,color,name,lift=.046){const p=buildLaneGeometry(rings.map(r=>r.flat()),{triangulate:pts=>T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p.x,p.y)),[]),groundAt:(x,z)=>ground.at(x,z),lift,grid:ground}),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.computeVertexNormals();g.computeBoundingSphere();const m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.86,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));m.name=name;m.userData.inferredPaint=true;m.userData.lift=lift;return m;}
export function createSongrenAlignment({T,scene,laneMesh,laneData,features,ground,trees=[],review=SONGREN_REVIEW}){if(!laneMesh||!laneData)return null;const rows=alignmentRows(features,laneData,review);if(!rows.length||review.zMin!==440||review.zMax!==500)return null;
 const masks=[],yellow=[],white=[],changes=[];for(let i=1;i<rows.length;i++){const a=rows[i-1],b=rows[i];masks.push(quad(a,b,'lo','hi').flat());for(const sign of [-1,1])yellow.push(ribbon(a,b,'center',review.display.line,sign*review.display.doubleOffset));if(a.z<462||a.z>=486)for(const key of ['westEdge','eastEdge'])white.push(ribbon(a,b,key,review.display.line,key==='westEdge'?-.1:0));if(((a.z+b.z)/2-review.zMin)%(review.display.dash+review.display.gap)<review.display.dash)for(const key of ['westDivider','eastDivider'])white.push(ribbon(a,b,key,review.display.line));}
 const index=greenMaskIndex(T,masks);for(const mesh of laneMesh.children)if(['lanes center','lanes separator','lanes arrow'].includes(mesh.name)){const result=trimSurfaceGeometry(T,mesh.geometry,index,{distance:()=>0});if(result.geometry)changes.push({mesh,original:mesh.geometry,refined:result.geometry});}
 const at=z=>rowAt(rows,z),layout=curbLayout(rows,at,trees);
 const painted=[
  paintMesh(T,yellow,ground,'#e6b422','Songren reviewed double yellow'),
  paintMesh(T,white,ground,'#eeeeea','Songren reviewed separators'),
  paintMesh(T,layout.lines,ground,'#eeeee8','Songren parking outlines'),
  paintMesh(T,layout.red,ground,'#c23636','Songren curb gaps'),
  paintMesh(T,layout.arrows,ground,'#f4f3e9','Songren direction arrows')
 ];
 laneMesh.add(...painted);
 const root=new T.Group(),cars=parkedCars(T,layout,at,ground);
 root.name='Songren street frontage — unmeasured';
 for(const [key,color,lift] of [['grass','#73944c',.038],['edging','#bdb8a9',.104],['soil','#66523c',.043]]){
  if(!layout[key].length)continue;
  const m=paintMesh(T,layout[key],ground,color,'Songren '+key,lift);
  m.userData.inferredPaint=false;root.add(m);
 }
 const shadow=paintMesh(T,cars.shadows,ground,'#121619','Songren parked shadows',.038);
 shadow.material.transparent=true;shadow.material.opacity=.48;shadow.material.depthWrite=false;
 cars.group.add(shadow);const foliage=shrubCores(T,layout,ground);root.add(cars.group,foliage);scene.add(root);
 let enabled=true,markings=true,forest=null;
 function setVisible(v){
  enabled=!!v;root.visible=enabled;
  for(const c of changes)c.mesh.geometry=enabled?c.refined:c.original;
  for(const m of painted)m.visible=enabled&&markings;
  forest?.setHedgeVisible(hedgeName,enabled);
 }
 function setMarkingsVisible(v){markings=!!v;for(const m of painted)m.visible=enabled&&markings;}
 setVisible(true);
 return {rows,root,painted,changes,layout,stats:{length:review.zMax-review.zMin,wells:layout.soil.length,bays:layout.bays.length,cars:cars.circles.length/3,arrows:layout.directions.length,trimmedMeshes:changes.length,status:review.status},setVisible,setMarkingsVisible,
 attachForest(f){if(f===forest)return;forest=f;forest.addHedges(layout);forest.setHedgeVisible(hedgeName,enabled);},
 setTreesVisible(v){foliage.visible=!!v;},
 setTrafficVisible(v){cars.group.visible=!!v;},
 circles(){return enabled&&cars.group.visible?cars.circles:[];},
 constrainTraffic(x,z,heading){
  if(!enabled||z<440||z>500||Math.abs(Math.cos(heading))<.8||x<284||x>309)return x;
  const r=at(z),limit=x<r.center?Math.max(x,r.westEdge+1.45):Math.min(x,r.eastEdge-1.45);
  return x+(limit-x)*Math.min(1,(z-440)/8,(500-z)/8);
 },
 allowSupplemental(x,z){const r=at(z);return !r||x<r.lo-8||x>r.hi+8;},
 dispose(){
  setVisible(false);for(const c of changes)c.refined.dispose();
  for(const m of painted){laneMesh.remove(m);m.geometry.dispose();m.material.dispose();}
  root.traverse(m=>{m.geometry?.dispose();m.material?.dispose();m.customDepthMaterial?.dispose();if(m.isInstancedMesh)m.dispose();});
  scene.remove(root);
 }};
}

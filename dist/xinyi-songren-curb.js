import {roundedCarSpec,buildRoundedCar,createWheelDepth} from './xinyi-traffic-models.js?v=traffic-detail-20261023';
import {parkedMaterial} from './eoc-parked-cars.js?v=songren-curb-v1';
import {terrainTriangleHeight} from './xinyi-road-drape.js?v=roads-20261202';

// January 2025 visual reference only. Local z increases southward.
// None of the bay dimensions, labels or parking restrictions constitute a survey.
export const hedgeName='松仁路158號東側';
const stripe=(r0,r1,key,a,b)=>[[r0[key]+a,r0.z],[r0[key]+b,r0.z],[r1[key]+b,r1.z],[r1[key]+a,r1.z]];
function digits(out,value,point){
 const strokes=[[0,0,1,0],[1,0,1,1],[1,1,1,2],[0,2,1,2],[0,1,0,2],[0,0,0,1],[0,1,1,1]];
 const active=['012345','12','01643','01623','5612','05623','056432','012','0123456','015623'];
 [...String(value)].forEach((digit,i)=>{
  for(const id of active[digit]){
   const [x,y,X,Y]=strokes[id],l=i*.44-.38+x*.32-.03,r=i*.44-.38+X*.32+.03,t=.32-y*.32+.03,b=.32-Y*.32-.03;
   out.push([point(l,b),point(r,b),point(r,t),point(l,t)]);
  }
 });
}
function arrow(out,point,turn){
 const add=coords=>out.push(coords.map(([u,v])=>point(u,v)));
 add([[-.11,-2],[.11,-2],[.11,.78],[.48,.78],[0,2],[-.48,.78],[-.11,.78]]);
 if(turn)add([[0,-.94],[turn*.65,-.29],[turn*.65,-.63],[turn*1.19,.09],[turn*.38,.09],[turn*.53,-.08],[0,-.61]]);
}
export function curbLayout(rows,at,trees){
 const grass=[],edging=[],soil=[],red=[],lines=[],arrows=[],bays=[],directions=[],points=[];
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i];
  grass.push(stripe(a,b,'lo',-2.75,-1.5),stripe(a,b,'hi',-2.1,-.12));
  edging.push(stripe(a,b,'lo',-2.88,-2.75),stripe(a,b,'lo',-.14,0),
   stripe(a,b,'hi',-2.25,-2.1),stripe(a,b,'hi',-.12,0));
 }
 // Keep clear of the two shelters and hydrants. End the west red before the mapped yellow.
 red.push(stripe(at(486.5),at(491.4),'lo',.04,.18),stripe(at(493),at(500),'hi',-2.4,-2.26));
 for(const offset of [-.29,.29])for(let z=461.6+offset*.5;z<499.45;z+=.56){
  const x=at(z).hi-1.12+offset+.055*Math.sin(z*4);
  if(Math.abs(z-492.9)<.85||trees.some(([tx,tz])=>Math.abs(z-tz)<.49&&Math.abs(x-tx)<1))continue;
  points.push([x,z,z*2.4]);
 }
 for(const [x,z] of trees){
  const r=at(z);
  if(!r||!((x>r.hi-2.1&&x<r.hi)||(x>r.lo-2.75&&x<r.lo-1.5)))continue;
  const east=x>r.center,edge=east?'hi':'lo',offset=x-r[edge];
  const start=Math.max(z-.39,rows[0].z),end=Math.min(z+.39,rows.at(-1).z);
  soil.push(stripe(at(start),at(end),edge,Math.max(east?-2.1:-2.75,offset-.39),Math.min(east?-.12:-1.5,offset+.39)));
 }
 for(const east of [false,true]){
  const key=east?'hi':'lo',left=east?-4.95:.25,right=east?-2.36:2.9,mid=(left+right)/2,dir=east?-1:1;
  const cars=east?[['sedan','#aa3833'],['suv','#edece4'],null,['suv','#b8bfc5']]:
   [null,['sedan','#eeeee9'],['sedan','#333a46'],null];
  for(let i=0;i<4;i++){
   const start=462+6*i,end=start+6,z=start+3,x=at(z)[key]+mid;
   const bay={east,x,z,start,end,left,right,key,car:cars[i]};
   bays.push(bay);
   for(const u of [left,right])lines.push(stripe(at(start),at(end),key,u-.05,u+.05));
   lines.push(stripe(at(start),at(start+.1),key,left,right));
   if(i===3)lines.push(stripe(at(end-.1),at(end),key,left,right));
   if(east&&i>=2)digits(lines,89-i,(u,v)=>[at(z-dir*2.51+dir*v)[key]+mid-dir*u,z-dir*2.51+dir*v]);
  }
  const lanes=east?['center','eastDivider','eastEdge']:['center','westDivider','westEdge'];
  for(let i=0;i<2;i++){
   const turn=i===0?-1:east?0:1;
   directions.push({east,turn});
   arrow(arrows,(u,v)=>{
    const z=495+dir*v,r=at(z);
    return [(r[lanes[i]]+r[lanes[i+1]])/2-dir*u,z];
   },turn);
  }
 }
 return {grass,edging,soil,red,lines,arrows,bays,directions,hedges:[{name:hedgeName,points,scale:1.63}]};
}

// The alpha-tested leaf cards thin out at street-review distance. Give each
// shrub a darker, irregular core made of overlapping sprays in one draw call.
export function shrubCores(T,layout,ground){
 const verts=[],colors=[];
 let seed=158;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 const palette=['#345327','#496a32','#55783a','#648641'].map(c=>new T.Color(c));
 for(const [x,z] of layout.hedges[0].points){
  const base=terrainTriangleHeight(ground,x,z)+.035;
  for(let i=0;i<36;i++){
   const a=i*2.4,d=Math.sqrt(random()),dx=Math.sin(a),dz=Math.cos(a);
   const h=.29+.29*(1-d)+random()*.14,r=.38*d;
   const tip=[x+r*dx,base+h,z+r*dz],foot=[x+r*.55*dx,base+.07,z+r*.55*dz];
   const wing=k=>[x+r*dx+k*dz,base+h*.7,z+r*dz-k*dx];
   const c=palette[Math.floor(random()*palette.length)];
   for(const v of [foot,wing(.125),tip,foot,tip,wing(-.125)]){
    verts.push(...v);const light=(v[1]-base)*1.35+.35;
    colors.push(c.r*light,c.g*light,c.b*light);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(verts,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const mesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}));
 mesh.name='Songren hedge undergrowth';return mesh;
}

export function parkedCars(T,layout,at,ground){
 const group=new T.Group(),circles=[],shadows=[];
 group.name='Songren parked cars';
 for(const kind of ['sedan','suv']){
  const list=layout.bays.filter(b=>b.car?.[0]===kind),spec=roundedCarSpec(kind),geometry=buildRoundedCar(spec);
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox;
  for(const [name,n] of [['paintColor',3],['carState',4],['wheelRoll',1]])
   geometry.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(list.length*n),n));
  const mesh=new T.InstancedMesh(geometry,parkedMaterial(spec),list.length);
  mesh.name='Songren parked '+kind;
  mesh.customDepthMaterial=createWheelDepth({radius:spec.wheelRadius,axle:spec.wheelZ,car:true});
  mesh.castShadow=mesh.receiveShadow=true;
  list.forEach(({x,z,east,key,car},i)=>{
   const d=east?-1:1,height=(x,z)=>terrainTriangleHeight(ground,x,z)+.03;
   const dx=(at(z+1)[key]-at(z-1)[key])/2;
   const forward=new T.Vector3(2*dx,height(x+dx,z+1)-height(x-dx,z-1),2).normalize().multiplyScalar(d);
   const right=new T.Vector3(2,height(x+1,z-dx)-height(x-1,z+dx),-2*dx).normalize().multiplyScalar(d);
   const up=new T.Vector3().crossVectors(forward,right).normalize();
   right.crossVectors(up,forward);
   const m=new T.Matrix4().makeBasis(right,up,forward).setPosition(x,height(x,z),z);
   m.multiply(new T.Matrix4().makeTranslation(-(min.x+max.x)/2,-min.y,-(min.z+max.z)/2));
   mesh.setMatrixAt(i,m);
   const color=new T.Color(car[1]);geometry.attributes.paintColor.setXYZ(i,color.r,color.g,color.b);
   for(const t of [-1.31,0,1.31])circles.push([x+t*dx,z+t,1.04]);
   const offset=x-at(z)[key];
   shadows.push(stripe(at(z-2.03),at(z+2.03),key,offset-.97,offset+.97));
  });
  mesh.computeBoundingSphere();group.add(mesh);
 }
 return {group,circles,shadows};
}

import {project} from './xinyi-street-world.js?v=roads-20261202';

export const ROAD_REVIEW_NAMES=['信義路五段','松智路','松仁路','忠孝東路五段','莊敬路','吳興街','基隆路一段','永吉路','虎林街','福德街','林口街','信安街','和平東路三段'];

// Inspect existing mapped street segments. Camera only: never relocate the player or vehicles.
export function roadReviewSites(features,ground){
 const sites=[];
 for(const name of ROAD_REVIEW_NAMES){
  let best=null;
  for(const f of features){if(f.kind!=='road'||f.tags?.name!==name||f.tags?.tunnel==='yes')continue;
   for(const path of f.paths??[])for(let i=1;i<path.length;i++){
    const a=project(...path[i-1]),b=project(...path[i]),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(length>20&&(!best||length>best.length))best={a,b,length,id:f.id};
   }
  }
  if(!best)continue;
  const {a,b,length,id}=best,dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length,x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
  const eye=[x-dx*20,ground.at(x-dx*20,z-dz*20)+17,z-dz*20],target=[x+dx*10,ground.at(x+dx*10,z+dz*10)+.3,z+dz*10];
  const site={name,id,x,z,eye,target};
  if(['松智路','松仁路'].includes(name))site.views=streetReviewPoses(site,ground);
  sites.push(site);
 }
 return sites;
}

// Four camera poses around the existing road center. Side views keep the eye above the road,
// rather than placing it 20m sideways inside an adjacent building. No actor is relocated.
export function streetReviewPoses(site,ground){const {x,z}=site;const pose=(ex,ez,tx,tz)=>({eye:[ex,ground.at(ex,ez)+17,ez],target:[tx,ground.at(tx,tz)+.3,tz]});if(site.name==='松仁路'){
 const cx=x+4.5;
 return {north:pose(cx,z+38,cx,z+3),south:pose(cx,z-24,cx,z+9),east:pose(cx,z,cx+10.6,z),west:pose(cx,z,cx-10.6,z)};
}
return {north:pose(x,z+20,x,z-10),south:pose(x,z-20,x,z+10),east:pose(x,z,x+20,z),west:pose(x,z,x-20,z)};}

export const songzhiReviewPoses=streetReviewPoses;

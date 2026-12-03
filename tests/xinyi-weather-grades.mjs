// 斑駁等級 0–3（逐街精修標準 §3.1）：精細立面依等級增減污漬，等級 3 加補漆色塊與壁癌白華；
// 等級 3 構件用獨立亂數，其他構件（鐵窗、冷氣、招牌）位置不變；?weather 預覽只套在老公寓。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {project,nearestStreet} from '../dist/xinyi-street-world.js';
import {styleOf,overrideIndex,applyFills,buildFacadeBatch,previewWeather,STYLE} from '../dist/xinyi-facades.js';
import {detailWalls,buildStreetFacades,cellD} from '../dist/xinyi-shophouse.js';
const read=f=>JSON.parse(fs.readFileSync(new URL('../dist/assets/'+f,import.meta.url)));
const district=read('district-xinyi.json'),styles=read('building-styles-xinyi.json').buildings,streets=read('streets-xinyi.json'),od=read('building-overrides-xinyi.json'),ov=overrideIndex(od);
applyFills(od,district);
const nearRoad=(x,z)=>!!nearestStreet(streets.features,x,z,10);
const items=[];
for(const b of district.buildings){if(!b.walls.length)continue;const s=styleOf(styles,b,ov);
 const top=Math.max(...b.walls.map(w=>w.h)),floorH=Math.max(2.8,Math.min(5,top/Math.max(1,s.levels)));
 const ws=detailWalls(b,s.style,!!ov[b.id],{project,facesStreet:nearRoad});
 if(ws.length&&s.style===0)items.push({b,style:s.style,shop:s.shop,colour:s.colour,floorH,walls:ws});}
assert(items.length>=10,'refined old apartments present');
const at=w=>buildStreetFacades(items.map(it=>({...it,weather:w})),{project}).groups;
const n=(g,k)=>(g[k]?.position.length??0)/3;
const g0=at(0),g1=at(1),g2=at(2),g3=at(3),gd=buildStreetFacades(items,{project}).groups;
// 未指定等級時老公寓為 2（與既有畫面相同）。
for(const k of Object.keys(gd))assert.equal(n(gd,k),n(g2,k),'default equals grade 2: '+k);
// 污漬：0 只剩牆腳潮濕，1 起有窗台、冷氣滴水、女兒牆垂流；3 才有補漆與白華。
assert(n(g0,'stain')<n(g1,'stain'));assert.equal(n(g1,'stain'),n(g2,'stain'));assert.equal(n(g2,'stain'),n(g3,'stain'));
assert.equal(n(g2,'decay'),0);assert(n(g3,'decay')>500,'grade 3 adds patches and efflorescence');
// 其他構件不受等級 3 影響（獨立亂數）。
for(const k of Object.keys(g2))if(k!=='decay')assert.deepEqual(g3[k].position,g2[k].position,'unchanged: '+k);
// 圖集格在 [0,1]、上下列不重疊。
for(const r of [0,1])for(const c of [0,1,2,3]){const [u0,v0,u1,v1]=cellD(r,c);assert(u0>=0&&u1<=1&&v0>=0&&v1<=1&&u0<u1&&v0<v1);}
assert(cellD(0,0)[1]>cellD(1,0)[3],'rows separate');

// 預覽：只改老公寓；其他外觀與精修資料等級不受影響。
const old={style:STYLE.OLD,weather:2},mid={style:STYLE.MID};
assert.equal(previewWeather(old,3),3);assert.equal(previewWeather(mid,3),1);assert.equal(previewWeather(old,null),2);assert.equal(previewWeather({style:STYLE.OLD},null),2);
const sub=district.buildings.slice(0,400),plain=buildFacadeBatch(sub,styles,null),prev=buildFacadeBatch(sub,styles,null,{weather:3});
for(let i=0;i<plain.fac5.length;i+=2){const st=plain.fac[i*2]%10;if(plain.fac[i*2]===7)continue;assert.equal(prev.fac5[i+1],st===0?3:plain.fac5[i+1]);}
console.log('xinyi-weather-grades: ok','stain',n(g0,'stain'),'→',n(g1,'stain'),'decay',n(g3,'decay'));

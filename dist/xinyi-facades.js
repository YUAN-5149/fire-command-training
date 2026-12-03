// 信義街景漫遊：逐棟建物立面（assets/building-styles-xinyi.json，scripts/build-building-styles.py 產生）。
// 每面牆只用一個四邊形，窗格、樓板線、陽台、鐵窗、一樓店面與招牌由著色器依外觀分類逐像素畫出，
// 冷氣、水塔、頂樓加蓋、直立招牌用 InstancedMesh。外觀分類依 OSM 與量體推定，窗戶不是實際救援開口。
// 純函式（buildFacadeBatch、facadeProps）不依賴 three.js，可於 Node 測試。

export const STYLE={OLD:0,MID:1,TOWER:2,OFFICE:3,PUBLIC:4,TEMPLE:5,CANOPY:6,ROOF:7};
const LON_M=111320*Math.cos(25.0338*Math.PI/180),LAT_M=110574;
const ROOF={0:'#7d8a80',1:'#7f8582',2:'#7a7e80',3:'#6f7477',4:'#8a8676',5:'#8c4a32',6:'#8e938f'};
const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16),255];
// 補建量體的 id 為字串（如 osm-274646859），先轉成數字再雜湊
function hash(n){if(typeof n==='string'){let h=0;for(const ch of n)h=(h*31+ch.charCodeAt(0))%1e6;n=h;}n=Math.sin(n*127.1+311.7)*43758.5453;return n-Math.floor(n);}

// 逐街精修（assets/building-overrides-xinyi.json）攤平成 {量體 id: 參數}。
export function overrideIndex(data){
 const out={};for(const st of data?.streets??[])for(const b of st.buildings)for(const id of b.ids)out[id]={...b,street:st.street,section:st.section};
 return out;
}
const PODIUM={arcade:1,lobby:2};
// 逐街精修標準（docs/street-refinement-standard.md §2.2、§3.1）：斑駁等級與四面／屋頂描述。
// 未填時的預設：老公寓（style 0）斑駁 2、其他 1；看不到的面一律證據 C（示意）。屋頂 shed／tanks 為 null 表示沿用程序化。
export const FACE_ENUMS={evidence:['A','B','C'],windows:['none','few','regular'],rear:['cage-balcony','plain','glass']};
export function weatherGrade(o,style=o?.style){return Number.isInteger(o?.weather)?o.weather:style===0?2:1;}
export function faceSpec(o,style=o?.style){
 const f=o?.faces??{};
 return {
  side:{windows:style===0?'few':'regular',colour:null,evidence:'C',...f.side},
  rear:{kind:style===0?'cage-balcony':style===1?'plain':'glass',evidence:'C',...f.rear},
  roof:{shed:null,tanks:null,solar:null,evidence:'C',...f.roof},
 };
}
// 逐街精修 P2：牆面分類（回傳 faceOf(b,k) → 'front'|'side'|'rear'；project 為經緯度轉本地公尺，x 東、z 南）。
// 1. 隱藏牆：牆外 probe 公尺、沿牆 1/4、1/2、3/4 三點至少兩點有他棟牆，且該鄰棟牆頂不低於本牆頂減四成牆高 → side（被鄰棟遮住）。
// 2. 臨街：牆外 5 m 處 9 m 內有道路 → front。
// 3. 其餘依與本棟臨街牆的方向：反向（後巷）→ rear；垂直（山牆、露出的側牆）→ side；同向（退縮面）→ front。
//    沒有臨街牆時以最長牆的方向當正面軸：與其平行者 rear、垂直者 side。
export function classifyWalls(buildings,{project,facesStreet=()=>true,probe=.9,party=1.2,cell=10}){
 const grid=new Map(),key=(i,j)=>i*100003+j;
 for(const b of buildings)for(const w of b.walls){const [ax,az]=project(w.a[0],w.a[1]),[bx,bz]=project(w.b[0],w.b[1]),sg={id:b.id,ax,az,bx,bz,top:Math.max(w.a[2],w.b[2])+w.h};
  for(let i=Math.floor(Math.min(ax,bx)/cell);i<=Math.floor(Math.max(ax,bx)/cell);i++)for(let j=Math.floor(Math.min(az,bz)/cell);j<=Math.floor(Math.max(az,bz)/cell);j++){const k=key(i,j);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(sg);}}
 const near=(id,x,z,minTop)=>{for(const sg of grid.get(key(Math.floor(x/cell),Math.floor(z/cell)))??[]){if(sg.id===id||sg.top<minTop)continue;const dx=sg.bx-sg.ax,dz=sg.bz-sg.az,l=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((x-sg.ax)*dx+(z-sg.az)*dz)/l));if(Math.hypot(x-sg.ax-dx*t,z-sg.az-dz*t)<party)return true;}return false;};
 const out=new Map();
 for(const b of buildings){
  const ws=b.walls.map(({a,b:e,n,h,w})=>{const [ax,az]=project(a[0],a[1]),[bx,bz]=project(e[0],e[1]),nx=n[0],nz=-n[1],top=Math.max(a[2],e[2])+h,minTop=top-.4*h;
   let hits=0;for(const f of [.25,.5,.75])if(near(b.id,ax+(bx-ax)*f+nx*probe,az+(bz-az)*f+nz*probe,minTop))hits++;
   const mx=(ax+bx)/2,mz=(az+bz)/2;return {nx,nz,w,hidden:hits>=2,street:hits<2&&facesStreet(mx+nx*5,mz+nz*5)};});
  // 正面方向：臨街牆長度加權的法線；沒有臨街牆則用最長牆（取其軸向，正負不分）。
  let fx=0,fz=0;for(const q of ws)if(q.street){fx+=q.nx*q.w;fz+=q.nz*q.w;}
  let axisOnly=false;if(Math.hypot(fx,fz)<1e-6){const L=ws.reduce((m,q)=>q.w>(m?.w??0)?q:m,null);if(L){fx=L.nx;fz=L.nz;axisOnly=true;}}
  const fl=Math.hypot(fx,fz)||1;fx/=fl;fz/=fl;
  out.set(b.id,ws.map(q=>{if(q.hidden)return 'side';if(q.street)return 'front';const d=q.nx*fx+q.nz*fz;
   if(axisOnly)return Math.abs(d)>.7?'rear':'side';return d<-.7?'rear':Math.abs(d)<=.7?'side':'front';}));
 }
 return (b,k)=>out.get(b.id)?.[k]??'front';
}
// 斑駁等級：精修資料或預設；weather（?weather=0–3 預覽）只套用在老公寓（style 0）。
export function previewWeather(s,weather=null){return Number.isInteger(weather)&&s.style===STYLE.OLD?weather:s.weather??weatherGrade(null,s.style);}
// 牆面型式代碼（著色器用）：0 一般窗格、1 側牆少窗、2 側牆無窗、3 後陽台鐵窗。依 faceSpec（精修資料或預設）。
export function faceCode(kind,spec){if(kind==='side')return spec.side.windows==='none'?2:spec.side.windows==='few'?1:0;if(kind==='rear')return spec.rear.kind==='cage-balcony'?3:0;return 0;}

// 預設外觀：沒有 style 資料的量體依高度推定（與產生腳本的備援規則相同）；有精修資料時以精修為準。
export function styleOf(styles,b,overrides){
 const o=overrides?.[b.id];
 if(o)return {style:o.style,levels:o.levels,shop:o.shop,colour:o.colour,variant:o.variant??0,bay:o.bay??0,win:o.win??[0,0],podium:o.podium??null,glass:o.glass??null,name:o.name,signs:o.signs??!o.variant,weather:weatherGrade(o),faces:faceSpec(o)};
 const s=styles?.[b.id];if(s)return {style:s[0],levels:s[1],shop:s[2],colour:s[3]};
 const h=Math.max(...b.walls.map(w=>w.h));const style=h<3.5?6:h<=21?0:h<=48?1:2;
 return {style,levels:Math.max(1,Math.round(h/(style===0?3:3.4))),shop:0,colour:['#d8cfbf','#d9d3c7','#d5d1c8','#9a9d98'][style===6?3:style]};
}

// 經緯度頂點（與 buildDistrictBatch 相同格式，交給 toLocal 轉本地公尺）＋每頂點立面屬性：
//   fuv (u 沿牆公尺, v 離牆腳公尺)、fac (style+shop*10, 樓高, 亂數種子, 精修樣式)、fac2 (牆寬, 牆高)
//   精修：fac3 (窗距, 窗寬比, 窗高比, 底層高)、fac4 (玻璃 r, g, b, 底層型式 1 拱廊 2 玻璃大廳)
// opts.skipWall(b,k)：由精細立面（xinyi-shophouse.js）取代的牆不畫
export function buildFacadeBatch(buildings,styles,overrides,opts={}){
 const position=[],color=[],fuv=[],fac=[],fac2=[],fac3=[],fac4=[],fac5=[],index=[];
 for(const b of buildings){
  const s=styleOf(styles,b,overrides),seed=hash(b.id),top=Math.max(...b.walls.map(w=>w.h)),spec=s.faces??faceSpec(null,s.style),wg=previewWeather(s,opts.weather);
  const g=s.glass?rgb(s.glass).slice(0,3).map(c=>c/255):[0,0,0],p3=[s.bay||0,s.win?.[0]||0,s.win?.[1]||0,s.podium?.h||0],p4=[...g,PODIUM[s.podium?.kind]||0];
  const floorH=s.style===STYLE.CANOPY||s.style===STYLE.TEMPLE?top+1:Math.max(2.8,Math.min(5,top/Math.max(1,s.levels))),code=s.style+(s.shop?10:0),wall=rgb(s.colour),roof=rgb(ROOF[s.style]);
  for(let i=0;i<b.roofs.length;i+=3){const st=position.length/3;
   for(const p of b.roofs.slice(i,i+3)){position.push(p[0],p[1],p[2]+.045);color.push(...roof);fuv.push(0,0);fac.push(STYLE.ROOF,3,seed,0);fac2.push(0,0);fac3.push(0,0,0,0);fac4.push(0,0,0,0);fac5.push(0,0);}
   index.push(st,st+1,st+2);}
  for(const [k,{a,b:e,w,h,n}] of b.walls.entries()){if(w<.05||h<.05||opts.skipWall?.(b,k))continue;const st=position.length/3,d=.035,fc=opts.faceOf?faceCode(opts.faceOf(b,k),spec):0;
   const ox=n[0]*d/LON_M,oy=n[1]*d/LAT_M;
   for(const [x,y,z,u,v] of [[a[0],a[1],a[2],0,0],[e[0],e[1],e[2],w,0],[e[0],e[1],e[2]+h,w,h],[a[0],a[1],a[2]+h,0,h]]){
    position.push(x+ox,y+oy,z);color.push(...wall);fuv.push(u,v);fac.push(code,floorH,seed,s.variant||0);fac2.push(w,h);fac3.push(...p3);fac4.push(...p4);fac5.push(fc,wg);}
   index.push(st,st+1,st+2,st,st+2,st+3);}
 }
 return {position,color,fuv,fac,fac2,fac3,fac4,fac5,index};
}

// 立面小物件（本地公尺，x 東、z 南、y 高）：每類回傳 [{x,y,z,ry,sx,sy,sz,c}]。
//   facesStreet(x,z) 判斷牆外是否為道路（招牌只掛臨街面）；project 為經緯度轉本地。
// skipWall(b,k)：精細立面的牆不放方塊冷氣／鐵窗／招牌；shed(b,style)：屋頂鐵皮加蓋高度（有加蓋時不放舊的方塊鐵皮屋，水塔墊高）
export function facadeProps(buildings,styles,{project,facesStreet=()=>true,max=30000,overrides=null,skipWall=null,shed:shedOf=null,faceOf=null,weather=null}){
 const ac=[],tank=[],shed=[],sign=[],grille=[],plant=[],hood=[],hsign=[];
 const HOOD=['#a7aca9','#8f9894','#5f8f7a','#6f8fb0','#9a7a5c'];
 const SIGN=['#d7262b','#f2c230','#f5f5f0','#2563b8','#1f8a4c','#e86a1c','#c2185b'];
 for(const b of buildings){
  const s=styleOf(styles,b,overrides),seed=hash(b.id),residential=s.style<=STYLE.TOWER,nid=typeof b.id==='number'?b.id:Math.floor(seed*1e6),spec=s.faces??faceSpec(null,s.style),wg=previewWeather(s,weather);
  const top=Math.max(...b.walls.map(w=>w.h)),floorH=Math.max(2.8,Math.min(5,top/Math.max(1,s.levels)));
  for(const [k,{a,b:e,w,h,n}] of b.walls.entries()){
   if(w<3||h<5||skipWall?.(b,k))continue;
   const [ax,az]=project(a[0],a[1]),[bx,bz]=project(e[0],e[1]),nx=n[0],nz=-n[1],ry=Math.atan2(nx,nz),tx=(bx-ax)/w,tz=(bz-az)/w;
   const at=(u,out)=>[ax+tx*u+nx*out,az+tz*u+nz*out];
   const street=s.shop?facesStreet(...at(w/2,5)):false;
   const bay=s.style===STYLE.OLD?3:3.4,bays=Math.floor(w/bay),floors=Math.floor((h-.9)/floorH);
   // P2：側牆（少窗／無窗）不放鐵窗、冷氣少；後陽台鐵窗面每格多半有鐵窗、冷氣較密，斑駁 2 以上有陽台盆栽（示意）。
   const fc=faceOf?faceCode(faceOf(b,k),spec):0,acP=fc===1||fc===2?.06:fc===3?.38:.22;
   if(residential)for(let f=1;f<floors;f++)for(let i=0;i<bays;i++){
    const r=hash(nid*31+k*7+f*13+i);
    if(fc===3){const r2=hash(nid*53+k*11+f*17+i);
     if(r2<.45&&grille.length<max){const [x,z]=at((i+.5)*bay,.22);grille.push({x,y:a[2]+f*floorH+floorH*.3,z,ry,sx:bay*.66,sy:floorH*.56,sz:.44,c:r2<.35?'#7a5f4a':r2<.6?'#8f9290':'#6d7470'});
      if(wg>=2&&r2<.25&&plant.length<max){const [px,pz]=at((i+.5)*bay+(r2<.15?-.5:.5),.5);plant.push({x:px,y:a[2]+f*floorH+floorH*.3+floorH*.56,z:pz,ry,sx:.5,sy:.35,sz:.3,c:r2<.1?'#3f6b35':'#557a3a'});}}
     if(r<acP&&ac.length<max){const [x,z]=at((i+.5)*bay+(r<acP/2?.9:-.9),.85);ac.push({x,y:a[2]+f*floorH+floorH*.62,z,ry,sx:.8,sy:.55,sz:.42,c:'#dcdad2'});}
     continue;}
    if(r<acP&&ac.length<max){const [x,z]=at((i+.5)*bay+(r<.11?.9:-.9),.33);ac.push({x,y:a[2]+f*floorH+floorH*.18,z,ry,sx:.8,sy:.55,sz:.42,c:r<.06?'#c9c7bf':'#e4e2da'});}
    // 老公寓鐵窗：凸出牆面的格柵箱
    // 第 3 階段：窗戶雨遮（老公寓與住宅大樓的一般窗格面，約四成五的窗；鋁板、綠色或藍色採光板、鏽色，示意）。
    // 老公寓有鐵窗的窗位不另加（鐵窗本身有頂蓋）。
    const rh=hash(nid*71+k*13+f*29+i);
    if(fc===0&&s.style<=STYLE.MID&&rh<.45&&!(s.style===STYLE.OLD&&r>.35)&&hood.length<max){const [x,z]=at((i+.5)*bay,.27);hood.push({x,y:a[2]+f*floorH+floorH*.9,z,ry,sx:bay*.74,sy:.05,sz:.54,c:HOOD[Math.floor(hash(nid+i*3+f)*HOOD.length)]});}
    if(s.style===STYLE.OLD&&fc===0&&r>.35&&grille.length<max){const [x,z]=at((i+.5)*bay,.22);grille.push({x,y:a[2]+f*floorH+floorH*.58,z,ry,sx:bay*.66,sy:floorH*.56,sz:.44,c:hash(nid+i)<.4?'#7a5f4a':'#a3a69e'});}
   }
   // 第 3 階段：二樓橫式招牌（臨街店面、兩層以上；每 4.5 m 一段，約五成五有招牌，夜間發光；示意）。
   if(s.shop&&street&&s.style<=STYLE.OFFICE&&s.signs!==false&&h>floorH*1.8&&(faceOf?faceOf(b,k)==='front':true)){const nSeg=Math.max(1,Math.floor(w/4.5)),sw=w/nSeg;
    for(let i=0;i<nSeg;i++){const r=hash(nid*43+k*19+i);if(r>.55||hsign.length>=max)continue;const [x,z]=at((i+.5)*sw,.12);hsign.push({x,y:a[2]+floorH+.12,z,ry,sx:sw*.92,sy:.95+r*.4,sz:.2,c:SIGN[Math.floor(hash(nid*7+i)*SIGN.length)]});}}
   if(s.shop&&street&&s.style<=STYLE.OFFICE&&s.signs!==false)for(let i=0;i<Math.max(1,Math.floor(w/7));i++){
    const r=hash(nid*17+k*5+i),[x,z]=at((i+.5)*w/Math.max(1,Math.floor(w/7)),.95);
    if(sign.length<max)sign.push({x,y:a[2]+floorH*(1.15+r*.6)+1.4,z,ry,sx:.16,sy:2.4+r*1.6,sz:.82,c:SIGN[Math.floor(r*SIGN.length)]});
   }
  }
  // 屋頂：水塔（不鏽鋼）與老公寓頂樓加蓋（鐵皮），放在面積最大的屋頂三角形
  if(residential&&b.roofs.length>=3){
   let best=null,area=0;for(let i=0;i<b.roofs.length;i+=3){const [p,q,r]=b.roofs.slice(i,i+3).map(v=>[...project(v[0],v[1]),v[2]]);const A=Math.abs((q[0]-p[0])*(r[1]-p[1])-(r[0]-p[0])*(q[1]-p[1]))/2;if(A>area){area=A;best=[p,q,r];}}
   if(best&&area>12){const cx=(best[0][0]+best[1][0]+best[2][0])/3,cz=(best[0][1]+best[1][1]+best[2][1])/3,y=Math.max(best[0][2],best[1][2],best[2][2]);
    const lift=shedOf?shedOf(b,s.style):0;
    const n=1+Math.floor(seed*Math.min(3,area/40));for(let i=0;i<n;i++)tank.push({x:cx+(i-(n-1)/2)*1.7,y:y+.05+lift,z:cz,ry:0,sx:.75,sy:1.4,sz:.75,c:'#c8ccd0'});
    if(!shedOf&&s.style===STYLE.OLD&&seed>.35&&area>30){const side=Math.min(Math.sqrt(area)*.55,7);shed.push({x:cx,y:y+.05,z:cz+1.6,ry:seed*Math.PI,sx:side,sy:2.6,sz:side*.7,c:seed>.7?'#4f7fa8':'#9aa2a4'});}
   }
  }
 }
 return {ac,tank,shed,sign,grille,plant,hood,hsign};
}

// ---- three.js
const VERT=`attribute vec2 fuv;attribute vec4 fac;attribute vec2 fac2;attribute vec4 fac3;attribute vec4 fac4;attribute vec2 fac5;varying vec2 vF;varying vec4 vFac;varying vec2 vFac2;varying vec4 vFac3;varying vec4 vFac4;varying vec2 vFac5;`;
const FRAG=`varying vec2 vF;varying vec4 vFac;varying vec2 vFac2;varying vec4 vFac3;varying vec4 vFac4;varying vec2 vFac5;uniform float uFaces;
float fh1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float box(float x,float a,float b){return step(a,x)*step(x,b);}`;
// 依外觀分類畫出立面；glassM＝玻璃（夜間可亮），signM＝招牌（自發光），litM＝此窗亮燈
const PATTERN=`
float glassM=0.,litM=0.,signM=0.;vec3 signC=vec3(0.);
{float code=vFac.x,st=mod(code,10.),shop=step(9.5,code),fh=vFac.y,seed=vFac.z,W=vFac2.x,H=vFac2.y,u=vF.x,v=vF.y;
 if(st<6.5&&H>0.){
  vec3 base=diffuseColor.rgb;
  float fl=floor(v/fh),fy=fract(v/fh),nFl=floor((H-.9)/fh),parapet=step(H-.9,v);
  // 磁磚縫與樓板線
  if(st<2.5){float t=max(step(.94,fract(u/.62)),step(.9,fract(v/.31)));base*=1.-.05*t;}
  base*=1.-.12*step(fy,.05)*(1.-parapet);
  float bay=st<.5?3.:st<1.5?3.4:st<2.5?3.:st<3.5?1.5:3.6;
  float bi=floor(u/bay),bx=fract(u/bay),inside=step(.5,u)*step(u,W-.5)*(1.-parapet)*step(fl,nFl-1.);
  float rnd=fh1(vec2(bi,fl)+seed*91.);
  vec3 glassC=mix(vec3(.13,.17,.2),vec3(.33,.42,.48),fh1(vec2(bi*.37,fl*.71)+seed));
  if(st<4.5&&W>1.5){
   float win=0.,ground=step(fl,.5);
   if(st<.5){win=box(bx,.17,.83)*box(fy,.3,.86);}
   else if(st<1.5){win=box(bx,.12,.88)*box(fy,.28,.88);if(rnd<.45&&fy<.3&&bx>.06&&bx<.94)base=mix(base,vec3(.55,.57,.56),.8);}
   else if(st<2.5){win=box(bx,.1,.9)*box(fy,.2,.9);}
   else if(st<3.5){win=1.-max(step(bx,.06),step(.86,fy));base=mix(base,vec3(.42,.46,.48),.5);}
   else{win=box(fract(u/7.2),.06,.96)*box(fy,.36,.82);}
   // P2 側牆：少窗（約三成格位有小窗，示意浴廁窗）或無窗；分戶處落水管。
   float fk=vFac5.x*uFaces,wg=vFac5.y;
   if(fk>.5&&st<2.5&&fk<2.5){win=fk<1.5?box(bx,.38,.62)*box(fy,.52,.8)*step(rnd,.3):0.;base=mix(base,vec3(.4,.41,.4),box(u,W-.78,W-.64)*(1.-parapet)*.85);}
   if(fk>2.5&&st<2.5)win=0.;
   win*=inside;
   if(ground>.5){
    win=0.;
    if(shop>.5&&fk<.5&&W>2.5&&u>.3&&u<W-.3){
     // 騎樓：一樓內退的陰影、店面玻璃、店招帶
     base*=.62;
     float sb=box(fy,.74,.95);float sid=floor(u/max(3.,W/max(1.,floor(W/4.5))));float hue=fh1(vec2(sid,seed*13.));
     signC=hue<.2?vec3(.85,.12,.12):hue<.4?vec3(.95,.76,.15):hue<.55?vec3(.95,.95,.92):hue<.7?vec3(.12,.36,.75):hue<.85?vec3(.1,.55,.3):vec3(.92,.42,.1);
     signM=sb;base=mix(base,signC,sb);
     float sf=box(fy,.06,.7)*box(fract(u/4.5),.04,.96);glassM=sf;litM=sf*step(.25,fh1(vec2(sid,7.)+seed));base=mix(base,vec3(.2,.22,.22),sf*.85);
    }else if(st<1.5&&W>2.5&&(fk<.5||fk>2.5)){
     // 住家一樓：鐵捲門（側牆不畫；背面為後門）
     float door=box(bx,.12,.88)*box(fy,.02,.78);base=mix(base,vec3(.5,.52,.52)*(.9+.1*step(.5,fract(v*6.))),door*.9);
    }
   }
   // P2 後陽台：每層每格一個鐵窗陽台（內凹陰影、窗、直條鐵窗），下緣鏽水痕（斑駁等級越高越明顯）。
   if(fk>2.5&&st<2.5){float cage=box(bx,.05,.95)*box(fy,.1,.92)*inside*step(.5,fl);
    float gl=cage*box(bx,.18,.82)*box(fy,.36,.86);vec3 inner=mix(base*.35,glassC,gl);
    float bars=cage*max(step(.86,fract(u/.11)),box(fy,.5,.53)+box(fy,.1,.13));vec3 bc=fh1(vec2(bi,seed*3.))<.45?vec3(.45,.34,.26):vec3(.6,.62,.58);
    base=mix(base,inner,cage);base=mix(base,bc,min(bars,1.)*.8);glassM=max(glassM,gl);litM=max(litM,gl*step(.62,rnd));
    float rust=box(bx,.1,.9)*box(fy,.0,.1)*step(.5,fl)*(1.-parapet)*smoothstep(.0,.1,.1-fy)*fh1(vec2(floor(u/.25),fl+seed));base*=1.-.12*wg*rust;}
   if(win>.5){
    base=glassC;glassM=1.;litM=step(.58,rnd);
    if(st<.5){float bars=step(.82,fract(u/.12))+step(.9,fract(v/.5));vec3 gc=fh1(vec2(bi,seed))<.4?vec3(.42,.32,.25):vec3(.62,.64,.6);base=mix(base,gc,min(bars,1.)*.85);}
    if(st>.5&&st<2.5)base=mix(base,vec3(.7,.72,.7),step(abs(bx-.5),.012));
   }
  }else if(st>4.5&&st<5.5){base*=1.-.2*step(.9,fract(u/3.));}
  base=mix(base,base*1.08,parapet);
  // P2 側／背面斑駁：直向雨痕（女兒牆下與窗下）、牆腳潮濕，強度依斑駁等級 0–3。
  if(vFac5.x*uFaces>.5&&st<2.5){float col=fh1(vec2(floor(u/.4),seed*17.)),len=.6+col*2.2,fromTop=H-.9-v;
   float rain=smoothstep(.55,1.,col)*step(0.,fromTop)*(1.-smoothstep(0.,len*fh,fromTop))*.12;
   float damp=(1.-smoothstep(.2,.9,v))*.1*(.6+.4*fh1(vec2(floor(u/1.3),seed)));
   base*=1.-(rain+damp)*vFac5.y*.6;}
  // 斑駁等級 3（照片確認嚴重老化，或 ?weather=3 預覽）：補漆色塊／磁磚色差、磁磚脫落露出水泥、牆腳與落水管旁壁癌白華。
  if(vFac5.y>2.5&&uFaces>.5&&st<2.5){
   vec2 pc=floor(vec2(u/2.4,v/1.6));float pr=fh1(pc+seed*5.3);
   float patchM=step(.8,pr)*box(fract(u/2.4),.08+.3*fh1(pc+1.7),.92-.3*fh1(pc+2.9))*box(fract(v/1.6),.1+.3*fh1(pc+3.1),.9-.3*fh1(pc+4.3))*(1.-parapet);
   base=mix(base,base*(pr>.9?1.13:.86)+vec3(.02,.015,0.)*(pr>.9?1.:-1.),patchM);
   vec2 tc=floor(vec2(u/.3,v/.22));float miss=step(.985,fh1(tc+seed*2.1))*step(1.,v)*(1.-parapet);base=mix(base,vec3(.52,.52,.5)*(.9+.2*fh1(tc)),miss*.9);
   float edge=1.1+.5*sin(u*2.3+seed*9.)+.3*fh1(vec2(floor(u/.15),seed));
   float bloom=(1.-smoothstep(edge-.25,edge,v))*(.5+.5*fh1(vec2(floor(u/.06),floor(v/.06))+seed));
   float pipeB=box(u,W-1.05,W-.4)*(1.-smoothstep(1.6,2.6,v));
   base=mix(base,vec3(.9,.9,.86),clamp(max(bloom*.45,pipeB*bloom*.6),0.,.6));}
  // 逐街精修：1 古典石材（拱廊、窄高窗、簷口） 2 玻璃帷幕（豎框、層間帶） 3 穿孔金屬板 4 預鑄混凝土方格；參數見 building-overrides-xinyi.json
  float variant=vFac.w;
  if(variant>.5&&W>1.5){
   vec3 wall=diffuseColor.rgb,gl=vFac4.rgb;float bay2=max(vFac3.x,.8),podH=vFac3.w,kind=vFac4.w;
   float bi2=floor(u/bay2),bx2=fract(u/bay2),fl2=floor((v-podH)/fh),fy2=fract((v-podH)/fh);
   vec3 gC=gl*mix(.75,1.35,fh1(vec2(bi2*.37,fl2*.71)+seed))*(.85+.3*clamp(v/max(H,1.),0.,1.));
   glassM=0.;litM=0.;signM=0.;base=wall;
   if(v<podH){
    if(kind<1.5){
     float ax=(bx2-.5)/.36,archTop=podH*(.58+.3*sqrt(max(0.,1.-ax*ax))),open=box(bx2,.14,.86)*step(v,archTop);
     base=mix(wall*.94,wall*.3,open);
     float sg=open*box(v,.25,archTop*.9);glassM=sg;litM=sg*step(.3,fh1(vec2(bi2,9.)+seed));base=mix(base,gC*.9,sg*.75);
     base*=1.-.18*box(v,podH-.5,podH);
    }else{
     float mull=step(fract(u/3.),.035),head=step(podH-.7,v);
     glassM=(1.-mull)*(1.-head);litM=glassM;base=mix(gC*1.1,vec3(.22,.24,.26),max(mull,head));
    }
   }else if(v<H-1.6){
    float win2;
    if(variant>3.5){
     // 4 預鑄混凝土方格：每格一窗置中，窗洞深凹（四周陰影框、上緣較深），預鑄板縫對齊格線
     float hw=vFac3.y*.5,hh=vFac3.z*.5;
     win2=box(bx2,.5-hw,.5+hw)*box(fy2,.5-hh,.5+hh);
     float frame=box(bx2,.5-hw-.09,.5+hw+.09)*box(fy2,.5-hh-.06,.5+hh+.1)*(1.-win2);
     float top=box(fy2,.5+hh,.5+hh+.1)*box(bx2,.5-hw-.09,.5+hw+.09);
     float seam=max(step(bx2,.012)+step(.988,bx2),step(fy2,.015));
     base=wall*(1.-.22*frame-.18*top)*(1.-.12*min(seam,1.))*(.96+.08*fh1(vec2(bi2,fl2)+seed));
    }else if(variant>2.5){
     // 3 穿孔金屬板：板面圓點、分格線，窄長玻璃縫（窗寬比 vFac3.y，整層高）
     float dots=step(length(fract(vec2(u,v)/.45)-.5),.16),seam=max(step(fract(u/3.)-.0,.02),step(fract(v/1.5),.03));
     win2=box(bx2,.5-vFac3.y*.5,.5+vFac3.y*.5);
     base=wall*(1.-.16*dots)*(1.-.12*seam);
    }else if(variant<1.5){
     win2=box(bx2,.5-vFac3.y*.5,.5+vFac3.y*.5)*box(fy2,.2,.2+vFac3.z);
     base=wall*(1.-.05*step(.94,fract(v/.8)))*(1.-.07*box(bx2,.0,.06));
     base*=1.-.1*box(fy2,.12,.18)*box(bx2,.5-vFac3.y*.6,.5+vFac3.y*.6);
    }else{
     win2=(1.-step(bx2,.04))*(1.-step(.86,fy2)*.85);
     base=mix(wall,vec3(.2,.23,.27),.4);
    }
    glassM=win2;litM=win2*step(.55,fh1(vec2(bi2,fl2)+seed*91.));base=mix(base,gC,win2);
   }else{
    base=variant<1.5?wall*1.12:variant>2.5?wall*.92:mix(wall,vec3(.3,.33,.36),.6);
   }
   if(variant<1.5)base*=1.-.14*box(v,H-1.75,H-1.6);
  }
  diffuseColor.rgb=base;
 }
}`;
export function createFacadeMaterial(T){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide});
 m.emissive=new T.Color('#ffcf8a');m.emissiveIntensity=0;
 m.onBeforeCompile=sh=>{
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\n'+VERT).replace('#include <begin_vertex>','#include <begin_vertex>\nvF=fuv;vFac=fac;vFac2=fac2;vFac3=fac3;vFac4=fac4;vFac5=fac5;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+FRAG)
   .replace('#include <color_fragment>','#include <color_fragment>\n'+PATTERN)
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.22,glassM);')
   .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\ntotalEmissiveRadiance=totalEmissiveRadiance*glassM*litM*(.28+.3*fh1(vec2(floor(vF.x/1.7),floor(vF.y/3.))+vFac.z))+length(totalEmissiveRadiance)*.32*signM*signC;');
 };
 m.userData.uFaces={value:1};const ob=m.onBeforeCompile;m.onBeforeCompile=sh=>{sh.uniforms.uFaces=m.userData.uFaces;ob(sh);};
 m.customProgramCacheKey=()=>'xinyi-facade-6';
 return m;
}
export function facadeGeometry(T,batch,toLocal,ground,linearColors){
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(toLocal(batch.position,ground),3));
 g.setAttribute('color',new T.BufferAttribute(linearColors(batch.color),3));
 g.setAttribute('fuv',new T.Float32BufferAttribute(batch.fuv,2));
 g.setAttribute('fac',new T.Float32BufferAttribute(batch.fac,4));
 g.setAttribute('fac2',new T.Float32BufferAttribute(batch.fac2,2));
 g.setAttribute('fac3',new T.Float32BufferAttribute(batch.fac3,4));
 g.setAttribute('fac4',new T.Float32BufferAttribute(batch.fac4,4));
 g.setAttribute('fac5',new T.Float32BufferAttribute(batch.fac5??new Array(batch.fac4.length/2).fill(0),2));
 g.setIndex(batch.index);g.computeVertexNormals();g.computeBoundingSphere();return g;
}
// 小物件：每類一個 InstancedMesh；招牌夜間自發光（emissiveIntensity 由時段設定）。
export function addFacadeProps(T,scene,props){
 const group=new T.Group();group.name='facade props';
 const box=new T.BoxGeometry(1,1,1);box.translate(0,.5,0);
 const cyl=new T.CylinderGeometry(.5,.5,1,12);cyl.translate(0,.5,0);
 const signMat=new T.MeshStandardMaterial({roughness:.5,emissive:'#ffffff',emissiveIntensity:0});
 // 招牌依各自顏色發光（instanceColor 併入 vColor）
 signMat.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#if defined(USE_COLOR)||defined(USE_INSTANCING_COLOR)\ntotalEmissiveRadiance*=vColor.rgb;\n#endif');};
 const mats={ac:new T.MeshStandardMaterial({roughness:.6}),tank:new T.MeshStandardMaterial({roughness:.3,metalness:.6}),
  shed:new T.MeshStandardMaterial({roughness:.7,metalness:.3}),sign:signMat,grille:new T.MeshStandardMaterial({roughness:.8,transparent:true,opacity:.82}),plant:new T.MeshStandardMaterial({roughness:.9}),hood:new T.MeshStandardMaterial({roughness:.5,metalness:.3,transparent:true,opacity:.88}),hsign:signMat};
 const m4=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),c=new T.Color(),up=new T.Vector3();
 for(const [kind,list] of Object.entries(props)){
  if(!list.length)continue;
  const im=new T.InstancedMesh(kind==='tank'?cyl:box,mats[kind],list.length);im.name='facade '+kind;
  list.forEach((p,i)=>{e.set(0,p.ry,0);q.setFromEuler(e);m4.compose(up.set(p.x,p.y,p.z),q,new T.Vector3(p.sx,p.sy,p.sz));im.setMatrixAt(i,m4);im.setColorAt(i,c.set(p.c));});
  im.castShadow=kind!=='grille';im.receiveShadow=true;group.add(im);
 }
 scene.add(group);return {group,signMat};
}

// 官方 LOD1 缺漏的量體：依精修資料的 OSM 外框與估計高度補建，格式與 district-xinyi.json 的 buildings 相同
// （walls 經緯度＋絕對高程、roofs 每三點一個三角形）。牆腳高程取 120 m 內官方量體牆腳的最低值。
// 補建量體可列 replaces：官方 LOD1 只剩零碎牆面、會與補建外框重疊閃爍時，移除這些官方量體（只在補建資料存在時生效）。
export function replacedIds(data){return new Set((data?.streets??[]).flatMap(st=>st.buildings.filter(e=>e.footprint?.length&&e.height).flatMap(e=>e.replaces??[])));}
// 套用逐街精修的補建：移除被取代的官方量體，加入依 OSM 外框補建的量體（就地修改 district.buildings）
export function applyFills(data,district){
 if(!data)return district;
 const gone=replacedIds(data);if(gone.size)district.buildings=district.buildings.filter(b=>!gone.has(b.id));
 district.buildings.push(...fillBuildings(data,district));return district;
}
export function fillBuildings(data,district){
 const out=[];
 for(const st of data?.streets??[])for(const e of st.buildings){
  if(!e.footprint?.length||!e.height)continue;
  const ring=e.footprint.map(([lon,lat])=>[(lon-121.5654)*LON_M,(lat-25.0338)*LAT_M]),ll=e.footprint;
  const cx=ring.reduce((s,p)=>s+p[0],0)/ring.length,cy=ring.reduce((s,p)=>s+p[1],0)/ring.length;
  let base=Infinity;
  for(const b of district.buildings)for(const w of b.walls){const x=(w.a[0]-121.5654)*LON_M,y=(w.a[1]-25.0338)*LAT_M;if(Math.hypot(x-cx,y-cy)<120)base=Math.min(base,w.a[2]);}
  if(!Number.isFinite(base))base=0;
  let area=0;for(let i=0;i<ring.length;i++){const p=ring[i],q=ring[(i+1)%ring.length];area+=p[0]*q[1]-q[0]*p[1];}
  const ccw=area>0,walls=[];
  for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length,p=ring[i],q=ring[j],dx=q[0]-p[0],dy=q[1]-p[1],L=Math.hypot(dx,dy);if(L<.05)continue;
   const n=ccw?[dy/L,-dx/L]:[-dy/L,dx/L];
   walls.push({a:[ll[i][0],ll[i][1],base],b:[ll[j][0],ll[j][1],base],w:L,h:e.height,n});}
  const roofs=[];for(const [i,j,k] of earcut(ring))for(const m of [i,j,k])roofs.push([ll[m][0],ll[m][1],base+e.height]);
  for(const id of e.ids)out.push({id,walls,roofs,filled:true});
 }
 return out;
}
// 簡單耳切法（小於百點的單一外環）；回傳頂點索引三元組。
export function earcut(ring){
 const n=ring.length;let area=0;for(let i=0;i<n;i++){const p=ring[i],q=ring[(i+1)%n];area+=p[0]*q[1]-q[0]*p[1];}
 const idx=[...Array(n).keys()];if(area<0)idx.reverse();
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 const inside=(p,a,b,c)=>cross(a,b,p)>=0&&cross(b,c,p)>=0&&cross(c,a,p)>=0;
 const tris=[];let guard=0;
 while(idx.length>3&&guard++<n*n){
  let cut=false;
  for(let k=0;k<idx.length;k++){
   const i0=idx[(k+idx.length-1)%idx.length],i1=idx[k],i2=idx[(k+1)%idx.length],a=ring[i0],b=ring[i1],c=ring[i2];
   if(cross(a,b,c)<=1e-9)continue;
   if(idx.some(m=>m!==i0&&m!==i1&&m!==i2&&inside(ring[m],a,b,c)))continue;
   tris.push([i0,i1,i2]);idx.splice(k,1);cut=true;break;
  }
  if(!cut)break;
 }
 if(idx.length===3)tris.push([idx[0],idx[1],idx[2]]);
 return tris;
}

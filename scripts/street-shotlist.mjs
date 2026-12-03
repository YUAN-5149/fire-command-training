// 逐街精修第 2 步（取景）：為某條路沿線尚未精修的建物產生 Google 地圖街景連結清單（官方 Maps URLs 格式）。
// 只產生連結，不下載任何街景影像；使用者自行開啟、截圖回傳，作為判讀外觀用（不當貼圖，見 docs/street-refinement-standard.md §0）。
//
//   node scripts/street-shotlist.mjs <路名> [maxDist=40] [out.md]
//
// 每個取景點：道路中心線上離建物臨路牆最近的點；朝向為取景點看牆中點的方位角（0＝北、順時針）；
// 15 m 內的取景點合併。另附「看對街」反向一張，以便同一點補拍兩側。
import fs from 'node:fs';
const read=f=>JSON.parse(fs.readFileSync(new URL('../dist/assets/'+f,import.meta.url)));
const [name,maxArg,out]=process.argv.slice(2);
if(!name){console.error('usage: node scripts/street-shotlist.mjs <路名> [maxDist] [out.md]');process.exit(1);}
const maxDist=+maxArg||40;
const streets=read('streets-xinyi.json'),district=read('district-xinyi.json'),styles=read('building-styles-xinyi.json').buildings;
const ov=read('building-overrides-xinyi.json'),done=new Set(ov.streets.flatMap(s=>s.buildings.flatMap(b=>b.ids)));
// 已處理過的也排除：精修紀錄 skipped 欄列出的量體（附理由）、補建取代的 replaces、地標專屬模型的 officialIds。
for(const st of ov.streets){for(const m of String(st.skipped??'').matchAll(/\b\d{6}\b/g))done.add(+m[0]);for(const b of st.buildings)for(const id of b.replaces??[])done.add(id);}
for(const f of fs.readdirSync(new URL('../dist/assets/',import.meta.url)).filter(f=>/-anchor\.json$/.test(f)))for(const id of read(f).officialIds??[])done.add(id);
const LON=100850,LAT=110574,O=[121.5654,25.0338],P=([lon,lat])=>[(lon-O[0])*LON,(lat-O[1])*LAT],U=([x,y])=>[O[0]+x/LON,O[1]+y/LAT];
const road=streets.features.filter(f=>f.kind==='road'&&f.tags.name===name).flatMap(f=>f.paths).map(p=>p.map(P));
if(!road.length){console.error('no road named '+name);process.exit(1);}
const segs=road.flatMap(a=>a.slice(1).map((p,i)=>[a[i],p]));
const nearest=(x,y)=>{let best=null;for(const [a,b] of segs){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1))),px=a[0]+dx*t,py=a[1]+dy*t,d=Math.hypot(x-px,y-py);if(!best||d<best.d)best={d,p:[px,py]};}return best;};
const STYLE=['老公寓','住宅大樓','高樓','辦公','公共','廟宇','雨遮'];
const shots=[];
for(const b of district.buildings){if(!b.walls.length||done.has(b.id))continue;
 let best=null;for(const w of b.walls){if(w.w<4)continue;const m=P([(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2]),n=nearest(...m);if(n&&(!best||n.d<best.n.d))best={m,n,w};}
 if(!best||best.n.d>maxDist)continue;const h=Math.max(...b.walls.map(w=>w.h));if(h<=8)continue;
 const s=styles[b.id]??[],[vx,vy]=best.n.p,heading=(Math.atan2(best.m[0]-vx,best.m[1]-vy)*180/Math.PI+360)%360;
 const item={id:b.id,h:Math.round(h),front:Math.round(best.w.w),style:STYLE[s[0]]??'?',levels:s[1]};
 const near=shots.find(q=>Math.hypot(q.x-vx,q.y-vy)<15&&Math.abs(((q.heading-heading+540)%360)-180)<40);
 if(near)near.items.push(item);else shots.push({x:vx,y:vy,heading,items:[item]});}
shots.sort((a,b)=>a.x-b.x||b.y-a.y);
const link=(x,y,hd,pitch=12)=>{const [lng,lat]=U([x,y]);return `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}&heading=${Math.round(hd)}&pitch=${pitch}&fov=90`;};
const lines=[`# ${name}：街景取景清單（尚未精修 ${shots.reduce((s,q)=>s+q.items.length,0)} 棟、${shots.length} 個取景點）`,'',
 '由 `node scripts/street-shotlist.mjs` 產生。點連結開啟 Google 地圖街景，每點請截：①連結預設方向（正對建物）②往上仰看到屋頂 ③若旁邊有巷子，轉向巷內看側面與背面。',
 '截圖只用來判讀外觀分類、顏色、窗型、招牌、騎樓與綠籬位置，不當貼圖、不存入專案（逐街精修標準 §0）。','',
 '| # | 取景連結 | 建物（量體 id・推定外觀・高度・臨路牆長） |','| --- | --- | --- |'];
shots.forEach((q,i)=>lines.push(`| ${i+1} | [正對建物](${link(q.x,q.y,q.heading)})・[仰角看屋頂](${link(q.x,q.y,q.heading,35)}) | ${q.items.map(t=>`${t.id}・${t.style}${t.levels?` ${t.levels} 層`:''}・${t.h} m・${t.front} m`).join('；')} |`));
const md=lines.join('\n')+'\n';
if(out)fs.writeFileSync(out,md);else console.log(md);
console.log(`${name}: ${shots.length} shots`);

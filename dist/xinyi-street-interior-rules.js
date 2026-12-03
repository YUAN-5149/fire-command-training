// 信義街景・建物內部作業規則（訓練示意）：起火樓層平面、門窗與破壞進入、煙層與溫度、通風排煙、閃燃與回燃徵兆、水線長度、隊員路徑。
// 平面格局為依起火立面寬度產生的「示意平面」，不是該建物的實際平面圖；溫度、含氧量、煙量與時間皆為遊戲化示意，
// 不是火場物理或煙控計算，閃燃／回燃只依示意門檻呈現「徵兆」，不能作為現場判斷或戰術依據。純函式，可在 Node 測試。

export const INTERIOR={ceiling:2.8,floorHeight:3.4,stairPerFloor:6,stairHose:5,eyeStand:1.65,eyeCrouch:1.0,doorWidth:.9,windowWidth:1.4};
export const ENV={ambient:20,rollover:500,flashover:600,backdraft:{o2:.13,fuel:.5,temp:220},warnDelay:3};
export const EXPOSURE={start:120,scale:60,recover:6,warn:50,retreat:100};
export const FORCE={player:5,crew:7};
export const EQUIPMENT={
 halligan:{label:'破壞器材（鐵橇＋斧）',note:'破壞上鎖的門'},
 tic:{label:'熱顯像儀',note:'按 I 切換，可穿透濃煙看溫度'},
 fan:{label:'排煙機（正壓送風）',note:'放在樓梯間門口，需有排氣開口'},
 light:{label:'照明燈',note:'放置後照亮周圍'},
 hose20:{label:'延長水帶 20 m',note:'自消防車拉入的水線加長 20 m'},
 pack:{label:'水帶背包（連結送水管用）',note:'在各樓樓梯間的送水口出水口接 40 m 水線（示意）'},
 rolls:{label:'隨身水帶 2 捲（每捲 20 m）',note:'水線快拉到底時按住 F 3 秒，就地接上一捲加長 20 m（示意）'},
};
// 隨身水帶：每捲長度、攜帶捲數、接續時間（秒），皆為示意。剩餘水線少於 canAt 公尺才可接續。
export const ROLL={length:20,count:2,couple:3,canAt:10};
export const CARRY_LIMIT=4;

// 以 seed 產生的亂數（mulberry32），同一任務重現同一平面。
export function seeded(seed){let a=seed>>>0;return ()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296;};}

// 起火樓層示意平面：前排房間（臨起火立面，z 0–5）、走廊（z 5–7）、後排房間與樓梯間（z 7–D）。x 沿立面方向。
// 起火房間為包含立面中點的前排房間（與街景看到的起火窗口一致）。closed：起火房間窗戶未破（通風受限）。
export function makeFloorPlan(rand,{facadeWidth=18,depth=12,floor=3,closed=false,victims=1}={}){
 const W=Math.round(Math.min(24,Math.max(14,facadeWidth))*2)/2,D=depth,front=W>=18?3:2,spaces=[],doors=[],windows=[],furniture=[];
 const add=(id,name,kind,x0,x1,z0,z1)=>{const s={id,name,kind,x0,x1,z0,z1};spaces.push(s);return s;};
 const corridor=add('corridor','走廊','corridor',0,W,5,7),stair=add('stair','樓梯間','stair',0,3.5,7,D);
 const rooms=[];for(let i=0;i<front;i++)rooms.push(add('F'+(i+1),`前側房間 ${i+1}`,'room',W*i/front,W*(i+1)/front,0,5));
 const backW=(W-3.5)/2;for(let i=0;i<2;i++)rooms.push(add('B'+(i+1),`後側房間 ${i+1}`,'room',3.5+backW*i,3.5+backW*(i+1),7,D));
 const fire=rooms.find(r=>r.z0===0&&r.x0<=W/2&&r.x1>W/2),fx=Math.min(fire.x1-1.4,Math.max(fire.x0+1.4,W/2));
 const lockP=.25;
 doors.push({id:'D0',a:'stair',b:'corridor',x:1.75,z:7,state:'closed',locked:rand()<.5,forced:false});
 for(const r of rooms){const z=r.z0===0?5:7,x=r.x0+1+rand()*Math.max(0,r.x1-r.x0-2);doors.push({id:'D'+r.id,a:r.id,b:'corridor',x:+x.toFixed(2),z,state:'closed',locked:r!==fire&&rand()<lockP,forced:false});const d=doors.at(-1);if(!d.locked&&r!==fire&&rand()<.4)d.state='open';}
 for(const r of rooms){const z=r.z0===0?0:D,cx=(r.x0+r.x1)/2,x=r===fire?fx:cx;windows.push({id:'W'+r.id,space:r.id,x:+x.toFixed(2),z,state:r===fire&&!closed?'broken':'closed',fire:r===fire});}
 // 家具（示意障礙物）：沿房間內牆擺放，不擋門與窗。
 for(const r of rooms){const n=1+Math.floor(rand()*2);for(let k=0;k<n;k++){const w=1+rand()*.8,d=.6+rand()*.5,alongX=rand()<.5,door=doors.find(d=>d.a===r.id);
  const bw=alongX?w:d,bd=alongX?d:w;
  for(let tries=0;tries<8;tries++){const x=r.x0+.3+bw/2+rand()*Math.max(0,r.x1-r.x0-.6-bw),z=r.z0===0?r.z0+.4+bd/2+rand()*2:r.z1-.4-bd/2-rand()*2;
   const box={space:r.id,x:+x.toFixed(2),z:+z.toFixed(2),w:bw,d:bd,h:.5+rand()*.4};
   if(Math.abs(box.x-door.x)<box.w/2+1.1&&Math.abs(box.z-door.z)<box.d/2+1.4)continue;if(windows.some(wi=>wi.space===r.id&&Math.abs(box.x-wi.x)<box.w/2+1&&Math.abs(box.z-wi.z)<box.d/2+1))continue;
   if(furniture.some(f=>f.space===r.id&&Math.abs(f.x-box.x)<(f.w+box.w)/2+.7&&Math.abs(f.z-box.z)<(f.d+box.d)/2+.7))continue;furniture.push(box);break;}}}
 // 受困者：在非起火房間（示意），可能在家具旁倒臥。
 const pool=rooms.filter(r=>r!==fire),out=[];for(let i=0;i<victims&&pool.length;i++){const r=pool.splice(Math.floor(rand()*pool.length),1)[0];
  let pos=null;for(let tries=0;tries<20&&!pos;tries++){const x=r.x0+.9+rand()*(r.x1-r.x0-1.8),z=r.z0+.9+rand()*(r.z1-r.z0-1.8);if(!furniture.some(f=>f.space===r.id&&Math.abs(f.x-x)<f.w/2+.7&&Math.abs(f.z-z)<f.d/2+.9))pos={x,z};}
  pos??={x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2};out.push({id:'I'+(i+1),space:r.id,x:+pos.x.toFixed(2),z:+pos.z.toFixed(2),found:false,state:'inside',heading:rand()*Math.PI*2});}
 return {W,D,floor,closed,spaces,doors,windows,furniture,victims:out,fire:{space:fire.id,x:+fx.toFixed(2),z:1.6},entry:{x:1.1,z:7.75,heading:-Math.PI/2},exit:{x:.35,z:7.7},standpipe:{x:3.25,z:7.75}};
}
// 指定平面（例：ROOMFORM pp4 高樓住宅標準層，資料見 assets/roomform-pp4-floor.json）。
// 房間、牆、門、開放式連通、窗與家具取自資料；門鎖、門開關、起火房間與受困者位置依亂數（示意）。
// fireRoom：資料 fire 中的房間 id（預設亂數挑一）；closed：起火房間對外窗未破（通風受限）。
export function makeUnitFloorPlan(rand,data,{floor=3,closed=false,victims=1,fireRoom=null}={}){
 const spaces=data.spaces.map(s=>({...s})),fireIds=Object.keys(data.fire),fid=fireRoom&&data.fire[fireRoom]?fireRoom:fireIds[Math.floor(rand()*fireIds.length)];
 const doors=data.doors.map(d=>{const o={...d,state:d.opening?'open':'closed',locked:false,forced:false};if(d.opening)return o;
  // 住宅大門多上鎖（需破門）；臥室、浴室少數上鎖；起火房間的門保持關閉。
  if(d.id==='Dentry')o.locked=rand()<.6;else if(d.id!=='D0'&&d.a!==fid&&d.b!==fid){o.locked=rand()<.12;if(!o.locked&&rand()<.5)o.state='open';}
  else if(d.id==='D0')o.locked=rand()<.3;return o;});
 const windows=data.windows.map(w=>({...w,state:w.kind==='railing'?'open':'closed',fire:false}));
 // 起火房間對外開口：該房間的窗（客廳為落地拉門）。
 const fw=windows.find(w=>w.space===fid&&w.kind!=='railing');if(fw){fw.fire=true;fw.state=closed?'closed':'broken';}
 const furniture=data.furniture.map(f=>({...f}));
 const pool=data.victimRooms.filter(id=>id!==fid&&spaces.some(s=>s.id===id)),out=[];
 for(let i=0;i<victims&&pool.length;i++){const id=pool.splice(Math.floor(rand()*Math.min(pool.length,i===0?3:pool.length)),1)[0],r=spaces.find(s=>s.id===id);
  let pos=null;for(let tries=0;tries<40&&!pos;tries++){const x=r.x0+.5+rand()*Math.max(0,r.x1-r.x0-1),z=r.z0+.5+rand()*Math.max(0,r.z1-r.z0-1);if(!furniture.some(f=>Math.abs(f.x-x)<f.w/2+.45&&Math.abs(f.z-z)<f.d/2+.6))pos={x,z};}
  pos??={x:(r.x0+r.x1)/2,z:(r.z0+r.z1)/2};out.push({id:'I'+(i+1),space:id,x:+pos.x.toFixed(2),z:+pos.z.toFixed(2),found:false,state:'inside',heading:rand()*Math.PI*2});}
 const f=data.fire[fid];
 return {W:data.W,D:data.D,floor,closed,layout:'roomform',spaces,doors,windows,furniture,walls:data.walls.map(w=>[...w]),victims:out,fireDoor:fireDoorId(doors,fid),
  fire:{space:fid,x:f.x,z:f.z},entry:{x:1.1,z:7.75,heading:-Math.PI/2},exit:{x:.35,z:7.7},standpipe:{x:3.25,z:7.75}};
}
// 起火房間進攻用的門：優先有門扇的門，其次開放式連通；與走道／梯廳相連者優先。
function fireDoorId(doors,fid){const list=doors.filter(d=>d.a===fid||d.b===fid);const rank=d=>(d.opening?1:0)+(/hall|corridor|dining/.test(d.a===fid?d.b:d.a)?0:.5);return list.sort((a,b)=>rank(a)-rank(b))[0]?.id??null;}
export const fireDoor=plan=>plan.doors.find(d=>d.id===plan.fireDoor)??plan.doors.find(d=>d.a===plan.fire.space);
export const doorAxis=d=>d.axis??'x';
export const doorW=d=>d.w??INTERIOR.doorWidth;
// 門某一側（spaceId 所在側）距門 dist 公尺的點；along 為沿門方向偏移。
export function doorPoint(plan,d,spaceId,dist,along=0){const s=plan.spaces.find(s=>s.id===spaceId);
 if(doorAxis(d)==='x'){const sign=s&&(s.z0+s.z1)/2<d.z?-1:1;return {x:d.x+along,z:d.z+sign*dist};}
 const sign=s&&(s.x0+s.x1)/2<d.x?-1:1;return {x:d.x+sign*dist,z:d.z+along};}
// 窗內側 dist 公尺的點（n：朝室內的法線符號；舊平面 z=0 立面朝 +z）。
export const windowInward=w=>w.n??(w.z===0?1:-1);
export function windowPoint(w,dist){const n=windowInward(w);return (w.axis??'x')==='x'?{x:w.x,z:w.z+n*dist}:{x:w.x+n*dist,z:w.z};}

export const spaceOf=(plan,x,z)=>plan.spaces.find(s=>x>=s.x0-1e-6&&x<=s.x1+1e-6&&z>=s.z0-1e-6&&z<=s.z1+1e-6)??null;
export const spaceById=(plan,id)=>plan.spaces.find(s=>s.id===id);

// 牆面線段（含門洞，關閉的門另外列為線段），供碰撞與繪圖。
export function wallSegments(plan,{withDoors=true}={}){
 if(plan.walls)return unitWallSegments(plan,{withDoors});
 const {W,D}=plan,segs=[],gaps=z=>plan.doors.filter(d=>Math.abs(d.z-z)<1e-6).map(d=>[d.x-INTERIOR.doorWidth/2,d.x+INTERIOR.doorWidth/2]).sort((a,b)=>a[0]-b[0]);
 const hline=(z,x0,x1)=>{let x=x0;for(const [a,b] of gaps(z)){if(b<=x0||a>=x1)continue;if(a>x)segs.push([x,z,a,z]);x=Math.max(x,b);}if(x<x1)segs.push([x,z,x1,z]);};
 segs.push([0,0,W,0],[0,D,W,D],[0,0,0,D],[W,0,W,D]);
 hline(5,0,W);hline(7,0,W);
 // 相鄰房間之間的隔間牆（同一排、左邊界 > 0）。
 for(const s of plan.spaces)if((s.kind==='room')&&s.x0>0)segs.push([s.x0,s.z0,s.x0,s.z1]);
 if(withDoors)for(const d of plan.doors)if(d.state==='closed'||d.state==='ajar')segs.push([d.x-INTERIOR.doorWidth/2,d.z,d.x+INTERIOR.doorWidth/2,d.z]);
 return segs;
}
// 指定平面：資料牆段依門洞（任一方向）切開；關閉或微開的門扇另列線段。開放式連通沒有門扇。
function unitWallSegments(plan,{withDoors=true}={}){const segs=[];
 for(const [ax,az,bx,bz] of plan.walls){const horiz=Math.abs(az-bz)<1e-6,c=horiz?az:ax,u0=horiz?Math.min(ax,bx):Math.min(az,bz),u1=horiz?Math.max(ax,bx):Math.max(az,bz);
  const gaps=plan.doors.filter(d=>(doorAxis(d)==='x')===horiz&&Math.abs((horiz?d.z:d.x)-c)<.03).map(d=>{const u=horiz?d.x:d.z,w=doorW(d)/2;return [u-w,u+w];}).filter(([a,b])=>b>u0&&a<u1).sort((a,b)=>a[0]-b[0]);
  let u=u0;const push=(a,b)=>{if(b-a>.02)segs.push(horiz?[a,c,b,c]:[c,a,c,b]);};for(const [a,b] of gaps){if(a>u)push(u,a);u=Math.max(u,b);}if(u<u1)push(u,u1);}
 if(withDoors)for(const d of plan.doors)if(!d.opening&&(d.state==='closed'||d.state==='ajar')){const w=doorW(d)/2;segs.push(doorAxis(d)==='x'?[d.x-w,d.z,d.x+w,d.z]:[d.x,d.z-w,d.x,d.z+w]);}
 return segs;}
// 圓形人員與線段／家具碰撞：回傳修正後位置。
export function resolveCircle(plan,x,z,r,segs=wallSegments(plan)){
 let px=x,pz=z;
 for(let it=0;it<3;it++){for(const [ax,az,bx,bz] of segs){const dx=bx-ax,dz=bz-az,l2=dx*dx+dz*dz||1,t=Math.max(0,Math.min(1,((px-ax)*dx+(pz-az)*dz)/l2)),cx=ax+dx*t,cz=az+dz*t,ex=px-cx,ez=pz-cz,d=Math.hypot(ex,ez);
   if(d<r){if(d<1e-6){px+=r;continue;}px=cx+ex/d*r;pz=cz+ez/d*r;}}
  for(const f of plan.furniture){const cx=Math.max(f.x-f.w/2,Math.min(px,f.x+f.w/2)),cz=Math.max(f.z-f.d/2,Math.min(pz,f.z+f.d/2)),ex=px-cx,ez=pz-cz,d=Math.hypot(ex,ez);if(d<r&&d>1e-6){px=cx+ex/d*r;pz=cz+ez/d*r;}}}
 return {x:px,z:pz};
}

// ---------- 環境（每個空間：上層溫度 T °C、煙量 smoke 0–1、含氧量 o2、未燃氣體 fuel 0–1） ----------
const CONDUCT={open:1,ajar:.25,closed:.02,broken:1};
// 開放式連通（無門扇）：煙照常擴散；熱交換較門洞慢（上層熱煙在大空間內累積，示意），使客廳等開放空間仍可能達到閃燃門檻。
export const OPEN_HEAT=.004;
export function makeEnv(plan){const env={};for(const s of plan.spaces)env[s.id]={T:ENV.ambient,smoke:0,o2:.21,fuel:0};env[plan.fire.space].smoke=.35;env[plan.fire.space].T=plan.closed?260:180;if(plan.closed){env[plan.fire.space].o2=.15;env[plan.fire.space].fuel=.25;}return {spaces:env,flashed:false,rollover:false,events:[]};}
// 一個空間對外開口（窗、樓梯間通往地面的出口）。
export function outsideVent(plan,id){let v=0;for(const w of plan.windows)if(w.space===id)v+=CONDUCT[w.state]??0;if(id==='stair')v+=.3;return v;}
// 經由開啟的門（含微開）連通的空間。
export function connected(plan,from,{min=.2}={}){const seen=new Set([from]),q=[from];while(q.length){const id=q.shift();for(const d of plan.doors){if((CONDUCT[d.state]??0)<min)continue;const o=d.a===id?d.b:d.b===id?d.a:null;if(o&&!seen.has(o)){seen.add(o);q.push(o);}}}return seen;}
// 正壓送風：排煙機在樓梯間門口運轉、樓梯間門開啟，且連通空間中有對外排氣開口（窗）才有效。
export function ppvState(plan,fanOn){if(!fanOn)return {on:false};const door=plan.doors.find(d=>d.id==='D0');if(door.state!=='open')return {on:true,effective:false,reason:'樓梯間門未開啟'};
 const reach=connected(plan,'stair'),exhaust=plan.windows.filter(w=>reach.has(w.space)&&(w.state==='open'||w.state==='broken'));
 return exhaust.length?{on:true,effective:true,reach,exhaust:exhaust.map(w=>w.id),intoFire:reach.has(plan.fire.space)}:{on:true,effective:false,reason:'沒有排氣開口（先開啟窗戶）',reach};}
export const o2Factor=o2=>Math.max(0,Math.min(1,(o2-.10)/.06));
// 起火房間的火勢上限（通風受限時火勢被壓低，但未燃氣體累積）。
export function fireCap(env,plan){return Math.max(.2,o2Factor(env.spaces[plan.fire.space].o2));}

// 氣體冷卻（水霧打入上層熱煙）：降溫、減少未燃氣體，產生水蒸氣使煙量略增（示意）。
export function cool(e,rate,dt){e.T=Math.max(ENV.ambient,e.T-70*rate*dt);e.fuel=Math.max(0,e.fuel-.18*rate*dt);e.smoke=Math.min(1,e.smoke+.01*rate*dt);}
export function stepEnv(plan,env,dt,{intensity=0,fanOn=false,cooling=null}={}){
 const S=env.spaces,f=S[plan.fire.space],events=[],ppv=ppvState(plan,fanOn);
 const ventF=outsideVent(plan,plan.fire.space),Ieff=Math.max(0,intensity)*o2Factor(f.o2);
 // 起火房間：耗氧、產煙、通風受限時累積未燃氣體、溫度趨近目標值。
 f.o2+=(-.006*Ieff*(1-Math.min(1,ventF*.8))+(.21-f.o2)*Math.min(1,ventF)*.25)*dt;
 if(intensity>0&&o2Factor(f.o2)<1)f.fuel+=.025*intensity*(1-o2Factor(f.o2))*dt;else f.fuel-=.08*dt;
 f.smoke+=.035*Math.max(intensity,.15*(intensity>0))*dt;
 const closedDoor=plan.doors.find(d=>d.a===plan.fire.space||d.b===plan.fire.space)?.state==='closed';
 const target=ENV.ambient+(env.flashed&&intensity>0?780:Ieff*(560+(closedDoor?80:0)+Math.max(0,1-ventF)*60))+f.fuel*260;
 f.T+=(target-f.T)*Math.min(1,.045*dt);
 // 門的熱與煙交換、含氧混合。
 for(const d of plan.doors){const c=CONDUCT[d.state]??0;if(!c)continue;const a=S[d.a],b=S[d.b],k=c*dt;
  const ds=(a.smoke-b.smoke)*.10*k,dT=(a.T-b.T)*(d.opening?OPEN_HEAT:.05)*k,dO=(a.o2-b.o2)*.12*k;a.smoke-=ds;b.smoke+=ds;a.T-=dT;b.T+=dT;a.o2-=dO;b.o2+=dO;}
 // 對外開口排煙、散熱、補氧；非起火空間溫度緩慢回到常溫。
 for(const s of plan.spaces){const e=S[s.id],v=outsideVent(plan,s.id);e.smoke-=e.smoke*Math.min(1,v*.06*dt);if(s.id!==plan.fire.space){e.T-=(e.T-ENV.ambient)*Math.min(1,(.006+v*.02)*dt);e.o2+=(.21-e.o2)*Math.min(1,(.01+v*.2)*dt);}}
 // 正壓送風：連通空間排煙、降溫、補氧（含起火房間時也會助燃）。
 if(ppv.effective)for(const id of ppv.reach){const e=S[id];e.smoke-=e.smoke*Math.min(1,.22*dt);e.o2+=(.21-e.o2)*Math.min(1,.3*dt);if(id!==plan.fire.space)e.T-=(e.T-ENV.ambient)*Math.min(1,.05*dt);}
 // 氣體冷卻（水霧打入上層熱煙）：降溫、減少未燃氣體，產生水蒸氣使煙量略增。
 for(const c of [cooling].flat())if(c&&S[c.space])cool(S[c.space],c.rate,dt);
 for(const s of plan.spaces){const e=S[s.id];e.smoke=Math.max(0,Math.min(1,e.smoke));e.o2=Math.max(.05,Math.min(.21,e.o2));e.fuel=Math.max(0,Math.min(1,e.fuel));e.T=Math.max(ENV.ambient,Math.min(1000,e.T));}
 if(!env.rollover&&f.T>=ENV.rollover&&intensity>0){env.rollover=true;events.push('rollover');}
 if(env.rollover&&f.T<ENV.rollover-60)env.rollover=false;
 if(!env.flashed&&f.T>=ENV.flashover&&intensity>0){env.flashed=true;events.push('flashover');}
 if(env.flashed&&(intensity<=0||f.T<300))env.flashed=false;   // 撲滅或冷卻到 300 °C 以下即結束全面燃燒狀態（示意）
 return {events,ppv,cap:fireCap(env,plan),Ieff};
}
// 回燃徵兆：空間含氧低、未燃氣體多且溫度高時，突然開口可能回燃（示意門檻）。
export function backdraftRisk(e){return e.o2<=ENV.backdraft.o2&&e.fuel>=ENV.backdraft.fuel&&e.T>=ENV.backdraft.temp;}
// 回燃後：未燃氣體燃盡，溫度瞬間升高。
export function applyBackdraft(e){e.fuel=0;e.o2=.18;e.T=Math.max(e.T,700);e.smoke=Math.max(.3,e.smoke*.6);}
// 開口時的回燃判定：微開（ajar）先出現徵兆，ENV.warnDelay 秒內關回或冷卻到門檻以下可避免。直接全開立即回燃。
export function openingOutcome(e,to){if(!backdraftRisk(e))return 'safe';return to==='open'||to==='broken'?'backdraft':'warning';}

export const layerHeight=e=>Math.max(.3,INTERIOR.ceiling*(1-Math.min(.9,e.smoke)));
export const feltTemp=(e,eye)=>eye>=layerHeight(e)?e.T:ENV.ambient+(e.T-ENV.ambient)*.3;
export const visibility=(e,eye,thermal=false)=>thermal?15:eye>=layerHeight(e)?Math.max(.6,8*(1-e.smoke)):Math.max(3,25*(1-e.smoke*.5));
// 熱暴露（示意 0–100）：上層溫度越高累積越快，降低姿勢或冷卻可減緩；達 100 需撤離。
export function stepExposure(x,felt,dt){if(felt>EXPOSURE.start)return Math.min(EXPOSURE.retreat,x+(felt-EXPOSURE.start)/EXPOSURE.scale*dt);return Math.max(0,x-EXPOSURE.recover*dt);}

// 水線長度：總長 −（消防車到入口）−（樓梯每層 5 m，示意）− 室內距樓梯間門的路徑。
export function hoseRemaining({total=45,extension=0,outside=0,floor=1,inside=0}={}){return total+extension-outside-Math.max(0,floor-1)*INTERIOR.stairHose-inside;}

// 隊員路徑：空間圖（經由未上鎖或已破壞的門）BFS，回傳經過的門。上鎖未破壞的門回傳 blocked。
export function pathDoors(plan,from,to){if(from===to)return {doors:[]};const prev=new Map([[from,null]]),q=[from];let blocked=null;
 while(q.length){const id=q.shift();for(const d of plan.doors){const o=d.a===id?d.b:d.b===id?d.a:null;if(!o||prev.has(o))continue;if(d.locked&&!d.forced){if(o===to||!blocked)blocked=blocked??d;continue;}prev.set(o,{id,door:d});q.push(o);}}
 if(!prev.has(to))return {doors:null,blocked};const doors=[];let c=to;while(prev.get(c)){doors.unshift(prev.get(c).door);c=prev.get(c).id;}return {doors};}
// 搜索一個房間所需時間（示意：面積 × 0.6 秒，最少 6 秒）。
export const searchTime=s=>Math.max(6,(s.x1-s.x0)*(s.z1-s.z0)*.6);

// 熱顯像色彩：低溫至中溫為灰階（白熱），200 °C 以上依溫度轉黃、橙、紅（示意）。回傳 [r,g,b] 0–1。
export function thermalColor(t,lo=20,hi=200){if(t>=200){const k=Math.min(1,(t-200)/400);return k<.5?[1,1,.6-.6*k*2]:[1,1-(k-.5)*2*.8,0];}const v=Math.max(0,Math.min(1,(t-lo)/Math.max(1,hi-lo)));return [.08+v*.85,.08+v*.85,.08+v*.85];}

// ---------- 樓梯（示意：每層兩段折返梯，樓梯間 x 0–3.5、z 7–D） ----------
// 第一段（上行）x 1.85–3.45、z 8.4→11；平台 z 11–12；第二段 x 0.05–1.65、z 11→8.4，到上一層樓梯間。
// 樓梯間 z 7–8.4 為各層樓梯口；中間 x = 1.75 為隔牆。
export const STAIR={xMid:1.75,zLow:8.4,zHigh:11,run:2.6,landing:12,steps:8};
const half=()=>INTERIOR.floorHeight/2;
// 在某一段上的高度（相對該層地面）。
export function stairY(seg,z){const t=Math.max(0,Math.min(1,(z-STAIR.zLow)/STAIR.run));if(seg==='f1')return t*half();if(seg==='landing')return half();if(seg==='f2')return half()+(1-t)*half();return 0;}
// 依位置轉換所在段：回傳 {seg, dLv}（dLv：+1 到上一層、−1 到下一層的第二段），或 blocked。
export function stairTransition(seg,x,z,{up=false,down=false}={}){
 const inStair=x<3.5&&z>7;if(!inStair&&seg==='floor')return {seg,dLv:0};
 if(seg==='floor'){if(z<=STAIR.zLow||z>STAIR.zLow+.6)return {seg,dLv:0};if(x>=STAIR.xMid)return up?{seg:'f1',dLv:0}:{seg,dLv:0};return down?{seg:'f2',dLv:-1}:{seg,dLv:0};}
 if(seg==='f1'){if(z<STAIR.zLow)return {seg:'floor',dLv:0};if(z>STAIR.zHigh)return {seg:'landing',dLv:0};return {seg,dLv:0};}
 if(seg==='landing'){if(z>=STAIR.zHigh)return {seg,dLv:0};return x>=STAIR.xMid?{seg:'f1',dLv:0}:{seg:'f2',dLv:0};}
 if(seg==='f2'){if(z>STAIR.zHigh)return {seg:'landing',dLv:0};if(z<STAIR.zLow)return {seg:'floor',dLv:1};return {seg,dLv:0};}
 return {seg,dLv:0};}
// 樓梯間碰撞線段：中間隔牆；在樓梯段上時，樓梯口以外的牆仍沿用平面牆。
export function stairSegments(seg,{up=false,down=false}={}){const out=[[STAIR.xMid,STAIR.zLow,STAIR.xMid,STAIR.zHigh]];
 // 沒有上行或下行梯段的那一側是樓板：隔牆延伸到底，避免從平台側走到樓梯井上方。
 if(seg==='floor'&&(!up||!down))out.push([STAIR.xMid,STAIR.zHigh,STAIR.xMid,STAIR.landing]);
 return out;}
// 建物樓層：1 樓到起火樓層的上一層（不超過量體高度估算的樓層數）。
export function buildingFloors(fireFloor,height,floorHeight=INTERIOR.floorHeight){const max=Math.max(fireFloor,Math.floor(height/floorHeight));const top=Math.min(fireFloor+1,max);const out=[];for(let f=1;f<=top;f++)out.push(f);return out;}
// 樓梯間的煙與熱往上層流動（煙囪效應，示意）：下層樓梯間 → 上層樓梯間。
export function stackExchange(lower,upper,dt){const ds=Math.max(0,lower.smoke-upper.smoke)*.08*dt,dT=Math.max(0,lower.T-upper.T)*.04*dt;lower.smoke-=ds;upper.smoke+=ds;lower.T-=dT;upper.T+=dT;}
// 樓梯路線（世界高度，1 樓地面為 0）：自 from 層樓梯口走到 to 層樓梯口，沿兩段折返梯。回傳 [{x,z,y}]。
export function stairRoute(from,to){const FH=INTERIOR.floorHeight,h=FH/2,out=[];if(from===to)return [{x:1.2,z:7.9,y:(from-1)*FH}];
 const upOne=b=>[{x:2.65,z:7.9,y:b},{x:2.65,z:STAIR.zLow,y:b},{x:2.65,z:STAIR.zHigh,y:b+h},{x:2.65,z:11.5,y:b+h},{x:.9,z:11.5,y:b+h},{x:.9,z:STAIR.zHigh,y:b+h},{x:.9,z:STAIR.zLow,y:b+FH},{x:.9,z:7.9,y:b+FH}];
 if(to>from){out.push({x:1.2,z:7.9,y:(from-1)*FH});for(let f=from;f<to;f++)out.push(...upOne((f-1)*FH));out.push({x:1.2,z:7.9,y:(to-1)*FH});return out;}
 return stairRoute(to,from).reverse();}
// 折線取樣（依 3D 弧長）：回傳 {x,z,y,heading}；超出時停在端點。
export function samplePath(path,d){let rest=Math.max(0,d);for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],l=Math.hypot(b.x-a.x,b.z-a.z,b.y-a.y);if(rest<=l||i===path.length-1){const k=l?Math.min(1,rest/l):1;return {x:a.x+(b.x-a.x)*k,z:a.z+(b.z-a.z)*k,y:a.y+(b.y-a.y)*k,heading:Math.atan2(-(b.x-a.x),-(b.z-a.z))};}rest-=l;}const p=path[0];return {...p,heading:0};}
export const pathLength=path=>path.slice(1).reduce((a,b,i)=>a+Math.hypot(b.x-path[i].x,b.z-path[i].z,b.y-path[i].y),0);

// ---------- 受困者呼救（示意） ----------
// 意識清楚者（可行走或重傷、可遵從指令）每 5–7 秒呼救一次；昏迷者不會呼救，只能靠搜索。
// 聽得到的範圍 16 m，每隔一道關閉（或微開）的門少 5 m，跨一層樓（只在樓梯間）再少 6 m。回傳 0–1 音量。
export const CALL={range:16,perDoor:5,perFloor:6,every:6,jitter:1,duration:2};
export const canCall=v=>v.state==='inside'&&!!(v.vitals?.obeys||v.condition==='well'||v.condition==='serious');
export function hearing(dist,closedDoors=0,floors=0){const r=CALL.range-closedDoors*CALL.perDoor-floors*CALL.perFloor;return r<=0?0:Math.max(0,1-dist/r);}
// 方向（相對中隊長面向）：前、右前、右、右後、後、左後、左、左前。yaw 與街景相同（前方 = (−sin, −cos)）。
export function directionWord(yaw,dx,dz){const want=Math.atan2(-dx,-dz),d=Math.atan2(Math.sin(want-yaw),Math.cos(want-yaw));const words=['前方','左前方','左方','左後方','後方','右後方','右方','右前方'];return words[((Math.round(d/(Math.PI/4))%8)+8)%8];}

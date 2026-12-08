// 首頁「受測操作」：71救助器材車、76排煙車、91救護車的操作分頁（訓練示意）。
// 展開時間、轉速、作業姿勢皆為畫面示意，不是實車規範或額定性能；不模擬氣流、吊重或醫療處置。
// 76、71 背景載入：模型到之前按鈕停用並顯示「模型載入中」。91救護車即第四車組，指令沿用車組部署流程。
export const SMOKE_OPS={deployTime:14,stowTime:10,spinTime:5};
export const RESCUE_OPS={fullTime:18,lightU:.42};
const FAN_SLEW_MAX=170*Math.PI/180;

// 排煙機朝向（同信義街景 slewToward）：起臂後出風口朝車尾；heading h 時車尾的世界方向為 (sin h, cos h)。
export function fanSlewToward(v,tx,tz){
 let a=Math.atan2(tx-v.x,tz-v.z)-v.heading;a=Math.atan2(Math.sin(a),Math.cos(a));
 return Math.max(-FAN_SLEW_MAX,Math.min(FAN_SLEW_MAX,a));
}
// 吊臂迴轉角（同信義街景 craneSlewToward）：只在車尾半圈 [0, π] 內取最接近目標的角度。
export function craneSlewToward(v,tx,tz){
 const wx=tx-v.x,wz=tz-v.z,back=wx*Math.sin(v.heading)+wz*Math.cos(v.heading),right=wx*Math.cos(v.heading)-wz*Math.sin(v.heading);
 const a=Math.atan2(back,-right);return a<0?(a<-Math.PI/2?Math.PI:0):a;
}

// 76：s={u,target,level,fanOn}。u 往 target 移動；葉輪只在完全展開後起轉；收納前先停機（level 降到 0 才收臂）。
export function stepSmoke(s,dt){
 const u0=s.u,l0=s.level,want=s.fanOn&&s.u>=1?1:0;
 if(s.level<want)s.level=Math.min(1,s.level+dt/SMOKE_OPS.spinTime);
 else if(s.level>want)s.level=Math.max(0,s.level-dt/SMOKE_OPS.spinTime);
 if(s.target>s.u)s.u=Math.min(s.target,s.u+dt/SMOKE_OPS.deployTime);
 else if(s.target<s.u&&s.level===0)s.u=Math.max(s.target,s.u-dt/SMOKE_OPS.stowTime);
 return {deployed:u0<1&&s.u>=1,stowed:u0>0&&s.u<=0,atSpeed:l0<1&&s.level>=1,stopped:l0>0&&s.level<=0};
}
// 71：s={u,target}，0 收車 → RESCUE_OPS.lightU 支撐腳＋燈塔 → 1 吊臂作業。
export function stepRescue(s,dt){
 const u0=s.u;
 if(s.target>s.u)s.u=Math.min(s.target,s.u+dt/RESCUE_OPS.fullTime);
 else if(s.target<s.u)s.u=Math.max(s.target,s.u-dt/RESCUE_OPS.fullTime);
 return {reached:u0!==s.u&&s.u===s.target};
}

function pane(html){const d=document.createElement('div');d.innerHTML=html;return d;}
function buttons(root,map){for(const [id,fn] of Object.entries(map))root.querySelector('#'+id).onclick=fn;}

export function createSupportOps({log,ensureRunning,isRunning,isEnded,focus,ambulance}){
 const ready=()=>{if(isEnded())return false;if(!isRunning())ensureRunning();return isRunning();};

 // ---- 76排煙車 ----
 const smokePane=pane('<div class="eyebrow">76排煙車・劍潭76</div><h3 class="ops-title">霧化排煙機操作</h3><p class="muted">Fire Wolf 型霧化排煙車風貌；停在對向車道西段。</p><p id="smokeState" class="ops-state" role="status">模型載入中…</p><div class="fire-buttons"><button id="smokeDeploy" disabled>展開排煙機</button><button id="smokeFan" disabled>啟動送風</button><button id="smokeStow" disabled>收納排煙機</button><button id="smokeView" disabled>查看76排煙車</button></div><p class="note">展開：起臂 65°（同時調平）→ 伸臂 → 旋轉朝向火災建物正面；葉輪起轉約 5 秒。時間為畫面示意。未模擬氣流、正壓或排煙效果，煙層不會因送風而改變，請由教官依開口與風向講評。</p>');
 const smoke={v:null,pose:null,u:0,target:0,level:0,fanOn:false,slew:0,drawn:-1};
 const smokeText=t=>{smokePane.querySelector('#smokeState').textContent=t;};
 function refreshSmoke(){const has=!!smoke.v?.fan;const q=id=>smokePane.querySelector('#'+id);
  q('smokeDeploy').disabled=!has||smoke.target===1;q('smokeStow').disabled=!has||smoke.target===0;
  q('smokeFan').disabled=!has||smoke.u<1||smoke.target!==1;q('smokeFan').textContent=smoke.fanOn?'停止送風':'啟動送風';
  q('smokeView').disabled=!smoke.v;}
 buttons(smokePane,{
  smokeDeploy:()=>{if(!smoke.v?.fan||!ready())return;smoke.target=1;smokeText('排煙機展開中…');log('指令','76排煙車：展開排煙機，出風口朝火災建物正面。');refreshSmoke();},
  smokeFan:()=>{if(!smoke.v?.fan||!ready()||smoke.u<1)return;smoke.fanOn=!smoke.fanOn;smokeText(smoke.fanOn?'葉輪起轉中…':'停止送風，葉輪減速中…');log('指令',smoke.fanOn?'76排煙車：啟動送風（示意，未模擬氣流）。':'76排煙車：停止送風。');refreshSmoke();},
  smokeStow:()=>{if(!smoke.v?.fan||!ready())return;smoke.fanOn=false;smoke.target=0;smokeText(smoke.level>0?'先停機，再收納排煙機…':'排煙機收納中…');log('指令','76排煙車：停止送風並收納排煙機。');refreshSmoke();},
  smokeView:()=>smoke.v&&focus(smoke.v.root.position,[-3,10,-10])});

 // ---- 71救助器材車 ----
 const rescuePane=pane('<div class="eyebrow">71救助器材車・信義71</div><h3 class="ops-title">支撐腳、照明燈塔與吊臂</h3><p class="muted">後置曲臂式吊臂、照明燈塔；停在對向車道東段。</p><p id="rescueState" class="ops-state" role="status">模型載入中…</p><div class="fire-buttons"><button id="rescueLight" disabled>支撐腳＋照明燈塔</button><button id="rescueCrane" disabled>吊臂作業</button><button id="rescueStow" disabled>收車</button><button id="rescueView" disabled>查看71救助器材車</button></div><p class="note">依序：橫樑外伸 → 滑柱著地 → 燈塔升起並轉向 → 內臂抬起 → 外臂翻開 → 迴轉朝建物方向（車尾半圈）→ 伸臂 → 放索。時間為畫面示意；未計算吊重、作業半徑、地盤承載與架空線，不代表實車可作業。</p>');
 const rescue={v:null,pose:null,u:0,target:0,slew:0,drawn:-1};
 const rescueText=t=>{rescuePane.querySelector('#rescueState').textContent=t;};
 function refreshRescue(){const has=!!rescue.v?.crane;const q=id=>rescuePane.querySelector('#'+id);
  q('rescueLight').disabled=!has||rescue.target===RESCUE_OPS.lightU;q('rescueCrane').disabled=!has||rescue.target===1;q('rescueStow').disabled=!has||rescue.target===0;q('rescueView').disabled=!rescue.v;}
 buttons(rescuePane,{
  rescueLight:()=>{if(!rescue.v?.crane||!ready())return;const up=rescue.target<RESCUE_OPS.lightU;rescue.target=RESCUE_OPS.lightU;rescueText(up?'支撐腳展開、燈塔升起中…':'吊臂收回，保留照明燈塔…');log('指令',up?'71救助器材車：展開支撐腳並升起照明燈塔。':'71救助器材車：吊臂收回，保留支撐腳與照明。');refreshRescue();},
  rescueCrane:()=>{if(!rescue.v?.crane||!ready())return;rescue.target=1;rescueText('吊臂展開中…');log('指令','71救助器材車：吊臂作業（示意），迴轉朝火災建物方向。');refreshRescue();},
  rescueStow:()=>{if(!rescue.v?.crane||!ready())return;rescue.target=0;rescueText('收車中…');log('指令','71救助器材車：吊臂、燈塔與支撐腳收車。');refreshRescue();},
  rescueView:()=>rescue.v&&focus(rescue.v.root.position,[2,12,-9])});

 // ---- 91救護車（第四車組）----
 const ambPane=pane('<div class="eyebrow">91救護車・第四車組</div><h3 class="ops-title">救護區與傷患後送</h3><p class="muted">救護人員 2 人；救護區在建物東側人行道。</p><p id="ambState" class="ops-state" role="status">待命</p><div class="fire-buttons"><button id="ambSetup">設立救護區</button><button id="ambReceive">接收傷患</button><button id="ambTransport">送醫出發</button><button id="ambReturn">返回現場</button><button id="ambView">查看91救護車</button></div><p class="note">「設立救護區」等同對第四車組下達「救護 → 救護區」。接收人數取自雲梯已接下的待救者；送醫與返回只記錄時間與狀態，車輛不離開畫面。不模擬檢傷分類與醫療處置。</p>');
 const amb={state:'standby',received:0,departed:0};
 const ambText=t=>{ambPane.querySelector('#ambState').textContent=t;};
 function refreshAmb(){const q=id=>ambPane.querySelector('#'+id),run=!isEnded();
  q('ambSetup').disabled=!run||amb.state==='transport';q('ambReceive').disabled=!run||amb.state==='transport';
  q('ambTransport').disabled=!run||amb.state==='transport'||amb.received===0;q('ambReturn').disabled=!run||amb.state!=='transport';}
 buttons(ambPane,{
  ambSetup:()=>{if(!ready())return;ambulance.setup();amb.state='setup';amb.ready=false;ambText('第四車組前往救護區設立救護站…');refreshAmb();},
  ambReceive:()=>{if(!ready())return;const u=ambulance.unit(),inPlace=u.location==='medical'&&u.status==='執行中';const n=ambulance.rescued()-amb.received;
   if(!inPlace){ambText('第四車組尚未在救護區就位，請先設立救護區並等候到位。');return;}
   if(n<=0){ambText('目前沒有新的傷患可交接（雲梯完成接人下降後才有待救者）。');return;}
   amb.received+=n;amb.state='received';ambText(`已接收傷患 ${amb.received} 人，可送醫。`);log('救護',`91救護車接收傷患 ${n} 人（累計 ${amb.received} 人）；檢傷與處置由教官講評。`);refreshAmb();},
  ambTransport:()=>{if(!ready()||amb.received===0)return;amb.state='transport';amb.departed=ambulance.seconds();ambText(`送醫中（${amb.received} 人）`);log('救護',`91救護車送醫出發，載送 ${amb.received} 人；現場救護區暫無救護車。`);refreshAmb();},
  ambReturn:()=>{if(!ready()||amb.state!=='transport')return;const mins=Math.max(0,ambulance.seconds()-amb.departed);amb.state='setup';amb.received=0;ambText('已返回現場救護區待命。');log('救護',`91救護車返回現場（離場 ${Math.floor(mins/60)} 分 ${mins%60} 秒）。`);refreshAmb();},
  ambView:()=>ambulance.view()});

 function attachSmoke(v,pose,target){smoke.v=v;smoke.pose=pose;smoke.slew=fanSlewToward(pose,target[0],target[1]);smokeText(v.fan?'收納・待命':'模型無排煙機骨架，僅能查看外觀。');refreshSmoke();}
 function attachRescue(v,pose,target){rescue.v=v;rescue.pose=pose;rescue.slew=craneSlewToward(pose,target[0],target[1]);rescueText(v.crane?'收車・待命':'模型無吊臂骨架，僅能查看外觀。');refreshRescue();}
 function loadFailed(which){(which==='smoke'?smokeText:rescueText)('模型載入失敗，請重新整理。');}

 let uiTime=0;
 function update(dt,running){
  if(smoke.v?.fan){if(running){const ev=stepSmoke(smoke,dt);
    if(ev.deployed){smokeText('排煙機已展開，可啟動送風。');log('76排煙車','排煙機展開完成，出風口朝建物正面。');refreshSmoke();}
    if(ev.atSpeed){smokeText('送風中（示意）');log('76排煙車','葉輪達轉速，開始送風（示意）。');}
    if(ev.stopped&&smoke.target===1){smokeText('已停機，排煙機保持展開。');refreshSmoke();}
    if(ev.stowed){smokeText('收納・待命');log('76排煙車','排煙機已收納。');refreshSmoke();}}
   if(smoke.u!==smoke.drawn){smoke.v.fan.set(smoke.u,smoke.slew);smoke.drawn=smoke.u;}
   if(smoke.level>0)smoke.v.fan.spinUp(dt,smoke.level);}
  if(rescue.v?.crane){if(running){const ev=stepRescue(rescue,dt);
    if(ev.reached){const t=rescue.u===0?'收車・待命':rescue.u>=1?'吊臂作業姿勢到位（示意）。':'支撐腳著地、照明燈塔已升起。';rescueText(t);log('71救助器材車',t);refreshRescue();}}
   if(rescue.u!==rescue.drawn){rescue.v.crane.set(rescue.u,rescue.slew);rescue.drawn=rescue.u;}}
  if((uiTime+=dt)>.25){uiTime=0;refreshAmb();if(amb.state==='setup'&&!amb.ready){const u=ambulance.unit();if(u.location==='medical'&&u.status==='執行中'){amb.ready=true;ambText('救護區已設立，可接收傷患。');}}}
 }
 refreshAmb();
 return {smokePane,rescuePane,ambulancePane:ambPane,attachSmoke,attachRescue,loadFailed,update,state:{smoke,rescue,amb}};
}

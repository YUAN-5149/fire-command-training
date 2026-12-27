// 各式消防車輛 3D 360° 展示：逐一載入專案內車輛 GLB，自動旋轉、可拖曳／縮放檢視。
import * as T from 'three';
import {GLTFLoader} from './vendor/GLTFLoader.js';
import {OrbitControls} from './vendor/OrbitControls.js';
import {MeshoptDecoder} from './vendor/jsm/libs/meshopt_decoder.module.js';
import {applyChrome} from './vehicle-chrome.js?v=chrome-20261227';

// 檔案與版本號與遊戲中載入的相同，可共用瀏覽器快取。所有模型車頭朝 -X、公尺、輪胎底在 0。
export const VEHICLES=[
 {key:'engine',name:'11水箱消防車',file:'./assets/fire-engine.glb',desc:'載水並以車載幫浦供水出水的主力搶救車輛；信義街景中由中隊長駕駛出勤。'},
 {key:'aerial',name:'21雲梯消防車',file:'./assets/aerial-ladder.glb',desc:'轉台、多節伸縮雲梯與救助籃，用於高樓人命救助與高處射水。'},
 {key:'tanker',name:'61水庫消防車',file:'./assets/water-tanker.glb?v=tanker-20261024',desc:'12 噸水庫車，於火場附近停車補給11水箱消防車用水。'},
 {key:'rescue',name:'71救助器材車',file:'./assets/rescue-truck.glb?v=rescue-20261116',desc:'單排駕駛室、後置曲臂式吊臂與照明燈塔，載運破壞、救助及照明器材。'},
 {key:'smoke',name:'76排煙車',file:'./assets/smoke-truck.glb?v=smoke-20261116',desc:'霧化排煙車，以大型送風機進行正壓排煙並可噴霧降溫。'},
 {key:'survey',name:'勤務車',file:'./assets/survey-car.glb?v=survey-20261025',desc:'Outlander 勤務車，供幹部前往現場指揮、火災調查與聯絡。'},
 {key:'ambulance',name:'91救護車',file:'./assets/ambulance-detailed.glb',desc:'到院前緊急救護車輛，載運傷病患並於現場設置救護站。'},
];

const BEACON=/beacon|warning|LED strip|red.*lens|emergency.*lens|red.*flasher|flasher/i;
// 救護車警示燈以網格名稱區分（與遊戲 imported-ambulance.js 相同規則），避免連煞車燈一起閃。
const BEACON_MESH=/Side_red_flasher(?!_gasket)|Rear_upper_red_flasher|Roof_slope_integrated_emergency_lens/;

export function vehicleSize(object){
 const b=new T.Box3().setFromObject(object),s=b.getSize(new T.Vector3());
 return {length:s.x,width:s.z,height:s.y};
}

function start(){
 const $=id=>document.getElementById(id);
 const canvas=$('view'),renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});renderer.setClearColor(0x000000,0);
 renderer.setPixelRatio(Math.min(devicePixelRatio,2));
 renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,400);
 scene.add(new T.HemisphereLight('#dfe9f3','#3a3226',1.6));
 const sun=new T.DirectionalLight('#fff4e2',2.6);sun.position.set(8,14,6);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
 Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:40});scene.add(sun);
 const fill=new T.DirectionalLight('#9fc3ff',.8);fill.position.set(-7,5,-8);scene.add(fill);
 // 轉盤底座
 const disc=new T.Mesh(new T.CylinderGeometry(7.5,7.8,.18,96),new T.MeshStandardMaterial({color:'#2a3540',roughness:.85,metalness:.1}));
 disc.position.y=-.09;disc.receiveShadow=true;scene.add(disc);
 const ring=new T.Mesh(new T.TorusGeometry(7.55,.05,8,128),new T.MeshBasicMaterial({color:'#dca16d'}));ring.rotation.x=Math.PI/2;ring.position.y=.005;scene.add(ring);
 const turntable=new T.Group();scene.add(turntable);

 const controls=new OrbitControls(camera,canvas);
 controls.enableDamping=true;controls.dampingFactor=.08;controls.maxPolarAngle=Math.PI*.49;controls.minDistance=3;controls.maxDistance=60;

 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),cache=new Map();
 let current=null,beacons=[],spinning=true,flashing=false,token=0,frame={dist:14,y:1.6};

 const list=$('vList');
 for(const v of VEHICLES){const b=document.createElement('button');b.className='vcard';b.dataset.key=v.key;b.innerHTML=`<b>${v.name}</b><span>${v.desc}</span>`;b.onclick=()=>show(v.key);list.append(b);}

 function load(v){
  if(!cache.has(v.key))cache.set(v.key,new Promise((ok,fail)=>loader.load(new URL(v.file,import.meta.url).href,g=>{if(v.key==='survey')applyChrome(g.scene);ok(g.scene);},e=>{if(e.total&&token===v.token)progress(e.loaded/e.total);},fail)).catch(e=>{cache.delete(v.key);throw e;}));
  return cache.get(v.key);
 }
 // 載入進度條：下載量推進到 95%，模型解析完再跑到 100% 才顯示車輛；沒有進度事件（快取、無檔案大小）時緩慢前進不停住。
 const bar={target:0,shown:0,done:null,last:performance.now()};
 function progress(p){bar.target=Math.max(bar.target,Math.min(95,p*95));}
 function startBar(name){bar.target=0;bar.shown=0;bar.done=null;$('vLoadText').textContent=`載入${name}模型`;$('vLoad').hidden=false;drawBar();}
 function finishBar(){return new Promise(r=>{bar.target=100;bar.done=r;});}
 function drawBar(){const v=Math.min(100,Math.floor(bar.shown));$('vLoadFill').style.width=bar.shown+'%';$('vLoadTruck').style.setProperty('--p',bar.shown/100);$('vLoadPct').textContent=v+'%';$('vLoadBar').setAttribute('aria-valuenow',v);}
 setInterval(()=>{const now=performance.now(),dt=Math.min(.5,(now-bar.last)/1000);bar.last=now;if($('vLoad').hidden)return;
  const creep=bar.done?0:Math.max(0,(90-bar.shown)*.04)*dt,t=Math.max(bar.target,bar.shown+creep);
  if(t>bar.shown)bar.shown=Math.min(t,bar.shown+Math.max((t-bar.shown)*Math.min(1,dt*6),bar.done?120*dt:0));drawBar();
  if(bar.done&&bar.shown>=100){const r=bar.done;bar.done=null;setTimeout(r,250);}},40);
 function resetView(){const d=frame.dist*Math.max(1,(1.35/camera.aspect)**.85); // 直式手機畫面拉遠，整台車入鏡
  camera.position.set(d*.72,frame.y+d*.28,d*.72);controls.target.set(0,frame.y,0);controls.update();}

 async function show(key){
  const v=VEHICLES.find(x=>x.key===key)??VEHICLES[0],my=++token;v.token=my;
  for(const b of list.children)b.setAttribute('aria-current',b.dataset.key===v.key);list.querySelector('[aria-current="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  $('vName').textContent=v.name;$('vDesc').textContent=v.desc;$('vSize').textContent='';
  history.replaceState(null,'','#'+v.key);
  startBar(v.name);
  let source;try{source=await load(v);}catch(e){if(my===token){$('vLoadText').textContent='模型載入失敗，請重新整理再試';}console.warn(e);return;}
  if(my!==token)return;
  await finishBar();if(my!==token)return;
  $('vLoad').hidden=true;
  if(current)turntable.remove(current);
  const visual=source.clone(true),holder=new T.Group();
  visual.rotation.y=-Math.PI/2;holder.add(visual);holder.updateMatrixWorld(true);
  const box=new T.Box3().setFromObject(holder),c=box.getCenter(new T.Vector3()),size=box.getSize(new T.Vector3());
  visual.position.set(-c.x,-box.min.y,-c.z);
  beacons=[];
  visual.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;o.receiveShadow=true;
   const ms=Array.isArray(o.material)?o.material:[o.material];
   const byMesh=BEACON_MESH.test(o.name||'');
   o.material=ms.map(m=>{if(!m||!(byMesh||BEACON.test(m.name||'')))return m;const k=m.clone();if(byMesh)k.color?.set('#bf1016');k.userData.base={e:k.emissive?.clone(),i:k.emissiveIntensity??1};beacons.push(k);return k;});
   if(o.material.length===1)o.material=o.material[0];});
  current=holder;turntable.add(holder);turntable.rotation.y=0;
  // 車長沿 Z（車頭轉到 -Z 後）；以最長邊決定取景距離。
  const L=Math.max(size.x,size.z),H=size.y;
  frame={dist:Math.max(10,L*1.3+H*1.1),y:Math.min(H*.42,2.2)};
  disc.scale.setScalar(Math.max(.65,L/12));ring.scale.setScalar(disc.scale.x);
  resetView();
  $('vSize').textContent=`約 長 ${size.z.toFixed(1)} m × 寬 ${size.x.toFixed(1)} m × 高 ${size.y.toFixed(1)} m`;
  applyBeacons(0);
  // 預先載入下一台，切換更快
  const next=VEHICLES[(VEHICLES.indexOf(v)+1)%VEHICLES.length];setTimeout(()=>load(next).catch(()=>{}),800);
 }
 function applyBeacons(t){for(const m of beacons){const on=flashing&&Math.sin(t*12+(m.id%3))>0;if(m.emissive){if(flashing){m.emissive.set(on?'#ff2010':'#200000');m.emissiveIntensity=on?4:.3;}else{m.emissive.copy(m.userData.base.e);m.emissiveIntensity=m.userData.base.i;}}}}

 $('spin').onclick=()=>{spinning=!spinning;$('spin').setAttribute('aria-pressed',spinning);$('spin').textContent=spinning?'⏸ 暫停旋轉':'▶ 繼續旋轉';};
 $('beacon').onclick=()=>{flashing=!flashing;$('beacon').setAttribute('aria-pressed',flashing);applyBeacons(clock.elapsedTime);};
 $('reset').onclick=()=>{turntable.rotation.y=0;resetView();};

 function resize(){const r=canvas.parentElement.getBoundingClientRect();renderer.setSize(r.width,r.height,false);camera.aspect=r.width/Math.max(1,r.height);camera.updateProjectionMatrix();}
 new ResizeObserver(resize).observe(canvas.parentElement);resize();
 const clock={elapsedTime:0,last:performance.now()};
 renderer.setAnimationLoop(()=>{const now=performance.now(),dt=Math.min((now-clock.last)/1000,.1);clock.last=now;clock.elapsedTime+=dt;
  if(spinning)turntable.rotation.y+=dt*(Math.PI*2/24); // 24 秒轉一圈
  if(flashing)applyBeacons(clock.elapsedTime);
  controls.update();renderer.render(scene,camera);});
 window.__vehicles={scene,camera,renderer,show,get current(){return current;},get beacons(){return beacons;}};
 show(location.hash.slice(1));
}

if(typeof document!=='undefined'&&document.getElementById('view'))start();

import * as T from 'three';
// 車輛鍍鉻反射（2026-12-27）：場景沒有環境貼圖，全金屬材質沒有東西可反射，會畫成黑色。
// 以小張程式產生的天空／地平線／地面漸層當反射來源，只掛在指定的銀色金屬材質上，不設 scene.environment，不影響其他車輛與建物。
const SILVER=new Set(['Chrome','Satin silver','Wheel alloy','Brake disc']);
// 仰角（-1 正下方 … 1 正上方）→ 顏色；地平線的深色帶讓鍍鉻有明暗對比，不會一片灰白。
const STOPS=[[-1,[70,72,74]],[-.25,[98,99,100]],[-.04,[58,62,66]],[.03,[92,98,104]],[.1,[226,232,236]],[.45,[202,216,230]],[1,[150,178,208]]];
let shared=null;
export function reflectionMap(){
 if(shared)return shared;
 // three.js 轉反射用的立方體邊長＝寬度 ÷ 4，須至少 16 像素；圖太小會整片變黑且不報錯。
 const w=256,h=128,data=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++){const e=Math.sin(((y+.5)/h-.5)*Math.PI),i=Math.max(1,STOPS.findIndex(s=>s[0]>=e)),[a,p]=STOPS[i-1],[b,q]=STOPS[i],t=(e-a)/(b-a);
  for(let x=0;x<w;x++){const o=(y*w+x)*4;for(let k=0;k<3;k++)data[o+k]=Math.round(p[k]+(q[k]-p[k])*t);data[o+3]=255;}}
 shared=new T.DataTexture(data,w,h);shared.name='車輛鍍鉻反射';shared.mapping=T.EquirectangularReflectionMapping;shared.colorSpace=T.SRGBColorSpace;
 shared.minFilter=shared.magFilter=T.LinearFilter;shared.needsUpdate=true;
 return shared;
}
// 回傳 {materials,setNight(k)}；k：0 白天、1 夜間（與街景 TIME_PRESETS 的 lights 相同），夜間調暗避免鍍鉻自己發亮。
export function applyChrome(object,night=0){
 const materials=new Set();
 object.traverse(o=>{if(!o.isMesh)return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m&&SILVER.has(m.name))materials.add(m);});
 const setNight=k=>{for(const m of materials)m.envMapIntensity=1-.85*k;};
 for(const m of materials){m.envMap=reflectionMap();m.needsUpdate=true;}
 setNight(night);
 return {materials,setNight};
}

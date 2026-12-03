// 玻璃類材質降成本（2026-12-03 效能修正）。
// 1. transmission>0（車窗、燈罩等 KHR_materials_transmission）會讓 three.js 每幀
//    另外把整個不透明場景再畫一次到透射貼圖；改為一般半透明，外觀接近、成本歸零。
// 2. 半透明＋雙面材質預設每個物件拆成背面、正面兩次繪製，且每次都重做程式判斷；
//    設 forceSinglePass 改為一次繪製。
// 每個材質只處理一次；可重複呼叫以涵蓋稍後才載入的模型。
const handled=new WeakSet();

export function tameMaterial(m){
 if(!m||handled.has(m))return false;
 handled.add(m);
 let changed=false;
 if(m.transmission>0){
  // 透射玻璃原本透出後方的暗色車內／背景；改為深色半透明以接近原外觀。
  m.color?.multiplyScalar(.3);
  m.opacity=Math.min(m.opacity,.72);
  m.transmission=0;m.transparent=true;m.depthWrite=false;changed=true;
 }
 if(m.transparent&&m.side===2&&!m.forceSinglePass){m.forceSinglePass=true;changed=true;}
 if(changed)m.needsUpdate=true;
 return changed;
}

export function tameMaterials(root){
 let n=0;
 root.traverse(o=>{
  const m=o.material;if(!m)return;
  if(Array.isArray(m)){for(const x of m)if(tameMaterial(x))n++;}
  else if(tameMaterial(m))n++;
 });
 return n;
}

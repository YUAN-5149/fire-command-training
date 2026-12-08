// 首頁右側指揮面板分兩類：「訓練情境」（教官設定情境）與「受測操作」（受測者下達指令）。
// 現場態勢標題列的兩個按鈕各自展開下拉選單；點選項目後，右側面板只顯示該項內容。
// 面板頂端另有同一份選單（下拉選擇），捲動到下方時也能切換。原有各控制項的功能與 id 不變，只是搬進各自的分頁。
export function createCommandMenu({aside,anchor,groups,initial}){
 const panes=new Map();
 const nav=document.createElement('div');nav.className='cmd-nav';
 const crumb=document.createElement('div');crumb.className='eyebrow';crumb.id='cmdCrumb';
 const select=document.createElement('select');select.id='cmdPane';select.setAttribute('aria-label','切換右側面板內容');
 nav.append(crumb,select);aside.prepend(nav);
 for(const g of groups){
  const og=document.createElement('optgroup');og.label=g.label;select.append(og);
  for(const it of g.items){
   const pane=document.createElement('div');pane.className='cmd-pane';pane.dataset.pane=it.key;pane.hidden=true;
   pane.append(...it.nodes.filter(Boolean));aside.append(pane);panes.set(it.key,{pane,group:g,item:it});
   const o=document.createElement('option');o.value=it.key;o.textContent=it.label;og.append(o);
  }
 }
 const bar=document.createElement('div');bar.className='cmd-menus';
 const menus=groups.map(g=>{
  const wrap=document.createElement('div');wrap.className='cmd-menu';
  const btn=document.createElement('button');btn.type='button';btn.className='cmd-toggle';btn.dataset.group=g.key;
  btn.setAttribute('aria-haspopup','menu');btn.setAttribute('aria-expanded','false');btn.textContent=g.label+' ▾';
  const list=document.createElement('div');list.className='cmd-list';list.setAttribute('role','menu');list.hidden=true;
  for(const it of g.items){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');b.dataset.pane=it.key;b.textContent=it.label;
   b.onclick=e=>{e.stopPropagation();close();show(it.key,{reveal:true});};list.append(b);}
  btn.onclick=e=>{e.stopPropagation();const opening=list.hidden;close();list.hidden=!opening;btn.setAttribute('aria-expanded',String(opening));if(opening)list.querySelector('button')?.focus();};
  wrap.append(btn,list);bar.append(wrap);return {g,btn,list};
 });
 anchor.replaceWith(bar);
 function close(){for(const m of menus){m.list.hidden=true;m.btn.setAttribute('aria-expanded','false');}}
 let current=null;
 function show(key,{reveal=false}={}){
  const entry=panes.get(key);if(!entry)return;current=key;
  for(const [k,p] of panes)p.pane.hidden=k!==key;
  select.value=key;crumb.textContent=entry.group.label+' › '+entry.item.label;
  for(const m of menus){m.btn.classList.toggle('active',m.g===entry.group);
   m.list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-current',String(b.dataset.pane===key)));}
  aside.scrollTop=0;
  // 窄螢幕時右側面板排在 3D 畫面下方：從標題選單點選後捲到面板，讓下令者直接看到內容。
  if(reveal){const r=aside.getBoundingClientRect();if(r.top>innerHeight*.6||r.bottom<0)aside.scrollIntoView({behavior:'smooth',block:'start'});}
  entry.item.onShow?.();
 }
 select.onchange=()=>show(select.value);
 document.addEventListener('click',e=>{if(!bar.contains(e.target))close();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menus.some(m=>!m.list.hidden)){const open=menus.find(m=>!m.list.hidden);close();open.btn.focus();}});
 show(initial??groups[0].items[0].key);
 return {show,close,get current(){return current},panes,bar};
}

// 依原面板順序把子元素分配到各分頁（分隔線改由分頁切換取代，直接移除）。
// markers：每個元素先比對，命中就切換到該分頁；之後未命中的元素沿用目前分頁。
export function bucketChildren(children,markers,fallback){
 const out={};let bucket=fallback;
 for(const el of children){
  if(el.classList?.contains('divider')){el.remove?.();continue;}
  for(const [key,test] of markers)if(test(el)){bucket=key;break;}
  (out[bucket]??=[]).push(el);
 }
 return out;
}

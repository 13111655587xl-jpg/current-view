'use strict';
(()=>{
 const $=q=>document.querySelector(q), form=$('form'), code=$('#code'), msg=$('#msg'), enter=$('#open');
 const utf=new TextEncoder(), decode=b=>new TextDecoder().decode(b);
 const endpoint=new URL('./',location.href);
 const types={webp:'image/webp',jpg:'image/jpeg',svg:'image/svg+xml',mp4:'video/mp4'};
 const asURL=(body,type)=>URL.createObjectURL(new Blob([body],{type}));
 const unpack=b=>JSON.parse(decode(fflate.gunzipSync(new Uint8Array(b))));
 const fetchData=async name=>{
  const res=await fetch(new URL(name,endpoint),{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'});
  if(!res.ok)throw Error('offline');
  return new Uint8Array(await res.arrayBuffer());
 };
 const decrypt=(key,id,bin)=>crypto.subtle.decrypt({name:'AES-GCM',iv:bin.subarray(0,12),additionalData:utf.encode(id)},key,bin.subarray(12));
 $('#toggle').onclick=()=>{
  const show=code.type==='password';
  code.type=show?'text':'password';
  $('#toggle').textContent=show?'隐藏':'显示';
 };
 form.onsubmit=async event=>{
  event.preventDefault();
  if(enter.disabled)return;
  msg.textContent='';
  if(window.top!==window.self || !window.crypto?.subtle || !window.fflate){
   msg.textContent='请复制完整链接，在新版 Safari、Chrome 或 Edge 中打开。';return;
  }
  enter.disabled=true;enter.firstChild.textContent='验证中…';
  try{
   const bytes=await fetchData('open.bin');
   const raw=await crypto.subtle.importKey('raw',utf.encode(code.value.toUpperCase().replace(/[\s-]/g,'')),'PBKDF2',false,['deriveKey']);
   const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes.subarray(0,16),iterations:600000,hash:'SHA-256'},raw,{name:'AES-GCM',length:256},false,['decrypt']);
   const book=unpack(await decrypt(key,'open',bytes.subarray(16)));
   code.value='';form.reset();
   $('#gate').hidden=true;
   show(key,book);
  }catch(e){
   msg.textContent=e.name==='OperationError'?'口令不正确，请核对后重试。':'加载失败，请检查网络后重试。';
   code.focus();code.select();
  }finally{enter.disabled=false;enter.firstChild.textContent='进入预览'}
 };
 function show(key,book){
  const bar=document.createElement('nav');
  bar.className='bar';bar.hidden=true;
  bar.innerHTML='<a class="preview-back" href="page.html" target="view">‹ 返回目录</a><span></span>';
  const frame=document.createElement('iframe');frame.name='view';
  bar.firstChild.onclick=e=>{e.preventDefault();frame.src='page.html'};
  document.body.appendChild(bar);
  frame.title='演示内容';frame.allow='fullscreen; autoplay';
  const cached=new Map();
  const load=async id=>decrypt(key,id,await fetchData('data/'+id+'.bin'));
  const media=id=>{
   if(!Object.hasOwn(book.assets,id))return Promise.reject(Error('unknown'));
   if(!cached.has(id))cached.set(id,load(id).then(b=>asURL(b,types[book.assets[id]])).catch(e=>{cached.delete(id);throw e}));
   return cached.get(id);
  };
  let style;
  const shared=()=>style || (style=load(book.css).then(b=>asURL(fflate.gunzipSync(new Uint8Array(b)),'text/css')).catch(e=>{style=null;throw e}));
  const decorate=(doc,n)=>{
   const win=doc.defaultView;
   const fill=async el=>{
    try{
     const url=await media(el.dataset.pic);
     if(el.isConnected) el.src=url;
    }catch{
     if(el.isConnected && !el.dataset.retried){
      el.dataset.retried='1';win.setTimeout(()=>fill(el),1200);
     }
    }
   };
   const watch=new win.IntersectionObserver(entries=>entries.forEach(e=>{
    if(e.isIntersecting){watch.unobserve(e.target);fill(e.target)}
   }),{rootMargin:'520px'});
   doc.querySelectorAll('img[data-pic]').forEach(img=>{
    if(img.loading==='lazy'&&!img.matches('.visual')) watch.observe(img); else fill(img);
   });
   const refs=doc.querySelector('.iq-refs');
   if(refs)new win.MutationObserver(()=>refs.querySelectorAll('img[data-pic]:not([src])').forEach(fill)).observe(refs,{childList:true,subtree:true});
   doc.querySelectorAll('a[href^="page.html"][target="_blank"]').forEach(x=>x.removeAttribute('target'));
   const print=doc.querySelector('#print');
   if(print){
    const original=print.onclick;
    print.onclick=async e=>{
     await Promise.all([...doc.querySelectorAll('#gallery article:not([hidden]) img[data-pic]')].map(fill));
     return original?.call(print,e);
    };
   }
   const video=doc.querySelector('video[data-movie]');
   if(video){
    let request=0;
    const prepare=async(id,play,poster)=>{
     const current=++request;
     video.dataset.movie=id;
     if(poster)video.poster=poster;
     try{
      const url=await media(id);
      if(current!==request||!video.isConnected)return;
      if(video.src!==url)video.src=url;
      if(play && !video.closest('dialog:not([open])')) await video.play().catch(()=>{});
     }catch{video.insertAdjacentHTML('beforebegin','<p>视频加载失败，请重新打开此页。</p>')}
    };
    media(video.dataset.cover).then(p=>{if(!video.poster)video.poster=p}).catch(()=>{});
    const dialog=video.closest('dialog');
    if(dialog){
     doc.querySelectorAll('[data-open="movie"]').forEach(b=>b.addEventListener('click',()=>prepare(video.dataset.movie,true)));
     dialog.addEventListener('close',()=>{request++});
    }else{
     prepare(video.dataset.movie,false);
    }
    doc.querySelectorAll('a[data-clip]').forEach(a=>a.onclick=e=>{
     e.preventDefault();
     doc.querySelectorAll('a[data-clip]').forEach(x=>x.removeAttribute('aria-current'));
     a.setAttribute('aria-current','true');video.pause();video.setAttribute('aria-label',a.textContent.trim());
     prepare(a.dataset.clip,true,a.querySelector('img')?.src);
    });
   }
   // Outgoing contact links are kept visible for the presentation but cannot place calls or send messages.
   const stop=e=>{
    const a=e.target.closest?.('a[href]');
    if(!a || !/^(https?:|mailto:|tel:)/i.test(a.getAttribute('href')))return;
    if(a.href.startsWith(new URL('page.html',endpoint).href))return;
    e.preventDefault();e.stopImmediatePropagation();
    const tip=doc.createElement('div');
    tip.style.cssText='position:fixed;left:50%;transform:translateX(-50%);top:20px;padding:14px 18px;background:#102f34;color:white;z-index:2147483647;border-radius:12px;font:14px system-ui;white-space:nowrap';
    tip.textContent=doc.documentElement.lang.startsWith('zh')?'演示模式，外部联系已关闭':'Preview only · External links disabled';
    (doc.querySelector('dialog[open]')||doc.body).append(tip);win.setTimeout(()=>tip.remove(),2200);
   };
   doc.addEventListener('click',stop,true);doc.addEventListener('auxclick',stop,true);
   if(win.location.hash&&!n.crm){
    const anchor=doc.getElementById(win.location.hash.slice(1));
    if(anchor)win.requestAnimationFrame(()=>anchor.scrollIntoView({block:'start'}));
   }
  };
  window.previewPage=async(win,id)=>{
   if(win!==frame.contentWindow || win.location.origin!==location.origin || win.location.pathname!==new URL('page.html',endpoint).pathname || !Object.hasOwn(book.pages,id))throw Error('Unavailable');
   const old=win.document;
   const [p,css]=await Promise.all([load(book.pages[id]).then(unpack),['0','5'].includes(id)?null:shared()]);
   if(old!==win.document)return;
   bar.hidden=id==='0';
   const cn=p.crm||p.html.includes('lang="zh-Hans"');
   bar.firstChild.textContent=cn?'‹ 返回目录':'‹ Menu';
   bar.lastChild.textContent=p.crm?'演示数据 · 请勿输入真实信息':cn?'演示模式 · 询盘不会发送':'Preview only · No submissions';
   const html=p.html.replace('<!--css-->',()=>css?'<link rel="stylesheet" href="'+css+'">':'')
    .replace('<!--code-->',()=>p.script?'<script '+(p.crm?'type="module" ':'')+'src="'+asURL(p.script,'text/javascript')+'"></script>':'');
   return {html,activate:doc=>decorate(doc,p)};
  };
  const v=new URLSearchParams(location.search).get('v');
  frame.src='page.html'+(/^[1-5]$/.test(v||'')?'?v='+v:'');
  document.body.appendChild(frame);
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 }
})();

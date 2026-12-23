(async()=>{
  if(parent===window||!parent.previewPage) return location.replace('./');
  const params=new URLSearchParams(location.search);
  try{
    const page=await parent.previewPage(window,params.get("v")||"0");
    if(!page) return;
    document.open();
    document.write(page.html);
    document.close();
    page.activate(document);
  }catch(e){
    if(document.getElementById('loading'))document.getElementById('loading').innerHTML='加载未完成，<a href="">点此重试</a> · <a href="page.html">返回目录</a>';
    console.error('Preview unavailable',e.name);
  }
})();

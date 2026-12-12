(function(root){
  'use strict';
  const doc=root.document;
  const storageKey='mare-pvp-results-viewed-v1',limit=64;
  const titles={win:'VITÓRIA',loss:'DERROTA',draw:'EMPATE'};
  let current=null,seen=[];
  const images=new Map();
  try{
    const value=JSON.parse(root.sessionStorage?.getItem(storageKey)||'[]');
    if(Array.isArray(value))seen=value.filter(key=>typeof key==='string'&&key.length<=256).slice(-limit);
  }catch{}
  let assetBase='assets/ui/pvp-results/',version='',loadBudget=4500;
  try{
    if(doc?.currentScript?.src){
      const script=new URL(doc.currentScript.src,doc.baseURI);
      assetBase=new URL('assets/ui/pvp-results/',script).href;
      version=script.search;
    }
    const publishedBase=doc?.documentElement?.getAttribute('data-pvp-result-assets');
    if(publishedBase){assetBase=new URL(publishedBase,doc.baseURI).href;loadBudget=15000;}
  }catch{}
  function remember(key){
    seen=[...seen.filter(value=>value!==key),key].slice(-limit);
    try{root.sessionStorage?.setItem(storageKey,JSON.stringify(seen));}catch{}
  }
  function dismiss(options={}){
    if(!current||(options.host&&options.host!==current.host))return false;
    const state=current;current=null;
    for(const timer of state.timers)root.clearTimeout(timer);
    state.timers.clear();
    for(const url of state.urls)root.URL.revokeObjectURL(url);
    if(state.dialog.open)state.dialog.close();
    state.dialog.remove();
    const focus=state.focus;
    if(focus?.isConnected&&!focus.closest('[hidden]'))focus.focus({preventScroll:true});
    return true;
  }
  function show(options={}){
    const {key,outcome,mode,detail,host,replay=false}=options;
    if(!doc?.body||typeof key!=='string'||!key||key.length>256||!Object.hasOwn(titles,outcome))return false;
    if(!replay&&seen.includes(key))return false;
    dismiss();
    const dialog=doc.createElement('dialog');
    dialog.className='pvp-result';dialog.dataset.pvpResult='';dialog.dataset.outcome=outcome;dialog.dataset.art='fallback';
    dialog.setAttribute('aria-labelledby','pvpResultTitle');dialog.setAttribute('aria-describedby','pvpResultDetail');
    const content=doc.createElement('div');content.className='pvp-result-content';
    const label=doc.createElement('p');label.className='pvp-result-mode';label.textContent=String(mode||'Combate PvP');
    const heading=doc.createElement('h2');heading.id='pvpResultTitle';heading.textContent=titles[outcome];
    const frame=doc.createElement('div');frame.className='pvp-result-frame';frame.append(heading);
    const description=doc.createElement('p');description.id='pvpResultDetail';description.className='pvp-result-detail';description.textContent=String(detail||'Combate encerrado');
    const button=doc.createElement('button');button.type='button';button.className='pvp-result-continue';button.textContent='Continuar';
    content.append(label,frame,description,button);dialog.append(content);
    const state={dialog,host,focus:doc.activeElement,timers:new Set(),urls:[]};current=state;
    function after(ms,fn){
      const timer=root.setTimeout(()=>{state.timers.delete(timer);if(current===state)fn();},ms);
      state.timers.add(timer);return timer;
    }
    function finish(){if(current===state)dismiss();}
    button.addEventListener('click',finish);
    dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});
    dialog.addEventListener('close',finish);
    // Keep pointer and wheel input inside the result, including the game's
    // listeners that may still exist behind a native modal dialog.
    for(const type of ['pointerdown','pointerup','click','wheel'])dialog.addEventListener(type,event=>event.stopPropagation());
    root.dispatchEvent(new root.Event('blur'));
    doc.body.append(dialog);
    try{dialog.showModal();}catch{dismiss();return false;}
    remember(key);button.focus({preventScroll:true});
    let settled=false;
    function settledArt(loaded){
      if(current!==state||settled)return;
      settled=true;dialog.dataset.art=loaded?'ready':'fallback';
      for(const timer of state.timers)root.clearTimeout(timer);
      state.timers.clear();after(3400,finish);
    }
    if(outcome==='draw')settledArt(false);
    else{
      const image=doc.createElement('img');image.className='pvp-result-art';image.alt='';image.setAttribute('aria-hidden','true');
      image.width=960;image.height=420;image.draggable=false;
      image.addEventListener('load',()=>settledArt(true),{once:true});
      image.addEventListener('error',()=>settledArt(false),{once:true});
      const reduced=!!root.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      frame.append(image);
      const source=assetBase+(outcome==='win'?'victory':'defeat')+(reduced?'.webp':'.gif')+version;
      if(!reduced&&root.fetch&&root.URL?.createObjectURL){
        // A new decoder starts a one-shot GIF at frame zero. Keep only the two
        // downloaded GIF blobs; each presentation releases its own object URL.
        if(!images.has(source))images.set(source,root.fetch(source,{cache:'force-cache'}).then(response=>{
          if(!response.ok)throw Error('Result image unavailable');return response.blob();
        }).catch(error=>{images.delete(source);throw error;}));
        images.get(source).then(blob=>{
          if(current!==state)return;
          const url=root.URL.createObjectURL(blob);state.urls.push(url);image.src=url;
        }).catch(()=>{if(current===state)image.src=source;});
      }else image.src=source;
      // Cold external art gets a bounded download window. Continue/Escape stay
      // available throughout; playback time starts only after the image loads.
      after(loadBudget,()=>settledArt(false));
      if(image.complete&&image.naturalWidth)settledArt(true);
    }
    return true;
  }
  const API={show,dismiss,isOpen:()=>!!current?.dialog.open};
  root.MarePvpResult=API;
  if(typeof module==='object'&&module.exports)module.exports=API;
  if(!doc)return;
  // Installed before the activity UIs. A result's keyboard events cannot reach
  // the underlying combat controls or a second modal's focus trap.
  root.addEventListener('keydown',event=>{
    if(!current)return;
    event.stopImmediatePropagation();
    if(event.ctrlKey||event.metaKey||event.altKey||['F5','F12'].includes(event.key))return;
    if(event.key==='Escape'){event.preventDefault();dismiss();}
    else if(!current.dialog.contains(event.target)){event.preventDefault();current.dialog.querySelector('button').focus();}
  },true);
  for(const type of ['pointerdown','pointerup','click','wheel','touchstart','touchend'])root.addEventListener(type,event=>{
    if(!current)return;
    event.stopImmediatePropagation();
    if(type==='click'&&event.target.closest?.('.pvp-result-continue')&&current.dialog.contains(event.target))dismiss();
  },{capture:true});
  root.addEventListener('pagehide',()=>dismiss());
})(typeof window==='object'?window:globalThis);

(function(root,factory){
  const api=factory(root);
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.MareKingdomWarVoyages=api;
})(globalThis,function(root){
  'use strict';
  // Ports sit just below the illustrated coast. The two sea lanes avoid the
  // islands themselves; this module only displays journeys issued by the server.
  const docks={port:[50,96],dawn:[15,28],shells:[49,28],orange:[84,28],
    syrup:[15,57],loguetown:[50,57],'rare-animals':[84,57],
    conomi:[15,89],kumate:[49,89],sixis:[84,89]};
  const kinds={occupy:'Ocupando',attack:'Atacando',garrison:'Reforçando',return:'Voltando'};
  const names={port:'Porto',dawn:'Ilha Dawn',shells:'Cidade das Conchas',orange:'Orange Town',
    syrup:'Vila Syrup',loguetown:'Loguetown','rare-animals':'Ilha dos Animais Raros',
    conomi:'Arlong Park',kumate:'Ilha Kumate',sixis:'Ilha Sixis'};
  function outbound(id){
    const dock=docks[id],lane=dock[0]<34?32:67,sea=dock[1]+3;
    return [docks.port,[lane,96],[lane,sea],[dock[0],sea],dock];
  }
  function route(from,to){
    if(from==='port')return outbound(to);
    if(to==='port')return outbound(from).reverse();
    return [...outbound(from).reverse(),...outbound(to).slice(1)];
  }
  function position(points,progress){
    const lengths=points.slice(1).map((point,i)=>Math.hypot(point[0]-points[i][0],(point[1]-points[i][1])*2/3));
    let distance=lengths.reduce((sum,n)=>sum+n,0)*progress;
    for(let i=0;i<lengths.length;i++){
      if(distance<=lengths[i]||i===lengths.length-1){
        const a=points[i],b=points[i+1],p=lengths[i]?Math.min(1,distance/lengths[i]):1;
        return {x:a[0]+(b[0]-a[0])*p,y:a[1]+(b[1]-a[1])*p,facing:Math.sign(b[0]-a[0]||b[1]-a[1])||1};
      }
      distance-=lengths[i];
    }
  }
  function fleet(data){
    const crews=new Map((data?.crews??[]).map(c=>[c.id,c])),groups=new Map(),seen=new Set();
    const records=(data?.voyages??[]).filter(p=>{
      const j=p?.journey;
      if(!p?.id||seen.has(p.id)||!j||!Object.hasOwn(docks,j.from)||!Object.hasOwn(docks,j.to)||j.from===j.to||
        !Object.hasOwn(kinds,j.kind)||!Number.isFinite(j.startedAt)||!Number.isFinite(j.arrivesAt)||j.arrivesAt<=j.startedAt)return false;
      seen.add(p.id);return true;
    }).sort((a,b)=>String(a.id).localeCompare(String(b.id)));
    for(const p of records){
      const j=p.journey,key=[j.from,j.to,j.startedAt,j.arrivesAt].join(':');
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(p.id);
    }
    return records.map(p=>{
      const j=p.journey,group=groups.get([j.from,j.to,j.startedAt,j.arrivesAt].join(':'));
      const i=group.indexOf(p.id),columns=Math.min(3,group.length),rows=Math.ceil(group.length/columns);
      return {id:p.id,name:String(p.name||'Navegante'),faction:crews.get(p.crew)?.faction??'',journey:j,
        key:[p.id,j.from,j.to,j.kind,j.startedAt,j.arrivesAt].join(':'),points:route(j.from,j.to),index:i,count:group.length,
        offset:{x:(i%columns-(columns-1)/2)*92,y:(Math.floor(i/columns)-(rows-1)/2)*40}};
    });
  }
  function placement(p,point,width,height){
    if(!(width>0&&height>0))return {};
    const labelWidth=width<480?68:84,step=labelWidth+8;
    const columns=Math.min(3,p.count,Math.max(1,Math.floor((width-4)/step))),rows=Math.ceil(p.count/columns);
    const halfWidth=((columns-1)*step+labelWidth)/2+2,halfHeight=((rows-1)*40+36)/2+2;
    const x=Math.max(halfWidth,Math.min(width-halfWidth,point.x*width/100));
    const y=Math.max(halfHeight,Math.min(height-halfHeight,point.y*height/100));
    return {labelWidth,screenX:x+(p.index%columns-(columns-1)/2)*step,screenY:y+(Math.floor(p.index/columns)-(rows-1)/2)*40};
  }
  function sampleFleet(records,now,options={}){
    if(!Number.isFinite(now))return [];
    return records.filter(({journey:j})=>now>=j.startedAt&&now<j.arrivesAt).map(p=>{
      const j=p.journey,progress=(now-j.startedAt)/(j.arrivesAt-j.startedAt);
      const point=position(p.points,options.reducedMotion?1:progress);
      return {id:p.id,key:p.key,name:p.name,faction:p.faction,kind:j.kind,from:j.from,to:j.to,
        progress,remaining:Math.ceil((j.arrivesAt-now)/1000),offset:p.offset,
        ...point,...placement(p,point,options.width,options.height)};
    });
  }
  function sample(data,now,options){return sampleFleet(fleet(data),now,options);}
  function create({host,now,reducedMotion}={}){
    if(!host||typeof now!=='function')return null;
    const doc=host.ownerDocument,win=doc.defaultView??root;
    const layer=doc.createElement('div');layer.className='war-voyages';
    const port=doc.createElement('span');port.className='war-home-port';port.textContent='Porto';port.setAttribute('aria-hidden','true');layer.append(port);host.append(layer);
    const nodes=new Map();let records=[],paused=true,destroyed=false,raf=0,timer=0,edition=null,width=host.clientWidth,height=host.clientHeight;
    const reduced=()=>typeof reducedMotion==='boolean'?reducedMotion:!!reducedMotion?.matches;
    function stop(){if(raf)win.cancelAnimationFrame(raf);if(timer)win.clearTimeout(timer);raf=0;timer=0;}
    function paint(){
      raf=0;timer=0;
      if(paused||destroyed)return;
      const instant=now(),boats=sampleFleet(records,instant,{reducedMotion:reduced(),width,height}),keys=new Set(boats.map(p=>p.key));
      for(const [key,{node}]of nodes)if(!keys.has(key)){node.remove();nodes.delete(key);}
      for(const boat of boats){
        let entry=nodes.get(boat.key);
        if(!entry){
          const node=doc.createElement('span');node.className='war-voyage';node.dataset.warVoyage=boat.id;node.setAttribute('role','img');
          const name=doc.createElement('span');name.className='war-voyage-name';node.append(name);
          const hull=doc.createElement('span');hull.className='war-voyage-hull';hull.setAttribute('aria-hidden','true');node.append(hull);
          layer.append(node);entry={node,name};nodes.set(boat.key,entry);
        }
        const {node,name}=entry;
        if(node.dataset.kind!==boat.kind)node.dataset.kind=boat.kind;
        if(node.dataset.faction!==boat.faction)node.dataset.faction=boat.faction;
        if(node.dataset.reduced!==String(reduced()))node.dataset.reduced=String(reduced());
        if(name.textContent!==boat.name)name.textContent=boat.name;
        const caption=boat.name+' · '+kinds[boat.kind]+' · '+names[boat.to]+' · '+boat.remaining+'s';
        if(node.getAttribute('aria-label')!==caption){node.setAttribute('aria-label',caption);node.title=caption;}
        if(Number.isFinite(boat.screenX)){
          if(node.style.left)node.style.left='';if(node.style.top)node.style.top='';
          node.style.setProperty('--voyage-width',boat.labelWidth+'px');
          node.style.transform='translate3d('+boat.screenX+'px,'+boat.screenY+'px,0) translate(-50%,-50%)';
        }else{
          node.style.left=boat.x+'%';node.style.top=boat.y+'%';
          node.style.transform='translate('+boat.offset.x+'px,'+boat.offset.y+'px) translate(-50%,-50%)';
        }
        node.style.setProperty('--voyage-facing',String(boat.facing));
      }
      if(boats.length){
        if(reduced())timer=win.setTimeout(paint,250);
        else raf=win.requestAnimationFrame(paint);
      }else{
        const next=Math.min(...records.filter(p=>p.journey.startedAt>instant).map(p=>p.journey.startedAt));
        if(Number.isFinite(next))timer=win.setTimeout(paint,Math.min(1000,Math.max(1,next-instant)));
      }
    }
    function clear(){stop();records=[];for(const {node}of nodes.values())node.remove();nodes.clear();edition=null;}
    function update(data){
      const next=data?.times?.id??null;
      if(edition!==next)clear();
      edition=next;records=fleet(data);stop();paint();
    }
    function pause(){paused=true;stop();}
    function resume(){if(destroyed)return;width=host.clientWidth;height=host.clientHeight;paused=false;stop();paint();}
    const observer=win.ResizeObserver?new win.ResizeObserver(()=>{width=host.clientWidth;height=host.clientHeight;stop();paint();}):null;
    observer?.observe(host);
    function motionChanged(){stop();paint();}
    reducedMotion?.addEventListener?.('change',motionChanged);
    function destroy(){if(destroyed)return;pause();clear();destroyed=true;observer?.disconnect();reducedMotion?.removeEventListener?.('change',motionChanged);layer.remove();}
    return {update,pause,resume,clear,destroy};
  }
  return {sample,create};
});

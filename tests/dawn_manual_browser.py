"""Approved modular Dawn: real game, old saves, combat and scenery checks."""
import copy,json,os,time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=Path(os.environ.get('MARE_QA_DIR',str(ROOT/'docs/evidence-dawn-manual/after')));OUT.mkdir(parents=True,exist_ok=True)
KEY='mare-partida-save-v1';URL=os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/');errors=[]
def state(q):return q.evaluate('__mareDiagnostics()')
def saved(q,key=KEY):return json.loads(q.evaluate('(key)=>localStorage.getItem(key)',key))
def canvas_point(q,points):
 # Use the actual logical-to-CSS scale, including the fitted map zoom. Never
 # click a point intercepted by the HUD or assign a new player position.
 return q.evaluate('''points=>{const d=__mareDiagnostics(),r=document.querySelector('#worldCanvas').getBoundingClientRect();
  return points.map(p=>{const s=MareWorld.Camera.prototype.worldToScreen.call(d.camera,p.x,p.y);
   const x=r.left+s.x*r.width/d.camera.width,y=r.top+s.y*r.height/d.camera.height;
   return {x,y,world:p,hitId:document.elementFromPoint(x,y)?.id};}).find(p=>p.hitId==='worldCanvas')||null;
 }''',points)
def page(b,seed=None,size=(1366,768)):
 c=b.new_context(viewport={'width':size[0],'height':size[1]});c.route('**/__dev_version',lambda r:r.fulfill(body='stable'));c.route('**/api/akuma/catalog',lambda r:r.fulfill(status=404,body='{}'))
 c.add_init_script('Math.random=(()=>{let x=17391;return()=>{x=(Math.imul(1664525,x)+1013904223)>>>0;return x/4294967296}})()')
 if seed:c.add_init_script('if(!sessionStorage.seeded){localStorage.setItem('+json.dumps(KEY)+','+json.dumps(json.dumps(seed))+');sessionStorage.seeded="1"}')
 q=c.new_page()
 q.add_locator_handler(q.locator('[data-kaizoku-guide=skip]'),lambda button: button.click())
 q.on('pageerror',lambda e:errors.append(str(e)));q.clock.install(time=1792500000000);q.goto(URL);q.wait_for_function('typeof __mareDiagnostics==="function"');q.evaluate("Promise.all([MareEastBlueLiving.get('dawn').prepare(),MareEmberRenderer.boot])");assert q.evaluate("MareEastBlueLiving.get('dawn').state()==='ready' && MareMapExports.get('dawn').spriteMode==='modular'");return c,q
def ready_world(q):
 # The virtual combat clock does not wait for real image decoding. Wait for
 # the same loading gate that enables player input, without bypassing it.
 deadline=time.monotonic()+90
 while time.monotonic()<deadline:
  q.clock.run_for(100)
  if q.locator('#worldLoading').get_attribute('data-state')=='ready':return
  time.sleep(.1)
 raise AssertionError(q.locator('#worldLoading').inner_text())

def travel(q):
 q.locator('.location-heading').click();q.locator('[data-island=dawn]').click();q.locator('[data-travel-area=beach]').click();q.clock.run_for(100)
 if state(q)['autoPlay']:q.locator('#autoToggle').click()
 ready_world(q)
def route(q,id):
 if q.locator('#journeyToggle').get_attribute('aria-expanded')=='false':q.locator('#journeyToggle').click()
 q.locator('#huntRoute').click();q.locator('[data-hunt-sector='+id+']').click()
 for _ in range(200):
  q.clock.run_for(250)
  if not state(q)['path']:break
 d=state(q);p=q.evaluate("(id)=>MareMapExports.get('dawn').districts.find(p=>p.id===id)",id);assert d['walkable'] and not d['path'] and ((d['hero']['x']-p['x'])**2+(d['hero']['y']-p['y'])**2)**.5<3,(id,d['hero'])
with sync_playwright() as p:
 # Use the same software rasterizer for byte-exact scenery comparisons on all hosts.
 b=p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"),args=["--disable-accelerated-2d-canvas"]);c,q=page(b);q.locator('#characterName').fill('Nauta Dawn');q.locator('#nextToClass').click();q.locator('#nextToAppearance').click();q.locator('#createCharacter').click();q.locator('[data-confirm-accept]').click();q.clock.run_for(100);template=saved(q);c.close();high=copy.deepcopy(template);high['level']=10
 for size in [(1920,1080),(1366,768),(1280,720),(393,852),(412,915)]:
  c,q=page(b,high,size);travel(q);d=state(q);assert {key:d['map'][key] for key in ('id','width','height')}=={'id':'dawn','width':3072,'height':2304} and d['walkable'] and d['alive']>0;assert all(m['level']==5 and m['skin'] for m in d['mobs']);q.screenshot(path=str(OUT/f'chegada-{size[0]}.png'))
  if q.locator('#journeyToggle').get_attribute('aria-expanded')=='false':q.locator('#journeyToggle').click()
  q.locator('#huntRoute').click();assert q.locator('[data-hunt-sector]').count()==7;assert q.locator('#dialogBody').evaluate('e=>e.scrollWidth<=e.clientWidth+1');q.locator('#closePanel').click();q.locator('#returnLobby').click();before_reload=saved(q);q.reload();q.wait_for_function('typeof __mareDiagnostics==="function"');g=saved(q)
  # Dawn combat can wear equipped items. Reload must preserve that exact wear.
  assert g['equipment']==before_reload['equipment']
  expected_equipment=copy.deepcopy(high['equipment'])
  for slot,item in expected_equipment.items():
   if item and 'durability' in item:
    remaining=g['equipment'][slot]['durability']
    assert 0<=remaining<=item['durability']
    item['durability']=remaining
  assert g['equipment']==expected_equipment
  for key in ['name','classId','factionId','inventory','gold','materials','claimed']:assert g[key]==high[key],key
  assert g['area']=='beach' and g['level']==10;c.close();print('Modular Dawn arrival/route UI/old-save preservation',size,'passed',flush=True)
 c,q=page(b,high);travel(q);point=q.evaluate('MareWorld.maps.dawn.returnPoint');approach={'x':point['x'],'y':point['y']-96}
 click=canvas_point(q,[approach]);assert click,'The pier approach must be exposed on the canvas';q.mouse.click(click['x'],click['y'])
 for _ in range(200):
  q.clock.run_for(250)
  if not state(q)['path']:break
 d=state(q);assert d['walkable'] and not d['path'] and ((d['hero']['x']-approach['x'])**2+(d['hero']['y']-approach['y'])**2)**.5<3,('Return approach did not finish',d['hero'])
 click=canvas_point(q,[{'x':point['x']+dx,'y':point['y']+dy} for dx,dy in [(0,0),(24,0),(-24,0),(0,-24),(0,24),(24,-24),(-24,-24),(24,24),(-24,24)]])
 assert click,'The real return marker must be exposed after walking along the pier';q.mouse.click(click['x'],click['y'])
 for _ in range(40):
  q.clock.run_for(250)
  if state(q)['scene']=='lobby':break
 assert state(q)['scene']=='lobby','Quay return click failed';c.close()
 # The level-1 starter must provoke the 100-HP boss without a lethal first skill.
 ready=copy.deepcopy(template);ready['hunts']['areas']['beach']['kills']=12
 c,q=page(b,ready);q.locator('#devLauncher').click();q.locator('[data-dev-enter]').click();q.wait_for_url('**/?dev=1');q.wait_for_function('__mareDiagnostics().dev.active');q.locator('#devLauncher').click();q.locator('[data-dev-option=godMode]').check();q.locator('[data-dev-travel=beach]').click();q.evaluate("Promise.all([MareEastBlueLiving.get('dawn').prepare(),MareEmberRenderer.boot])")
 if state(q)['autoPlay']:q.locator('#autoToggle').click()
 ready_world(q);q.clock.run_for(100);q.screenshot(path=str(OUT/'chegada.png'))
 for id in ['cais','corsarios','estaleiro','mercado','ancoras','farol','caldeira']:route(q,id);q.screenshot(path=str(OUT/(id+'.png')))
 # Main's East Blue rebalance keeps Dawn's boss at the end of levels1-5.
 assert any(m['type']=='boss' and m['level']==5 for m in state(q)['mobs']);warned=False
 # Reaching the sector anchor does not guarantee line of sight to the random boss spawn.
 # Walk through the real UI to a reachable point beside it; never move/spawn the boss in code.
 approach=q.evaluate('''()=>{const d=__mareDiagnostics(),boss=d.mobs.find(m=>m.type==='boss'),map=MareWorld.maps.dawn,nav=new MareWorld.Navigation(map,map.navigationCell||24);
 for(const radius of [32,48,64])for(let k=0;k<16;k++){const angle=Math.PI/2+k*Math.PI/8,p={x:boss.x+Math.cos(angle)*radius,y:boss.y+Math.sin(angle)*radius};
 if(nav.walkable(p.x,p.y)&&nav.clear(boss,p)&&nav.path(d.hero,p).length&&d.mobs.every(m=>Math.hypot(m.x-p.x,m.y-30-p.y)>=50))return p;}
 throw Error('No reachable boss approach point');}''')
 click=canvas_point(q,[approach]);assert click,'The boss approach must be exposed on the canvas';q.mouse.click(click['x'],click['y'])
 for _ in range(200):
  q.clock.run_for(250);d=state(q);warned=warned or any(m['telegraph'] for m in d['mobs'])
  if not d['path']:break
 assert not state(q)['path'],'Boss approach path did not finish'
 assert not state(q)['autoPlay'],'Approach point must not click a monster or enable attacks'
 # Fixed-spawn monsters are neutral until hit. Explicitly select the real boss
 # through the canvas before expecting its attack warning; proximity is not aggro.
 d=state(q);boss=next(m for m in d['mobs'] if m['type']=='boss');click=canvas_point(q,[{'x':boss['x'],'y':boss['y']-30}]);assert click,'The boss body must be exposed on the canvas';q.mouse.click(click['x'],click['y'])
 assert state(q)['autoPlay'],'Selecting the boss must start combat'
 # Provoke with one real hit, then wait without killing the level5 boss first.
 # Pausing auto-hunt does not disengage an already provoked neutral monster.
 for _ in range(200):
  q.clock.run_for(50);target=next((m for m in state(q)['mobs'] if m['id']==boss['id']),None)
  assert target is not None,'Boss must survive the first provoking hit'
  if target['hp']<target['maxHP']:break
 else:raise AssertionError('The selected boss never received a provoking hit')
 q.locator('#autoToggle').click();assert not state(q)['autoPlay']
 for _ in range(150):
  q.clock.run_for(200)
  if any(m['telegraph'] for m in state(q)['mobs']):warned=True;break
 assert warned,{'hero':state(q)['hero'],'bosses':[m for m in state(q)['mobs'] if m['type']=='boss']};q.screenshot(path=str(OUT/'chefe-aviso.png'))
 q.locator('#autoToggle').click();assert state(q)['autoPlay']
 for _ in range(240):
  q.clock.run_for(1000)
  if state(q)['hunt']['progress']['areas']['beach']['bosses']>0:break
 assert state(q)['hunt']['progress']['areas']['beach']['bosses']>0
 if q.locator('#journeyToggle').get_attribute('aria-expanded')=='false':q.locator('#journeyToggle').click()
 q.locator('#huntRoute').click();claim=q.locator('[data-hunt-first=beach]');assert claim.is_enabled();q.evaluate('()=>{window.realSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error("quota")}}');claim.click();assert not state(q)['hunt']['progress']['areas']['beach']['firstRewardClaimed'];q.evaluate('()=>{Storage.prototype.setItem=window.realSet}');claim.click();assert claim.is_disabled();q.locator('#closePanel').click();q.locator('#returnLobby').click();q.reload();q.wait_for_function('typeof __mareDiagnostics==="function"');dev=saved(q,'mare-partida-dev-save-v1');items=[i for i in dev['inventory'] if i.get('origin')=='Primeira vitória · Ilha Dawn'];assert len(items)==1 and items[0]['rarity']=='rare' and items[0]['level']==1;assert not saved(q)['hunts']['areas']['beach']['bosses'];print('Seven real routes, boss/warning/victory and reward rollback/single claim/reload passed',flush=True)
 q.evaluate("MareEastBlueLiving.get('dawn').prepare()")
 technical=q.evaluate('''()=>{
 const renderer=MareEastBlueLiving.get('dawn'),scene=MareMapExports.get('dawn'),w=scene.width,h=scene.height;
 const make=(width,height)=>{const e=document.createElement('canvas');e.width=width;e.height=height;return e};
 const draw=(x,y,width,height,t,reduced)=>{const e=make(width,height),c=e.getContext('2d'),view={x,y,width,height};c.translate(-x,-y);
  renderer.ground(c,view,width,height,t,reduced);
  for(const p of renderer.props().slice().sort((a,b)=>a.base-b.base))renderer.prop(c,p,t,reduced);
  renderer.foreground(c,view,width,height,t,reduced);return e;};
 const pixels=e=>e.getContext('2d').getImageData(0,0,e.width,e.height).data;
 const changed=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if([0,1,2,3].some(j=>a[i+j]!==b[i+j]))n++;return n;};
 const before=pixels(draw(0,0,w,h,0,false)),full=draw(0,0,w,h,2,false),moving=pixels(full);
 const paused=pixels(draw(0,0,w,h,3,true)),still=pixels(draw(0,0,w,h,12,true));
 let cameraMean=0,cameraBadFraction=0,holes=0;
 for(const [x,y]of [[511,511],[512,512],[1535,1535],[2047,1023],[2559,1663]]){
  const e=draw(x,y,384,256,12,true),got=e.getContext('2d').getImageData(4,4,376,248).data,want=full.getContext('2d').getImageData(x+4,y+4,376,248).data;
  let difference=0,bad=0;for(let i=0;i<got.length;i++){if(i%4===3){holes+=Number(got[i]!==255);continue;}
   const d=Math.abs(got[i]-want[i]);difference+=d;bad+=Number(d>3);}
  cameraMean=Math.max(cameraMean,difference/(got.length*.75));cameraBadFraction=Math.max(cameraBadFraction,bad/(got.length*.75));
 }
 const p=renderer.props().find(p=>p.id==='dawn-village-tree');if(!p?.tall)throw Error('Missing modular village tree');
 const view={x:p.x-8,y:p.y-8,width:Math.ceil(p.w+16),height:Math.ceil(p.h+16)},oc=make(view.width,view.height),c=oc.getContext('2d');
 renderer.ground(c,view,view.width,view.height,12,true);c.clearRect(0,0,oc.width,oc.height);c.translate(-view.x,-view.y);
 const objectDrawn=renderer.prop(c,p,12,true),alpha=pixels(oc);let objectPixels=0;for(let i=3;i<alpha.length;i+=4)objectPixels+=Number(alpha[i]>0);
 full.id='map-review';full.style.cssText='position:absolute;left:0;top:0;z-index:100000;image-rendering:pixelated';document.body.append(full);
 return {width:w,height:h,mode:scene.spriteMode,objects:renderer.props().length,motion_pixels:changed(before,moving),
  pause_pixels:changed(moving,paused),still_pixels:changed(paused,still),camera_mean:cameraMean,camera_bad_fraction:cameraBadFraction,uncovered_pixels:holes,
  object_drawn:objectDrawn,object_pixels:objectPixels,behind:MareWorld.occluded({x:690,y:1417},[p],74,74),front:MareWorld.occluded({x:690,y:1483},[p],74,74)};
 }''')
 assert (technical['width'],technical['height'])==(3072,2304) and technical['mode']=='modular' and technical['objects']==124,technical
 assert technical['motion_pixels']>100 and technical['pause_pixels']==technical['still_pixels']==technical['uncovered_pixels']==0,technical
 assert technical['camera_mean']<.25 and technical['camera_bad_fraction']<.01,technical
 assert technical['object_drawn'] and technical['object_pixels']>40 and technical['behind'] and not technical['front'],technical
 q.locator('#map-review').screenshot(path=str(OUT/'mapa-completo.png'));assert not errors,errors;(OUT/'results.json').write_text(json.dumps({'errors':errors,'map':[3072,2304],'browser_cases':5,'technical':technical},indent=2),encoding='utf-8');c.close();b.close();print('Modular scenery, ambient motion, object depth and camera checks:',technical,flush=True)

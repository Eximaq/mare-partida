"""Real compendium: complete paginated catalog, native masks, atomic registration and bounded HUD."""
import copy,json,os,tempfile,time
from pathlib import Path
from playwright.sync_api import sync_playwright
from polish_support import page_for,create,saved,KEY
OUT=Path(os.environ.get('MARE_COMPENDIUM_EVIDENCE',str(Path(tempfile.gettempdir())/'mare-compendium-hd')))
OUT.mkdir(parents=True,exist_ok=True)
def open_comp(q):
 q.locator('#characterMenuTrigger').click()
 q.locator('[data-character-section=akuma]').click()
 q.wait_for_function("document.querySelector('.compendium-hd')")
def ready(q):
 q.wait_for_function("Array.from(document.querySelectorAll('[data-compendium-art]')).every(c=>c.dataset.artReady==='true'||c.dataset.artError==='true')")
def collection(q):
 if not q.locator('.comp-gallery').is_visible():
  q.locator('[data-compendium-back]').click()
 q.locator('.comp-gallery').wait_for(state='visible')
def page_number(q):
 return tuple(int(n.strip()) for n in q.locator('[data-compendium-page]').inner_text().split('/'))
def first_page(q):
 collection(q)
 for _ in range(30):
  if q.locator('[data-compendium-prev]').is_disabled():
   assert page_number(q)[0]==1
   return
  q.locator('[data-compendium-prev]').click()
 raise AssertionError('Collection did not reach its first page')
def catalog_pages(q,inspect_art=False):
 """Visit real page controls: missing/duplicate pages must fail the catalog gate."""
 first_page(q);ids=[];coverage=[];total=page_number(q)[1]
 assert 1<=total<=30,total
 for number in range(1,total+1):
  ready(q)
  assert page_number(q)==(number,total)
  page_ids=q.locator('[data-compendium-fruit]').evaluate_all("nodes=>nodes.map(e=>e.dataset.compendiumFruit)")
  assert len(page_ids)==len(set(page_ids)),{'duplicate_cards':page_ids}
  assert not set(ids).intersection(page_ids),{'duplicate_page':number,'ids':page_ids}
  assert page_ids or total==1,'An intermediate catalog page must not be empty'
  ids.extend(page_ids)
  if inspect_art:
   assert q.locator('[data-compendium-art][data-art-error]').count()==0
   coverage.extend(q.locator('.comp-fruit-grid [data-compendium-art]').evaluate_all("nodes=>nodes.map(c=>{const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>240)n++;return {id:c.dataset.compendiumArt,ratio:n/(c.width*c.height)}})"))
  following=q.locator('[data-compendium-next]')
  assert following.is_disabled()==(number==total),{'page':number,'total':total}
  if number<total:following.click()
 return ids,coverage
def find_card(q,id):
 first_page(q)
 for _ in range(page_number(q)[1]):
  target=q.locator('[data-compendium-fruit="'+id+'"]')
  if target.count():return target
  if q.locator('[data-compendium-next]').is_disabled():break
  q.locator('[data-compendium-next]').click()
 raise AssertionError('Fruit is unreachable through collection pages: '+id)
def select(q,id,touch=False):
 target=find_card(q,id)
 target.tap() if touch else target.click()
 ready(q)
 assert q.locator('.comp-details [data-compendium-art]').get_attribute('data-compendium-art')==id
def tab(q,name):
 control=q.locator('[data-compendium-tab="'+name+'"]')
 control.click()
 assert control.get_attribute('aria-selected')=='true'
 panel=q.locator('[data-compendium-tab-panel="'+name+'"]')
 assert panel.is_visible(),name
 assert q.locator('[data-compendium-tab-panel]:visible').count()==1
 return panel
def detail_pages(q,name):
 """Descriptions, facts and effects remain reachable even when split into pages."""
 panel=tab(q,name)
 for _ in range(30):
  previous=panel.locator('[data-compendium-detail-step="-1"]')
  if previous.is_disabled():break
  previous.click()
 else:raise AssertionError('Detail did not reach its first page: '+name)
 total=int(panel.locator('[data-compendium-detail-total]').get_attribute('data-compendium-detail-total'));texts=[]
 assert 1<=total<=30,(name,total)
 for number in range(1,total+1):
  fitted(q,['.comp-details','.comp-detail-panels','.comp-register-action'])
  texts.append(panel.inner_text())
  assert panel.locator('.comp-detail-pagination span').inner_text()==str(number)+' / '+str(total)
  following=panel.locator('[data-compendium-detail-step="1"]')
  assert following.is_disabled()==(number==total),(name,number,total)
  if number<total:following.click()
 return '\n'.join(texts)
def bonus(q):
 tab(q,'codex')
 return q.locator('[data-compendium-bonus] > span').first.inner_text()
def reset(q):
 collection(q)
 q.locator('[data-compendium-clear]').first.click()
def fitted(q,selectors):
 """The visible view must fit; hidden content cannot pass as a scroll-free HUD."""
 result=q.evaluate("""selectors=>{const root=document.querySelector('#panelOverlay > .dialog').getBoundingClientRect();return selectors.map(selector=>{const e=document.querySelector(selector);if(!e||!e.getClientRects().length)return {selector,hidden:true};const r=e.getBoundingClientRect();return {selector,width:e.clientWidth,scrollWidth:e.scrollWidth,height:e.clientHeight,scrollHeight:e.scrollHeight,inside:r.left>=Math.max(0,root.left)-1&&r.right<=Math.min(innerWidth,root.right)+1&&r.top>=Math.max(0,root.top)-1&&r.bottom<=Math.min(innerHeight,root.bottom)+1}})}""",selectors)
 assert all(not r.get('hidden') and r['inside'] and r['scrollWidth']<=r['width']+1 and r['scrollHeight']<=r['height']+1 for r in result),result
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
 errors=[]
 c,q=page_for(b,size=(1672,990),errors=errors);template=create(q);c.close()
 seed=copy.deepcopy(template)
 seed['akumaCompendium']=['akuma_kuku_kuku','akuma_beri_beri','akuma_gura_gura','akuma_mera_mera','akuma_ope_ope','akuma_mero_mero','akuma_supa_supa','akuma_ryu_ryu']
 c,q=page_for(b,seed,size=(1672,990),errors=errors)
 q.wait_for_function("__mareDiagnostics().lobby96.worldVisual?.state === 'ready'", timeout=90000)
 q.clock.run_for(7500)
 q.add_locator_handler(q.locator('[data-kaizoku-guide=skip]'),lambda button:button.click())
 requests=[];q.on('request',lambda r:requests.append(r.url))
 before=saved(q);stats=q.evaluate('__mareDiagnostics().stats')
 open_comp(q);ready(q)
 assert 0<q.locator('[data-compendium-fruit]').count()<30,'The full catalog must be reachable through bounded pages'
 catalog,coverage=catalog_pages(q,inspect_art=True)
 assert len(catalog)==len(set(catalog))==30,catalog
 q.wait_for_function("[...document.querySelectorAll('.compendium-hd img')].every(i=>i.complete)")
 assert q.locator('.compendium-hd img').evaluate_all("nodes=>nodes.every(i=>i.naturalWidth>0)"), 'No broken navigation or detail icons'
 assert q.locator('.comp-fruit-grid').evaluate("e=>getComputedStyle(e).gridTemplateColumns.split(' ').length")==4
 assert not any('sprites-combat-v2' in url for url in requests),'Compendium must not request transformation sheets'
 assert q.locator('[data-compendium-art][data-art-error]').count()==0
 assert len(coverage)==30 and len({r['id'] for r in coverage})==30 and all(0<r['ratio']<.70 for r in coverage),coverage
 for rank,rarity in [('S','Supremo'),('A','Lendário'),('B','Lendário'),('C','Épico'),('D','Épico'),('E','Raro')]:
  assert rarity in q.locator('[data-compendium-rank='+rank+']').inner_text()
 # Names and counters remain canonical; hover/focus do not write.
 target=find_card(q,'akuma_tori_phoenix')
 q.clock.run_for(100)
 target.hover()
 tip=q.locator('#gameTooltip')
 assert tip.is_visible() and 'zoan' in tip.inner_text().casefold() and 'supremo' in tip.inner_text().casefold()
 current=saved(q)
 # The live clock and periodic autosave keep counting playtime during navigation.
 # All other save fields, including HP and energy, must remain unchanged.
 assert {k:v for k,v in current.items() if k!='totalPlay'}=={k:v for k,v in before.items() if k!='totalPlay'},{key:{'before':before.get(key),'after':current.get(key)} for key in sorted(set(before)|set(current)) if key!='totalPlay' and before.get(key)!=current.get(key)}
 assert current['totalPlay']>=before['totalPlay'],{'before':before['totalPlay'],'after':current['totalPlay']}
 target.focus();assert tip.is_visible()
 box=tip.bounding_box();assert box['x']>=0 and box['y']>=0 and box['x']+box['width']<=1673 and box['y']+box['height']<=991
 select(q,'akuma_gura_gura');ready(q);q.mouse.move(1,1)
 assert bonus(q)=='+0,8%'
 q.screenshot(path=str(OUT/'compendium-desktop.png'))
 # S/A/B/C/D/E remain independent, rarities intentionally group ranks.
 q.locator('[data-compendium-rarity]').select_option('legendary');assert len(catalog_pages(q)[0])==10
 q.locator('[data-compendium-rank=A]').click();assert len(catalog_pages(q)[0])==5
 assert '2/5' in q.locator('[data-compendium-rank=S]').inner_text(),'global collection counts must not follow filters'
 reset(q);q.locator('[data-compendium-type=zoan]').click()
 assert q.locator('[data-compendium-type-select]').input_value()=='zoan'
 assert len(catalog_pages(q)[0])==9
 q.locator('[data-compendium-type=logia]').click()
 assert q.locator('[data-compendium-type-select]').input_value()=='logia'
 assert q.locator('[data-compendium-type=logia]').get_attribute('aria-pressed')=='true'
 q.locator('[data-compendium-query]').fill('não existe')
 assert q.locator('[data-compendium-fruit]').count()==0
 assert 'Nenhuma fruta selecionada' in q.locator('.comp-details').inner_text()
 reset(q)
 q.locator('[data-compendium-query]').fill('Albatroz')
 assert q.locator('[data-compendium-fruit]').count()==1
 ready(q)
 art=q.locator('.comp-details [data-compendium-art]')
 assert art.get_attribute('data-colored')=='false'
 assert art.get_attribute('data-art-source')=='assets/ui/items-approved/item-64.webp'
 mask=art.evaluate("""c=>{const p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let opaque=0,colored=0;for(let i=0;i<p.length;i+=4)if(p[i+3]>240){opaque++;if(p[i]>15||p[i+1]>15||p[i+2]>15)colored++;}return {opaque,colored,corner:p[3]}}""")
 assert mask['opaque']>1000 and mask['colored']==0 and mask['corner']==0,mask
 assert bonus(q)=='+0,8%'
 assert q.locator('[data-compendium-hp-after]').inner_text()=='+0,9%','Preview must not replace the permanent current bonus'
 q.mouse.move(1,1);q.screenshot(path=str(OUT/'zoan-fruit-silhouette.png'))
 # Fast selection must never paint stale art over the selected item.
 reset(q)
 find_card(q,'akuma_uma_uma')
 t=time.perf_counter()
 q.evaluate("""()=>{const ids=[...document.querySelectorAll('[data-compendium-fruit]')].map(c=>c.dataset.compendiumFruit);for(let i=0;i<100;i++)document.querySelector('[data-compendium-fruit="'+ids[i%ids.length]+'"]').click();document.querySelector('[data-compendium-fruit=akuma_uma_uma]').click()}""")
 selection_ms=round((time.perf_counter()-t)*1000)
 ready(q)
 assert q.locator('.comp-details [data-compendium-art]').get_attribute('data-compendium-art')=='akuma_uma_uma'
 assert q.locator('.comp-details [data-compendium-art]').get_attribute('data-art-source')=='assets/ui/items-approved/item-65.webp'
 assert q.evaluate('MareCompendium.cacheSize()')==30
 assert {k:v for k,v in saved(q).items() if k not in ('totalPlay','hp','energy')}=={k:v for k,v in before.items() if k not in ('totalPlay','hp','energy')}
 assert q.evaluate('__mareDiagnostics().stats')==stats
 # Registration grants the existing demo copy exactly once and is permanent.
 q.locator('[data-fruit-register=akuma_uma_uma]').click();ready(q)
 after=saved(q)
 assert after['akumaCompendium'].count('akuma_uma_uma')==1
 copies=[i for i in after['inventory'] if i.get('fruitId')=='akuma_uma_uma'];assert len(copies)==1
 assert q.locator('[data-fruit-register=akuma_uma_uma]').is_disabled()
 assert bonus(q)=='+0,9%'
 assert q.locator('.comp-details [data-compendium-art]').get_attribute('data-colored')=='true'
 q.locator('#closePanel').click();q.locator('.bottom-nav [data-panel=inventory]').click()
 item=q.locator('[data-item="'+copies[0]['id']+'"]').first
 assert item.evaluate("e=>!!e.closest('.rarity-rare')"),'Rank E must also appear Raro in the inventory'
 item.hover()
 assert 'raro' in q.locator('#gameTooltip').inner_text().casefold()
 q.locator('[data-close-panel]').click();open_comp(q);ready(q)
 assert q.locator('.compendium-hd').count()==1 and q.locator('[data-compendium-awaken]').count()==1,'Reopening must mount a single collection and entry'
 assert bonus(q)=='+0,9%'
 # The return to the saved game is ready when its HUD and current map
 # character are available. Other animation assets continue loading on demand.
 q.reload(wait_until='domcontentloaded',timeout=90000)
 q.wait_for_function("window.__mareDiagnostics?.().lobby96.worldVisual?.state === 'ready'",timeout=90000)
 open_comp(q);ready(q)
 q.locator('[data-compendium-query]').fill('Uma-Uma');ready(q)
 assert q.locator('[data-fruit-register=akuma_uma_uma]').is_disabled()
 # Permanence after losing the item; no second copy or bonus allowed.
 retained=copy.deepcopy(after);retained['inventory']=[i for i in retained['inventory'] if i.get('fruitId')!='akuma_uma_uma']
 c.close();c,q=page_for(b,retained,size=(1672,990),errors=errors)
 q.add_locator_handler(q.locator('[data-kaizoku-guide=skip]'),lambda button:button.click())
 open_comp(q);ready(q)
 q.locator('[data-compendium-query]').fill('Uma-Uma');ready(q)
 assert q.locator('[data-fruit-register=akuma_uma_uma]').is_disabled()
 information=detail_pages(q,'about')
 assert 'Cópia possuída\nNão' in information and 'Registro\nPermanente' in information,information
 # Storage failures must not give a copy or a permanent bonus.
 reset(q);q.locator('[data-compendium-query]').fill('Albatroz');ready(q)
 # Block periodic saves before capturing the pre-registration reference.
 q.evaluate("""()=>{window.compRealSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='mare-partida-save-v1')throw Error('quota test');return window.compRealSet.call(this,k,v)}}""")
 old=saved(q);oldstats=q.evaluate('__mareDiagnostics().stats')
 q.locator('[data-fruit-register=akuma_tori_albatroz]').click()
 quota_save=saved(q);quota_stats=q.evaluate('__mareDiagnostics().stats')
 assert quota_save==old and quota_stats==oldstats,{
  'save':{key:{'before':old.get(key),'after':quota_save.get(key)} for key in sorted(set(old)|set(quota_save)) if old.get(key)!=quota_save.get(key)},
  'stats':{key:{'before':oldstats.get(key),'after':quota_stats.get(key)} for key in sorted(set(oldstats)|set(quota_stats)) if oldstats.get(key)!=quota_stats.get(key)}
 }
 q.evaluate('()=>{Storage.prototype.setItem=window.compRealSet}')
 q.clock.run_for(6000)
 # Both gallery and details fit without scrolling at supported desktop/tablet/phone widths.
 reset(q);select(q,'akuma_gura_gura');ready(q)
 for width,height in [(1920,1080),(1672,990),(1366,768),(1280,720),(1024,768),(393,852),(360,800),(320,568)]:
  q.set_viewport_size(dict(width=width,height=height))
  q.clock.run_for(100)
  collection(q)
  dims=q.evaluate("""()=>{const d=document.querySelector('#dialogBody'),s=document.querySelector('.comp-workspace'),g=document.querySelector('.comp-gallery'),c=document.querySelector('.comp-fruit-card');return {body:[d.clientWidth,d.scrollWidth],workspace:[s.clientWidth,s.scrollWidth],gallery:[g.clientWidth,g.scrollWidth],card:c.getBoundingClientRect().height}}""")
  assert dims['body'][1]<=dims['body'][0]+1 and dims['workspace'][1]<=dims['workspace'][0]+1 and dims['gallery'][1]<=dims['gallery'][0]+1,dims
  assert dims['card']>=100, 'Compact cards retain readable art and labels'
  fitted(q,['#dialogBody','.comp-workspace','.comp-gallery','.comp-fruit-grid','.comp-pagination'])
  q.mouse.move(1,1);q.screenshot(path=str(OUT/f'compendium-{width}.png'))
  select(q,'akuma_gura_gura');tab(q,'codex')
  fitted(q,['#dialogBody','.comp-details','.comp-detail-panels','.comp-register-action'])
  if width<=760:
   q.screenshot(path=str(OUT/f'compendium-details-{width}.png'))
 # Every page of the small-screen description/effect views is reachable by visible controls.
 for name in ['skills','passives','about']:
  assert detail_pages(q,name).strip(),name
  fitted(q,['#dialogBody','.comp-details','.comp-detail-panels','.comp-register-action'])
 assert len(catalog_pages(q)[0])==30,'All fruits remain reachable on the smallest viewport'
 assert not errors,errors
 c.close()
 # Touch opens the actual details panel rather than depending on hover.
 c=b.new_context(viewport=dict(width=393,height=852),is_mobile=True,has_touch=True)
 c.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(seed))+")")
 q=c.new_page()
 q.add_locator_handler(q.locator('[data-kaizoku-guide=skip]'),lambda button:button.click())
 q.on('pageerror',lambda e:errors.append(str(e)));q.clock.install();q.goto(os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/'));q.wait_for_load_state('networkidle');open_comp(q);ready(q)
 assert len(catalog_pages(q)[0])==30,'Touch catalog must expose every page'
 q.locator('[data-compendium-rank=S]').tap()
 select(q,'akuma_gura_gura',touch=True)
 assert q.locator('.comp-details [data-compendium-art]').get_attribute('data-compendium-art')=='akuma_gura_gura'
 assert q.locator('.comp-details h2').is_visible()
 assert not q.locator('.comp-gallery').is_visible()
 tab(q,'skills')
 q.locator('[data-compendium-back]').tap()
 assert q.locator('.comp-gallery').is_visible() and not q.locator('.comp-details').is_visible()
 assert q.locator('[data-compendium-rank=S]').get_attribute('aria-pressed')=='true','Returning must preserve the active rank'
 assert len(catalog_pages(q)[0])==5
 c.close()
 # One broken icon remains a readable, selectable item without a phantom silhouette.
 c=b.new_context(viewport=dict(width=1366,height=768))
 c.add_init_script("localStorage.setItem("+json.dumps(KEY)+","+json.dumps(json.dumps(seed))+")")
 c.route('**/items-approved/item-99.webp*',lambda route:route.abort())
 q=c.new_page()
 q.add_locator_handler(q.locator('[data-kaizoku-guide=skip]'),lambda button:button.click())
 q.on('pageerror',lambda e:errors.append(str(e)));q.clock.install();q.goto(os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/'));q.wait_for_load_state('networkidle');open_comp(q)
 find_card(q,'akuma_tori_phoenix')
 q.wait_for_function("document.querySelector('[data-compendium-art=akuma_tori_phoenix]').dataset.artError==='true'")
 select(q,'akuma_tori_phoenix')
 q.wait_for_function("document.querySelector('.comp-details [data-compendium-art]').dataset.artError==='true'")
 assert 'Arte indisponível' in q.locator('.comp-details').inner_text()
 assert 'Phoenix' in q.locator('.comp-details h2').inner_text()
 assert not errors,errors
 c.close();b.close()
print(json.dumps({'catalog':30,'ranks':6,'individual_zoan_mask':mask,'global_bonus':True,'registration_unique_persistent':True,'storage_failure_atomic':True,'responsive_sizes':8,'rapid_100_selections_ms':selection_ms,'cache_bound':30,'errors':errors,'screenshots':str(OUT)}))

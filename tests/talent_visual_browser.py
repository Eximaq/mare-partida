"""Talent artwork stays uncovered; selection aligns; manual zoom respects 58%; overview fits the whole responsive tree."""
import copy,json,os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from polish_support import create,saved
OUT=Path(os.environ.get('MARE_QA_DIR',os.environ.get('MARE_TALENT_EVIDENCE',str(Path(tempfile.gettempdir())/'mare-talent-visual-fix'))))
OUT.mkdir(parents=True,exist_ok=True)
URL=os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/')
def page_for(browser,seed=None,size=(1366,768),touch=False):
 c=browser.new_context(viewport=dict(width=size[0],height=size[1]),has_touch=touch)
 c.route('**/__dev_version',lambda r:r.fulfill(body='stable'))
 if seed:c.add_init_script("localStorage.setItem('mare-partida-save-v1',"+json.dumps(json.dumps(seed))+")")
 q=c.new_page();q.clock.install();q.goto(URL);q.wait_for_load_state('networkidle')
 q.wait_for_function('typeof __mareDiagnostics==="function"')
 return c,q
def tree(q):
 q.locator('#characterMenuTrigger').click();q.locator('[data-character-section=talents]').click()
 q.wait_for_function("document.querySelector('.talent-tree-surface').dataset.iconsReady==='true'")
def scale(q):return int(q.locator('[data-tree-scale]').inner_text().replace('%',''))
def check_overview(q):
 result=q.locator('.constellation-viewport').evaluate("""vp=>{const c=vp.querySelector('.constellation-canvas'),r=vp.getBoundingClientRect(),transform=new DOMMatrix(getComputedStyle(c).transform),expected=MareTalentUI.overview(vp.clientWidth,vp.clientHeight,{width:parseFloat(c.style.width),height:parseFloat(c.style.height)});return {scale:transform.a,expected:expected.s,clipped:[...vp.querySelectorAll('[data-talent-select],.node-label,.constellation-root,.constellation-root strong')].filter(e=>{const b=e.getBoundingClientRect();return b.left<r.left-.75||b.right>r.right+.75||b.top<r.top-.75||b.bottom>r.bottom+.75}).map(e=>e.dataset.talentSelect||e.textContent)}}""")
 assert abs(result['scale']-result['expected'])<.001 and not result['clipped'],result
def check_targets(q):
 dialog=q.locator('#panelOverlay .dialog').bounding_box()
 if q.viewport_size['width']>=1024:
  assert dialog['width']<=1120 and dialog['height']<=min(850,q.viewport_size['height']-28)+1,dialog
 assert q.locator('#dialogBody').evaluate('e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1')
 assert q.locator('.talent-sea').count()==1

 styles=q.evaluate("""()=>{const panel=document.querySelector('#panelOverlay'),d=document.querySelector('.talent-detail-title');return {glass:getComputedStyle(panel.querySelector('.dialog')).borderImageSource==='none',branchLegends:panel.querySelectorAll('.talent-branch-legend span').length,tiers:panel.querySelectorAll('[data-talent-tier]').length,detail:d?getComputedStyle(d).alignItems:null}}""")
 assert styles['glass'] and styles['branchLegends']==3 and styles['tiers']==5,styles
 if styles['detail']:assert styles['detail']=='center',styles
 rows=q.locator('[data-talent-select]').evaluate_all("""nodes=>{const c=document.querySelector('.constellation-canvas').getBoundingClientRect(),scale=c.width/parseFloat(document.querySelector('.constellation-canvas').style.width);return nodes.map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),p=getComputedStyle(e,'::after');return {id:e.dataset.talentSelect,covered:e.classList.contains('ui-button')||s.backgroundColor!=='rgba(0, 0, 0, 0)'||s.borderImageSource!=='none'||getComputedStyle(e.firstElementChild).display!=='none',outline:s.outlineStyle,before:getComputedStyle(e,'::before').content,dx:r.x+r.width/2-(c.x+Number(e.dataset.nodeX)*scale),dy:r.y+r.height/2-(c.y+Number(e.dataset.nodeY)*scale),ring:[p.left,p.top,p.right,p.bottom]}})}""")
 assert len(rows)==21
 for r in rows:
  assert not r['covered'],r
  assert r['outline']=='none' and r['before']=='none',r
  assert abs(r['dx'])<.1 and abs(r['dy'])<.1,r
  assert r['ring']==['-5px']*4,r
with sync_playwright() as p:
 print('Visual: creating the save fixture',flush=True)
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
 c,q=page_for(b);template=create(q);c.close()
 errors=[]
 for cls in ['sword','brawler','gunner','rogue','cyborg','strategist','healer']:
  print('Visual: checking '+cls+' artwork, selection and save isolation',flush=True)
  seed=copy.deepcopy(template);seed.update(level=100,classId=cls)
  c,q=page_for(b,seed);q.on('pageerror',lambda e:errors.append(str(e)));tree(q)
  check_targets(q)
  if cls=='sword':
   sea=q.locator('.talent-sea')
   assert sea.evaluate(r'''async e=>{
    const s=getComputedStyle(e,'::before'),image=new Image();
    image.src=s.backgroundImage.match(/url\("([^"]+)"\)/)[1];
    await image.decode();
    await document.fonts.ready;const type=document.fonts.check('700 22px system-ui','23 PT');
    return image.naturalWidth===1080 && s.animationName==='talent-swell' && type;
   }''')
   q.emulate_media(reduced_motion='reduce')
   assert sea.evaluate("(e)=>['::before','::after'].every(p=>getComputedStyle(e,p).animationName==='none')")
   q.emulate_media(reduced_motion='no-preference')
   q.mouse.move(1,1)
   q.screenshot(path=str(OUT/'talentos-alto-mar-desktop.png'))
  # Freeze idle regeneration/autosave while inspecting an uncommitted talent draft.
  q.clock.pause_at(q.evaluate("Date.now()+100"))
  before=saved(q)
  q.locator('[data-tree-zoom=fit]').click();check_overview(q)
  check_targets(q)
  n=q.locator('[data-talent-select="'+cls+'-0-3"]')
  n.focus();n.click(modifiers=['Shift']);check_targets(q)
  assert q.locator('.constellation-node.is-selected').count()==1
  assert n.evaluate("(e)=>getComputedStyle(e,'::after').borderTopColor")!='rgba(0, 0, 0, 0)'
  assert saved(q)==before,'Inspection must not persist talent changes'
  print('Visual: '+cls+' passed',flush=True)
  c.close()
 # Overview fits below the manual floor when needed; all manual controls retain their clamp.
 print('Visual: checking overview, buttons, wheel, keyboard and pinch',flush=True)
 c,q=page_for(b,{**template,'level':100},touch=True);q.on('pageerror',lambda e:errors.append(str(e)));tree(q)
 q.clock.pause_at(q.evaluate("Date.now()+100"))
 before=saved(q);vp=q.locator('.constellation-viewport')
 q.locator('[data-tree-zoom=fit]').click();check_overview(q);fitted=scale(q)
 zoom_in=q.locator('[data-tree-zoom=in]')
 zoom_out=q.locator('[data-tree-zoom=out]')
 assert zoom_out.is_disabled()
 zoom_in.click();assert scale(q)>fitted and scale(q)>=58
 # An overview below the manual range can land exactly on the floor on the first click.
 if zoom_out.is_disabled():
  assert scale(q)==58
  zoom_in.click()
 assert zoom_out.is_enabled()
 zoom_out.click();assert scale(q)==58 and zoom_out.is_disabled()
 vp.focus()
 for _ in range(12):q.keyboard.press('-')
 assert scale(q)==58
 r=vp.bounding_box();q.mouse.move(r['x']+20,r['y']+20)
 for _ in range(12):q.mouse.wheel(0,1000);q.clock.run_for(20)
 assert scale(q)==58
 # Genuine multi-touch pinch through Chrome's input dispatcher.
 session=c.new_cdp_session(q);x=r['x']+r['width']/2;y=r['y']+r['height']/2
 def points(d):return [{'x':x-d,'y':y,'id':1},{'x':x+d,'y':y,'id':2}]
 session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':points(90)})
 session.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':points(9)})
 session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 assert scale(q)==58
 vp.focus()
 for _ in range(20):q.keyboard.press('+')
 assert scale(q)==180 and q.locator('[data-tree-zoom=in]').is_disabled()
 q.locator('[data-tree-zoom=fit]').click();check_overview(q)
 # State changes never shift the target relative to its drawn icon.
 n=q.locator('[data-talent-select=sword-0-0]');n.focus();n.click()
 check_targets(q);assert q.locator('.constellation-node.is-selected').count()==1
 assert saved(q)==before
 print('Visual: zoom inputs and draft isolation passed',flush=True)
 for width,height in [(1920,1080),(1366,768),(1280,720),(393,852),(320,568)]:
  q.set_viewport_size(dict(width=width,height=height))
  if width<=760:
   assert q.locator('.talent-inspector').is_visible()
   q.locator('[data-talent-return]').click()
   assert not q.locator('.talent-inspector').is_visible()
  q.locator('[data-tree-zoom=fit]').click();check_overview(q);check_targets(q)
  if width<=760:
   q.locator('[data-talent-details]').click()
   assert q.locator('.talent-inspector').is_visible()
   if width==393:q.screenshot(path=str(OUT/'talentos-alto-mar-celular.png'))
  print('Visual: responsive '+str(width)+'x'+str(height)+' passed',flush=True)
 # Screenshot of final and intermediate artwork with a single selected node.
 print('Visual: checking special artwork and selection after pan',flush=True)
 c.close();seed=copy.deepcopy(template);seed.update(level=100,talentVersion=2,talentBuilds={'sword':{'nodes':{'sword-0-'+str(i):10 for i in range(5)},'keystone':'parry','ultimate':None}})
 c,q=page_for(b,seed,(1672,941));q.on('pageerror',lambda e:errors.append(str(e)));tree(q);vp=q.locator('.constellation-viewport');check_targets(q)
 assert q.locator('.constellation-node.is-max').count()>=5
 q.locator('[data-tree-zoom=fit]').click()
 q.locator('[data-tree-zoom=in]').click()
 n=q.locator('[data-talent-select=asura]');n.focus();n.click(modifiers=['Shift'])
 r=vp.bounding_box();q.mouse.move(r['x']+35,r['y']+350);q.mouse.down();q.mouse.move(r['x']+35,r['y']+96,steps=6);q.mouse.up()
 check_targets(q)
 assert q.evaluate('getSelection().toString()')==''
 q.mouse.move(1,1);q.clock.run_for(1000)
 q.screenshot(path=str(OUT/'talents-fixed.png'))
 print('Visual: special artwork and pan passed',flush=True)
 assert not errors,errors
 c.close();b.close()
print(json.dumps({'classes':7,'zoom_min':58,'zoom_max':180,'inputs':['buttons','overview','wheel','keyboard','pinch'],'save_unchanged':True,'errors':errors}))

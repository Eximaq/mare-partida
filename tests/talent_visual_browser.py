"""Tridente: encaixes, inspeção, responsividade e preservação do save."""
import copy,json,os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from polish_support import create,saved
OUT=Path(os.environ.get('MARE_TALENT_EVIDENCE',str(Path(tempfile.gettempdir())/'mare-talent-visual-fix')))
OUT.mkdir(parents=True,exist_ok=True)
URL=os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/')
CLOCK_PAUSE_MARGIN_SECONDS=10
def pause_game_clock(q):
 # Python clock timestamps use seconds. Leave headroom for commands queued on
 # a busy runner, then take snapshots only after the public pause call completes.
 deadline=q.evaluate('Date.now()/1000')+CLOCK_PAUSE_MARGIN_SECONDS
 q.clock.pause_at(deadline)
def page_for(browser,seed=None,size=(1366,768),touch=False):
 c=browser.new_context(viewport=dict(width=size[0],height=size[1]),has_touch=touch)
 c.route('**/__dev_version',lambda r:r.fulfill(body='stable'))
 if seed:c.add_init_script("localStorage.setItem('mare-partida-save-v1',"+json.dumps(json.dumps(seed))+")")
 q=c.new_page();q.clock.install();q.goto(URL);q.wait_for_load_state('networkidle')
 q.wait_for_function('typeof __mareDiagnostics==="function"')
 return c,q
def tree(q):
 if q.locator('[data-kaizoku-guide=skip]').is_visible():
  q.locator('[data-kaizoku-guide=skip]').click()
 q.locator('#characterMenuTrigger').click();q.locator('[data-character-section=talents]').click()
 q.wait_for_selector('.tridente .node svg')
def check_targets(q,cls):
 rows=q.locator('[data-talent-select]').evaluate_all("""nodes=>nodes.map(n=>{
  const r=n.getBoundingClientRect(),icon=n.querySelector('span').getBoundingClientRect()
  return [n.dataset.talentSelect,r.x+r.width/2,r.y+r.height/2,r.width,icon.x+icon.width/2,icon.y+icon.height/2]
 })""")
 assert len(rows)==(37 if cls=='gunner' else 36)
 for i,(name,x,y,w,cx,cy) in enumerate(rows):
  assert abs(x-cx)<1 and abs(y-cy)<1,name
  for other,u,v,size,*_ in rows[:i]:
   assert ((x-u)**2+(y-v)**2)**.5+1>=(w+size)/2,(name,other)
 assert q.locator('#dialogBody').evaluate('e=>e.scrollWidth<=e.clientWidth+1')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
 c,q=page_for(b);template=create(q);c.close()
 errors=[]
 for cls in ['sword','brawler','gunner','rogue','cyborg','strategist','healer']:
  seed=copy.deepcopy(template);seed.update(level=100,classId=cls)
  c,q=page_for(b,seed);q.on('pageerror',lambda e:errors.append(str(e)));tree(q)
  pause_game_clock(q)
  before=saved(q)
  for width,height in [(1366,768),(390,844)]:
   q.set_viewport_size(dict(width=width,height=height))
   q.emulate_media(reduced_motion='reduce')
   check_targets(q,cls)
   q.locator('[data-talent-select="'+cls+'-0-3"]').click(modifiers=['Shift'])
   assert q.locator('.node.picked').count()==1
   assert q.locator('#inspect').is_visible()
   q.screenshot(path=str(OUT/f'{cls}-{width}.png'))
  assert saved(q)==before
  c.close()
 b.close()
 assert not errors,errors

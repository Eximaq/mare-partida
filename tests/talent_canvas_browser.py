"""Tridente talent trees: real mouse input, dependency states, saves and responsive HD rendering."""
import copy,json,os,tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
from polish_support import create,saved
BASE_URL=os.environ.get('MARE_TEST_URL','http://127.0.0.1:8123/')
def page_for(browser,seed=None):
 c=browser.new_context(viewport=dict(width=1366,height=768))
 c.route('**/__dev_version',lambda route:route.fulfill(body='stable-test'))
 if seed:c.add_init_script("if(!sessionStorage.seeded){localStorage.setItem('mare-partida-save-v1',"+json.dumps(json.dumps(seed))+");sessionStorage.seeded='1'}")
 q=c.new_page();q.clock.install();q.goto(BASE_URL);q.wait_for_load_state('networkidle');q.wait_for_function('typeof __mareDiagnostics===\"function\"');return c,q
OUT=Path(os.environ.get('MARE_TALENT_EVIDENCE',str(Path(tempfile.gettempdir())/'mare-talent-canvas-qa')))
OUT.mkdir(parents=True,exist_ok=True)
def tree(q):
 if q.locator('[data-kaizoku-guide=skip]').is_visible():
  q.locator('[data-kaizoku-guide=skip]').click()
 q.locator('.bottom-nav [data-panel=character]').click()
 q.locator('[data-character-section=talents]').click()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
 errors=[]
 def checked(seed=None):
  c,q=page_for(b,seed);q.on('pageerror',lambda e:errors.append(e.stack));return c,q
 c,q=checked();template=create(q);c.close()
 template.update(talentVersion=3,talentLegacyBudget=30,gold=100000,classId='sword')
 c,q=checked(template);tree(q)
 assert q.locator('[data-talent-select]').count()==36
 def select(id):
  q.locator('[data-talent-select="'+id+'"]').click(modifiers=['Shift'])
 def add(id,n):
  select(id)
  for _ in range(n):q.locator('[data-talent-add="'+id+'"]').click()
 def blocked(id):
  return 'off' in q.locator('[data-talent-select="'+id+'"]').get_attribute('class').split()
 assert blocked('sword-2-1')
 add('sword-0-0',3);add('sword-1-0',1)
 assert blocked('sword-2-1')
 add('sword-1-0',1)
 assert not blocked('sword-2-1')
 add('sword-2-1',1)
 assert saved(q)['gold']==100000
 assert q.locator('[data-talent-mode=pvp]').is_disabled()
 q.locator('[data-talent-confirm]').click()
 assert saved(q)['gold']==94655
 q.locator('[data-talent-mode=pvp]').click()
 add('sword-2-0',5)
 assert 'Grátis' in q.locator('[data-talent-confirm]').inner_text()
 q.locator('[data-talent-confirm]').click()
 q.reload();q.wait_for_load_state('networkidle');tree(q)
 state=saved(q)
 assert state['gold']==94655 and state['talentPayments']['sword']==5345
 assert state['talentPvpBuilds']['sword']['nodes']=={'sword-2-0':5}
 assert state['talentBuilds']['sword']['nodes']=={'sword-0-0':3,'sword-1-0':2,'sword-2-1':1}
 q.locator('button[data-zoom="1"]').click()
 assert q.locator('.tridente .view').evaluate('v=>v.scrollWidth>v.clientWidth')
 q.locator('button[data-zoom="0"]').click()
 assert q.locator('.tridente .view').evaluate('v=>v.scrollWidth<=v.clientWidth+1')
 q.screenshot(path=str(OUT/'tridente-investido.png'))
 c.close();b.close()
 assert not errors,errors

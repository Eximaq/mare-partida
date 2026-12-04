"""Real-browser inventory grid and rarity visual regression, isolated saved progress."""
import copy
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from polish_support import page_for, create, fixture, saved

OUT=Path(os.environ.get('MARE_INVENTORY_EVIDENCE','/tmp/mare-inventory-visual'))
OUT.mkdir(parents=True,exist_ok=True)
SIZES=[(1440,900,9),(1280,800,9),(1180,800,8),(1024,768,7),(768,900,7),(390,844,6),(360,800,5)]
def select_section(page, section):
    control=page.locator(f'[data-inv-section="{section}"]')
    if control.is_visible():
        control.click()
        page.clock.run_for(100)

def verify_grid(page, columns):
    select_section(page,'bag')
    page.clock.run_for(100)
    result=page.locator('#panelOverlay.inventory-mode .op-grid').evaluate("""e=>{
      const wrap=e.parentElement, item=e.querySelector('.op-item');
      const r=e.getBoundingClientRect(),p=wrap.getBoundingClientRect(),s=item.getBoundingClientRect();
      const gap=parseFloat(getComputedStyle(e).rowGap)||0;
      const cells=[...e.children].map(child=>child.getBoundingClientRect());
      const rows=cells.filter((cell,i)=>!i||cell.top>cells[i-1].top+1);
      return {grid:r.width,wrap:p.width,slotWidth:s.width,slotHeight:s.height,
        fillsHeight:innerWidth>760,gridGap:p.height-r.height,
        rows:innerWidth>760?Math.max(1,Math.floor((r.height+gap)/(s.width+gap))):7,
        rowGap:gap,firstRowGap:s.top-r.top,
        lastRowGap:r.bottom-e.lastElementChild.getBoundingClientRect().bottom,
        packedRows:rows.every((row,i)=>!i||Math.abs(row.top-rows[i-1].bottom-gap)<1.5),
        horizontalOverflow:wrap.scrollWidth-wrap.clientWidth,
        cellsFitWidth:cells.every(cell=>cell.left>=r.left-1&&cell.right<=r.right+1),
        iconFits:[...e.querySelectorAll('.item-icon')].every(i=>getComputedStyle(i).objectFit==='contain'),
        visibleColumns:getComputedStyle(e).gridTemplateColumns.split(' ').length,
        count:e.children.length};
    }""")
    assert result['visibleColumns']==columns,result
    assert result['count']==columns*result['rows'],result
    assert result['grid']/result['wrap']>.9,result
    # V4 keeps square sockets in compact rows. Any unused height is smaller
    # than another complete row, rather than stretching the inter-row gaps.
    assert abs(result['slotWidth']-result['slotHeight'])<1.5,result
    assert result['packedRows'] and abs(result['firstRowGap'])<2,result
    assert result['horizontalOverflow']<=2 and result['cellsFitWidth'],result
    if result['fillsHeight']:
        assert -1<=result['gridGap']<=14,result
        assert -1<=result['lastRowGap']<result['slotHeight']+result['rowGap']+2,result
    assert result['iconFits'],result
    if page.viewport_size['width']>1100:
        tops=page.locator('.op-body-grid > .op-panel').evaluate_all('xs=>xs.map(e=>e.getBoundingClientRect().top)')
        assert max(tops)-min(tops)<2,('desktop panels must share one row',tops)
    frames=page.locator('#panelOverlay.inventory-mode .op-equip-slot.filled')
    assert frames.count()>0
    for i in range(frames.count()):
        background=frames.nth(i).evaluate('e=>getComputedStyle(e).backgroundImage')
        assert 'url(' not in background,(i,background)
    # Check every rarity on both kinds of slot with browser-computed styles.
    # Only temporary DOM classes change; the actual save and game logic do not.
    rarity_styles=page.evaluate("""() => {
      const bag=document.querySelector('#panelOverlay.inventory-mode .op-grid>.op-item:not(.empty)');
      const equipped=document.querySelector('#panelOverlay.inventory-mode .op-equip-slot.filled');
      const rarities=['common','uncommon','rare','epic','legendary','supreme'];
      const initial=[bag.className,equipped.className];
      // The equipment button inherits a global background-color transition.
      // Disable it only during synthetic rarity switches so computed colors
      // reflect the final CSS token rather than a mid-transition frame.
      const savedTransitions=[bag.style.transition,equipped.style.transition];
      bag.style.transition='none';equipped.style.transition='none';
      const alpha=color=>{
        const match=color.match(/^rgba?\\(([^)]+)\\)$/);
        const values=match?match[1].split(',').map(Number):[];
        return values.length===4?values[3]:1;
      };
      try{
        return rarities.map(rarity=>{
          for(const element of [bag,equipped]){
            element.classList.remove(...rarities.map(r=>'rarity-'+r));
            element.classList.add('rarity-'+rarity);
          }
          const backpack=getComputedStyle(bag),equipment=getComputedStyle(equipped);
          const bagArtwork=getComputedStyle(bag,'::before');
          const equipArtwork=getComputedStyle(equipped,'::before');
          return {rarity,bagFrame:bagArtwork.backgroundImage,equipFrame:equipArtwork.backgroundImage,
            bagImage:backpack.backgroundImage,equipImage:equipment.backgroundImage,
            bagColor:getComputedStyle(bag,'::after').backgroundColor,equipColor:getComputedStyle(equipped,'::after').backgroundColor,
            bagAlpha:alpha(getComputedStyle(bag,'::after').backgroundColor),equipAlpha:alpha(getComputedStyle(equipped,'::after').backgroundColor),
            bagOpacity:backpack.opacity,equipOpacity:equipment.opacity,
            bagInset:getComputedStyle(bag,'::after').inset,equipInset:getComputedStyle(equipped,'::after').inset,
            bagMask:bagArtwork.maskComposite,equipMask:equipArtwork.maskComposite,
            bagClip:bagArtwork.maskClip,equipClip:equipArtwork.maskClip,
            bagFrameSize:bagArtwork.backgroundSize,equipFrameSize:equipArtwork.backgroundSize};
        });
      }finally{
        bag.className=initial[0];equipped.className=initial[1];
        bag.style.transition=savedTransitions[0];equipped.style.transition=savedTransitions[1];
      }
    }""")
    rarity_colors={
        'common':(40,40,45),
        'uncommon':(20,55,35),
        'rare':(20,45,75),
        'epic':(50,28,70),
        'legendary':(85,60,18),
        'supreme':(85,28,28),
    }
    for style in rarity_styles:
        expected='/'+style['rarity']+'.png'
        assert expected in style['bagFrame'] and expected in style['equipFrame'],style
        assert style['bagFrame']==style['equipFrame'],style
        assert style['bagImage']=='none' and 'url(' not in style['equipImage'],style
        assert abs(float(style['bagAlpha'])-.70)<.001 and abs(float(style['equipAlpha'])-.70)<.001,style
        rgb=rarity_colors[style['rarity']]
        for key in ['bagColor','equipColor']:
            assert style[key]==f'rgba({rgb[0]}, {rgb[1]}, {rgb[2]}, 0.7)',style
        assert style['bagOpacity']==style['equipOpacity']=='1',style
        assert all(float(value.removesuffix('px').removesuffix('%'))>0 for key in ['bagInset','equipInset'] for value in style[key].split()),style
        assert style['bagMask'].split(', ')==style['equipMask'].split(', ')==['exclude','exclude'],style
        assert 'content-box' in style['bagClip'] and 'content-box' in style['equipClip'],style
        assert style['bagFrameSize']==style['equipFrameSize']=='100% 100%',style
    return result

def verify_equipment_profile(page, viewport_width):
    """Validate actual slot geometry, readable labels, preserved clicks and mobile order."""
    select_section(page,'equipment')
    layout=page.evaluate("""() => {
      const core=document.querySelector('#panelOverlay.inventory-mode .op-character-core');
      const left=core.querySelector('.op-equip-side.left');
      const right=core.querySelector('.op-equip-side.right');
      const avatar=core.querySelector('.op-avatar-column');
      const rect=element=>{
        const r=element.getBoundingClientRect();
        return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};
      };
      const leftSlots=[...left.querySelectorAll('.op-equip-slot')];
      const rightSlots=[...right.querySelectorAll('.op-equip-slot')];
      const slots=[...leftSlots,...rightSlots];
      const icons=slots.map(slot=>{
        const wrap=slot.querySelector('.op-slot-icon');
        const child=wrap?.querySelector('.item-icon');
        if(!child)return null;
        const w=rect(wrap),i=rect(child);
        return {dx:Math.abs(w.x+w.width/2-i.x-i.width/2),
          dy:Math.abs(w.y+w.height/2-i.y-i.height/2),
          width:i.width,frame:rect(slot.querySelector('.op-slot-frame')).width};
      }).filter(Boolean);
      return {
        columns:getComputedStyle(core).gridTemplateColumns.split(' ').length,
        core:rect(core),left:rect(left),right:rect(right),avatar:rect(avatar),
        leftCount:leftSlots.length,rightCount:rightSlots.length,
        leftOrder:leftSlots.map(s=>s.dataset.invSlot),
        rightOrder:rightSlots.map(s=>s.dataset.invSlot),
        labelFontSizes:slots.map(s=>parseFloat(getComputedStyle(s.querySelector('.op-slot-label')).fontSize)),
        labelClipping:slots.filter(s=>s.querySelector('.op-slot-label').scrollWidth>s.querySelector('.op-slot-label').clientWidth+2).map(s=>s.dataset.invSlot),
        slotWidths:slots.map(s=>rect(s).width),
        slotHeights:slots.map(s=>rect(s).height),
        labelOverlaps:slots.filter(s=>rect(s.querySelector('.op-slot-label')).y<rect(s.querySelector('.op-slot-frame')).bottom-1).map(s=>s.dataset.invSlot),
        icons,
        buttonsIntact:slots.every(s=>s.tagName==='BUTTON'&&s.hasAttribute('data-inv-slot')),
        profileToggle:!!document.querySelector('#invHideProfile')
      };
    }""")
    assert layout['leftCount']==5 and layout['rightCount']==6,layout
    assert layout['leftOrder']==['head','necklace','coat','legs','boots'],layout
    assert layout['rightOrder']==['weapon','cloak','gloves','ring','belt','charm'],layout
    assert layout['buttonsIntact'] and layout['profileToggle'],layout
    assert min(layout['labelFontSizes'])>=10,layout
    assert not layout['labelClipping'],layout
    assert not layout['labelOverlaps'],layout
    assert min(layout['slotWidths'])>=54 and min(layout['slotHeights'])>=54,layout
    assert page.locator('.op-fruit-equipped [data-inv-slot=akuma_no_mi]').count()==1
    assert page.locator('#panelOverlay [data-inv-slot]').count()==12
    assert layout['icons'] and all(i['dx']<=4 and i['dy']<=4 for i in layout['icons']),layout
    # HD composition keeps equipment flanking the avatar on every viewport.
    assert layout['columns']==3,layout
    assert layout['left']['right']<=layout['avatar']['x']+2,layout
    assert layout['avatar']['right']<=layout['right']['x']+2,layout
    if viewport_width<=760:
        # The equipment region scrolls independently. The last fruit slot must
        # remain fully reachable, not merely exist below its clipping boundary.
        page.screenshot(path=str(OUT/f'inventory-equipment-{viewport_width}.png'))
        fruit=page.locator('.op-fruit-equipped')
        fruit.scroll_into_view_if_needed()
        page.clock.run_for(100)
        access=fruit.evaluate("""e=>{
          const panel=e.closest('.op-character-panel'),r=e.getBoundingClientRect();
          const p=panel.getBoundingClientRect(),bar=document.querySelector('.op-topbar').getBoundingClientRect();
          const shell=e.closest('.op-inventory-shell').getBoundingClientRect(),body=document.querySelector('#dialogBody').getBoundingClientRect();
          return {top:r.top,bottom:r.bottom,panelTop:p.top,panelBottom:p.bottom,
            barBottom:bar.bottom,viewport:innerHeight,scrollTop:panel.scrollTop,
            scrollHeight:panel.scrollHeight,clientHeight:panel.clientHeight,
            shellHeight:shell.height,bodyHeight:body.height,
            overflow:getComputedStyle(panel).overflowY};
        }""")
        assert abs(access['shellHeight']-access['bodyHeight'])<=2,access
        assert access['top']>=max(access['panelTop'],access['barBottom'])-1,access
        assert access['bottom']<=min(access['panelBottom'],access['viewport'])+1,access
        fruit.locator('[data-inv-slot=akuma_no_mi]').click(trial=True)
        page.screenshot(path=str(OUT/f'inventory-equipment-end-{viewport_width}.png'))
        layout['fruitAccess']=access
    # Clicking the existing equipment button still selects an item and does not mutate saves.
    filled=page.locator('#panelOverlay.inventory-mode .op-equip-slot.filled')
    assert filled.count()>0
    target=filled.first.get_attribute('data-inv-slot')
    filled.first.click()
    assert page.locator(f'#panelOverlay.inventory-mode .op-equip-slot.selected[data-inv-slot="{target}"]').count()==1
    return layout

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROME_PATH'))
    c,q=page_for(browser)
    base=create(q);c.close()
    data=fixture(base)
    data['inventory']=[
       {'id':f'grid-{i}','def':i%33,'level':1,'plus':0,'locked':False,'obtainedAt':i+30,
        'origin':'Teste visual isolado'} for i in range(119)]
    results=[]
    for width,height,columns in SIZES:
        c,q=page_for(browser,copy.deepcopy(data),(width,height))
        keys=('inventory','equipment','gold','materials','potions','attributes','classId','factionId')
        # Persist the loaded legacy fixture before comparing UI-only interactions.
        q.evaluate("window.dispatchEvent(new Event('beforeunload'))")
        initial=saved(q)
        before={key:initial.get(key) for key in keys}
        q.locator('#mainMenu [data-panel=inventory]').click()
        try:
            r=verify_grid(q,columns)
            equipment=verify_equipment_profile(q,width)
        except AssertionError:
            q.screenshot(path=str(OUT/f'inventory-failure-{width}.png'),full_page=True)
            raise
        select_section(q,'bag')
        q.locator('.op-grid .op-item:not(.empty)').first.click()
        assert q.locator('.op-grid .op-item.selected').count()==1
        q.screenshot(path=str(OUT/f'inventory-{width}.png'),full_page=True)
        assert {key:saved(q).get(key) for key in keys}==before,'UI changed persistent inventory/equipment data'
        results.append({'size':[width,height],'columns':columns,'grid':r,'equipment':equipment})
        c.close()
    # Responsive pagination keeps the previously first visible item on its new page.
    c,q=page_for(browser,copy.deepcopy(data),(1440,900))
    q.locator('#mainMenu [data-panel=inventory]').click()
    previous_page_size=verify_grid(q,9)['count']
    q.locator('.op-pagination [data-inv-page="1"]').first.click()
    first_item=q.locator('.op-grid [data-item]').first.get_attribute('data-item')
    q.set_viewport_size({'width':390,'height':844})
    select_section(q,'bag')
    q.wait_for_function("document.querySelectorAll('#panelOverlay .op-grid > .op-item').length===42")
    verify_grid(q,6)
    assert q.locator(f'.op-pagination [data-inv-page="{previous_page_size//42}"].active').count()==1
    assert q.locator(f'.op-grid [data-item="{first_item}"]').count()==1
    q.screenshot(path=str(OUT/'inventory-after-resize-390.png'),full_page=True)
    c.close();browser.close()
    (OUT/'results.json').write_text(json.dumps(results,indent=2),encoding='utf-8')
    print('Inventory grid desktop/tablet/mobile and resize: passed',flush=True)

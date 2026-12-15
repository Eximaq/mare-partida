'use strict';
const assert=require('node:assert/strict');

async function checkVoyageHeader(page){
 const header=page.locator('#panelOverlay.voyage-hd-mode .dialog-header');
 const layout=await header.evaluate(el=>{
  const rect=selector=>el.querySelector(selector).getBoundingClientRect();
  const help=el.querySelector('.kaizoku-context-help');
  const bounds=el.getBoundingClientRect();
  const buttons=['#expeditionBack','.kaizoku-context-help','#closePanel'].map(rect);
  const title=el.querySelector('#dialogTitle');
  const lines=Math.round(title.offsetHeight/parseFloat(getComputedStyle(title).lineHeight));
  const height=bounds.height;
  help.style.setProperty('display','none','important');
  const withoutHelp=el.getBoundingClientRect().height;
  help.style.removeProperty('display');
  return {
   height,withoutHelp,lines,
   aligned:buttons.every(r=>Math.abs(r.top+r.height/2-buttons[2].top-buttons[2].height/2)<2),
   separate:buttons[0].right<=buttons[1].left+1&&buttons[1].right<=buttons[2].left+1&&buttons[2].right<=bounds.right+1,
   rows:getComputedStyle(el).gridTemplateRows.split(' ').length,
   expected:el.querySelector('#voyageRegionTabs')?2:1
  };
 });
 const label='Cabeçalho de viagem a '+page.viewportSize().width+'px '+JSON.stringify(layout);
 assert(layout.aligned&&layout.separate,label);
 assert(layout.lines<=2,label);
 assert.equal(layout.rows,layout.expected,label);
 assert.equal(layout.height,layout.withoutHelp,label);
}
module.exports={checkVoyageHeader};

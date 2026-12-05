'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const headingViewports = [{width:1440,height:900}, {width:390,height:844}, {width:320,height:780}];

// Inspect the rendered face and each line, so a fallback font or a wrapped title
// hidden behind the close button cannot pass on CSS declarations alone.
async function assertHudHeading(page, {name, header, title, close, dialog, text, out, info}) {
  await page.locator(title).waitFor({state:'visible'});
  await page.evaluate(() => document.fonts.ready);
  fs.mkdirSync(out, {recursive:true});
  await page.screenshot({path:path.join(out, `heading-${name}-${page.viewportSize().width}.png`), animations:'disabled'});
  const cdp = await page.context().newCDPSession(page);
  let fonts, infoFonts;
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const {root} = await cdp.send('DOM.getDocument');
    const {nodeId} = await cdp.send('DOM.querySelector', {nodeId:root.nodeId, selector:title});
    ({fonts} = await cdp.send('CSS.getPlatformFontsForNode', {nodeId}));
    if (info) {
      const body = await cdp.send('DOM.querySelector', {nodeId:root.nodeId, selector:info});
      infoFonts = (await cdp.send('CSS.getPlatformFontsForNode', {nodeId:body.nodeId})).fonts;
    }
  } finally { await cdp.detach(); }
  assert(fonts.some(font => font.isCustomFont && font.glyphCount > 0 && /bitter/i.test(font.familyName)),
    `${name}: heading must render the local Bitter face; actual faces: ${JSON.stringify(fonts)}`);
  if (info) assert(infoFonts.some(font => font.isCustomFont && font.glyphCount > 0 && /barlow/i.test(font.familyName)),
    `${name}: informational copy keeps the local Barlow face: ${JSON.stringify(infoFonts)}`);
  const result = await page.evaluate(({header, title, close, dialog}) => {
    const heading = document.querySelector(header), label = document.querySelector(title);
    const box = heading.getBoundingClientRect(), windowBox = document.querySelector(dialog).getBoundingClientRect();
    const obstacles = [...heading.querySelectorAll('button, .gv-wallet, .war-clock, .op-top-actions kbd')]
      .map(node => node.getBoundingClientRect()).filter(rect => rect.width && rect.height);
    obstacles.push(document.querySelector(close).getBoundingClientRect());
    const contains = (outer, inner) => inner.left >= outer.left - 1 && inner.right <= outer.right + 1 && inner.top >= outer.top - 1 && inner.bottom <= outer.bottom + 1;
    const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    const lines = [], walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      const range = document.createRange(); range.selectNodeContents(walker.currentNode);
      for (const rect of range.getClientRects()) if (rect.width && rect.height) lines.push(rect);
    }
    const decorations = [];
    for (const node of [document.querySelector(dialog), heading, ...heading.querySelectorAll('*')]) {
      const rect = node.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      for (const pseudo of [null, '::before', '::after']) {
        const style = getComputedStyle(node, pseudo);
        if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity === 0 ||
          (pseudo && (style.content === 'none' || style.content === 'normal' || parseFloat(style.width) === 0 || parseFloat(style.height) === 0))) continue;
        decorations.push([style.backgroundImage, style.maskImage, style.content, !pseudo && node.getAttribute('src')].join(' '));
      }
    }
    return {
      rendered:label.innerText.trim().replace(/\s+/g, ' '), semantic:label.textContent.trim().replace(/\s+/g, ' '),
      weight:getComputedStyle(label).fontWeight, decorations,
      lines:lines.map(rect => ({x:rect.x,y:rect.y,width:rect.width,height:rect.height})),
      readable:lines.length > 0 && lines.every(rect => contains(box, rect) && contains(windowBox, rect) &&
        contains({left:0,top:0,right:innerWidth,bottom:innerHeight}, rect) && obstacles.every(obstacle => !intersects(rect, obstacle))),
      fits:windowBox.left >= -1 && windowBox.right <= innerWidth + 1 && heading.scrollWidth <= heading.clientWidth + 1,
    };
  }, {header, title, close, dialog});
  assert.equal(result.weight, '600', `${name}: heading uses the approved 600 weight`);
  assert.equal(result.semantic, text, `${name}: visual capitals preserve the semantic label`);
  assert.equal(result.rendered, text.toLocaleUpperCase('pt-BR'), `${name}: title is visually uppercase`);
  assert(result.decorations.some(value => value.includes('assets/ui/headers/vela-de-bordo.svg')), `${name}: the approved sail must be visible in the heading`);
  assert(!result.decorations.some(value => /header-compass\.png|(?:war-v4|rebrand-v4)\/compass\.webp/.test(value)), `${name}: the old central ornament must not paint, including pseudo-elements`);
  assert(!result.decorations.some(value => /\/(?:war-v4|rebrand-v4)\/anchor\.webp/.test(value)), `${name}: the sail must replace the old heading anchor`);
  assert(result.readable && result.fits, `${name}: every title line must fit without crossing heading controls: ${JSON.stringify(result)}`);
  assert(await page.evaluate(async () => {
    const image = new Image(); image.src = 'assets/ui/headers/vela-de-bordo.svg';
    await image.decode(); return image.naturalWidth > 0 && image.naturalHeight > 0;
  }), `${name}: the painted sail resource must decode`);
}

module.exports = {assertHudHeading, headingViewports};

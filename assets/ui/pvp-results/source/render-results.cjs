/**
 * Kaizoku Idle PvP result animation export.
 * Original title art: OpenAI image_gen; prompts and provenance in manifest.json.
 * Requires Node.js, @napi-rs/canvas and ImageMagick. No remote requests.
 * Run: node render-results.cjs
 */
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { execFileSync } = require('node:child_process');
const dependencyRoot = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
const runtimeRequire = dependencyRoot
  ? createRequire(path.join(dependencyRoot, 'package.json'))
  : require;
const { createCanvas, loadImage } = runtimeRequire('@napi-rs/canvas');

const ROOT = path.join(__dirname, '..');
const WIDTH = 768;
const HEIGHT = 336;
const FPS = 20;
const FRAMES = 60;
const MATTE = [8, 12, 16];
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const easeOutCubic = x => 1 - Math.pow(1 - clamp(x), 3);
function seeded(seed) {
  return () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };
}
function star(ctx, x, y, size, color) {
  x = Math.round(x); y = Math.round(y); size = Math.max(1, Math.round(size));
  ctx.fillStyle = color;
  ctx.fillRect(x - size, y, size * 2 + 1, 1);
  ctx.fillRect(x, y - size, 1, size * 2 + 1);
  if (size > 2) ctx.fillRect(x - 1, y - 1, 3, 3);
}
function prepareBinaryAlpha(ctx) {
  // GIF only supports one transparent palette entry. Preserve the pixel-art
  // silhouette while matting antialias pixels for the dark in-game overlay.
  const frame = ctx.getImageData(0, 0, WIDTH, HEIGHT);
  const d = frame.data;
  for (let i=0; i<d.length; i+=4) {
    const a = d[i+3] / 255;
    if (a < 0.22) { d[i] = d[i+1] = d[i+2] = d[i+3] = 0; continue; }
    if (a < 1) {
      d[i] = Math.round(d[i] * a + MATTE[0] * (1-a));
      d[i+1] = Math.round(d[i+1] * a + MATTE[1] * (1-a));
      d[i+2] = Math.round(d[i+2] * a + MATTE[2] * (1-a));
    }
    d[i+3] = 255;
  }
  ctx.putImageData(frame, 0, 0);
}
async function render(kind) {
  const art = await loadImage(path.join(__dirname, 'originals', `${kind}-source.png`));
  const canvas = createCanvas(WIDTH, HEIGHT);
  const ctx = canvas.getContext('2d');
  const layer = createCanvas(WIDTH, HEIGHT);
  const lc = layer.getContext('2d');
  const frameRoot = path.join(__dirname, '.frames', kind);
  fs.mkdirSync(frameRoot, {recursive:true});
  const random = seeded(kind === 'victory' ? 78617 : 49023);
  const particles = Array.from({length:kind === 'victory' ? 30 : 26}, (_, i) => ({
    x: 35 + random() * (WIDTH-70),
    y: kind === 'victory' ? 88 + random() * 218 : 28 + random() * 185,
    born: .18 + random() * 1.15,
    life: .8 + random() * 1.05,
    speed: kind === 'victory' ? 20 + random() * 30 : 18 + random() * 33,
    drift: (random()-.5) * 22,
    size: 1 + random() * 3,
    gold: i % 3 === 0,
  }));
  const artWidth = 700;
  const artHeight = artWidth * art.height / art.width;
  const baselineFrame=kind==='victory' ? 8 : 12;
  const baseCanvas=createCanvas(WIDTH,HEIGHT);
  const bc=baseCanvas.getContext('2d');
  bc.imageSmoothingEnabled=true;
  bc.imageSmoothingQuality='high';
  bc.drawImage(art,(WIDTH-artWidth)/2,(HEIGHT-artHeight)/2,artWidth,artHeight);
  fs.writeFileSync(path.join(ROOT,`${kind}.png`),baseCanvas.toBuffer('image/png'));
  prepareBinaryAlpha(bc);
  const basePixels=bc.getImageData(0,0,WIDTH,HEIGHT).data;
  const encodeArgs=['-delay','5'];
  for (let f=0; f<FRAMES; f++) {
    const t=f/FPS;
    ctx.clearRect(0,0,WIDTH,HEIGHT);
    lc.clearRect(0,0,WIDTH,HEIGHT);
    let scale=1, dy=0, shade=0;
    if (kind === 'victory') {
      const p=clamp(t/.4);
      const back=1+2.3*Math.pow(p-1,3)+1.3*Math.pow(p-1,2);
      scale=.86+.14*back;
      dy=14*(1-easeOutCubic(t/.4));
      shade=.23*(1-easeOutCubic(t/.3));
    } else {
      scale=1+.035*(1-easeOutCubic(t/.6));
      dy=-12*(1-easeOutCubic(t/.6));
    }
    lc.imageSmoothingEnabled=true;
    lc.imageSmoothingQuality='high';
    lc.drawImage(art,(WIDTH-artWidth*scale)/2,(HEIGHT-artHeight*scale)/2+dy,artWidth*scale,artHeight*scale);
    if (shade>0) {
      lc.globalCompositeOperation='source-atop';
      lc.fillStyle=`rgba(0,0,0,${shade})`;
      lc.fillRect(0,0,WIDTH,HEIGHT);
    }
    if (kind === 'victory' && t>.5 && t<1.55) {
      const center=-60+(t-.5)/1.05*(WIDTH+120);
      lc.globalCompositeOperation='source-atop';
      const gradient=lc.createLinearGradient(center-60,0,center+60,0);
      gradient.addColorStop(0,'rgba(230,255,190,0)');
      gradient.addColorStop(.47,'rgba(230,255,190,.08)');
      gradient.addColorStop(.5,'rgba(246,255,216,.55)');
      gradient.addColorStop(.56,'rgba(230,255,190,.13)');
      gradient.addColorStop(1,'rgba(230,255,190,0)');
      lc.fillStyle=gradient;
      lc.fillRect(0,0,WIDTH,HEIGHT);
    }
    if (kind === 'defeat' && t>.65 && t<1.0) {
      lc.globalCompositeOperation='source-atop';
      lc.fillStyle=`rgba(100,6,20,${.12 * (1-clamp((t-.65)/.35))})`;
      lc.fillRect(0,0,WIDTH,HEIGHT);
    }
    lc.globalCompositeOperation='source-over';
    ctx.drawImage(layer,0,0);
    for (const p of particles) {
      if(f<=baselineFrame) continue;
      const age=t-p.born;
      if(age<0 || age>p.life) continue;
      const phase=age/p.life;
      const power=Math.sin(Math.PI*phase);
      const x=p.x+p.drift*age;
      const y=p.y+(kind==='victory' ? -1 : 1)*p.speed*age;
      if(kind==='victory') {
        const color=p.gold ? (power>.55 ? '#fbe8a3':'#ad944c') : (power>.55 ? '#b9ffba':'#54b581');
        star(ctx,x,y,p.size*power,color);
        if(power>.7) star(ctx,x,y,1,'#f6ffdf');
      } else {
        const s=Math.max(1,Math.round(p.size*.7*power));
        ctx.fillStyle=p.gold ? '#74655a' : '#4c3d41';
        ctx.fillRect(Math.round(x),Math.round(y),s,s);
      }
    }
    if(kind==='victory' && t>.9 && t<2.45) {
      for(const glint of [{x:118,y:160,at:1.0},{x:625,y:147,at:1.5},{x:384,y:56,at:1.85}]) {
        const life=(t-glint.at)/.55;
        if(life>0 && life<1) star(ctx,glint.x,glint.y,6*Math.sin(Math.PI*life),'#fff9c9');
      }
    }
    prepareBinaryAlpha(ctx);
    fs.writeFileSync(path.join(frameRoot,`${String(f).padStart(3,'0')}.png`),canvas.toBuffer('image/png'));
    if(f<=baselineFrame) {
      // Intro clears the prior frame. One final baseline remains below all
      // later effects, which restore it after their own 50 ms presentation.
      encodeArgs.push('(','-dispose',f===baselineFrame ? 'None':'Background',path.join(frameRoot,`${String(f).padStart(3,'0')}.png`),'-repage',`${WIDTH}x${HEIGHT}+0+0`,')');
    } else {
      const current=ctx.getImageData(0,0,WIDTH,HEIGHT);
      let minX=WIDTH,minY=HEIGHT,maxX=0,maxY=0;
      for(let y=0;y<HEIGHT;y++) for(let x=0;x<WIDTH;x++) {
        const i=(y*WIDTH+x)*4;
        const d=current.data;
        if(d[i]===basePixels[i] && d[i+1]===basePixels[i+1] && d[i+2]===basePixels[i+2] && d[i+3]===basePixels[i+3]) {
          d[i+3]=0;
        } else {
          minX=Math.min(minX,x); minY=Math.min(minY,y);
          maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
        }
      }
      ctx.putImageData(current,0,0);
      if(minX===WIDTH) {minX=0;minY=0;maxX=0;maxY=0;}
      const crop=createCanvas(maxX-minX+1,maxY-minY+1);
      crop.getContext('2d').drawImage(canvas,minX,minY,maxX-minX+1,maxY-minY+1,0,0,maxX-minX+1,maxY-minY+1);
      const patch=path.join(frameRoot,`patch-${String(f).padStart(3,'0')}.png`);
      fs.writeFileSync(patch,crop.toBuffer('image/png'));
      encodeArgs.push('(','-dispose','Previous',patch,'-repage',`${WIDTH}x${HEIGHT}+${minX}+${minY}`,')');
    }
  }
  // Previous disposal allows transparent sparkles to move without leaving
  // trails or repeatedly storing the complete 700 px textured illustration.
  encodeArgs.push('-dither','None','-colors','256','-loop','1',path.join(ROOT,`${kind}.gif`));
  execFileSync('magick',encodeArgs,{stdio:'inherit'});
  console.log(JSON.stringify({kind,width:WIDTH,height:HEIGHT,frames:FRAMES,durationSeconds:FRAMES/FPS,bytes:fs.statSync(path.join(ROOT,`${kind}.gif`)).size,playOnce:true}));
}
(async()=>{await render('victory');await render('defeat');})().catch(error=>{console.error(error);process.exitCode=1;});

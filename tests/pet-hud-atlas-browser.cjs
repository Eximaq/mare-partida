'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.PET_HUD_QA_OUT||path.join(root,'../pets-qa'));
const html=`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Mascotes — equivalência dos atlas</title><style>
body{font:16px system-ui;background:#101c2a;color:#eef4fb;margin:20px}h1{font-size:24px}p{color:#bbcedf}
main{display:grid;grid-template-columns:repeat(auto-fit,minmax(265px,1fr));gap:12px}article{border:1px solid #627084;border-radius:8px;padding:12px;background:#172738}
h2{font-size:17px;margin:0 0 8px}section{display:flex;gap:12px;justify-content:center}figure{margin:0}canvas{display:block;width:104px;height:88px;image-rendering:pixelated;background:#253c4a}figcaption{text-align:center;font-size:12px;margin-top:5px}
</style><h1>Mascotes · pixels nativos preservados</h1><p id="status">Verificando…</p><main></main><script src="/pet-renderer.js"></script>`;
const types={'.js':'text/javascript','.json':'application/json','.webp':'image/webp'};
const server=http.createServer((req,res)=>{
 const relative=new URL(req.url,'http://localhost').pathname;
 if(relative==='/'){res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html);return;}
 const file=path.resolve(root,'.'+relative);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 fs.mkdirSync(out,{recursive:true});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}}),errors=[],failed=[];
  page.on('pageerror',error=>errors.push(error.message));page.on('response',response=>{if(response.status()>=400)failed.push(response.url());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/');
  const result=await page.evaluate(async()=>{
   const manifest=await fetch('/prototypes/pets-hd/manifest.json').then(r=>r.json()),api=MarePetRenderer.create(),rows=[];
   const canonical=id=>({'den-den-mushi':'den_den_mushi','dugongo-kung-fu':'kung_fu_dugong'})[id]||id;
   const image=url=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=url;});
   let verified=0,scaledVerified=0,maxDecoded=0;
   const before=document.createElement('canvas'),after=document.createElement('canvas');
   before.width=after.width=manifest.cell[0];before.height=after.height=manifest.cell[1];
   const a=before.getContext('2d',{willReadFrequently:true}),b=after.getContext('2d',{willReadFrequently:true});
   const hudBefore=document.createElement('canvas'),hudAfter=document.createElement('canvas');
   hudBefore.width=hudAfter.width=280;hudBefore.height=hudAfter.height=240;
   const ha=hudBefore.getContext('2d',{willReadFrequently:true}),hb=hudAfter.getContext('2d',{willReadFrequently:true});
   ha.imageSmoothingEnabled=hb.imageSmoothingEnabled=false;
   for(const pet of manifest.pets){
    const id=canonical(pet.id);let frames=0;
    const article=document.createElement('article'),heading=document.createElement('h2'),section=document.createElement('section');
    heading.textContent=pet.name;article.append(heading,section);document.querySelector('main').append(article);
    for(const [action,clip]of Object.entries(pet.clips)){
     if(!await api.prepare(id,{move:action==='move',gesture:action==='gesture'}))throw Error('prepare failed '+id+'/'+action);
     maxDecoded=Math.max(maxDecoded,api.snapshot().decodedBytes);
     const sheet=await image('/prototypes/pets-hd/'+clip.file);
     for(let d=0;d<4;d++)for(let frame=0;frame<clip.frames;frame++){
      a.clearRect(0,0,before.width,before.height);b.clearRect(0,0,after.width,after.height);
      a.drawImage(sheet,(frame%clip.cols)*manifest.cell[0],(d*clip.rowsPerDirection+Math.floor(frame/clip.cols))*manifest.cell[1],...manifest.cell,0,0,...manifest.cell);
      const drawn=api.drawPreview(b,id,{x:manifest.anchor[0],y:manifest.anchor[1],size:2*Math.max(64,pet.nominalWorldHeight*2),
       action,direction:manifest.directions[d],seconds:(frame+.1)/manifest.fps});
      if(!drawn)throw Error('draw failed '+id+'/'+action);
      const left=a.getImageData(0,0,before.width,before.height).data,right=b.getImageData(0,0,after.width,after.height).data;
      for(let i=0;i<left.length;i++)if(left[i]!==right[i])throw Error('pixel mismatch '+id+'/'+action+'/'+d+'/'+frame+' byte '+i);
      frames++;verified++;
      if(frame===0||frame===Math.floor(clip.frames/2)||frame===clip.frames-1){
       ha.clearRect(0,0,280,240);hb.clearRect(0,0,280,240);
       const scale=384/(2*Math.max(64,pet.nominalWorldHeight*2));
       ha.drawImage(sheet,(frame%clip.cols)*208,(d*clip.rowsPerDirection+Math.floor(frame/clip.cols))*176,208,176,
        140-104*scale,206.4-150*scale,208*scale,176*scale);
       api.drawPreview(hb,id,{x:140,y:206.4,size:384,action,direction:manifest.directions[d],seconds:(frame+.1)/24});
       const hleft=ha.getImageData(0,0,280,240).data,hright=hb.getImageData(0,0,280,240).data;
       for(let i=0;i<hleft.length;i++)if(hleft[i]!==hright[i])throw Error('HUD pixel mismatch '+id+'/'+action+'/'+d+'/'+frame+' byte '+i);
       scaledVerified++;
      }
      if(action==='move'&&d===2&&frame===Math.floor(clip.frames/2))for(const [canvas,label]of [[before,'Original'],[after,'Atlas compacto']]){
       const figure=document.createElement('figure'),view=document.createElement('canvas'),caption=document.createElement('figcaption');
       view.width=before.width;view.height=before.height;view.getContext('2d').drawImage(canvas,0,0);caption.textContent=label;
       figure.append(view,caption);section.append(figure);
      }
     }
    }
    rows.push({id,frames});
   }
   document.getElementById('status').textContent=verified.toLocaleString('pt-BR')+' quadros conferidos · mesmo tamanho, pivô e tempo';
   return {verified,scaledVerified,rows,maxDecoded,snapshot:api.snapshot()};
  });
  assert.equal(result.verified,4468);assert.equal(result.scaledVerified,360);assert.equal(result.snapshot.hudAtlases,'compact');assert.equal(result.snapshot.failed,0);
  await page.screenshot({path:path.join(out,'hud-atlas-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await page.screenshot({path:path.join(out,'hud-atlas-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);
  const report={...result,viewports:[[1280,900],[390,844]],errors,failed};fs.writeFileSync(path.join(out,'hud-browser.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report));
 }finally{await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});

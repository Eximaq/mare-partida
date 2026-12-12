#!/usr/bin/env node
'use strict';
// Build adaptive, opaque RGB parameter atlases from the shared aura recipe.
// Usage: node tools/build_body_aura_materials.cjs [--output DIR] [--check]
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const ROOT=path.resolve(__dirname,'..');
const recipePath=path.join(ROOT,'fruit-body-aura-material.js');
const material=require(recipePath);
const argv=process.argv.slice(2);
let output=path.join(ROOT,'assets','akuma','body-aura-v2'),check=false;
for(let i=0;i<argv.length;i++) {
  if(argv[i]==='--output'&&argv[i+1])output=path.resolve(argv[++i]);
  else if(argv[i]==='--check')check=true;
  else throw Error('Unknown or incomplete option: '+argv[i]);
}
const sha=(data)=>crypto.createHash('sha256').update(data).digest('hex');
const python=process.env.PYTHON||'python3';
const manifestPath=path.join(output,'manifest.json');
const inspectPython=String.raw`
import sys,json,hashlib
from PIL import Image,features
import PIL
image=Image.open(sys.argv[1])
image.load()
rgba=image.convert('RGBA')
print(json.dumps({'width':image.width,'height':image.height,'rgbSha256':hashlib.sha256(image.convert('RGB').tobytes()).hexdigest(),'opaque':rgba.getextrema()[3]==(255,255),'pillow':PIL.__version__,'libwebp':features.version('webp')}))
`;
function runPython(code,args) {
  const r=spawnSync(python,['-c',code,...args],{encoding:'utf8',maxBuffer:1024*1024});
  if(r.status!==0)throw Error((r.stderr||r.stdout||'Python encoder failed').trim());
  return JSON.parse(r.stdout);
}
if(check) {
  const manifest=JSON.parse(fs.readFileSync(manifestPath,'utf8'));
  if(manifest.recipeSha256!==sha(fs.readFileSync(recipePath)))throw Error('Recipe differs from the atlas manifest');
  for(const e of manifest.entries) {
    const file=path.join(output,e.file),bytes=fs.readFileSync(file),decoded=runPython(inspectPython,[file]);
    if(bytes.length!==e.bytes||sha(bytes)!==e.sha256||decoded.rgbSha256!==e.rgbSha256||decoded.width!==e.width||decoded.height!==e.height||!decoded.opaque)throw Error('Invalid aura material: '+e.id);
  }
  console.log(JSON.stringify({checked:manifest.entries.length,format:manifest.format,bytes:manifest.totals.bytes}));
  process.exit(0);
}
fs.mkdirSync(output,{recursive:true});
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'kaizoku-body-aura-materials-'));
const manifest={version:1,format:'webp-lossless-opaque-rgb-parameters',recipeSha256:sha(fs.readFileSync(recipePath)),generatorSha256:sha(fs.readFileSync(__filename)),period:material.period,fps:material.fps,frames:material.frames,stepX:material.stepX,stepY:material.stepY,fieldOrigin:{x:0,y:-18},filter:'bilinear',channels:3,entries:[],totals:{bytes:0,decodedRGBBytes:0,decodedRGBABytes:0}};
const encodePython=String.raw`
import sys,json,hashlib
from PIL import Image,features
import PIL
raw=open(sys.argv[1],'rb').read()
width,height=int(sys.argv[3]),int(sys.argv[4])
image=Image.frombytes('RGB',(width,height),raw)
image.save(sys.argv[2],format='WEBP',lossless=True,quality=100,method=6,exact=True)
decoded=Image.open(sys.argv[2]).convert('RGB')
if decoded.tobytes()!=raw:
    raise RuntimeError('RGB payload was modified by the WebP round-trip')
print(json.dumps({'rgbSha256':hashlib.sha256(raw).hexdigest(),'pillow':PIL.__version__,'libwebp':features.version('webp')}))
`;
try {
  for(const id of material.ids) {
    const atlas=material.generateAtlas(id,material.stepX,material.stepY);
    const name=id+'.webp',rawPath=path.join(temp,id+'.rgb'),file=path.join(output,name);
    fs.writeFileSync(rawPath,atlas.data);
    const info=runPython(encodePython,[rawPath,file,String(atlas.width),String(atlas.height)]);
    const bytes=fs.readFileSync(file);
    const entry={id,file:name,bytes:bytes.length,sha256:sha(bytes),rgbSha256:info.rgbSha256,width:atlas.width,height:atlas.height,fw:atlas.fw,fh:atlas.fh,cols:atlas.cols,rows:atlas.rows,frames:atlas.frames,channels:3,decodedRGBBytes:atlas.width*atlas.height*3,decodedRGBABytes:atlas.width*atlas.height*4,opaque:true};
    manifest.encoder={format:'WEBP',lossless:true,quality:100,method:6,exact:true,pillow:info.pillow,libwebp:info.libwebp};
    manifest.entries.push(entry);manifest.totals.bytes+=entry.bytes;manifest.totals.decodedRGBBytes+=entry.decodedRGBBytes;manifest.totals.decodedRGBABytes+=entry.decodedRGBABytes;
    fs.unlinkSync(rawPath);console.log(JSON.stringify({id,bytes:entry.bytes,width:entry.width,height:entry.height,rgbEqual:true}));
  }
  fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2)+'\n');
  console.log(JSON.stringify({manifest:manifestPath,totals:manifest.totals}));
} finally {fs.rmSync(temp,{recursive:true,force:true});}

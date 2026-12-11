'use strict';
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createCanvas,loadImage,Image}=require('@napi-rs/canvas');
// This diagnostic exercises real pixels, not browser layout or network.
const root=path.resolve(__dirname,'..'),out=path.resolve(process.env.MARE_SKILL_NATIVE_OUTPUT||path.join(root,'artifacts','skill-remake-native'));
fs.mkdirSync(out,{recursive:true});
const file=path.join(root,'tests/skill-remake-browser.cjs'),text=fs.readFileSync(file,'utf8');
const prefix=text.slice(0,text.indexOf('\n(async()=>{'));
const source=vm.runInNewContext(prefix+'\n;({modules,sourceCounts})',{require,__dirname:path.dirname(file),process,console});
const mutate=process.env.VFX_MUTATE_ANCHORS==='1',suffix=mutate?'-anchor-mutation':'';
const start=text.indexOf('const result=await page.evaluate(')+'const result=await page.evaluate('.length,end=text.indexOf('},sourceCounts);',start)+1;
const fn=mutate?text.slice(start,end).replace('for(const [id,clip]of Object.entries(manifest.clips)){','for(const [id,clip]of []){'):text.slice(start,end);
function node(tag){return {tag,id:'',style:{},children:[],append(...children){this.children.push(...children);},insertBefore(element){this.children.unshift(element);},prepend(element){this.children.unshift(element);}};}
(async()=>{
 for(const width of (mutate?[1280]:[1280,390])){
  const body=node('body'),main=node('main'),probe=createCanvas(360,300);body.append(main);
  const document={body,documentElement:{scrollWidth:width},createElement(tag){if(tag==='canvas'){const c=createCanvas(1,1);c.style={};return c;}return node(tag);},querySelector(selector){if(selector==='#probe')return probe;if(selector==='main'||selector==='body > main')return main;return null;}};
  const scope={console,Image,document,innerWidth:width,performance:{now:()=>0,getEntriesByType:()=>[]},setTimeout,clearTimeout};
  vm.createContext(scope);
  for(const module of source.modules){let code=fs.readFileSync(path.join(root,module),'utf8');if(mutate&&module==='hoya-system.js')code=code.replace("const groundY=y+(kind==='summoner'?38:height/2);",'const groundY=y;');if(mutate&&module==='rank-c-expansion.js')code=code.replace("const groundOffset=['revolution','deposition'].includes(kind)?height/2:0;",'const groundOffset=0;');vm.runInContext(code,scope,{filename:module});}
  const api=scope.MareSkillRemake;
  scope.MareSkillRemake=api.createRenderer({manifest:scope.MARE_SKILL_REMAKE_MANIFEST,loadImage:asset=>loadImage(path.join(root,asset)),createCanvas});
  const result=await vm.runInContext('('+fn+')',scope)(source.sourceCounts);
  result.kind=mutate?'native-canvas-mutation-canary-not-browser':'native-canvas-fixture-not-browser';result.layoutVerified=false;result.networkVerified=false;result.overflow=null;
  fs.writeFileSync(path.join(out,'native-canvas'+suffix+'-'+width+'.json'),JSON.stringify(result,null,2));
  const section=body.children.find(n=>n.id==='anchor-section'),gallery=section.children.find(n=>n.id==='anchor-gallery');
  const sheet=createCanvas(720,1320),c=sheet.getContext('2d');c.fillStyle='#111820';c.fillRect(0,0,720,1320);c.font='16px sans-serif';
  gallery.children.forEach((article,i)=>{const x=(i%2)*360,y=Math.floor(i/2)*330;c.fillStyle='#e2c38a';c.fillText(article.children[0].textContent,x+10,y+20);c.drawImage(article.children[1],x,y+30);});
  fs.writeFileSync(path.join(out,'native-canvas-anchors'+suffix+'-'+width+'.png'),sheet.toBuffer('image/png'));
  console.log(JSON.stringify({kind:result.kind,quality:result.quality,clips:result.clipCount,consumers:result.consumers.length,anchors:result.anchors.length,failures:result.failures,decodedBytes:result.memory.decodedBytes,budget:result.memory.maxDecodedBytes,output:out}));
  scope.MareSkillRemake.dispose();
  if(result.failures.length)process.exitCode=1;
 }
})().catch(error=>{console.error(error);process.exitCode=1});

/* Exercises the local preview with real Canvas and an explicit DOM adapter.
 * This is not a browser/CSS/gesture verification. Run from any cwd. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{fileURLToPath,pathToFileURL}=require('node:url');
const {createCanvas,Image}=require('@napi-rs/canvas');
const root=path.resolve(__dirname,'../..'),dir=path.join(root,'prototypes/maps/loguetown');
async function check(width,height){
 const listeners={},elements={},buttons=[];
 function element(id){const e={id,dataset:{},style:{},hidden:false,open:true,textContent:'',disabled:false,_listeners:{},_classes:new Set(),setAttribute(k,v){this[k]=String(v)},addEventListener(k,f){(this._listeners[k]??=[]).push(f)},focus(){},setPointerCapture(){},closest(){return null},getBoundingClientRect(){return{x:0,y:0,left:0,top:0,width,height}}};e.classList={add:(...v)=>v.forEach(x=>e._classes.add(x)),remove:(...v)=>v.forEach(x=>e._classes.delete(x)),contains:v=>e._classes.has(v)};return e}
 function canvas(id){const c=createCanvas(width,height);for(const [k,v] of Object.entries(element(id)))c[k]=v;return c}
 for(const id of ['city-canvas','minimap'])elements[id]=canvas(id);elements.minimap.width=256;elements.minimap.height=192;
 for(const id of ['porto','praca','mercado','quartel']){const b=element(id);b.dataset.visit=id;buttons.push(b)}
 for(const id of ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight']){const b=element(id);b.dataset.key=id;buttons.push(b)}
 const doc={hidden:false,currentScript:null,getElementById(id){return elements[id]??=element(id)},createElement(tag){assert.equal(tag,'canvas');return canvas('made')},querySelector(){return elements.spinner??=element('spinner')},querySelectorAll(q){return buttons.filter(b=>q==='[data-visit]'?b.dataset.visit:q==='[data-key]'?b.dataset.key:q==='.held'&&b.classList.contains('held'))},addEventListener(k,f){(listeners['doc:'+k]??=[]).push(f)}};
 class LocalImage extends Image{
  get complete(){return !this._loading&&super.complete}
  set src(v){this._loading=true;const load=this.onload;this.onload=(...args)=>{this._loading=false;load?.(...args)};super.src=String(v).startsWith('file:')?fileURLToPath(v):path.resolve(dir,v);this.decode().then(()=>{this._loading=false;this.onload?.()}).catch(error=>this.onerror?.(error))}
  get src(){return super.src}
  addEventListener(type,fn){const key='on'+type,prev=this[key];this[key]=(...args)=>{prev?.(...args);fn(...args)}}
 }
 const media={matches:false,addEventListener(){}};
 const c=vm.createContext({console,document:doc,Image:LocalImage,URL,Math,Number,Map,Set,Array,Uint8Array,Uint32Array,Int32Array,Float64Array,innerWidth:width,innerHeight:height,devicePixelRatio:1,matchMedia:()=>media,setTimeout(fn,ms){const t=setTimeout(fn,ms);t.unref();return t},clearTimeout,requestAnimationFrame(){return 1},cancelAnimationFrame(){},addEventListener(k,f){(listeners[k]??=[]).push(f)}});
 for(const [,src] of fs.readFileSync(path.join(dir,'index.html'),'utf8').matchAll(/<script src="([^"]+)"/g)){const p=path.resolve(dir,src);doc.currentScript={src:pathToFileURL(p).href};vm.runInContext(fs.readFileSync(p,'utf8'),c,{filename:p})}
 for(let i=0;i<300&&!c.__loguetownPreview.state.ready&&!c.__loguetownPreview.state.error;i++)await new Promise(r=>setTimeout(r,10));
 const q=c.__loguetownPreview;assert.equal(q.state.error,null);assert(q.state.ready);assert(q.navigation.walkable(q.hero.x,q.hero.y));assert.equal(q.state.zoom,1);
 assert.equal(q.setZoom(.5),.9);assert.equal(q.setZoom(2),1.1);q.setZoom(1);
 q.overview(true);q.render();const chunks=q.renderer.terrain.stats.builtChunks;for(let i=0;i<3;i++)q.render();assert.equal(q.renderer.terrain.stats.builtChunks,chunks);q.overview(false);
 const paths=[];for(const id of ['porto','praca','mercado','quartel']){assert(q.visit('porto'));const end=q.locations[id];assert(q.goTo(end).ok);for(let i=0;i<1800&&q.state.route.length;i++){q.step(.05);assert(q.navigation.walkable(q.hero.x,q.hero.y))}assert(Math.hypot(q.hero.x-end.x,q.hero.y-end.y)<2);paths.push(id)}
 q.visit('porto');q.render();q.setAmbient(false);q.render();const frozen=q.renderer.time;for(let i=0;i<5;i++){q.step(.1);q.render()}assert.equal(q.renderer.time,frozen);q.setAmbient(true);for(let i=0;i<3;i++){q.step(.1);q.render()}assert(q.renderer.time>frozen);
 const before=q.hero.y;for(const fn of listeners.keydown||[])fn({code:'KeyW',target:elements['city-canvas'],preventDefault(){}});q.step(.1);for(const fn of listeners.keyup||[])fn({code:'KeyW'});assert(q.hero.y<before);
 assert.equal(elements['minimap-panel'].hidden,width<=600);q.setMinimap(true);assert.equal(elements['minimap-panel'].hidden,false);q.setMinimap(false);assert.equal(elements['minimap-panel'].hidden,true);
 return {mode:'Node + DOM adapter + real Canvas; not browser',viewport:[width,height],ready:q.state.ready,objects:q.objects.length,routes:paths,ambientPause:true,ambientResume:true,keyboardHandler:true,zoomRange:[.9,1.1],overviewCacheRebuilds:0,minimapToggle:true};
}
(async()=>{const results=[await check(1366,900),await check(390,844)];console.log(JSON.stringify({kind:'headless-canvas-dom-adapter',browserVerified:false,results},null,2));})().catch(e=>{console.error(e);process.exitCode=1});

const fs=require('fs'),vm=require('vm'),path=require('path'),assert=require('assert');
const p=process.argv[2]||'prisioneiros', manifest=JSON.parse(fs.readFileSync(path.join(p,'animacoes.json')));
const count=Number(process.argv[3]||10);
assert.equal(manifest.monstros.length,count);
assert.equal(new Set(manifest.monstros.map(v=>v.nome)).size,count);
for(const entry of manifest.monstros){
 const dirs=entry.direcoes;assert.deepEqual(Object.keys(dirs),['s','e','n','w']);assert(dirs.w.espelhado);assert.equal(dirs.w.arquivo,dirs.e.arquivo);
 for(const [key,dir] of Object.entries(dirs)){
  assert(fs.existsSync(path.join(p,dir.arquivo)));assert.equal(dir.frames.length,6);
  assert.equal(new Set(dir.frames.map(r=>r.slice(0,2).join(' '))).size,6);
  for(const n of ['idle','walk','attack','hurt','demo'])assert(dir.clips[n]?.every(r=>r[0]>=0&&r[0]<6&&r[1]>0));
 }
}
const code=fs.readFileSync(path.join(p,'Bancada.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
const store={},calls={},canvasContext=()=>new Proxy({},{get:(o,k)=>o[k]||((...args)=>{calls[k]=(calls[k]||0)+1;})});
const node=id=>({getContext:canvasContext,append(){},value:id==='dir'?'s':id==='action'?'demo':'1'});
const doc={getElementById:id=>store[id]??=node(id),createElement:node};
let render;function Image(){this.complete=true;this.naturalWidth=128;}
vm.runInNewContext(code,{document:doc,Image,requestAnimationFrame:x=>render=x});
for(let t=0;t<3000;t+=60)render(t);
assert(calls.drawImage>100);store.dir.value='w'; store.dir.onchange();render(3030);assert(calls.scale>=count);
store.pause.onclick();store.step.onclick();render(3060);store.replay.onclick();
console.log(manifest.monstros.length+' nomes, quatro vistas, quatro ações, prévia e espelhamento validados');

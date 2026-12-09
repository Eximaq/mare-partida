'use strict';
// Publication only. Readable sources and approved artwork stay in the repository.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {gzipSync}=require('node:zlib');
const esbuild=require('esbuild');
const {parse}=require('acorn');

const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,16);
const localURL=url=>!url.startsWith('/')&&!/^(?:[a-z]+:|\/\/)/i.test(url)&&!url.split('/').includes('..');
const attr=(tag,name)=>tag.match(new RegExp('\\b'+name+'="([^"]*)"','i'))?.[1];
const quietBetween=value=>!value.replace(/<!--[\s\S]*?-->/g,'').trim();
const nativeMetadata=[
  'rework-base-hd/index.json','rework-base-hd/archives/archive-index.json',
  'rework-weapon-layers-hd/index.json','rework-weapon-layers-hd/carry-binding-plan.json',
  'rework-weapon-layers-hd/archives/archive-index.json',
  'rework-weapon-layers-hd/north-glove-visible-support.json','rework-weapon-layers-hd/south-glove-visible-support.json',
  'rework-modular-outfits-hd/index.json','rework-modular-outfits-hd/archives/archive-index.json',
  'rework-accessories/head-layer-index.json','rework-accessories/female-original-face-ownership.json',
  'rework-female-shared-base/index.json','rework-female-shared-base/hair-parts-index.json',
  'rework-female-shared-base/archives/archive-index.json','rework-female-profile-rig/index.json',
  'rework-female-north-rig/index.json','rework-female-dagger-p22/index.json',
  'rework-combat-wardrobe/index.json','rework-female-dagger-wardrobe/index.json',
  'rework-sword0-checkpoint/sword-catalog.json',
  ...['player-pack','manifest','appearance-catalog','appearance-rig','weapons'].map(name=>'paper-doll-96-v3/'+name+'.json'),
].map(name=>'tools/'+name);
function isolated(source){
  const tree=parse(source,{ecmaVersion:'latest',sourceType:'script'});
  return tree.body.length>0&&tree.body.every(statement=>{
    if(statement.type==='EmptyStatement')return true;
    if(statement.type!=='ExpressionStatement')return false;
    const expression=statement.expression;
    if(expression.type==='Literal')return expression.value==='use strict';
    if(expression.type!=='CallExpression')return false;
    return ['FunctionExpression','ArrowFunctionExpression'].includes(expression.callee.type);
  });
}

async function optimize(directory,{pages=['index.html','ui-preview.html']}={}){
  const root=path.resolve(directory),cache=new Map(),written=new Map(),report={pages:[],metadata:[]};
  async function load(url,kind){
    const name=url.split(/[?#]/)[0];
    if(!localURL(name)||path.extname(name)!=='.'+kind)return null;
    const key=kind+':'+name;
    if(cache.has(key))return cache.get(key);
    const source=await fs.readFile(path.join(root,name),'utf8');
    // Browser motion/map probes instrument this closure at stable source anchors.
    // Preserve that existing diagnostic contract; version and gzip the file normally.
    if(kind==='js'&&name==='game.js'){
      const result={name,source,code:source,kind,privateScope:false,canGroup:false};
      cache.set(key,result);return result;
    }
    const privateScope=kind==='js'&&isolated(source);
    const transformed=await esbuild.transform(source,{loader:kind,minify:true,
      charset:'utf8',legalComments:'eof',treeShaking:false,
      // Classic global scripts keep all identifiers. IIFEs may rename locals,
      // but generated helpers must live inside their own publication scope.
      ...(kind==='js'?{keepNames:privateScope,minifyIdentifiers:privateScope}:{}),target:kind==='js'?'es2022':undefined});
    const result={name,source,code:transformed.code,kind,privateScope,
      canGroup:kind==='css'?!/@(?:import|charset|namespace)\b/.test(source):privateScope&&!/\bcurrentScript\b/.test(source)};
    cache.set(key,result);return result;
  }
  async function emit(group){
    const first=group[0],kind=first.item.kind;
    // A single asset loader retains its real script URL, including its directory.
    // No eval, property mangling, global renaming or lazy execution is introduced.
    let name,code;
    const scoped=item=>item.privateScope?';(function(){\n'+item.code+'\n}).call(globalThis);':item.code;
    if(group.length===1){name=first.item.name;code=scoped(first.item);}
    else{
      code=group.map(({item})=>scoped(item)).join('\n');
      name=path.posix.join(path.posix.dirname(first.item.name),'runtime-'+digest(code)+'.'+kind);
    }
    await fs.writeFile(path.join(root,name),code);
    written.set(name,digest(code));
    // Retain the old asset version in the cache key too: some scripts forward
    // their own revision to dependent PNGs and on-demand modules.
    const revision=digest(code+'\0'+group.map(entry=>entry.url).join('\0'));
    const url=name+'?v='+revision;
    const tag=first.tag.replace(first.url,url);
    return {start:first.start,end:group.at(-1).end,html:tag,bytes:Buffer.byteLength(code)};
  }
  for(const page of pages){
    const file=path.join(root,page);
    let html;try{html=await fs.readFile(file,'utf8');}catch(error){if(error.code==='ENOENT')continue;throw error;}
    const edits=[],stats={page,scriptsBefore:0,scriptsAfter:0,stylesBefore:0,stylesAfter:0,scriptBytesBefore:0,scriptBytesAfter:0,styleBytesBefore:0,styleBytesAfter:0};
    for(const kind of ['js','css']){
      const regex=kind==='js'?/<script\b[^>]*>\s*<\/script>/gi:/<link\b[^>]*>/gi;
      const entries=[];
      for(const match of html.matchAll(regex)){
        const tag=match[0];
        if(kind==='css'&&attr(tag,'rel')!=='stylesheet')continue;
        if(kind==='js'&&(attr(tag,'type')||/\b(?:async|integrity|nomodule)\b/.test(tag)))continue;
        const url=attr(tag,kind==='js'?'src':'href');
        if(!url)continue;
        const item=await load(url,kind);if(!item)continue;
        const mode=kind==='js'?(/\bdefer\b/.test(tag)?'defer':'blocking'):(attr(tag,'media')||'all');
        entries.push({tag,url,item,mode,start:match.index,end:match.index+tag.length});
      }
      let group=[];
      async function flush(){
        if(!group.length)return;
        const edit=await emit(group);edits.push(edit);
        const prefix=kind==='js'?'script':'style';
        stats[prefix+'sAfter']++;stats[prefix+'BytesAfter']+=edit.bytes;group=[];
      }
      for(const entry of entries){
        const prefix=kind==='js'?'script':'style';
        stats[prefix+'sBefore']++;stats[prefix+'BytesBefore']+=Buffer.byteLength(entry.item.source);
        const previous=group.at(-1);
        // Keep parser-blocking scripts and responsive styles in their positions.
        const canJoin=previous&&previous.item.canGroup&&entry.item.canGroup&&
          (kind==='css'||entry.mode==='defer')&&previous.mode===entry.mode&&
          path.posix.dirname(previous.item.name)===path.posix.dirname(entry.item.name)&&
          quietBetween(html.slice(previous.end,entry.start))&&
          group.reduce((sum,e)=>sum+Buffer.byteLength(e.item.code),0)+Buffer.byteLength(entry.item.code)<512*1024;
        if(previous&&!canJoin)await flush();
        group.push(entry);
      }
      await flush();
    }
    for(const edit of edits.sort((a,b)=>b.start-a.start))html=html.slice(0,edit.start)+edit.html+html.slice(edit.end);
    await fs.writeFile(file,html);report.pages.push(stats);
  }
  // Precompressed metadata also works on static hosts without HTTP compression.
  // The original JSON bytes remain intact for integrity checks and old browsers.
  const transport={};
  for(const name of nativeMetadata){
    const file=path.join(root,name);
    let source;try{source=await fs.readFile(file);}catch(error){if(error.code==='ENOENT')continue;throw error;}
    JSON.parse(source.toString('utf8'));
    const packed=gzipSync(source,{level:9}),url=name.replace(/\.json$/,'.'+digest(source)+'.json.gz');
    await fs.writeFile(path.join(root,url),packed);
    transport[name]={url,encoding:'gzip'};
    report.metadata.push({path:name,packed:url,before:source.length,after:packed.length});
  }
  if(Object.keys(transport).length){
    // A rendered-frame cache must change when any published renderer/provider
    // changes, even when its input PNGs and JSONs are unchanged.
    const scripts=[...written].filter(([name])=>name.endsWith('.js')).sort(([a],[b])=>a.localeCompare(b));
    const revision='native-runtime-'+digest(JSON.stringify([scripts,transport]));
    const code='globalThis.MareNativeRuntimeRevision='+JSON.stringify(revision)+';\n'+
      'globalThis.MareNativeIndexTransport=Object.freeze('+JSON.stringify(transport)+');\n';
    const name='native-index-delivery.'+digest(code)+'.js';
    await fs.writeFile(path.join(root,name),code);
    for(const stats of report.pages){
      const {page}=stats;
      const file=path.join(root,page),html=await fs.readFile(file,'utf8');
      await fs.writeFile(file,html.replace(/<script\b/,'<script defer src="'+name+'"></script>\n<script'));
      stats.scriptsAfter++;stats.scriptBytesAfter+=Buffer.byteLength(code);
    }
  }
  await fs.writeFile(path.join(root,'web-optimization.json'),JSON.stringify(report,null,2)+'\n');
  return report;
}
module.exports={optimize};
if(require.main===module){
  if(!process.argv[2])throw Error('Usage: node tools/optimize_web_assets.cjs PUBLISHED_DIRECTORY');
  optimize(process.argv[2]).then(report=>console.log(JSON.stringify(report))).catch(error=>{console.error(error);process.exitCode=1;});
}

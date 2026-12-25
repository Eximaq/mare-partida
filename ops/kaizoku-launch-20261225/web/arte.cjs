// Original nautical ornament. Nine-slice rail with four independent corner castings.
const fs=require('node:fs'),pw=require('playwright-core'),chrome=require('@sparticuz/chromium').default
const palettes={
 bronze:['442319','bf7140','ffe1a6','d48241'],prata:['273547','9fafc8','faffff','8ddaed'],ouro:['682910','f0a12d','fffbb1','ef3830'],
 platina:['0c4a5a','85b3bb','fbffff','1ef1dd'],diamante:['223474','3491ff','ecffff','5ddfff'],mestre:['421764','a048cb','ffe9ff','dc6aff'],
 lenda:['6b1419','ef9125','fff8ab','e51a36'],'winter-0':['163651','378cca','f7ffff','68eafb'],'winter-1':['752040','ce548f','ffefef','ffaacf'],
 'winter-2':['102b78','4576c6','d9fcff','6cafff'],'winter-3':['39425c','ac8652','fffad6','7deaff']
}
const group=(attrs,body)=>'<g '+attrs+'>'+body+'</g>',repeat=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const circle=(x,y,r,c)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>'
const path=(d,c='url(#gold)',s='#281924',w=1.4)=>'<path d="'+d+'" fill="'+c+'" stroke="'+s+'" stroke-width="'+w+'" stroke-linejoin="round"/>'
const gold='url(#gold)',steel='url(#rail)',jewel='url(#gem)'
const gem=(x,y,r)=>group('transform="translate('+x+' '+y+') scale('+r/10+')"',path('M0 -14L11 0L0 14L-11 0Z')+path('M0 -10L7 0L0 10L-7 0Z',jewel)+path('M0 -9L-6 0L0 -2Z','#ffffffab','none'))
function snow(x,y,r){return group('transform="translate('+x+' '+y+') scale('+r/18+')"',repeat(6,i=>group('transform="rotate('+i*60+')"',path('M0 0V-18 M-5 -14L0 -9L5 -14 M-4 -8L0 -5L4 -8','none','#295c91',4.8)+path('M0 0V-18 M-5 -14L0 -9L5 -14 M-4 -8L0 -5L4 -8','none','#efffff',2.5)))+circle(0,0,4,gold))}
function metal(id){
 const [dark,medium,light,glow]=palettes[id];
 const grad=(n,stops,attrs='x2="0.2" y2="1"')=>'<linearGradient id="'+n+'" '+attrs+'>'+stops.map((s,i)=>'<stop offset="'+(i/(stops.length-1))+'" stop-color="#'+s+'"/>').join('')+'</linearGradient>'
 return '<defs>'+grad('rail',[dark,medium,light,medium,dark,medium,light,dark])+grad('gem',['ffffff',glow,dark])+grad('gold',['7d370e','ffc358','fff6bb','d9a143','7d370e','ffdd86'])+'</defs>'
}
function ornament(id){
 const [d,m,l,g]=palettes[id],ice=id.startsWith('winter'),rank=Object.keys(palettes).indexOf(id),n=ice?5:rank;
 const wing=(amount,mat)=>repeat(amount,i=>group('transform="translate('+(i*9)+' 0)"',path('M15 20Q25 1 45 1L33 9L42 9Q35 19 15 20Z',mat)+path('M21 17L38 5','none','#fff6cc',1)))
 const spear=repeat(3,i=>group('transform="translate('+(10*i)+' 0)"',path('M22 20L36 1L40 17L30 25Z',jewel)+path('M36 2L30 19L25 19Z','#eeffffb0','none')))
 const curl=path('M16 23Q36 0 57 16C78 30 77 6 66 13C74 13 71 20 66 18C57 14 67 4 76 12C90 31 58 33 50 22Q35 12 26 29Z')
 const parts={
 bronze:path('M5 4H57L50 12L37 13L29 21H5Z',steel)+[12,31,46].map(x=>circle(x,9,3,gold)).join(''),
 prata:path('M7 18Q24 -6 44 6T78 6Q68 22 44 14T16 27Z',steel)+path('M26 20Q39 8 60 22Q45 18 38 25Z',gold),
 ouro:curl+path('M12 20L25 2L34 8L43 1L47 13L28 22Z'),
 platina:wing(4,steel)+path('M14 23Q35 6 86 19L40 20L32 29Z',jewel),
 diamante:spear+path('M20 21L88 3L70 17L48 26Z',steel)+gem(61,14,6),
 mestre:wing(5,gold)+path('M14 26L80 5Q62 26 48 22L42 29Z',jewel)+gem(62,16,6),
 lenda:wing(6,gold)+path('M23 23Q40 1 89 8L72 14L84 17L55 23L36 30Z',jewel)+curl+gem(51,17,8),
 'winter-0':spear+path('M8 9Q32 -2 80 6L72 10L67 21L65 11L45 9L42 17L38 11L15 16Z','#f8ffff','#6998b7')+snow(62,16,10),
 'winter-1':curl+repeat(5,i=>group('transform="translate(45 14) rotate('+72*i+')"',path('M0 0Q-16 -12 -4 -14L0 -11L3 -14Q15 -9 0 0','#ffc0d6','#a63c6e')))+circle(45,14,4,gold),
 'winter-2':spear+path('M6 12L86 4L64 13L53 25L45 17L23 26Z',jewel)+snow(51,15,12),
 'winter-3':curl+wing(2,steel)+snow(61,17,11)
 };
 const side=parts[id];
 let center=path('M3 4H22L34 18L19 33L3 22Z',steel)+circle(16,16,10,gold)+circle(16,16,6,jewel);
 if(n>=2)center=path('M2 2L27 7L40 21L24 24L21 40L7 27Z',gold)+gem(19,19,13);
 if(id==='lenda')center=path('M1 1L17 9L30 2L34 19L43 22L21 44L2 29L9 16Z')+gem(19,19,15)+circle(16,15,2,'white');
 if(ice)center=circle(19,19,17,gold)+circle(19,19,14,jewel)+snow(19,19,17)
 return side+group('transform="matrix(0 1 1 0 0 0)"',side)+center
}
function frame(id){
 const [d,m,l,g]=palettes[id]
 return '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 200 200">'+metal(id)+[0,90,180,270].map(a=>group('transform="rotate('+a+' 100 100)"',path('M10 5H190V16H10Z',steel)+path('M14 8H186 M9 16H191','none','#'+l,1.3)+path('M18 19H182','none','#'+m,1)+ornament(id))).join('')+'</svg>'
}
const drum='<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="-60 -60 120 120">'+metal('winter-0')+circle(0,0,56,gold)+circle(0,0,52,'#112f48')+circle(0,0,47,steel)+circle(0,0,42,'#113652')+repeat(16,i=>group('transform="rotate('+i*22.5+')"',circle(0,-47,2,'#fff7cc')))+snow(0,-21,29)+path('M-38 20L-23 -8L-15 0L-4 -17L11 2L21 -11L38 19Z','#eefaff','#2e79a9')+path('M-46 9Q0 28 46 9L53 29L38 28L30 38L-30 38L-38 28L-54 29Z',gold)+path('M-42 14Q0 30 42 14L39 28L0 38L-39 28Z','#942136')+gem(0,30,13)+[1,-1].map(s=>group('transform="scale('+s+' 1)"',path('M17 30Q21 14 39 6L33 13L42 13Q38 23 17 30Z','#157755','#ffe494')+circle(24,26,5,'#eb4550'))).join('')+'</svg>'
const title='<svg xmlns="http://www.w3.org/2000/svg" width="780" height="150" viewBox="0 0 390 75">'+metal('lenda')+path('M8 38L26 10L364 10L382 38L364 65H26Z',gold)+path('M14 38L29 14H361L376 38L361 61H29Z','#420815')+path('M21 38L34 18H356L369 38L356 57H34Z','#7e1423','#eaa854')+path('M27 36H362L354 54H35Z','#5b0616','none')+[1,-1].map(s=>group('transform="translate('+(s<0?390:0)+' 0) scale('+s+' 1)"',path('M18 39C-15 -4 59 40 42 3L70 11H41Q35 22 16 18L32 36L16 58Q40 52 45 67L69 65L42 73C57 36 -18 79 18 39Z')+gem(19,38,13)+circle(37,38,4,gold))).join('')+[9,65].map(y=>path('M130 '+y+'l40 -3l25 -5l25 5l40 3l-65 4Z')+gem(195,y,6)).join('')+'</svg>'
;(async()=>{
 const b=await pw.chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args.filter(x=>x!=='--single-process')})
 try{
 const p=await b.newPage()
 for(const [name,svg] of [...Object.keys(palettes).map(id=>[id,frame(id)]),['drum',drum],['gold',title]]){
 const data=await p.evaluate(async svg=>{let img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();const c=document.createElement('canvas');c.width=img.width;c.height=img.height;c.getContext('2d').drawImage(img,0,0);return c.toDataURL('image/webp',.94).split(',')[1]},svg)
 fs.writeFileSync('client/dist/kz25-'+name+'.webp',Buffer.from(data,'base64'))
 }
 const banners=await p.evaluate(async url=>{
  const im=new Image();im.src=url;await im.decode()
  return [0,1,2].map(i=>{
   const c=document.createElement('canvas');c.width=800;c.height=178
   const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(im,0,i*im.height/3,im.width,im.height/3,0,0,800,178)
   return c.toDataURL('image/webp',.91).split(',')[1]
  })
 },'data:image/webp;base64,'+fs.readFileSync('../producao/dist/kz-drum-0cfdb243095019df.webp').toString('base64'))
 banners.forEach((s,i)=>fs.writeFileSync('client/dist/kz25-snow-'+i+'.webp',Buffer.from(s,'base64')))
 const rig=fs.readFileSync('client/dist/'+require('fs').readFileSync('client/game.html','utf8').match(/kz-player-v6-runtime-[a-f0-9]+\.js/)[0],'utf8')
 const {atlas,files}=require('vm').runInNewContext(rig.slice(rig.indexOf('const atlas='),rig.indexOf(';',rig.indexOf('const files='))+1)+'({atlas,files})',{}, {timeout:500})
 for(const [i,file] of files.entries()){
  const url='data:image/webp;base64,'+fs.readFileSync('../producao/dist'+file.split('?')[0]).toString('base64')
  const icons=await p.evaluate(async({url,a})=>{
   const im=new Image();im.src=url;await im.decode()
   const out={}
   for(const [slot,[x,y,w,h]] of Object.entries({head:a.head[0],legs:a.legs,boots:a.boot[0],coat:a.coat[0],gloves:a.glove[0]})){
    const c=document.createElement('canvas');c.width=c.height=96
    const ctx=c.getContext('2d'),k=91/Math.max(w,h);ctx.imageSmoothingQuality='high'
    ctx.drawImage(im,x,y,w,h,48-w*k/2,48-h*k/2,w*k,h*k)
    out[slot]=c.toDataURL('image/webp',.95).split(',')[1]
   }
   return out
  },{url,a:atlas[i]})
  for(const [slot,data] of Object.entries(icons))fs.writeFileSync('client/dist/kz25-drum-'+i+'-'+slot+'.webp',Buffer.from(data,'base64'))
 }
 }finally{await b.close()}
})()

const fs=require('fs'),pw=require('playwright-core'),chrome=require('@sparticuz/chromium').default
const source=fs.readFileSync('revisao/web/arte.cjs','utf8').split(';(async()=>')[0]
const {frame,drum,title,palettes}=new Function('require',source+';return {frame,drum,title,palettes}')(require)
const labels=['Bronze','Prata','Ouro','Platina','Diamante','Mestre dos Mares','Lenda dos Mares','Ramos de pinho','Sakura','Gelo azul','Inverno']
const svg=(text,x,y,size,fill='#f4e8cf',anchor='start')=>'<text font-size="'+size+'" fill="'+fill+'" x="'+x+'" y="'+y+'" text-anchor="'+anchor+'">'+text+'</text>'
const art=(s,x,y,w,p)=>s.replace(/width="\d+" height="\d+"/,'x="'+x+'" y="'+y+'" width="'+w+'" height="'+w+'"').replaceAll('id="','id="'+p).replaceAll('url(#','url(#'+p)
const txt='<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="890" font-family="DejaVu Sans" font-weight="bold"><rect width="100%" height="100%" rx="20" fill="#111722"/>'+svg('KAIZOKU IDLE     /     PERSONALIZAÇÃO',46,51,17,'#f6c273')+svg('Liga do Coliseu',46,102,37)+svg('Acumule as molduras conquistadas até o fim da temporada.',1271,100,19,'#aebed6','end')+Object.keys(palettes).map((id,i)=>{
 const w=i<7?165:187,x=i<7?38+i*178:41+(i-7)*209,y=i<7?138:478
 return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+w+'" fill="#20293a"/>'+art(frame(id),x,y,w,'f'+i)+svg(labels[i],x+w/2,y+w+29,16,'#'+palettes[id][2],'middle')
}).join('')+'<path d="M45 369H1275M45 751H1275" stroke="#615141"/>'+svg('Natal de Drum',46,427,33)+svg('Conquistas permanentes da conta',1271,423,18,'#aebed6','end')+art(drum,976,465,210,'b')+svg('Badge · Natal de Drum',1081,694,16,'#f0d5a5','middle')+svg('Título de apoiador',46,830,24)+title.replace('width="780" height="150"','x="468" y="759" width="550" height="106"').replaceAll('id="','id="z').replaceAll('url(#','url(#z')+svg('Membro da Era de Ouro',743,819,21,'#fff0a8','middle')+'</svg>'
fs.writeFileSync('previas/catalogo.svg',txt)
;(async()=>{
 const b=await pw.chromium.launch({executablePath:await chrome.executablePath(),args:chrome.args})
 try{
 const p=await b.newPage({viewport:{width:1320,height:890}})
 await p.setContent('<body style="margin:0;background:#111722">'+txt)
 await p.screenshot({path:'previas/catalogo.png'})
 const im=(s,w)=>'<img width="'+w+'" src="data:image/webp;base64,'+fs.readFileSync('client/dist/kz25-'+s+'.webp').toString('base64')+'">'
 const {collections,scenes,garments}=require('../motor/direitos.cjs')
 await p.setViewportSize({width:1300,height:864})
 await p.setContent('<style>body{margin:0;padding:34px 46px;font:16px DejaVu Sans;background:#101723;color:#eee7d2}header{color:#e7bb71;letter-spacing:2px;font-weight:bold}h1{margin:10px 0 24px}section{display:flex;gap:20px;align-items:center;padding:22px 0;border-top:1px solid #394250}b{color:#f3d49b}h3{font-size:20px;margin:0 0 12px}figure{display:flex;gap:12px;margin:0}article{width:101px;text-align:center;font-size:14px}img{border-radius:9px;display:block;border:1px solid #736040;background:radial-gradient(#384758,#131925);margin-bottom:8px}small{font-size:14px;color:#afc3dd}</style><header>KAIZOKU IDLE &nbsp; / &nbsp; NATAL DE DRUM</header><h1>Acervo de visuais e banners</h1>'+collections.map((name,i)=>'<section><div>'+im('snow-'+i,600)+'<b>'+scenes[i]+'</b> &nbsp; <small>Banner</small></div><div><h3>'+name+'</h3><figure>'+['head','legs','boots','coat','gloves'].map((s,j)=>'<article>'+im('drum-'+i+'-'+s,96)+garments[i][j]+'</article>').join('')+'</figure></div></section>').join('')+'<small>As peças alteram a aparência e preservam os atributos do equipamento.</small>')
 await p.screenshot({path:'previas/acervo.png',fullPage:true})
 }finally{await b.close()}
})()

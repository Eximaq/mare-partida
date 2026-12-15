'use strict';
// Original enamel insignia. The central relief shows the effect, the small seal its school.
const {createCanvas,Path2D}=require('@napi-rs/canvas'),fs=require('node:fs');
const trees=require('../combat-styles.js');
const shapes={
 slash:'M9 81Q52 65 90 8Q75 70 9 90L30 76Z M25 61Q55 45 64 27Q56 56 25 61',
 wind:'M6 42L66 32Q82 30 71 17Q99 19 86 39L70 48ZM15 59L72 54Q101 69 67 87Q79 68 63 69ZM7 77L51 74L45 86Z',
 star:'M50 3L61 35L85 15L69 42L98 50L64 60L80 86L57 69L50 97L40 63L11 86L31 54L3 49L37 39L24 13L46 32Z',
 burst:'M7 45L27 42L18 16L42 30L56 5L61 36L93 22L70 54L95 67L63 68L68 93L43 75L18 88L27 61Z M41 46L47 67L64 44Z',
 orb:'M50 4Q112 76 51 93Q-11 76 50 4ZM33 48Q19 76 52 81Q32 69 33 48',
 shield:'M50 5L87 20L81 61Q73 79 50 94Q25 79 18 61L12 20Z M50 20V77Q75 58 72 30Z',
 heart:'M49 89C-35 31 27 -7 50 31C78 -8 132 35 49 89ZM24 46V55H40V71H57V55H74V44H57V29H40V46Z',
 eye:'M3 50Q47 -8 97 50Q49 110 3 50ZM27 50A23 23 0 1 0 73 50A23 23 0 1 0 27 50ZM39 50A11 11 0 1 0 61 50A11 11 0 1 0 39 50',
 pierce:'M4 83L55 33L34 31L93 6L72 68L67 45L18 96ZM10 47L27 25L42 41L32 51L23 43Z',
 fire:'M48 95Q4 85 20 32L35 49Q56 29 39 4Q75 17 70 49L83 34Q99 81 48 95ZM48 84Q68 72 55 49Q30 72 48 84Z',
 bolt:'M53 5L17 56L45 55L30 96L88 34H57L83 5Z',
 chain:'M10 54L45 19Q72 -7 92 26Q99 47 66 65L56 54Q97 20 63 27L24 66Q25 92 55 65L67 76Q15 121 10 54Z',
 santoryu:'M43 9L50 1L57 9L54 77H46ZM15 15L45 73L33 78L8 25ZM87 14L91 28L67 78L55 73ZM22 68H78V78H56V98H44V78H22Z',
 oden:'M13 7L87 83L80 91L6 22ZM88 7L94 22L21 92L13 83ZM9 61L39 91L31 97L4 68ZM63 90L91 60L98 66L69 97Z',
 raposa:'M8 8L39 30L50 14L62 30L93 8L80 62L50 95L19 62ZM22 40L43 50V61L28 55ZM78 40L57 50V61L72 55ZM42 73H58L50 83Z',
 perna:'M60 5L89 14L72 60L82 77L71 90H10Q2 69 28 66L45 48ZM44 49L70 59L71 49L49 40Z',
 karate:'M10 61Q55 5 81 22Q98 32 87 51Q72 31 56 55Q53 81 96 64Q62 107 10 61ZM3 40L37 11L40 27Z',
 ryu:'M11 79L24 22L45 5L33 54ZM31 93L52 17L73 7L58 62ZM59 86L77 39L94 25L86 65Z',
 usopp:'M9 11L24 6L50 42L76 6L93 12L58 60V95H42V60ZM41 13A9 9 0 1 0 59 13A9 9 0 1 0 41 13',
 rope:'M19 74Q-9 17 49 9Q105 9 85 61Q74 86 44 71L24 94L10 83L41 53Q90 75 68 31Q17 8 32 64Z',
 artilharia:'M10 60L69 11L92 41L33 80ZM65 7L77 1L99 32L90 42ZM36 72A21 21 0 1 0 78 72A21 21 0 1 0 36 72ZM50 72A7 7 0 1 0 64 72A7 7 0 1 0 50 72',
 roku:'M50 4L91 27V75L50 96L9 75V27ZM50 22L24 36V64L50 78L76 64V36ZM49 27L64 55L44 49L48 73L32 42Z',
 ninja:'M50 3Q51 45 96 32L66 56L80 94L47 69L9 88L26 49L3 20L40 34ZM37 49A12 12 0 1 0 61 49A12 12 0 1 0 37 49',
 electro:'M37 3L6 60H29L16 94L55 43H33L55 3ZM74 5L48 55H65L50 96L96 37H75L91 5Z',
 franky:'M39 4H61L65 20L86 17L96 36L80 49L94 68L82 85L64 81L59 97H38L33 80L13 84L3 65L18 50L3 33L16 15L35 22ZM28 50A22 22 0 1 0 72 50A22 22 0 1 0 28 50',
 tekkai:'M10 30L28 10H73L90 30V69L70 90H30L10 69ZM20 42H80V30H20ZM20 68H80V56H20Z',
 hassho:'M43 7L32 48L61 45L44 95L90 31L60 37L66 7ZM4 22H29L16 58ZM68 86L95 54L92 80Z',
 clima:'M24 59Q-7 40 24 28Q41 -11 67 23Q103 21 88 56H66L70 39H46L33 59ZM50 48L35 73H51L42 99L72 62H57L66 48Z',
 merman:'M5 10L38 31L50 64L64 28L96 9Q88 53 62 63L54 94H44L36 63Q9 50 5 10Z',
 jujutsu:'M93 47Q54 2 24 42Q14 78 56 76Q91 68 65 44Q48 36 42 58Q26 36 55 29Q96 23 94 63Q85 102 31 90Q-8 69 10 29Q51 -22 93 47Z',
 newkama:'M50 92L8 49V23L29 11L50 32L74 11L93 26V48ZM29 45V57H69V45ZM44 33V73H56V33Z',
 coral:'M43 94V63L12 48L6 18H20L24 40L43 45V9H58V33L72 29L78 7H90L87 41L58 52V67L81 55L94 59L79 75L58 82V94Z',
 brisa:'M8 38Q1 21 25 20Q50 -9 69 20Q98 21 92 45H12ZM25 49L8 77H23L38 49ZM55 49L35 90H51L69 49ZM81 49L67 76H82L95 49Z'
};
const colors='d95c42 d89248 f44826 ef7750 26b59f e1ab42 94bc4b d6884e ea5b38 a788e9 c05891 f7bf23 ec7541 a3a8b5 d15f40 9c70f2 42adcb 32bca7 e7709a 37c8aa 81ca59'.split(' ');
fs.mkdirSync('assets/ui/combat-styles',{recursive:true});
const sheet=createCanvas(13*54,21*54);
trees.forEach((t,row)=>[t,...t.nodes].forEach((n,col)=>{
 const c=createCanvas(96,96),g=c.getContext('2d'),color='#'+colors[row];
 const grad=(a,b,...stops)=>{const f=g.createLinearGradient(10,a,30,b);stops.forEach((s,i)=>f.addColorStop(i/(stops.length-1),s));return f};
 function disc(x,y,r,fill,line='#281807',w=2){
  g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=fill;g.fill();g.strokeStyle=line;g.lineWidth=w;g.stroke();
 }
 disc(48,48,46,grad(0,96,'#ffecac','#824215','#f3c875'));
 disc(48,48,41,grad(6,89,color,'#211a21','#0e0d0e'));
 for(let j=0;j<16;j++){
  g.save();g.translate(48,48);g.rotate(j*Math.PI/8);
  g.fillStyle=j%2?color+'49':'#fff7bc33';g.beginPath();g.moveTo(-2,0);g.lineTo(-5,39);g.lineTo(2,40);g.fill();g.restore();
 }
 function relief(id,x,y,size){
  const p=new Path2D(shapes[id]);g.save();g.translate(x,y);g.scale(size/100,size/100);
  g.lineJoin='round';g.lineWidth=7;g.strokeStyle='#1c100b';g.stroke(p);
  g.fillStyle=grad(15,95,'#fffef1','#ffd982',color);g.fill(p,'evenodd');
  g.lineWidth=1.7;g.strokeStyle='#fff0aa';g.stroke(p);g.restore();
 }
 if(col){
  const branch=(col-1)%3,tier=Math.floor((col-1)/3);
  relief(n.symbol,14,11,62);
  const x=[19,48,77][branch];disc(x,76,18,'#151116','#ffc878',2);relief(t.id,x-14,62,28);
  for(let j=0;j<=tier;j++)disc(48+(j-tier/2)*10,8,3.6,'#fff3a6');
 }else relief(t.id,12,12,72);
 fs.writeFileSync(n.icon,c.toBuffer('image/webp',92));
 sheet.getContext('2d').drawImage(c,col*54,row*54,54,54);
}));
if(process.argv[2])fs.writeFileSync(process.argv[2],sheet.toBuffer('image/png'));

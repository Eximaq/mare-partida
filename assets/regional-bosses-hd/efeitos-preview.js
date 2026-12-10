/* Preview-only effects. No hitbox, damage, or game timers. */
function effect(g,id,dir,X,Y,t,P){
 if(t<=0||t>=1)return;
 g.save();g.translate(X,Y);g.scale(P,P); if(dir===0)g.rotate(Math.PI/2);if(dir===1)g.rotate(-Math.PI/2);if(dir===3)g.scale(-1,1);
 const len=70*t, fade=(1-t)*.9, tau=Math.PI*2, phase=Math.sin(Math.PI*t);
 const colors={'benn-beckman':'#ddbbff','bon-clay':'#ffb4d9','enel':'#82eaff','franky':'#c8edf5','brook':'#e5d2ff','eustass-kid':'#f288cf','marco':'#5af4f5'};
 const color=colors[id];g.fillStyle=color;g.strokeStyle=color;g.globalAlpha=fade;g.lineWidth=2;
 const line=(a)=>{g.beginPath();a.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()};
 const arc=(x,y,rx,ry,a,b,rot=0)=>{if(rx<1||ry<1)return;g.beginPath();g.ellipse(x,y,rx,ry,rot,a,b);g.stroke()};
 switch(id){
 case 'benn-beckman':
   g.lineWidth=4;g.strokeStyle='#220e36';line([[5+len,-3],[16+len,2],[12+len,-3],[27+len,-3]]);g.lineWidth=2;g.strokeStyle=color;line([[16+len,0],[26+len,0]]);break;
 case 'bon-clay':
   g.lineWidth=4;arc(10,0,24+14*t,15+7*t,-1.7,1.35,-.22);g.lineWidth=1;arc(12,0,30+14*t,19+7*t,-1.3,1.25,-.22);break;
 case 'enel':
   for(let k=0;k<7;k++){let a=k*tau/7, l=18+44*t;line([[0,0],[Math.cos(a+.19)*l*.35,Math.sin(a+.19)*l*.35],[Math.cos(a-.11)*l*.62,Math.sin(a-.11)*l*.62],[Math.cos(a)*l,Math.sin(a)*l]])}
   arc(0,0,18+44*t,18+44*t,0,tau);break;
 case 'franky':
   for(let k=0;k<4;k++){let q=t-k*.11;if(q<=0)continue;arc(8+65*q,0,6+q*7,12+q*14,0,tau)}
   break;
 case 'brook':
   for(let k=0;k<3;k++)line([[6+30*t,-16+k*7],[48+35*t,4+k*4]]);break;
 case 'eustass-kid':
   for(let k=0;k<11;k++){let a=k*2.4, speed=16+(k%5)*9;let x=10+t*(34+speed*Math.cos(a)),y=t*speed*Math.sin(a);g.fillStyle=k%2?'#aab9c6':'#4b3b57';g.fillRect(x-2,y-1,5+k%3,3);g.strokeStyle=color;line([[x-7,y],[x-3,y]])}
   break;
 case 'marco':
   for(let k=0;k<13;k++){let a=k*tau/13,r=10+30*t;let x=Math.cos(a)*r,y=Math.sin(a)*r;g.fillStyle=k%2?'#7bffff':'#169ff8';g.fillRect(x,y,2+4*phase,2+7*phase)}
   break;
 }
 g.restore();
}

'use strict';
((root)=>{
  const source=root.MareBossArenaLayout?.source;
  if(!source)throw new Error('A geometria original da masmorra deve ser carregada primeiro.');
  function inside(x,y,shape){let result=false;for(let i=0,j=shape.length-1;i<shape.length;j=i++){
    const a=shape[i],b=shape[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)result=!result;
  }return result;}
  const assets={};for(const action of ['idle','walk'])for(const direction of ['south','north','east']){
    const key='luffy'+action[0].toUpperCase()+action.slice(1)+direction[0].toUpperCase()+direction.slice(1);
    assets[key]='assets/luffy/luffy-'+action+'-'+direction+'.png';
  }
  const data={id:'quest-dungeons',width:source.width,height:source.height,step:16,
    spawn:{...source.spawn},enemySpawn:{...source.enemySpawn},walkableAreas:source.walkableAreas,
    objects:source.props.map(p=>({...p,feet:p.feet||[p.ground]})),goals:source.goals,inside,assets,
    overviewPoint:{x:1536,y:1490,dir:'north',walking:false},
    districts:[{id:'entry',name:'Pórtico de entrada',x:1536,y:1824},{id:'arena',name:'Arena dos Chefes',x:1536,y:1152},{id:'reward',name:'Galeria da recompensa',x:1536,y:640}],
    interactions:[{...source.chest,title:'Baú da vitória',kind:'reward',actionLabel:'Voltar à arena',text:'O baú de recompensa aguarda no lado norte da arena. No jogo, ele é liberado pela vitória e segue as regras da masmorra escolhida.'}]
  };
  root.BossPreviewMap=data;if(typeof module!=='undefined')module.exports=data;
})(globalThis);

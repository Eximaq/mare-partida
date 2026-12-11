'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createCanvas,loadImage}=require('@napi-rs/canvas');
const Comp=require('../player-v6/compositor.js'),Rig=require('../player-v6/rig-engine.js');
const Fitted=require('../player-v6/fit/fit-adapter.js').decorateRenderer(Rig,Comp);
const LOD=require('../player-v6/lod.js');
const manifest=require('../assets/player-v6/manifest.json');
const point=(m,p)=>[m[0]*p[0]+m[2]*p[1]+m[4],m[1]*p[0]+m[3]*p[1]+m[5]];

test('the existing ponytail and braid leave both irises clear through their front-facing motions',async()=>{
  const m=LOD.prepare(manifest,'mobile');
  const needed=new Set(['pirateBase','pirateReference','facesPirateV3','hairFemalePirateV3','headgearSouth','headgearEast','headgearNorth','bodyOpenHands']);
  m.sources=Object.fromEntries(Object.entries(m.sources).filter(([key])=>needed.has(key)));
  const engine=new Fitted(m,{createCanvas,loadImage:url=>loadImage(path.join(__dirname,'../assets/player-v6',url))});
  await engine.ready;assert.deepEqual([...engine.sourceErrors],[]);
  const body=createCanvas(engine.width,engine.height),hair=createCanvas(engine.width,engine.height),eyes=createCanvas(engine.width,engine.height);
  const actions=['idle_sword_sabre','walk_sword_sabre','attack_sword_sabre','cast_palm_shared','hurt_sword_sabre'];
  let samples=0;
  try{
    for(const id of ['female-ponytail','female-braid'])for(const head of ['none','18','19'])for(const action of actions)for(const phase of [0,.42,.75]){
      const state={...m.initialState,classId:'sword',view:'south',action,frame:0,
        selection:{body:'female',face:'female-original',hair:id,head,coat:'none',legs:'none',gloves:'none',boots:'none',weapon:'none'},
        appearance:{...m.initialState.appearance,gender:'feminino'},colors:{},palettes:{},hideHeadgear:head==='none',showMuzzleFlash:false};
      state.timeMs=engine.getActionMeta(action,state).durationMs*phase;
      const rendered=engine.render(body,state,{onlySlots:['body','face','hair','head']});
      assert.equal(rendered.ok,true,id+' '+action);
      const plan=engine.buildPlan;
      engine.buildPlan=function(input,options){const result=plan.call(this,input,options);result.layers=result.layers.filter(layer=>layer.slot==='hair');return result;};
      let hairResult;try{hairResult=engine.render(hair,state,{onlySlots:['body','face','hair','head']});}finally{engine.buildPlan=plan;}
      assert.equal(hairResult.ok,true);
      const descriptor=engine.optionFor(engine.slotMap.get('face'),state).option.layers[0],drawn=rendered.drawn.find(layer=>layer.slot==='face');
      assert.ok(drawn,'the test must observe the rendered face');
      const rects=descriptor.tints.find(tint=>tint.group==='eyes').includeRects,dest=engine._destination(descriptor,descriptor.rect),ctx=eyes.getContext('2d');
      ctx.clearRect(0,0,eyes.width,eyes.height);ctx.fillStyle='white';
      for(const rect of rects){
        const inset=Math.min(1,rect[2]/8,rect[3]/8),r=[rect[0]+inset,rect[1]+inset,rect[2]-2*inset,rect[3]-2*inset];
        const polygon=[[r[0],r[1]],[r[0]+r[2],r[1]],[r[0]+r[2],r[1]+r[3]],[r[0],r[1]+r[3]]]
          .map(p=>point(drawn.transform,[dest[0]+p[0]*descriptor.scale,dest[1]+p[1]*descriptor.scale]));
        ctx.beginPath();polygon.forEach((p,index)=>index?ctx.lineTo(...p):ctx.moveTo(...p));ctx.closePath();ctx.fill();
      }
      const iris=ctx.getImageData(0,0,eyes.width,eyes.height).data,pixels=hair.getContext('2d').getImageData(0,0,hair.width,hair.height).data;
      let observed=0,covered=0;for(let i=3;i<iris.length;i+=4)if(iris[i]>128){observed++;if(pixels[i]>128)covered++;}
      assert.ok(observed>20,'the test must include real iris pixels');
      assert.equal(covered,0,`${id} / head ${head} / ${action} at ${phase}: hair covers ${covered} iris pixels`);
      samples++;engine.clearCache();
    }
    assert.equal(samples,90);
  }finally{engine.dispose();}
});

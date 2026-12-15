import {createRequire} from 'node:module';
import type {PoolClient,Pool} from 'pg';
import type {CharacterCommand,OriginalInventory,OriginalItemInstance} from '@mare/shared';
import {AuthFault} from '../auth/errors.js';
import {readOriginalInventory,reservedInventoryItems,writeInventory} from '../gameplay/inventory.js';
import {getGameCatalog} from '../gameplay/catalog.js';
import {supplyLot,settleSale} from './profession-lots.js';
import {readWorld} from './world.js';
import {finishOutgoingDaily} from './profession-daily.js';
import {professionWeek,professionLevel,type ProfessionId} from './crew-profession-rules.js';
import {readCharacterState} from './state.js';
import {readFighter} from './fighter.js';
import {sendOfficialMail} from './mail.js';

const require=createRequire(import.meta.url);
const R=require('../../../../profession-services.js'),F=require('../../../../forge-system.js');
const {potions,potionRules}=require('../../../../item-catalog.js');
type Command=Extract<CharacterCommand,{action:'profession.service'}>;
type Services=NonNullable<OriginalInventory['services']>;
type Adjustment=NonNullable<Services['adjustments']>[string];
function check(value:unknown,code='service_unavailable'):asserts value{
 if(!value)throw new AuthFault(409,code);
}
async function roster(c:PoolClient,id:string,lock=false){
 const crew=(await c.query(`SELECT g.id FROM mare_game.crew_members m JOIN mare_game.crews g ON g.id=m.crew_id
 WHERE m.character_id=$1 AND g.dissolved_at IS NULL ${lock?'FOR UPDATE OF g':''}`,[id])).rows[0]?.id;
 const members=crew?(await c.query(`SELECT m.character_id id,p.profession,p.experience FROM mare_game.crew_members m
 LEFT JOIN mare_game.character_professions p ON p.character_id=m.character_id WHERE m.crew_id=$1`,[crew])).rows:[];
 const levels=members.map(m=>({...m,level:m.profession?professionLevel(Number(m.experience)):0}));
 const own=levels.find(m=>m.id===id);
 return {crew:own?crew:null,own,members:levels,doctor:Math.max(0,...levels.filter(m=>m.profession==='doctor').map(m=>m.level))};
}
const gear=(i:OriginalInventory)=>[i.equipment.weapon,...i.inventory].filter((item):item is OriginalItemInstance=>!!item&&getGameCatalog().items[item.def]?.slot==='weapon');
const label=(item:OriginalItemInstance)=>getGameCatalog().items[item.def]!.name+' +'+(item.plus??0);
export async function readServices(c:PoolClient,id:string){
 if(!(await c.query("SELECT to_regclass('mare_game.crew_meals') ok")).rows[0].ok)return;
 const i=await readOriginalInventory(c,id);if(!i)return;
 const {crew,doctor}=await roster(c,id),s=i.services??{},defs=getGameCatalog().items;
 const pharmacy=crew?(await c.query('SELECT kind,tier,quantity FROM mare_game.crew_pharmacy WHERE crew_id=$1 AND quantity>0 ORDER BY kind,tier',[crew])).rows:[];
 const pantry=crew?(await c.query('SELECT attribute,power,quantity FROM mare_game.crew_meals WHERE crew_id=$1 AND quantity>0 ORDER BY attribute,power',[crew])).rows:[];
 const orders=crew?(await c.query(`SELECT id,owner_id,carpenter_id,weapon,label,kind,power,expires_at FROM mare_game.workshop_orders
 WHERE crew_id=$1 AND (owner_id=$2 OR carpenter_id=$2) AND expires_at>clock_timestamp() ORDER BY expires_at`,[crew,id])).rows:[];
 const now=Date.now();
 const payouts=(await c.query('SELECT product,amount::text,paid_at FROM mare_game.profession_commissions WHERE producer=$1 ORDER BY paid_at DESC LIMIT 5',[id])).rows;
 const scroll=i.inventory.find(item=>!item.locked&&item.boundToCharacter===id&&defs[item.def]?.id==='change-profession');
 return {payouts,change:s.change??null,scroll:scroll?.id,rollover:professionWeek(now).end,id,doctor,pharmacy,pantry,orders,now,food:s.food&&s.food.end>now?s.food:null,meals:s.meals??[],
  stock:{herb:s.herb??0,timber:s.timber??0,seasoning:s.seasoning??0,potions:i.potions,manaPotions:i.manaPotions??0,life2:s.life2??0,life3:s.life3??0,energy2:s.energy2??0,energy3:s.energy3??0},
  healthTiers:s.healthTiers??[1],manaTiers:s.manaTiers??[1],
  weapons:gear(i).filter(w=>!w.locked).map(w=>({id:w.id,label:label(w)})),
  adjustments:Object.values(s.adjustments??{}).filter(a=>a.end>now).map(a=>({...a,pearl:a.pearl?F.pearlOf(a.pearl,defs)?.name:null})),
  pearls:i.inventory.filter(p=>!p.locked&&F.pearlOf(p,defs)).map(p=>({id:p.id,name:F.pearlOf(p,defs).name}))};
}
async function pay(c:PoolClient,id:string,total:number,expected:number){
 check(Number.isSafeInteger(total)&&total>0&&expected===total,'service_quote_changed');
 check((await c.query('UPDATE mare_game.character_progression SET gold=gold-$2 WHERE character_id=$1 AND gold>=$2',[id,total])).rowCount,'crew_insufficient_gold');
}
async function save(c:PoolClient,id:string,i:OriginalInventory,request:string,details:{op:string;[key:string]:unknown}){
 const s=i.services!;
 const ends=Object.values(s.adjustments??{}).map(a=>a.end);
 if(s.food)ends.push(s.food.end);
 if(s.change)ends.push(s.change.end);
 if(ends.length)s.due=Math.min(...ends);else delete s.due;
 await c.query('UPDATE mare_game.game_inventory SET services=$2 WHERE character_id=$1',[id,s]);
 await writeInventory(c,id,i,{compact:false});
 if(['eat','close','expired','accept','insert'].includes(details.op)){
  const battle=(await c.query('SELECT simulation FROM mare_game.character_battles WHERE character_id=$1',[id])).rows[0]?.simulation;
  if(battle){
   const fighter=await readFighter(c,id,await readCharacterState(c,id));
   if(fighter.rulesetId==='original-character-v1'){
    const hp=Math.min(battle.hp,fighter.maxHp),energy=Math.min(battle.energy,fighter.stats.maxEnergy);
    if(hp<battle.hp||energy<battle.energy)
     await c.query("UPDATE mare_game.character_battles SET simulation=simulation||$2::jsonb WHERE character_id=$1",[id,{hp,energy}]);
   }
  }
 }
 await c.query('INSERT INTO mare_game.profession_receipts(character_id,request_id,details) VALUES($1,$2,$3)',[id,request,details]);
 await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}
export async function executeService(c:PoolClient,id:string,input:Command){
 const p=input.payload,request=input.requestId;
 const i=await readOriginalInventory(c,id);check(i);
 const s:Services=i.services??={};
 const now=(await c.query('SELECT clock_timestamp() now')).rows[0].now.getTime();
 const {crew,own,doctor,members}=await roster(c,id,true);
 const price=potions.health.price;
 if(p.op==='change'){
  check(!s.change,'profession_change_pending');
  const current=(await c.query('SELECT profession FROM mare_game.character_professions WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
  check(current,'profession_required');
  check(current.profession!==p.profession,'profession_unchanged');
  const world=await readWorld(c,id);
  check(world?.mapId==='lobby'&&world.area===null,'profile_port_only');
  const scroll=i.inventory.find(item=>item.id===p.itemId);
  check(scroll&&!scroll.locked&&scroll.boundToCharacter===id&&getGameCatalog().items[scroll.def]?.id==='change-profession'
    &&!(await reservedInventoryItems(c,id)).has(scroll.id),'item_protected');
  i.inventory=require('../../../../inventory-batch.js').consume(i.inventory,scroll.id);
  s.change={id:request,profession:p.profession,end:professionWeek(now).end};
 }else if(p.op==='priority'){
  s[p.kind==='health'?'healthTiers':'manaTiers']=p.order;
 }else if(p.op==='brew'){
  check(crew&&own?.profession==='doctor'&&R.quote(potions[p.kind].price,1,p.tier,own.level));
  const herbs=R.brewCost(p.tier,p.quantity);
  check((s.herb??0)>=herbs,'service_herb_required');
  s.herb=s.herb!-herbs;
  check((await c.query(`INSERT INTO mare_game.crew_pharmacy AS m VALUES($1,$2,$3,$4) ON CONFLICT(crew_id,kind,tier)
    DO UPDATE SET quantity=m.quantity+$4 WHERE m.quantity<=1000000000-$4`,[crew,p.kind,p.tier,p.quantity*R.config.lotSize])).rowCount,'inventory_stock_full');
  await supplyLot(c,crew,'potion:'+p.kind+':'+p.tier,id,request,p.quantity*R.config.lotSize);
 }else if(p.op==='buyPotion'){
  const q=R.quote(potions[p.kind].price,p.quantity,p.tier,doctor);
  check(crew&&q&&p.quantity<=potionRules.maxPurchase,'service_quote_changed');
  if(p.tier>1)check((await c.query(`UPDATE mare_game.crew_pharmacy SET quantity=quantity-$4
    WHERE crew_id=$1 AND kind=$2 AND tier=$3 AND quantity>=$4`,[crew,p.kind,p.tier,p.quantity])).rowCount,'service_stock_changed');
  const key=R.stock(p.kind,p.tier) as 'life2'|'life3'|'energy2'|'energy3';
  const stock=p.tier===1?(p.kind==='health'?i.potions:i.manaPotions):s[key]??0;
  check(stock!=null&&stock+p.quantity<=potionRules.maxStock,'inventory_stock_full');
  await pay(c,id,q.total,p.total);
  if(p.tier>1)await settleSale(c,crew,'potion:'+p.kind+':'+p.tier,id,request,p.quantity,q.total);
  if(p.tier!==1)s[key]=stock+p.quantity;
  else if(p.kind==='health')i.potions+=p.quantity;
  else {i.manaPotions=stock+p.quantity;await c.query('UPDATE mare_game.game_inventory SET mana_potions=$2 WHERE character_id=$1',[id,i.manaPotions]);}
 }else if(p.op==='prepare'){
  check(crew&&own?.profession==='cook'&&own.level>=5);
  const power=R.percent('cook',own.level);
  const required=R.cost(power,p.quantity);
  check((s.seasoning??0)>=required,'service_seasoning_required');
  s.seasoning=s.seasoning!-required;
  check((await c.query(`INSERT INTO mare_game.crew_meals AS m VALUES($1,$2,$3,$4) ON CONFLICT(crew_id,attribute,power)
    DO UPDATE SET quantity=m.quantity+$4 WHERE m.quantity<=1000000000-$4`,[crew,p.attribute,power,p.quantity])).rowCount,'inventory_stock_full');
  await supplyLot(c,crew,'meal:'+p.attribute+':'+power,id,request,p.quantity);
 }else if(p.op==='buyMeal'){
  check(crew);
  check((await c.query(`UPDATE mare_game.crew_meals SET quantity=quantity-$4 WHERE crew_id=$1 AND attribute=$2 AND power=$3 AND quantity>=$4`,[crew,p.attribute,p.power,p.quantity])).rowCount,'service_stock_changed');
  const total=R.mealPrice(price,p.power,p.quantity);
  await pay(c,id,total,p.total);
  const treasury=await settleSale(c,crew,'meal:'+p.attribute+':'+p.power,id,request,p.quantity,total);
  await c.query('UPDATE mare_game.crews SET treasury=treasury+$2 WHERE id=$1',[crew,treasury]);
  const meals=s.meals??=[],m=meals.find(row=>row.attribute===p.attribute&&row.power===p.power);
  if(m){check(m.quantity+p.quantity<=potionRules.maxStock,'inventory_stock_full');m.quantity+=p.quantity;}
  else meals.push({attribute:p.attribute,power:p.power,quantity:p.quantity});
 }else if(p.op==='eat'){
  const meal=s.meals?.find(row=>row.attribute===p.attribute&&row.power===p.power);
  check(meal&&meal.quantity>0);
  check((s.food&&s.food.end>now?s.food.id:null)===p.replace,'service_quote_changed');
  meal.quantity--;s.meals=s.meals!.filter(m=>m.quantity>0);
  s.food={id:request,attribute:p.attribute,power:p.power,start:now,end:now+R.config.hour};
 }else if(p.op==='close'||p.op==='insert'){
  const adj=s.adjustments?.[p.weapon];check(adj&&adj.owner===id);
  if(p.op==='close'){
   check(adj.id===p.adjustment);await release(c,id,i,adj);
  }else{
   check(adj.kind==='slot'&&!adj.pearl&&adj.end>now);
   const reserved=await reservedInventoryItems(c,id);
   check(gear(i).some(w=>w.id===p.weapon&&!w.locked)&&!reserved.has(p.weapon));
   const pearl=i.inventory.find(x=>x.id===p.pearl);
   check(pearl&&!pearl.locked&&!reserved.has(pearl.id)&&(!pearl.boundToCharacter||pearl.boundToCharacter===id)&&F.pearlOf(pearl,getGameCatalog().items));
   if((pearl.qty??1)>1){pearl.qty!--;adj.pearl={...pearl,id:request,qty:1};}
   else {adj.pearl=pearl;i.inventory.splice(i.inventory.indexOf(pearl),1);}
  }
 }else{
  check(crew);
  if(p.op==='request'){
   check(own?.profession==='carpenter'&&own.level>=5&&members.some(m=>m.id===p.owner));
   await c.query(`DELETE FROM mare_game.workshop_orders WHERE owner_id=$1 AND carpenter_id=$2 AND (expires_at<=clock_timestamp() OR crew_id<>$3)`,[p.owner,id,crew]);
   check((await c.query(`INSERT INTO mare_game.workshop_orders(id,crew_id,owner_id,carpenter_id,expires_at)
     VALUES($1,$2,$3,$4,clock_timestamp()+interval '15 minutes') ON CONFLICT DO NOTHING`,[request,crew,p.owner,id])).rowCount);
  }else{
   const order=(await c.query(`SELECT * FROM mare_game.workshop_orders WHERE id=$1 AND crew_id=$2 AND (owner_id=$3 OR carpenter_id=$3)
    AND expires_at>clock_timestamp() FOR UPDATE`,[p.order,crew,id])).rows[0];
   check(order);
   const provider=members.find(m=>m.id===order.carpenter_id);
   const available=async(wid:string)=>{
    const w=gear(i).find(w=>w.id===wid);
    check(id===order.owner_id&&w&&!w.locked&&!(await reservedInventoryItems(c,id)).has(wid)&&!s.adjustments?.[wid]);
    return w;
   };
   if(p.op==='cancel')await c.query('DELETE FROM mare_game.workshop_orders WHERE id=$1',[p.order]);
   else{
    check(provider?.profession==='carpenter'&&provider.level>=5&&members.some(m=>m.id===order.owner_id));
    if(p.op==='authorize'){
     check(!order.weapon);const w=await available(p.weapon);
     await c.query('UPDATE mare_game.workshop_orders SET weapon=$2,label=$3 WHERE id=$1',[p.order,w.id,label(w)]);
    }else if(p.op==='offer'){
     check(id===provider.id&&order.weapon&&!order.kind&&(p.kind==='attack'||provider.level===10));
     await c.query('UPDATE mare_game.workshop_orders SET kind=$2,power=$3 WHERE id=$1',[p.order,p.kind,p.kind==='slot'?0:R.percent('carpenter',provider.level)]);
    }else{
     check(order.kind&&(order.kind==='slot'?provider.level===10:order.power===R.percent('carpenter',provider.level)));
     const w=await available(order.weapon);check(label(w)===order.label,'service_quote_changed');
     const timber=R.woodCost(order.kind,order.power);
     if(provider.id===id){
      check((s.timber??0)>=timber,'service_timber_required');
      s.timber=s.timber!-timber;
     }else{
      // The owner and crew are locked already. Do not wait on an inverted character lock.
      check((await c.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE SKIP LOCKED',[provider.id])).rowCount,'service_provider_busy');
      check((await c.query(`UPDATE mare_game.game_inventory SET services=jsonb_set(services,'{timber}',to_jsonb((services->>'timber')::int-$2::int))
       WHERE character_id=$1 AND (services->>'timber')::int>=$2`,[provider.id,timber])).rowCount,'service_timber_required');
      await c.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[provider.id]);
      await c.query('INSERT INTO mare_game.profession_receipts(character_id,request_id,details) VALUES($1,$2,$3)',[provider.id,request,{op:'timber',order:order.id,timber}]);
     }
     (s.adjustments??={})[w.id]={id:request,owner:id,source:provider.id,weapon:w.id,kind:order.kind,power:order.power,start:now,end:now+R.config.hour};
     await c.query('DELETE FROM mare_game.workshop_orders WHERE owner_id=$1 AND weapon=$2',[id,w.id]);
    }
   }
  }
 }
 await save(c,id,i,request,{...p,crew});
}
async function release(c:PoolClient,id:string,i:OriginalInventory,adj:Adjustment){
 const unit=adj.pearl;
 if(unit){
  if(i.inventory.length<getGameCatalog().capacity)i.inventory.push(unit);
  else await sendOfficialMail(c,id,{source:'system',sourceId:adj.id,rewardId:'workshop-return',title:'Pérola devolvida',message:'O ajuste temporário terminou.',makeAttachments:()=>[unit]});
 }
 delete i.services!.adjustments![adj.weapon];
}
type Ingredient='seasoning'|'timber'|'herb';
export async function settlePendingChange(c:PoolClient,id:string,now:number){
 // The same character lock serializes offline cleanup, profile refresh and commands.
 await c.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[id]);
 const i=await readOriginalInventory(c,id),s=i?.services,change=s?.change;
 if(!i||!s||!change||change.end>now)return;
 const selected=(await c.query<{profession:ProfessionId;experience:number}>(
  'SELECT profession,experience FROM mare_game.character_professions WHERE character_id=$1 FOR UPDATE',[id])).rows[0];
 check(selected);
 const receipt=require('node:crypto').randomUUID();
 await finishOutgoingDaily(c,id,selected,change.id,now);
 const xp=R.retained(selected.experience);
 const target=R.materialKey(change.profession) as Ingredient|undefined;
 const converted:Partial<Record<Ingredient,number>>={};
 if(target){
  for(const key of ['seasoning','timber','herb'] as const){
   if(key===target||!s[key])continue;
   converted[key]=R.retained(s[key]);
   s[target]=(s[target]??0)+converted[key]!;
   s[key]=0;
  }
 }
 await c.query('UPDATE mare_game.character_professions SET profession=$2,experience=$3,chosen_at=$4 WHERE character_id=$1',
   [id,change.profession,xp,new Date(change.end)]);
 if(selected.profession==='carpenter')await c.query('DELETE FROM mare_game.workshop_orders WHERE carpenter_id=$1',[id]);
 delete s.change;
 await save(c,id,i,receipt,{op:'professionChanged',change,previous:selected,xp,converted});
}
export async function sweepServices(pool:Pool){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  const rows=(await c.query(`SELECT ch.id,clock_timestamp() now FROM mare_game.game_inventory i JOIN mare_game.characters ch ON ch.id=i.character_id
   WHERE services ? 'due' AND (services->>'due')::bigint<=extract(epoch FROM now())*1000 ORDER BY ch.id LIMIT 40 FOR UPDATE OF ch SKIP LOCKED`)).rows;
  for(const {id,now} of rows){
   let i=await readOriginalInventory(c,id);
   if(i?.services?.change&&i.services.change.end<=now.getTime()){
    await settlePendingChange(c,id,now.getTime());
    i=await readOriginalInventory(c,id);
   }
   if(!i?.services)continue;
   const s=i.services,expired=Object.values(s.adjustments??{}).filter(a=>a.end<=now.getTime());
   const food=s.food&&s.food.end<=now.getTime()?s.food:null;
   if(food)delete s.food;
   for(const a of expired)await release(c,id,i,a);
   if(food||expired.length)await save(c,id,i,require('node:crypto').randomUUID(),{op:'expired',food:food?.id,adjustments:expired.map(a=>a.id)});
  }
  await c.query('COMMIT');
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}

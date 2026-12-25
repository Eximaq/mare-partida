import {createRequire} from 'node:module';
const costs=createRequire(import.meta.url)('../../../../character-catalog.js');
const scale=1000000n;
// One short read and at most one write per batch in the caller's character transaction.
export async function huntBatch(c,id,state){
 const {rows:[row]}=await c.query(`SELECT p.level_start_experience AS start,coalesce(x.rest,0) AS rest
   FROM mare_game.character_progression p LEFT JOIN mare_game.launch_xp x USING(character_id)
   WHERE p.character_id=$1 FOR UPDATE OF p`,[id]);
 if(!row)throw Error('character_state_unavailable');
 let level=state.level,rest=BigInt(row.rest)%scale,into=BigInt(state.experience)-BigInt(row.start);
 return {
  get level(){return level},
  award(base,bonus,boosts){
   const raw=BigInt(Math.round(base*1e6))*(100n+BigInt(boosts.xp))*(boosts.vip?120n:100n)/10000n+scale*BigInt(bonus);
   const units=rest+(level<60?raw*2n:raw/2n);
   rest=units%scale;
   const grant=units/scale;
   into+=grant;
   while(into>=BigInt(costs.xpNeeded(level))){into-=BigInt(costs.xpNeeded(level));level++}
   return grant;
  },
  async save(){
   if(+row.rest===Number(rest))return;
   await c.query('INSERT INTO mare_game.launch_xp(character_id,rest) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET rest=excluded.rest',[id,Number(rest)]);
  }
 };
}

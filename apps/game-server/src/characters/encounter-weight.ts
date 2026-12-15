import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
const rules=createRequire(import.meta.url)('../../../../weekly-boss-rules.cjs');
type Family='weekly'|'swords'|'chronicles';
type Award={rare:string|null;left:number;pity:number};
const prizes={
 weekly:[{id:'rankB',cost:350,chance:.015},{id:'haki',cost:290,chance:.015}],
 swords:[{id:'S',cost:400,chance:.0025},{id:'A',cost:350,chance:.01},{id:'B',cost:290,chance:.05}],
 chronicles:[{id:'weapon',cost:350,chance:.10}]
};
export function weights(scores:Record<string,{damage:number}>){
 const board=rules.damageRanking(scores,Infinity) as {id:string;damage:number}[];
 const ranks=new Map(board.map((row,i)=>[row.id,i+1]));
 return (id:string,stones=0):number=>rules.budget(ranks.get(id)??0,scores[id]?.damage??0,board[0]?.damage??0,stones);
}

// Called inside the encounter transaction. Serialise even the first pity roll.
export async function settleWeight(c:PoolClient,family:Family,event:string,id:string,points:number,random:()=>number):Promise<Award>{
 await c.query('SELECT id FROM mare_game.characters WHERE id=$1 FOR UPDATE',[id]);
 const previous=await c.query('SELECT pity FROM mare_game.encounter_weight WHERE character_id=$1 AND family=$2 ORDER BY created_at DESC LIMIT 1',[id,family]);
 const award:Award=rules.distribute(points,prizes[family],previous.rows[0]?.pity??0,random);
 await c.query(`INSERT INTO mare_game.encounter_weight(character_id,family,encounter_id,points,rare,remaining,pity)
   VALUES($1,$2,$3,$4,$5,$6,$7)`,[id,family,event,points,award.rare,award.left,award.pity]);
 return award;
}

export function fragments(left:number){
 return Math.min(8,Math.ceil(left/50));
}

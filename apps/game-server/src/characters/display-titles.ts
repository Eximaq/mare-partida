import {createRequire} from 'node:module';
import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';

const H=createRequire(import.meta.url)('../../../../hierarchy-system.js') as {title:(faction:string,tier:number)=>string};
export const betaTitleId='beta-golden-age';
export const betaTitleText='Membro da Era de Ouro';
export type StaffRank='MOD'|'ADM'|'DEV';
type Title={id:string;label:string;gold:boolean};

export async function readDisplayTitles(client:PoolClient,ids:string[]){
 const views=new Map<string,{selected:string;options:Title[];staffRole?:StaffRank}>();
 if(!ids.length)return views;
 const schema=(await client.query("SELECT to_regclass('mare_game.character_display_titles') IS NOT NULL AS present, to_regclass('mare_game.account_staff_roles') IS NOT NULL AS staff")).rows[0];
 if(!schema.present)return views;
 const {rows}=await client.query(`
  SELECT c.id,c.faction_id,coalesce(h.tier,1) tier,d.title_id,${schema.staff?'sr.rank':'NULL'} staff_role,
   (SELECT jsonb_agg(jsonb_build_object('id',g.title_id,'label',g.label) ORDER BY g.title_id) FROM mare_game.character_special_titles g WHERE g.character_id=c.id) AS special,
   EXISTS(SELECT 1 FROM mare_game.social_mail m WHERE m.character_id=c.id AND m.claimed_at IS NOT NULL AND m.reward_id='beta-donation') AS beta
  FROM mare_game.characters c
  LEFT JOIN mare_game.character_hierarchy h ON h.character_id=c.id
  LEFT JOIN mare_game.character_display_titles d ON d.character_id=c.id
  ${schema.staff?'LEFT JOIN mare_game.account_staff_roles sr ON sr.account_id=c.account_id':''}
  WHERE c.id=ANY($1::uuid[])`,[ids]);
 for(const row of rows){
  const options=Array.from({length:row.tier},(_,i)=>({id:'hierarchy-'+(i+1),label:H.title(row.faction_id,i+1),gold:false}));
  for(const title of row.special??[]){
   if(options.some(x=>x.id===title.id))continue;
   options.push({id:title.id,label:title.id===betaTitleId?betaTitleText:title.label,gold:title.id===betaTitleId});
  }
  if(row.beta&&!options.some(x=>x.id===betaTitleId))options.push({id:betaTitleId,label:betaTitleText,gold:true});
  views.set(row.id,{...(row.staff_role?{staffRole:row.staff_role}:{}),selected:options.some(x=>x.id===row.title_id)?row.title_id:'hierarchy-'+row.tier,options});
 }
 return views;
}
export async function displayTitles(client:PoolClient,ids:string[]){
 const views=await readDisplayTitles(client,ids);
 return new Map([...views].map(([id,view])=>[id,{...view.options.find(x=>x.id===view.selected)!,...(view.staffRole?{staffRole:view.staffRole}:{})}]));
}
export async function selectDisplayTitle(client:PoolClient,id:string,titleId:string){
 const {rows:[character]}=await client.query('SELECT state_version::text version FROM mare_game.characters WHERE id=$1',[id]);
 if(Number(character?.version)>=Number.MAX_SAFE_INTEGER)throw new AuthFault(503,'state_version_exhausted');
 const view=(await readDisplayTitles(client,[id])).get(id);
 if(!view?.options.some(title=>title.id===titleId))throw new AuthFault(409,'display_title_locked');
 await client.query('INSERT INTO mare_game.character_display_titles(character_id,title_id) VALUES($1,$2) ON CONFLICT(character_id) DO UPDATE SET title_id=EXCLUDED.title_id',[id,titleId]);
 await client.query('UPDATE mare_game.characters SET state_version=state_version+1 WHERE id=$1',[id]);
}

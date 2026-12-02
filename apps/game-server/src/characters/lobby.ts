import type {PoolClient} from 'pg';
import type {WorldSnapshot} from '@mare/shared';
import {readWorld} from './world.js';
import {displayTitles} from './display-titles.js';
import {lobbyCapacity,readLobbyChannels} from './lobby-channels.js';
import {publicOutfit} from './peer-appearance.js';
const limit=lobbyCapacity-1;
/** Public visual projection only. No client position, private inventory or account/session identifier. */
export async function readLobby(client:PoolClient,id:string,world:WorldSnapshot|null){
 const players:Array<{id:string;name:string;classId:string;factionId:string;hierarchyTier:number|null;displayTitle?:{id:string;label:string;gold:boolean};crew?:{tag:string;flag:string};fruitId?:string;zoanTransformed?:true;world:WorldSnapshot}&ReturnType<typeof publicOutfit>>=[];
 if(world?.mapId!=='lobby')return {players,limit,truncated:false};
 const capabilities=(await client.query("SELECT to_regclass('mare_game.character_profile') present,to_regclass('mare_game.crews') IS NOT NULL crews,to_regclass('mare_game.character_hierarchy') IS NOT NULL hierarchy,to_regclass('mare_game.lobby_channel_members') IS NOT NULL channels,to_regclass('mare_game.character_battles') IS NOT NULL battles")).rows[0];
 if(!capabilities.present)return {players,limit,truncated:false};
 const channel=capabilities.channels?(await readLobbyChannels(client,id)).channels.find(x=>x.current):null;
 if(capabilities.channels&&!channel)return {players,limit,truncated:false};
 const rows=(await client.query(`SELECT c.id,c.name,c.class_id,c.faction_id,p.appearance,p.preferences,i.equipment,to_jsonb(p)->'cosmetics'->'equipped' cosmetics,${capabilities.hierarchy?'h.tier':'NULL'} hierarchy_tier${capabilities.crews?',g.tag crew_tag,g.flag crew_flag':''}${capabilities.battles?",CASE WHEN b.simulation#>>'{fruit,transformed}'='true' AND b.simulation#>>'{fruit,id}'=i.equipment#>>'{akuma_no_mi,fruitId}' THEN b.simulation#>>'{fruit,id}' END zoan_id":''}
 FROM mare_game.characters c
 JOIN mare_game.character_world w ON w.character_id=c.id AND w.map_id='lobby' AND w.rules_hash=$2
 JOIN mare_game.character_control cc ON cc.character_id=c.id
 JOIN mare_game.app_sessions s ON s.id=cc.session_id AND s.account_id=c.account_id
 JOIN mare_game.accounts a ON a.id=c.account_id
 JOIN mare_game.character_profile p ON p.character_id=c.id
 JOIN mare_game.game_inventory i ON i.character_id=c.id
 ${capabilities.battles?'LEFT JOIN mare_game.character_battles b ON b.character_id=c.id':''}
 ${capabilities.hierarchy?'LEFT JOIN mare_game.character_hierarchy h ON h.character_id=c.id':''}
 ${capabilities.crews?'LEFT JOIN mare_game.crew_members m ON m.character_id=c.id LEFT JOIN mare_game.crews g ON g.id=m.crew_id AND g.dissolved_at IS NULL':''}
 WHERE c.id<>$1 ${channel?'AND EXISTS(SELECT 1 FROM mare_game.lobby_channel_members l WHERE l.character_id=c.id AND l.channel_id=$4 AND l.reserved_until>clock_timestamp())':''} AND cc.expires_at>clock_timestamp() AND s.kind='play'
 AND s.revoked_at IS NULL AND s.expires_at>clock_timestamp() AND s.idle_expires_at>clock_timestamp()
 AND s.provider_valid_until>clock_timestamp() AND s.account_epoch=a.auth_epoch
 ORDER BY c.id LIMIT $3`,[id,world.rulesHash,limit+1,...(channel?[channel.id]:[])])).rows;
 const titles=await displayTitles(client,rows.map(row=>row.id));
 for(const row of rows.slice(0,limit)){
  const motion=await readWorld(client,row.id);
  // A travel committed between the roster query and the position query must not leak a hunt.
  if(motion?.mapId!=='lobby')continue;
  const displayTitle=titles.get(row.id);
  players.push({id:row.id,name:row.name,classId:row.class_id,factionId:row.faction_id,hierarchyTier:row.hierarchy_tier,...(displayTitle?{displayTitle}:{}),...publicOutfit(row.appearance,row.preferences,row.equipment,row.cosmetics),...(row.zoan_id?{fruitId:row.zoan_id,zoanTransformed:true as const}:{}),...(row.crew_tag?{crew:{tag:row.crew_tag,flag:row.crew_flag}}:{}),world:motion});
 }
 return {players,limit,truncated:rows.length>limit,...(channel?{channel}:{})};
}

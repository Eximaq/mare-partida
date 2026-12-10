import type {PoolClient} from 'pg';
import {AuthFault} from '../auth/errors.js';

export const characterNameKey=(name:string)=>name.normalize('NFC').trim().toLocaleLowerCase('pt-BR');

// Identity changes are rare. The shared lock also covers creation, so a paid
// rename cannot race a new account for the same name. Existing duplicate names
// remain valid; they are never rewritten by a migration.
export async function reserveCharacterName(client:PoolClient,name:string,exceptId?:string){
 await client.query('SELECT pg_advisory_xact_lock(1296126533,1312902469)');
 const key=characterNameKey(name);
 const names=await client.query<{id:string;name:string}>('SELECT id,name FROM mare_game.characters WHERE id IS DISTINCT FROM $1::uuid',[exceptId??null]);
 // Compare with the same Unicode normalization regardless of database locale.
 if(names.rows.some(row=>characterNameKey(row.name)===key))throw new AuthFault(409,'character_name_taken');
}

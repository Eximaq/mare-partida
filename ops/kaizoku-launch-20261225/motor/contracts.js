async function lockContractValue(client,id,cycle,period,objective){
 const {rows:[hero]}=await client.query('SELECT level FROM mare_game.character_progression WHERE character_id=$1',[id]);
 const idx=Math.min(missionBase.length,hero.level)-1;
 const [monster,area]=missionMonster[idx],base=missionBase[idx];
 const {rows:[r]}=await client.query(`INSERT INTO mare_game.launch_contract_xp(character_id,period,cycle,objective,level,monster,area,base,xp)
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(character_id,period,cycle,objective)
 DO UPDATE SET xp=launch_contract_xp.xp RETURNING xp`,[id,period,cycle,objective.id,hero.level,monster,area,base,base*(period==='daily'?7:49)]);
 return r.xp;
}

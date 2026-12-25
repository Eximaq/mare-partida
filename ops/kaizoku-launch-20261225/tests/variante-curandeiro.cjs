const Module=require('node:module'),original=Module.prototype._compile, assert=require('node:assert/strict')
const world=require.resolve('../motor/world-battle.cjs')
let count=0
Module.prototype._compile=function(s,file){
 if(file===world){
 const a="(b.guard>0?1-(stats.protection||0):1)"
 assert.equal(s.split(a).length,2)
 s=s.replace(a,"(b.guard>0?1-(classId==='healer'&&b.blessing>0&&classBalance.isPvp(c)?Math.min(stats.protection||0,.12):stats.protection||0):1)")
 count++
 }
 return original.call(this,s,file)
}
const b=require('../../motor/combat-balance'),damage=b.classDamage
b.classDamage=function(n,c,src,actor){
 const raw=damage(n,c,src,actor)
 return c.classId==='healer'&&src==='basic'&&b.isPvp(c)&&!actor?.fruit?.transformed?raw*.85:raw
}
require('./matriz-coliseu.cjs')
assert.equal(count,1)

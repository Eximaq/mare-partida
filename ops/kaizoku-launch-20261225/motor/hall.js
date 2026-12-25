 function opponentHall(self,candidates,{recentIds=[]}={}){
  if(!Number.isFinite(self.power)||self.power<=0)return [];
  const seen=new Set([self.id]),accounts=new Set(self.accountId?[self.accountId]:[]);
  const recent=new Set(recentIds);
  const distance=p=>Math.abs(p.power-self.power);
  const bucket=p=>Math.ceil(distance(p)*20/self.power);
  const scoreGap=p=>Math.abs(points(p.points)-points(self.points));
  const rows=candidates.filter(p=>p.id!==self.id&&(!self.accountId||self.accountId!==p.accountId)&&
    Number.isFinite(p.power)&&p.power>0&&distance(p)*4<=self.power);
  rows.sort((a,b)=>bucket(a)-bucket(b)||Number(recent.has(a.id))-Number(recent.has(b.id))||
   distance(a)-distance(b)||scoreGap(a)-scoreGap(b)||String(a.id).localeCompare(String(b.id)));
  const fresh=rows.filter(p=>!recent.has(p.id));
  // Only re-offer a recent opponent if there is no fresh match in the safe range.
  const pool=fresh.length?fresh:rows.sort((a,b)=>recentIds.indexOf(b.id)-recentIds.indexOf(a.id)).slice(0,1);
  const out=[];
  for(const p of pool){
    if(seen.has(p.id)||accounts.has(p.accountId))continue;
    seen.add(p.id);if(p.accountId)accounts.add(p.accountId);out.push(p);
    if(out.length===5)break;
  }
  return out;
 }
 function chooseOpponent(self,candidates,options){return opponentHall(self,candidates,options)[0]??null}

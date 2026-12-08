type Snapshot = Record<string, unknown>;
type ChangedFields = { set: Snapshot; remove: string[] };
type FullFrame = { type:'frame'; frame:Snapshot };
type FrameDelta = { type:'frame_delta'; frame:ChangedFields; battle?:ChangedFields };

function object(value:unknown): value is Snapshot {
  return value!==null && typeof value==='object' && !Array.isArray(value);
}

function compareFields(current:Snapshot, previous:Map<string,string>, except?:string) {
  const next=new Map<string,string>();
  const set:Snapshot=Object.create(null);
  const remove:string[]=[];
  for(const [key,value] of Object.entries(current)){
    if(key===except )continue;
    const encoded=JSON.stringify(value);
    if(encoded===undefined)continue;
    next.set(key,encoded);
    if(previous.get(key)!==encoded)set[key]=value;
  }
  for(const key of previous.keys()){
    if(key!==except&&!next.has(key))remove.push(key);
  }
  return { next, delta:{set,remove} };
}

/** One encoder per ordered socket. Each reconnect starts with an independent snapshot. */
export function createFrameEncoder() {
  let previous:Map<string,string>|undefined;
  let previousBattle:Map<string,string>|undefined;
  let previousBattleValue:string|undefined;
  return (frame:Snapshot):FullFrame|FrameDelta=>{
    const battle=object(frame.battle)?frame.battle:undefined;
    const root=compareFields(frame,previous??new Map(),'battle');
    const fields=battle&&compareFields(battle,previousBattle??new Map());
    const battleValue=battle ? undefined : JSON.stringify(frame.battle);
    if(fields && !previousBattle)root.delta.set.battle=battle;
    if(!fields && (previousBattle || battleValue!==previousBattleValue)){
      if(battleValue===undefined)root.delta.remove.push('battle');
      else root.delta.set.battle=frame.battle;
    }
    const didBattleChange=fields&&previousBattle&&
      (Object.keys(fields.delta.set).length>0||fields.delta.remove.length>0);
    const result:FullFrame|FrameDelta=previous
      ?{type:'frame_delta',frame:root.delta,...(didBattleChange?{battle:fields.delta}:{})}
      :{type:'frame',frame};
    previous=root.next;
    previousBattle=fields?fields.next:undefined;
    previousBattleValue=battleValue;
    return result;
  };
}

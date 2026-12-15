"""Apply the hub to the verified staff module of the VPS, preserving all mutation handlers."""
from pathlib import Path
from hashlib import sha256
import sys

BASE = '76adf4c1e2826d359bed089e850c507397f70005846f5300d689fc864d1ff778'

def replace(s, old, new):
    if s.count(old) != 1:
        raise ValueError('Revisar o módulo de equipe em ' + old[:64])
    return s.replace(old,new)

def assemble(source):
    s = source.read_bytes().replace(b'\r\n',b'\n')
    if sha256(s).hexdigest() != BASE:
        raise ValueError('A versão de equipe mudou')
    s = s.decode()
    actions = s[s.index('function newItem('):]
    helpers = Path(__file__).with_name('reports.mjs').read_text('utf8')
    s = "import {canManageEconomy} from './referral-commissions.js';\n" + helpers + '\n' + s
    s = replace(s,'export const staffDirectorySchema = z.strictObject({',"""export const staffDirectorySchema = z.union([reportSchema(z), z.strictObject({
    status: z.enum(['online','offline','restricted']).optional(),
    overview: z.boolean().optional(),""")
    s = replace(s,'});\nexport const staffActionSchema', '})]);\nexport const staffActionSchema')
    marker='export async function staffDirectory(client, accountId, input) {\n    const viewer = await actorRank(client, accountId);'
    s = replace(s,marker,marker+"""
    if (input.report) {
        if (viewer!=='DEV' || !await canManageEconomy(client,accountId))
            throw new AuthFault(403,'economy_developer_required');
        return readReport(client,input);
    }
    let overview;
    if (input.overview) {
        const {rows:[counts]}=await client.query(`
          SELECT count(*)::int AS total,count(*) FILTER(WHERE status='online')::int AS online,
             count(*) FILTER(WHERE status IN ('banned','suspended'))::int AS restricted
          FROM (SELECT ${presence} AS status FROM mare_game.characters c
            JOIN mare_game.accounts a ON a.id=c.account_id
            LEFT JOIN mare_game.staff_suspensions b ON b.account_id=c.account_id
            ${presenceJoins}) counts`);
        overview={...counts, reports:viewer==='DEV' && await canManageEconomy(client,accountId),
          items:viewer==='MOD'?[]:defs.map((d,id)=>({...describeItem(d,id),sendable:id<=maxDef && id!==navigatorBoots}))};
    }""")
    s = replace(s,"(NOT $6::boolean OR presence.status='online')",
        "($6::text='' OR presence.status=$6 OR ($6='restricted' AND presence.status IN ('banned','suspended')))")
    s = replace(s,'input.onlineOnly ?? false','input.onlineOnly ? "online" : input.status ?? ""')
    s = replace(s,'return { viewer, players, next:', 'return { viewer, players, overview, next:')
    start=s.index('    const inventory = stock?.inventory.map')
    end=s.index('    return { viewer, manageable', start)
    s=s[:start]+"""    const reserved=stock ? await reservedInventoryItems(client,p.id) : new Set();
    const uuids=stock?.inventory.map(i=>i.id).filter(id=>z.uuid().safeParse(id).success)??[];
    const protectedItems=new Set(uuids.length ? (await client.query('SELECT item_id FROM mare_game.supporter_pack_items WHERE item_id=ANY($1::uuid[])',[uuids])).rows.map(r=>r.item_id) : []);
    const inventory=stock?.inventory.map(i=>({...describeInstance(i,defs),
      protected:!!i.locked||reserved.has(i.id)||protectedItems.has(i.id)}))??[];
""" +s[end:]
    s=replace(s,'inventory, ...profile','inventory, stock:stock?stockInfo(stock,defs):null, ...profile')
    s=replace(s,'({ id, name: def.name, rarity: def.rarity ?? \'common\' })','describeItem(def,id)')
    if not s.endswith(actions):
        raise ValueError('As operações de escrita precisam permanecer inalteradas')
    return s.encode()

if __name__=='__main__':
    Path(sys.argv[2]).write_bytes(assemble(Path(sys.argv[1])))

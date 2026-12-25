const assert=require('node:assert/strict')
const {plan}=require('../motor/direitos.cjs')
const people=[{account:'a',hero:'1',peak:99,earned:1399},{account:'b',hero:'2',peak:100,earned:1400,coby:true,bits:43},{account:'c',peak:0},{account:'b',hero:'3',peak:118,hat:true},{account:'d',hero:'4',peak:1,beta:true}]
const pay=(account,amount,i)=>({account,amount,receipt:'pay'+i,proof:'ref'+i,paid:true})
const pack=(account,units)=>({account,receipt:'skin'+account,confirmed:true,delivered:true,complete:true,prior:100,units})
const data={people,payments:[pay('a',100,1),pay('b',10,2),pay('c',90,3),pay('c',1,4),{...pay('a',10,5),cancelled:true}],orders:[pack('a',100),pack('b',null)]}
const result=plan(data),t=result.summary.totals
assert.deepEqual(plan(data),result)
assert.equal(result.issues.length,0)
assert.equal(t.paid,101);assert.equal(t.luffy,2);assert.equal(t.drum,1);assert.equal(t.coby,1)
assert.equal(t['straw-hat-v3'],1);assert.equal(t['winter-3'],1)
assert.equal(result.rights.filter(r=>r.account_id==='b'&&r.code.startsWith('drum-')&&!r.code.includes('title')).length,15)
assert.equal(result.rights.find(r=>r.account_id==='b'&&r.kind==='credit').qty,10)
assert(!result.rights.find(r=>r.account_id==='a'&&r.kind==='credit'))
assert(plan({...data,payments:[...data.payments,data.payments[0]]}).issues.length)
assert(plan({...data,orders:[{...pack('c',100),prior:5}]}).issues.length)
assert(plan({...data,orders:[{...pack('a',100),complete:false}]}).issues.length)
assert(plan({...data,payments:[{...pay('a',200,6),disputed:true}]}).issues.length)
console.log('PASS direitos, duplicidade, estorno, compra mista, pacote e recargas separadas')

const played=plan({people:[{account:'a',moved:true},{account:'a',beta:true},{account:'b',moved:true},{account:'c'},{account:'d',beta:true}],payments:[],orders:[]})
assert.equal(played.summary.totals.beta,3)
assert(!played.rights.find(x=>x.account_id==='c'))

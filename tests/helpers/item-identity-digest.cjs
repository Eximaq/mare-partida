'use strict';
const {createHash}=require('node:crypto');

// Preserve numeric save IDs and their identities across balance and capacity changes.
function itemIdentityDigest(items){
 const identities=items.map(item=>[item.id??null,item.name,item.slot??null,item.type??null,item.kind??null]);
 return createHash('sha256').update(JSON.stringify(identities)).digest('hex');
}

module.exports={itemIdentityDigest};

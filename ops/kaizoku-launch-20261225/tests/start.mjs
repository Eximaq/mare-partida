for(const file of ['characters/commands','characters/party-worker','characters/coliseu','characters/social-contacts','characters/profile','characters/mail','characters/contracts','auth/service']){
 try{await import('../dist/'+file+'.js');console.log('OK',file)}catch(e){console.log(file,e.stack.slice(0,430));process.exitCode=1;break}
}

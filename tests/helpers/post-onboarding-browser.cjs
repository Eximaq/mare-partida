'use strict';

async function preparePostOnboarding(context) {
 await context.addInitScript(()=>{
  const key='mare-partida-player-ui-v1';
  if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({tutorialStatus:'dismissed'}));
 });
}

module.exports={preparePostOnboarding};

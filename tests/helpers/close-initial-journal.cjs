'use strict';

const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');

function installJournalCloseProbe(token) {
  const panel = document.getElementById('panelOverlay');
  const session = globalThis.MareGameSession;
  const probe = {
    token, document, href: location.href, panel, session,
    characterId: session?.data?.character?.id,
    initialOpen: !!panel && panel.dataset.uiPanel === 'journal' &&
      !panel.classList.contains('hidden') && panel.getClientRects().length > 0,
    initiallyAuthenticated: !!session?.available && !!session?.controlled &&
      !!session?.data?.character?.id && !!session?.data?.online?.battle,
    trustedClicks: 0,
  };
  probe.listener = event => {
    const button = event.target?.closest?.('#closePanel');
    if (event.isTrusted && button && panel?.contains(button)) probe.trustedClicks++;
  };
  globalThis.__weeklyJournalCloseProbe = probe;
  document.addEventListener('click', probe.listener, true);
}

function readJournalCloseProbe(token) {
  const probe = globalThis.__weeklyJournalCloseProbe;
  if (!probe || probe.token !== token) return null;
  const panel = document.getElementById('panelOverlay');
  const session = globalThis.MareGameSession;
  const controls = document.getElementById('captainMenuTrigger');
  const visible = element => {
    if (!element) return false;
    const style = getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' &&
      element.getClientRects().length > 0;
  };
  return {
    sameDocument: probe.document === document,
    sameURL: probe.href === location.href,
    sameSession: probe.session === session,
    sameCharacter: !!probe.characterId && probe.characterId === session?.data?.character?.id,
    initialOpen: probe.initialOpen,
    initiallyAuthenticated: probe.initiallyAuthenticated,
    trustedClicks: probe.trustedClicks,
    panelPresent: !!panel,
    samePanel: panel === probe.panel,
    hiddenClass: !!panel?.classList.contains('hidden'),
    panelHidden: !!panel && !visible(panel),
    authenticated: !!session?.available && !!session?.data?.character?.id && !!session?.data?.online?.battle,
    controlled: !!session?.controlled,
    mapId: session?.data?.online?.world?.mapId ?? null,
    controlsUsable: visible(controls) && !controls.disabled &&
      controls.getAttribute('aria-disabled') !== 'true' && !controls.closest('[inert]'),
  };
}

function removeJournalCloseProbe(token) {
  const probe = globalThis.__weeklyJournalCloseProbe;
  if (probe?.token !== token) return;
  document.removeEventListener('click', probe.listener, true);
  delete globalThis.__weeklyJournalCloseProbe;
}

function journalCloseAccepted(state) {
  return !!state && state.sameDocument === true && state.sameURL === true &&
    state.sameSession === true && state.sameCharacter === true &&
    state.initialOpen === true && state.initiallyAuthenticated === true &&
    Number.isSafeInteger(state.trustedClicks) && state.trustedClicks > 0 &&
    state.panelPresent === true && state.samePanel === true &&
    state.hiddenClass === true && state.panelHidden === true &&
    state.authenticated === true && state.controlled === true &&
    state.mapId === 'lobby' && state.controlsUsable === true;
}

async function closeInitialJournal(page, {onRecovery = () => {}} = {}) {
  const journal = page.locator('#panelOverlay[data-ui-panel=journal]');
  await journal.waitFor({state: 'visible', timeout: 10000});
  const token = randomUUID();
  await page.evaluate(installJournalCloseProbe, token);
  try {
    let recovered = false;
    try {
      await page.locator('#closePanel').click();
    } catch (error) {
      // Some constrained Chromium runs dispatch the click but fail to acknowledge
      // its completion. Never recover from actionability alone or a missing node.
      if (error?.name !== 'TimeoutError') throw error;
      const state = await page.evaluate(readJournalCloseProbe, token).catch(() => null);
      if (!journalCloseAccepted(state)) throw error;
      recovered = true;
    }
    await journal.waitFor({state: 'hidden'});
    const state = await page.evaluate(readJournalCloseProbe, token);
    assert(journalCloseAccepted(state), 'Journal close must preserve the authenticated port and usable controls: ' + JSON.stringify(state));
    if (recovered) onRecovery(state);
    return {recovered, state};
  } finally {
    await page.evaluate(removeJournalCloseProbe, token).catch(() => {});
  }
}

module.exports = {closeInitialJournal, journalCloseAccepted};

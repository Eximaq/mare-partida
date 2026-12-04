/* Approved entry presentation. Authentication remains owned by login.js. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const descriptions = {
    login: ['Bem-vindo a bordo', 'Seu próximo destino espera por você.'],
    signup: ['Comece sua jornada', 'Prepare-se para escrever sua própria lenda.'],
    recover: ['Recupere o acesso', 'Use o e-mail da sua conta para voltar a bordo.']
  };
  const modeButtons = [...document.querySelectorAll('[data-mode]')];
  function updateMode() {
    if ($('login-view').hidden) return;
    // Read the mode accepted by login.js, which ignores clicks while busy.
    const mode = modeButtons.find(button => button.getAttribute('aria-pressed') === 'true')?.dataset.mode;
    if (!descriptions[mode]) return;
    for (const button of modeButtons) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
    $('panel-title').textContent = descriptions[mode][0];
    $('panel-description').textContent = descriptions[mode][1];
    $('password-hint').hidden = mode !== 'signup';
    $('recover-back').hidden = mode !== 'recover';
  }
  for (const button of modeButtons) button.addEventListener('click', updateMode);
  // The native reset flow opens the login view again after a successful reset.
  const viewObserver = new MutationObserver(updateMode);
  viewObserver.observe($('login-view'), { attributes: true, attributeFilter: ['hidden'] });
  updateMode();
  $('show-password').addEventListener('click', () => {
    const show = $('password').type === 'password';
    $('password').type = show ? 'text' : 'password';
    $('show-password').setAttribute('aria-pressed', String(show));
    $('show-password').setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
  });

  const media = matchMedia('(prefers-reduced-motion: reduce)');
  let background = null, paused = media.matches, pageActive = true;
  function syncBackground() {
    if (!background) return;
    if (pageActive && !document.hidden) background.show(!paused);
    else background.hide();
  }
  function updateMotion() {
    $('motion-toggle').setAttribute('aria-pressed', String(paused));
    $('motion-toggle').setAttribute('aria-label', paused ? 'Animar cenário' : 'Pausar cenário');
    syncBackground();
  }
  $('motion-toggle').addEventListener('click', () => { paused = !paused; updateMotion(); });
  media.addEventListener?.('change', event => { paused = event.matches; updateMotion(); });
  document.addEventListener('visibilitychange', syncBackground);
  window.addEventListener('resize', syncBackground, {passive: true});
  window.addEventListener('pagehide', () => { pageActive = false; syncBackground(); });
  window.addEventListener('pageshow', () => { pageActive = true; syncBackground(); });
  async function prepareBackground() {
    if (!window.KaizokuBackground?.create) return;
    try {
      background = await window.KaizokuBackground.create({canvas: $('world-bg'), assets: {ocean: '/assets/ui/entry/ocean-sunset.png', ship: '/assets/ui/entry/sunny-ship.png'}});
      syncBackground();
    } catch {
      // Preserve the illustrated CSS fallback if Canvas or an asset is unavailable.
      $('motion-toggle').hidden = true;
    }
  }
  updateMotion();
  void prepareBackground();
})();

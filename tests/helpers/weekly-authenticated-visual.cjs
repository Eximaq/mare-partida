'use strict';

// Serialize this function into a small page that loads the production native
// compositor and apps/account-client/game-ui.js. The runner supplies a cookie-
// authenticated getSnapshot() backed by the real /frame response. This helper
// never creates attacks, changes their start time, or calls a combat command.
function installAuthenticatedWeeklyVisual(role, getSnapshot, {ownerId, pollMs = 500, delayMs = 850} = {}) {
  if (!['owner', 'observer'].includes(role) || typeof getSnapshot !== 'function') throw Error('Invalid authenticated visual runner');
  const qa = window.weeklyAuthenticatedVisualQA = {role, ownerId, captures: {}, errors: [], trace: [],
    snapshots: 0, draws: 0, running: false, clockDelayMs: role === 'owner' ? 0 : delayMs};
  const trace = (kind, detail = {}) => {if (qa.trace.length < 400) qa.trace.push({at: performance.now(), kind, ...detail});};
  const clock = MareOnlineGameUI.createPeerAttackPresentation(delayMs);
  const core = MarePlayerVisual.create({baseURL: location.href, sharedLobby: role === 'observer'});
  let latest = null, pollTimer = null, frameId = null;
  let canvas = document.querySelector('#worldCanvas');
  if (!canvas) {canvas = document.createElement('canvas'); canvas.id = 'worldCanvas'; document.body.append(canvas);}
  canvas.width = 640; canvas.height = 480;
  canvas.style.width = '640px'; canvas.style.height = '480px';
  const heading = document.querySelector('h1'); if (heading) heading.textContent = 'Boss Semanal · ' + role;
  const description = document.querySelector('body > p');
  if (description) description.textContent = 'Página leve: compositor real, sessão autenticada e ataques confirmados pelo servidor.';
  const ctx = canvas.getContext('2d'), normalized = document.createElement('canvas');
  normalized.width = normalized.height = 256;
  const pixels = normalized.getContext('2d', {willReadFrequently: true});
  function accept(snapshot) {
    if (!snapshot?.player || snapshot.player.id !== ownerId || !Array.isArray(snapshot.attackPoses) || !Number.isFinite(Date.parse(snapshot.serverNow))) {
      throw Error('Real frame is missing the observed owner, confirmed attackPoses, or server clock');
    }
    if (snapshot.protocol !== undefined && snapshot.protocol !== 2) throw Error('Unsupported authenticated frame protocol');
    const received = performance.now();
    latest = {...snapshot, received, epoch: Date.parse(snapshot.serverNow)};
    const label = document.querySelector('#label');
    if (label) label.textContent = role + ' | ' + snapshot.player.name + ' | /frame ' + snapshot.serverNow;
    qa.snapshots++;
    clock.update(snapshot.attackPoses, snapshot.serverNow, received, snapshot.impacts || []);
    if (role === 'owner') core.primeWorldVisual(snapshot.player, {direction: 'north', actions: ['attack']});
    trace('authenticated-frame', {serverNow: snapshot.serverNow, version: snapshot.version,
      attacks: snapshot.attackPoses.map(pose => ({startedAt: pose.startedAt, duration: pose.duration, direction: pose.direction}))});
    return latest;
  }
  async function pull() {return accept(await getSnapshot());}
  qa.prepare = async snapshot => {
    await core.ready;
    if (core.snapshot().state !== 'ready') throw Error('Native player release did not initialize');
    const current = snapshot ? accept(snapshot) : await pull();
    const pose = {action: 'attack', direction: 'north', weaponless: false, consumer: 'world'};
    const entry = core.requestWorldVisual(current.player, pose, {publish: role === 'owner', peer: role === 'observer'});
    await entry.promise;
    pixels.clearRect(0, 0, 256, 256);
    const shown = role === 'owner' ? core.draw(pixels, current.player, {...pose, x: 128, y: 194, progress: .42, time: .42})
      : core.drawPeer(pixels, current.player, {...pose, x: 128, y: 194, progress: .42, time: .42});
    const visual = core.snapshot().runtime?.last;
    const count = pixels.getImageData(0, 0, 256, 256).data.filter((value, index) => index % 4 === 3 && value > 0).length;
    if (entry.state !== 'ready' || !shown || count <= 100 || visual?.renderer !== 'v6' || visual.action !== 'attack' ||
      visual.direction !== 'north' || visual.selection?.weapon !== String(current.player.equipment.weapon.def)) {
      throw Error('The authenticated owner has no complete V6 north attack: ' + JSON.stringify({state: entry.state, error: entry.error, shown, count, visual}));
    }
    trace('v6-prepared', {visual, pixelCount: count, release: MarePlayerV6Release.revision});
    return {player: current.player, visual, pixelCount: count};
  };
  const draw = (target, player, pose) => role === 'owner' ? core.draw(target, player, pose) : core.drawPeer(target, player, pose);
  const displayed = () => role === 'owner' ? core.worldVisual()?.displayed : core.peerVisual().displayed.find(row => row.id === ownerId);
  function render(at) {
    if (!qa.running) return;
    try {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const current = latest;
      if (current) {
        const epoch = current.epoch + at - current.received;
        const event = role === 'observer' ? clock.sample(at) : current.attackPoses.findLast(pose => pose.startedAt <= epoch && MareOnlineGameUI.attackVisualTiming(pose, epoch, pose.duration));
        const timing = event && (role === 'observer' ? {duration: event.duration, elapsed: event.elapsed}
          : MareOnlineGameUI.attackVisualTiming(event, epoch, event.duration));
        const progress = timing ? timing.elapsed / timing.duration : null;
        const direction = event?.direction || 'back';
        const action = event ? (event.action || (event.weaponless ? 'attack-unarmed' : 'attack')) : 'idle';
        const options = {consumer: 'world', scene: 'battlefield', action, direction, time: at / 1000, progress,
          weaponless: !!event?.weaponless, clipStartedAt: event?.startedAt, x: 320, y: 340};
        const shown = draw(ctx, current.player, options);
        if (shown) qa.draws++;
        const exact = displayed()?.exact;
        if (event && timing && shown && exact && MarePlayerVisual.directionOf(direction) === 'north' && !qa.captures[event.startedAt]) {
          pixels.clearRect(0, 0, 256, 256);
          // Compare the confirmed shot at a common phase/anchor only after the
          // real playback requested and drew that same shot in this client.
          const normalizedPose = {...options, x: 128, y: 194, time: .22, progress: .42, timing: null};
          if (draw(pixels, current.player, normalizedPose) && displayed()?.exact) {
            const rgba = pixels.getImageData(0, 0, 256, 256).data;
            let count = 0; for (let i = 3; i < rgba.length; i += 4) if (rgba[i]) count++;
            if (count > 100) {
              qa.captures[event.startedAt] = {startedAt: event.startedAt, duration: event.duration, direction,
                observedProgress: progress, normalizedProgress: .42, anchor: [128, 194], pixelCount: count,
                serverNow: current.serverNow, png: normalized.toDataURL(), equipment: current.player.equipment,
                appearance96: current.player.appearance96, displayed: displayed()};
              trace('confirmed-shot-captured', {startedAt: event.startedAt, direction, observedProgress: progress});
            }
          }
        }
      }
      frameId = requestAnimationFrame(render);
    } catch (error) {qa.errors.push(error.message); qa.stop();}
  }
  async function poll() {
    if (!qa.running) return;
    try {await pull();} catch (error) {qa.errors.push(error.message); trace('frame-error', {message: error.message});}
    if (qa.running) pollTimer = setTimeout(poll, pollMs);
  }
  qa.start = async () => {
    if (qa.running) return;
    await qa.prepare();
    await pull();
    qa.running = true; frameId = requestAnimationFrame(render); pollTimer = setTimeout(poll, pollMs);
  };
  qa.stop = () => {qa.running = false; clearTimeout(pollTimer); cancelAnimationFrame(frameId);};
  qa.summary = () => ({role, ownerId, snapshots: qa.snapshots, draws: qa.draws, clockDelayMs: qa.clockDelayMs,
    captures: qa.captures, errors: qa.errors, trace: qa.trace, world: core.worldVisual(), peers: core.peerVisual(),
    renderer: {state: core.snapshot().state, assetRevision: MarePlayerV6Release.revision, errors: core.snapshot().errors}});
  return qa;
}

module.exports = {installAuthenticatedWeeklyVisual};

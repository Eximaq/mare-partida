
/* Kaizoku Idle — approved V6 skill and dodge choreography.
 * Original V6 sockets and equipment layers are retained.
 * These are visual timelines only; no combat cooldown or damage is changed.
 */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const Timeline = node ? require('./timelines.js') : root.KaizokuTimelines;
  const ProjectedPose = node ? require('./pose-v3.js') : root.KaizokuProjectedPose;
  if (!Timeline) return;
  if (Timeline.__expansionInstalled) {if (node) module.exports = root.KaizokuExpansion; return;}
  const V6 = {sample: Timeline.sample, meta: Timeline.meta, resolve: Timeline.resolve,
    actionsForClass: Timeline.actionsForClass, actions: Timeline.actions.slice()};
  const clone = value => JSON.parse(JSON.stringify(value));
  const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = t => {t = clamp(t); return t * t * (3 - 2 * t);};
  const rise = (p, a, b) => smooth((p - a) / Math.max(.0001, b - a));
  const pulse = (p, a, b, c, d) => rise(p, a, b) * (1 - rise(p, c, d));
  const RAD = Math.PI / 180;
  const short = (a, b) => {let d = (b - a) % 360; if (d > 180) d -= 360; if (d < -180) d += 360; return a + d;};
  const rotate = (v, degrees) => {const a = degrees * RAD; return [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)];};
  const plus = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const minus = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const polar = (a, b, w) => {const aa = Math.atan2(a[1], a[0]) / RAD;
    const angle = mix(aa, short(aa, Math.atan2(b[1], b[0]) / RAD), smooth(w)) * RAD;
    const length = mix(Math.hypot(...a), Math.hypot(...b), smooth(w));
    return [Math.cos(angle) * length, Math.sin(angle) * length];};
  function curve(rows, p) {
    if (p <= rows[0][0]) return rows[0][1];
    for (let i = 1; i < rows.length; i++) if (p <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i]; return mix(a[1], b[1], smooth((p - a[0]) / (b[0] - a[0])));
    }
    return rows[rows.length - 1][1];
  }
  const classNames = {sword: 'Espadachim', brawler: 'Lutador', gunner: 'Atirador', rogue: 'Assassino', cyborg: 'Ciborgue', strategist: 'Mago', healer: 'Curandeiro'};
  const definitions = [
    ['sword', 0, 'Corte de Maré', 880, 'attack', [.38], 'A espada arma acima do ombro, pausa e desce em um corte diagonal curto e incisivo. O peso acompanha o golpe e a lâmina termina além da linha de contato.', 'Corte diagonal com avanço'],
    ['sword', 1, 'Arco do Horizonte', 1060, 'attack', [.43], 'A base se abre e o braço descreve uma varredura horizontal ampla. A mão livre equilibra o tronco durante a recuperação.', 'Varredura horizontal'],
    ['brawler', 0, 'Impacto de Âncora', 840, 'attack', [.40], 'O lutador carrega o peso na perna de trás e projeta um soco pesado com a outra mão protegendo o rosto.', 'Soco carregado com transferência de peso'],
    ['brawler', 1, 'Fôlego de Ferro', 1120, 'cast', [.52], 'Os punhos fecham junto ao peito em uma guarda compacta. O corpo absorve o peso, inspira e estabiliza os dois pés antes de voltar à postura inicial.', 'Guarda compacta e respiração de firmeza'],
    ['gunner', 0, 'Disparo Preciso', 1080, 'attack', [.54], 'O atirador estabiliza a base, sustenta a mira por um instante e absorve um único recuo antes de baixar a arma.', 'Mira sustentada e tiro único'],
    ['gunner', 1, 'Rajada de Estilhaços', 1120, 'attack', [.30, .46, .62], 'Três impulsos de disparo conduzem uma pequena varredura. A arma continua presa às mãos em todo o movimento.', 'Rajada com três recuos'],
    ['rogue', 0, 'Ataque ao Ponto Fraco', 760, 'attack', [.39], 'O assassino se abaixa, aproxima a adaga do corpo e executa uma estocada curta com avanço rápido.', 'Estocada baixa'],
    ['rogue', 1, 'Dança das Adagas', 1060, 'attack', [.28, .44, .60], 'Cortes alternados passam por alturas diferentes enquanto os pés trocam o apoio; a arma única recebe uma sequência própria.', 'Três cortes alternados'],
    ['cyborg', 0, 'Protocolo de Provocação', 1080, 'cast', [.47], 'O ciborgue firma os pés, recolhe um braço ao peito e abre a guarda em um gesto de desafio.', 'Abertura de guarda em desafio'],
    ['cyborg', 1, 'Blindagem Ativa', 1160, 'cast', [.51], 'Os braços se fecham à frente do torso e o centro de gravidade desce antes da postura defensiva se estabilizar.', 'Travamento defensivo dos antebraços'],
    ['strategist', 0, 'Chama Concentrada', 960, 'cast', [.45], 'A mão livre concentra a energia perto do foco; o braço portador se projeta à frente em uma emissão curta.', 'Concentração e projeção frontal'],
    ['strategist', 1, 'Tempestade das Correntes', 1320, 'cast', [.47, .62], 'O foco sobe pelo lado do corpo enquanto a mão livre descreve um arco. A postura abre antes da emissão em área.', 'Elevação do foco e abertura em arco'],
    ['healer', 0, 'Maré Restauradora', 1160, 'cast', [.50], 'O curandeiro inclina a postura e oferece a palma livre à frente, mantendo o cajado ou a relíquia apoiados pela outra mão.', 'Palma aberta de amparo'],
    ['healer', 1, 'Bênção do Farol', 1360, 'cast', [.54], 'O cajado ou foco se eleva junto ao ombro e a mão livre sobe em bênção; o corpo retorna suavemente à guarda.', 'Elevação e gesto de bênção']
  ].map(([classId, index, label, durationMs, motionKind, contactPhases, description, movement]) => ({
    id: `skill_${classId}_${index}`, classId, classLabel: classNames[classId], skillIndex: index,
    kind: 'skill', category: 'skill', motionKind, label, durationMs, frameCount: 60,
    contactPhases, description, movement, loop: false,
    stages: [{label: 'Preparação', from: 0, to: .26}, {label: 'Execução', from: .26, to: .68}, {label: 'Retorno à guarda', from: .68, to: 1}]
  }));
  const dodgeDefinitions = [
    ['sword', 'Passo de guarda', 760, 'Passo lateral curto, com a espada recolhida junto ao corpo e retorno ao apoio.'],
    ['brawler', 'Pêndulo de guarda', 680, 'O lutador baixa o centro do corpo e desvia o torso, mantendo os punhos protegendo o rosto.'],
    ['gunner', 'Recuo tático', 760, 'Um passo de recuo afasta o atirador sem soltar a empunhadura, inclusive nas armas de duas mãos.'],
    ['rogue', 'Passo evasivo baixo', 640, 'Deslocamento rápido e baixo, com as adagas recolhidas e troca curta dos apoios.'],
    ['cyborg', 'Passo de escape pesado', 840, 'Uma passada lateral firme com joelhos flexionados e braços em posição de proteção.'],
    ['strategist', 'Desvio arcano', 820, 'Um pequeno salto lateral leva o foco junto ao peito antes de assentar os dois pés.'],
    ['healer', 'Recuo de amparo', 880, 'Recuo diagonal controlado, preservando o cajado ou foco e recolhendo a mão livre.']
  ].map(([classId, label, durationMs, description]) => ({id: `dodge_${classId}`, classId,
    classLabel: classNames[classId], kind: 'dodge', category: 'dodge', motionKind: 'dodge', label,
    durationMs, frameCount: 48, contactPhases: [], description, movement: label, loop: false,
    stages: [{label: 'Impulso', from: 0, to: .20}, {label: 'Desvio', from: .20, to: .62}, {label: 'Retorno ao apoio', from: .62, to: 1}]
  }));
  const actions = definitions.concat(dodgeDefinitions);
  const byId = Object.fromEntries(actions.map(d => [d.id, d]));
  // A renderer can coexist with other LODs and manifests in the same page.
  // Bind measurements to its manifest instead of a workbench-global atlas.
  const armCaches = new WeakMap(), fallbackArmCache = new Map();
  function restArms(idle, co, view) {
    const manifest = co.rigManifest;
    let armCache = fallbackArmCache;
    if (manifest && typeof manifest === 'object') {
      if (!armCaches.has(manifest)) armCaches.set(manifest, new Map());
      armCache = armCaches.get(manifest);
    }
    const key = JSON.stringify([co.classId, co.weaponFamily, co.gripMode, view, co.carryAimByView, co.carryAimByHand, co.supportHandPolicy]);
    if (armCache.has(key)) return armCache.get(key);
    const sets = manifest?.rig?.skeletons;
    const bones = sets?.[view]?.bones, P = ProjectedPose;
    let out = {};
    if (P && bones) {
      const all = Object.fromEntries(Object.entries(sets).map(([k, s]) => [k, s.bones]));
      const pose = P.pose(bones, idle, view, {allSkeletons: all, weapon: {family: co.weaponFamily, gripMode: co.gripMode, hands: {}}, elevationDegrees: manifest.rig.projection?.elevationDegrees ?? 20});
      for (const side of ['R', 'L']) {
        const shoulder = pose.joints['upperArm' + side], unit = pose.projection.unit;
        out[side] = {elbow: minus(pose.joints['forearm' + side], shoulder).map(n => n / unit), wrist: minus(pose.joints['hand' + side], shoulder).map(n => n / unit), handAngle: pose.rotations['hand' + side] || 0};
      }
    } else {
      for (const side of ['R', 'L']) out[side] = clone(idle.controls.screenPoints?.[side] || idle.controls.screenTargets?.[side] || {elbow: [side === 'R' ? -.1 : .1, .27], wrist: [side === 'R' ? -.14 : .14, .51]});
    }
    armCache.set(key, out); return out;
  }
  function solveArm(base, wrist, view, side, poleOverride) {
    const l1 = Math.hypot(...base.elbow), l2 = Math.hypot(...minus(base.wrist, base.elbow));
    const P = ProjectedPose;
    if (P) {
      const pole = poleOverride ?? (view === 'east' ? 1 : (side === 'R' ? 1 : -1) * (view === 'north' ? -1 : 1));
      const result = P.armIK([0, 0], wrist, l1, l2, pole);
      return {elbow: result.elbow, wrist: result.wrist};
    }
    const dist = Math.max(.001, Math.min(Math.hypot(...wrist), (l1 + l2) * .98));
    const target = wrist.map(v => v * dist / Math.max(.001, Math.hypot(...wrist)));
    const along = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
    const height = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const dir = target.map(v => v / dist), pole = side === 'R' ? 1 : -1;
    return {elbow: [dir[0] * along - dir[1] * height * pole, dir[1] * along + dir[0] * height * pole], wrist: target};
  }
  function arm(c, bases, side, target, weight, view) {
    if (weight <= 0) return;
    const base = bases[side], posed = target.elbow ? target : solveArm(base, target.wrist, view, side, target.pole);
    const e = polar(base.elbow, posed.elbow, weight), fore = polar(minus(base.wrist, base.elbow), minus(posed.wrist, posed.elbow), weight);
    (c.screenTargets || (c.screenTargets = {}))[side] = {elbow: e, wrist: plus(e, fore), mix: 1};
  }
  // Blend limb vectors between authored keys. A raised elbow can turn into a
  // cross-body cut without an IK pole switch or a stretch at the impact frame.
  function armSequence(c, bases, side, rows, p, view) {
    let index = 1;
    while (index < rows.length - 1 && p > rows[index][0]) index++;
    const a = rows[index - 1], b = rows[index], base = bases[side];
    const pose = row => row[1] ? solveArm(base, row[1], view, side, row[2]) : base;
    const x = pose(a), y = pose(b), t = clamp((p - a[0]) / Math.max(.0001, b[0] - a[0]));
    const elbow = polar(x.elbow, y.elbow, t), fore = polar(minus(x.wrist, x.elbow), minus(y.wrist, y.elbow), t);
    (c.screenTargets || (c.screenTargets = {}))[side] = {elbow, wrist: plus(elbow, fore), mix: 1};
  }
  function openPalm(c, bases, side, angle, weight) {
    const rest = bases[side].handAngle || 0;
    c.handAngles[side] = mix(rest, short(rest, angle), clamp(weight));
    if (c.handFollowsForearm) c.handFollowsForearm[side] = 0;
  }
  function armDelta(c, bases, side, upper, fore, weight) {
    if (weight <= 0) return;
    const base = bases[side], e = rotate(base.elbow, upper * weight);
    const v = rotate(minus(base.wrist, base.elbow), fore * weight);
    (c.screenTargets || (c.screenTargets = {}))[side] = {elbow: e, wrist: plus(e, v), mix: 1};
  }
  function aim(c, side, target, weight) {
    if (weight <= 0 || !Number.isFinite(c.weaponAim?.[side])) return;
    const before = c.weaponAim[side];
    c.weaponAim[side] = mix(before, short(before, target), weight);
    (c.independentWeaponAim || (c.independentWeaponAim = {}))[side] = true;
    (c.handBaseAim || (c.handBaseAim = {}))[side] ??= before;
    (c.handFollowsForearm || (c.handFollowsForearm = {}))[side] = Math.max(c.handFollowsForearm[side] || 0, weight);
  }
  function step(c, side, forward, lateral, p, a = .12, b = .35, hold = .60, end = .93, height = .036) {
    const travel = pulse(p, a, b, hold, end);
    const lift = p > a && p < b ? Math.sin(Math.PI * (p - a) / (b - a)) ** 2 * height : p > hold && p < end ? Math.sin(Math.PI * (p - hold) / (end - hold)) ** 2 * height * .72 : 0;
    c.legs[side] = {...c.legs[side], forward: forward * travel, lateral: lateral * travel, lift, pitch: 0, stance: lift < .001, phase: p};
  }
  function body(c, values) {for (const [k, value] of Object.entries(values)) if (k in c.root) c.root[k] = value; else c.body[k] = value;}
  function fingerPoses(out, co, freeOpen) {
    const palm = ['orb', 'relic'].includes(co.weaponFamily);
    out.handPoses = {R: palm ? 'open' : 'grip', L: freeOpen ? 'open' : 'grip'};
    out.handPose = out.handPoses.L;
  }
  function signedPoint(view, x, y) {return view === 'north' ? [-x, y] : [x, y];}

  function bladeSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north', sign = north ? -1 : 1;
    const active = pulse(p, 0, .12, .84, 1);
    if (def.skillIndex === 0) {
      const load = pulse(p, .02, .24, .31, .385), strike = pulse(p, .31, .385, .49, .77), follow = pulse(p, .385, .49, .60, .83);
      const raised = east ? [-.055, -.105] : signedPoint(view, -.12, -.10);
      const impact = east ? [.51, .145] : signedPoint(view, .31, .24);
      const finish = east ? [.45, .32] : signedPoint(view, .38, .37);
      const raisedPole = east ? 1 : -sign;
      armSequence(c, bases, 'R', [[0, null], [.24, raised, raisedPole], [.31, raised, raisedPole], [.385, impact], [.49, finish], [.60, finish], [1, null]], p, view);
      arm(c, bases, 'L', {wrist: east ? [-.10, .30] : signedPoint(view, .10, .30)}, active * (.55 * load + .82 * strike), view);
      const bearing = east ? -22 - 105 * load + 50 * strike + 14 * follow : north ? -26 - 32 * load - 118 * strike - 10 * follow : -25 - 104 * load + 58 * strike + 16 * follow;
      aim(c, 'R', bearing, active);
      body(c, {forward: -.055 * load + .225 * strike, up: -.07 * load - .045 * strike, yaw: -10 * load + 13 * strike, lean: -2.5 * load + 8.5 * strike, roll: sign * 2.4 * strike});
      step(c, 'R', .29, -.015, p, .23, .38, .62, .94, .047);
      step(c, 'L', .095, .015, p, .40, .58, .72, .98, .024);
    } else {
      const wind = pulse(p, .02, .25, .35, .43), sweep = pulse(p, .35, .43, .60, .84), follow = pulse(p, .43, .57, .66, .88), wide = pulse(p, .04, .25, .76, .98);
      const ready = east ? [-.105, .23] : signedPoint(view, -.24, .30);
      const impact = east ? [.53, .23] : signedPoint(view, .28, .26);
      const finish = east ? [.43, .34] : signedPoint(view, .40, .34);
      armSequence(c, bases, 'R', [[0, null], [.25, ready], [.35, ready], [.43, impact], [.57, finish], [.66, finish], [1, null]], p, view);
      arm(c, bases, 'L', {wrist: east ? [-.10, .34] : signedPoint(view, .19, .27)}, wide * .78, view);
      aim(c, 'R', east ? -22 - 125 * wind + 24 * sweep + 12 * follow : north ? -26 + 20 * wind - 148 * sweep - 5 * follow : -25 - 139 * wind + 24 * sweep + 14 * follow, active);
      body(c, {forward: -.025 * wind + .11 * sweep, lateral: sign * .085 * wide, up: -.085 * wide, yaw: -14 * wind + 16 * sweep, lean: 4 * sweep, roll: sign * 3.2 * follow});
      step(c, 'R', .14, -.11, p, .07, .28, .68, .96, .034);
      step(c, 'L', -.02, .13, p, .16, .36, .74, .98, .028);
    }
  }
  function fistSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north', s = north ? -1 : 1;
    if (def.skillIndex === 0) {
      const load = pulse(p, .02, .25, .325, .40), hit = pulse(p, .325, .40, .49, .76), active = pulse(p, 0, .13, .82, 1);
      const wrist = east ? [.105 - .14 * load + .48 * hit, .13 + .12 * load - .055 * hit] : north ? [.035 + .15 * hit, .13 + .12 * load - .36 * hit] : [-.055 - .10 * load + .215 * hit, .13 + .11 * load + .05 * hit];
      const elbow = east ? null : north ? [.085 + .065 * hit, .30 - .245 * hit + .02 * load] : [-.14 + .095 * hit - .03 * load, .25 - .04 * hit + .02 * load];
      arm(c, bases, 'R', {elbow, wrist}, active, view);
      arm(c, bases, 'L', {wrist: east ? [.15, -.015] : signedPoint(view, -.045, .025)}, active * .82, view);
      body(c, {forward: -.075 * load + .235 * hit, up: -.10 * load - .06 * hit, lean: -4 * load + 10 * hit, yaw: -9 * load + 12 * hit, roll: -s * 2.3 * hit});
      c.weaponForeshortening = {R: 1 - (north ? .09 : east ? .03 : .32) * hit};
      step(c, 'R', .31, -.025, p, .22, .395, .62, .94, .045);
      step(c, 'L', .09, .025, p, .40, .58, .72, .98, .024);
    } else {
      const close = pulse(p, .025, .25, .72, .98), inhale = pulse(p, .25, .50, .68, .95);
      for (const side of ['R', 'L']) {
        const sideSign = side === 'R' ? 1 : -1;
        const wrist = east ? [.12 + (side === 'L' ? .065 : 0), .025 + (side === 'L' ? .075 : 0)] : signedPoint(view, sideSign * .115, .09 + (side === 'L' ? .025 : 0));
        arm(c, bases, side, {wrist}, close, view);
      }
      body(c, {forward: -.045 * close, up: -.085 * close + .035 * inhale, lean: -1.6 * close, yaw: 0, roll: 0});
      c.charge = close; c.emit = inhale;
      step(c, 'R', .02, -.085, p, .04, .23, .79, .98, .018);
      step(c, 'L', -.02, .085, p, .07, .27, .80, .99, .018);
    }
  }
  function gunSkill(def, p, co, view) {
    const oldMeta = V6.meta('attack', co), east = view === 'east', north = view === 'north';
    const sourcePhase = def.skillIndex === 0
      ? curve([[0, 0], [.12, .14], [.29, .285], [.52, .33], [.545, .35], [.69, .48], [.86, .77], [1, 1]], p)
      : curve([[0, 0], [.13, .15], [.28, .335], [.65, .36], [.79, .58], [1, 1]], p);
    const out = clone(V6.sample('attack', sourcePhase * oldMeta.durationMs, view, co)), c = out.controls;
    const active = pulse(p, .02, .23, .71, .98), contacts = def.contactPhases;
    const recoil = contacts.reduce((n, q) => n + pulse(p, q - .008, q + .014, q + .028, q + .115), 0);
    c.kick = recoil * 1.65; c.kickL = recoil * 1.65;
    c.body.lean += (def.skillIndex === 0 ? -4.8 : -3.7) * recoil;
    c.root.forward -= .045 * recoil;
    c.root.up -= .045 * active;
    // Raise the shooting platform as a unit. The authored support socket still
    // solves the second wrist, so rifles never leave a stationary support hand.
    if (co.gripMode === 'two_handed') {
      const wrist = east ? [.12 - .06 * recoil, .22 - .095 * active + .025 * recoil] : [(north ? 1 : -1) * (.18 + .018 * active), .22 - .09 * active + .015 * recoil];
      (c.screenTargets || (c.screenTargets = {})).R = {wrist, mix: active};
      c.supportEnabled = true;
    } else {
      for (const side of co.gripMode === 'dual' ? ['R', 'L'] : ['R']) {
        const t = c.screenTargets?.[side];
        if (t) {
          const kickX = east ? -.065 * recoil : (side === 'R' ? -1 : 1) * .018 * recoil;
          const kickY = (north ? .035 : -.035) * recoil;
          t.wrist = [t.wrist[0] + kickX, t.wrist[1] + kickY];
          if (t.elbow) t.elbow = [t.elbow[0] + kickX * .3, t.elbow[1] + kickY * .35];
        }
      }
    }
    if (def.skillIndex === 0) {
      c.body.yaw *= .25;
      step(c, 'L', -.09, .028, p, .04, .24, .73, .97, .022);
      step(c, 'R', .055, -.022, p, .10, .29, .76, .99, .018);
    } else {
      const traverse = curve([[0, 0], [.21, -1], [.30, -.75], [.46, 0], [.62, 1], [.77, .25], [1, 0]], p);
      c.body.yaw = traverse * 7.5;
      for (const side of ['R', 'L']) if (Number.isFinite(c.weaponAim?.[side])) c.weaponAim[side] += traverse * (co.gripMode === 'two_handed' ? 3.5 : east ? 6 : 8);
      c.root.lateral = traverse * .045;
      step(c, 'L', -.075, .055, p, .03, .23, .73, .97, .025);
      step(c, 'R', .085, -.05, p, .10, .28, .75, .99, .025);
    }
    out.shotPhasesByHand = {R: contacts.slice(), L: contacts.slice()};
    c.shotPhasesByHand = out.shotPhasesByHand;
    return out;
  }
  function rogueSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north', dual = co.gripMode === 'dual', active = pulse(p, 0, .11, .84, 1);
    if (def.skillIndex === 0) {
      const load = pulse(p, .01, .23, .315, .39), hit = pulse(p, .315, .39, .47, .73);
      arm(c, bases, 'R', {wrist: east ? [.13 + .43 * hit - .12 * load, .28 - .13 * hit] : signedPoint(view, -.03 + .23 * hit - .18 * load, .35 - (north ? .36 : .075) * hit)}, active, view);
      arm(c, bases, 'L', {wrist: east ? [-.11, .25] : signedPoint(view, .11, .29)}, active * .85, view);
      aim(c, 'R', east ? -3 - 37 * load : north ? -94 : 52, hit * active);
      body(c, {forward: -.075 * load + .29 * hit, up: -.13 * load - .12 * hit, lean: 4 * load + 11 * hit, yaw: -8 * load + 7 * hit, roll: (north ? -1 : 1) * 2 * hit});
      step(c, 'R', .36, -.025, p, .23, .385, .54, .90, .044);
      step(c, 'L', .115, .025, p, .39, .55, .66, .97, .03);
    } else {
      const a = pulse(p, .20, .28, .32, .43), b = pulse(p, .36, .44, .48, .59), d = pulse(p, .52, .60, .65, .83), turn = -a + b - .85 * d;
      for (const side of ['R', 'L']) {
        if (side === 'L' && !dual) {armDelta(c, bases, side, east ? 19 : north ? -26 : 26, east ? -23 : north ? 19 : -19, active * .8); continue;}
        const second = side === 'L', strike = second ? b : a + d, counter = second ? a + d : b, sx = second ? -1 : 1;
        const wrist = east ? [.09 + .43 * strike - .16 * counter, .28 + (second ? .12 : -.09) * strike + .055 * d] : signedPoint(view, sx * (-.17 + .51 * strike - .12 * counter), .34 + (second ? .065 : -.085) * strike + .07 * d);
        arm(c, bases, side, {wrist}, active, view);
        const carry = c.weaponAim[side], tip = east ? (second ? 16 : -5) : north ? (second ? -18 : -162) : (second ? -162 : -18);
        if (Number.isFinite(carry)) aim(c, side, carry + (short(carry, tip) - carry) * strike + (east ? -27 : sx * (north ? -1 : 1) * 15) * counter, active);
      }
      body(c, {forward: .105 * (a + b + d), lateral: .085 * turn, up: -.105 * active, lean: 6.5 * active, yaw: turn * 11, roll: (north ? -1 : 1) * turn * 2.4});
      step(c, 'R', .17, -.07, p, .10, .28, .64, .94, .043);
      step(c, 'L', .21, .07, p, .28, .44, .73, .98, .043);
    }
  }
  function cyborgSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north';
    const active = pulse(p, 0, .15, .80, 1), fold = pulse(p, .02, .23, .29, .44), lock = pulse(p, .33, .47, .72, .97);
    if (def.skillIndex === 0) {
      arm(c, bases, 'R', {wrist: east ? [.12 + .23 * lock, .11 - .06 * fold + .04 * lock] : signedPoint(view, .15 * fold - .28 * lock, .15 - .06 * fold + .07 * lock)}, active, view);
      arm(c, bases, 'L', {wrist: east ? [.05 - .18 * lock, .17 + .08 * lock] : signedPoint(view, .07 + .26 * lock, .17 + .07 * lock)}, active, view);
      body(c, {forward: .085 * lock, up: -.05 * fold + .025 * lock, lean: -2.2 * lock, yaw: 7 * lock, roll: (north ? -1 : 1) * -1.6 * lock});
      step(c, 'R', .09, -.105, p, .04, .27, .75, .96, .025);
      step(c, 'L', -.035, .105, p, .08, .29, .77, .99, .025);
    } else {
      const guard = pulse(p, .05, .29, .77, .99);
      for (const side of ['R', 'L']) {
        const sx = side === 'R' ? 1 : -1;
        arm(c, bases, side, {wrist: east ? [.16 + (side === 'L' ? .075 : 0), .04 + (side === 'L' ? .085 : 0)] : signedPoint(view, sx * (side === 'R' ? .225 : .21), side === 'R' ? .09 : .18)}, guard, view);
      }
      body(c, {forward: -.065 * guard, up: -.135 * guard, lean: 5 * guard, yaw: 0, roll: 0});
      step(c, 'R', .045, -.08, p, .02, .24, .79, .98, .018);
      step(c, 'L', -.07, .08, p, .06, .28, .81, .99, .018);
    }
    c.charge = fold; c.emit = lock;
    if (co.weaponFamily === 'arm_cannon') {c.kick = c.kickL = 0; c.shotPhasesByHand = {R: [], L: []};}
  }
  function magicSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north', staff = co.weaponFamily === 'staff';
    const active = pulse(p, 0, .15, .82, 1), load = pulse(p, .02, .27, .36, .45);
    if (def.skillIndex === 0) {
      const emit = pulse(p, .36, .45, .57, .82);
      arm(c, bases, 'R', {wrist: east ? [staff ? .30 - .035 * load + .24 * emit : .20 - .045 * load + .34 * emit, .22 - .07 * load - .06 * emit] : signedPoint(view, staff ? -.16 + .20 * emit : .02 + .16 * emit, .27 - .10 * load - (north ? .24 : -.025) * emit)}, active, view);
      arm(c, bases, 'L', {wrist: east ? [.18 + .17 * emit, .13 + .035 * emit] : signedPoint(view, -.19 + .07 * emit, .13 + (north ? -.07 : .11) * emit)}, active * (.9 * load + emit), view);
      if (staff) aim(c, 'R', east ? -30 : north ? -88 : -128, emit);
      openPalm(c, bases, 'L', east ? -80 : north ? -160 : -12, active * Math.max(load, emit));
      body(c, {forward: -.05 * load + .17 * emit, up: -.055 * load - .04 * emit, lean: -1.5 * load + 6.5 * emit, yaw: 5 * load - 7 * emit, roll: 0});
      step(c, 'R', .22, -.015, p, .24, .44, .65, .95, .032);
      step(c, 'L', .055, .02, p, .39, .56, .74, .98, .020);
      c.charge = load; c.emit = emit;
    } else {
      const raise = pulse(p, .10, .40, .66, .91), open = pulse(p, .36, .48, .77, .99), raisedPole = east ? 1 : north ? 1 : -1;
      arm(c, bases, 'R', {wrist: east ? [.17 + .17 * raise, .22 - (staff ? .33 : .45) * raise] : signedPoint(view, -.04 - .18 * raise, .25 - (staff ? .34 : .46) * raise), pole: raisedPole}, active, view);
      arm(c, bases, 'L', {wrist: east ? [.19 + .29 * open, .25 - .22 * open] : signedPoint(view, .03 + .31 * open, .24 - .27 * open), pole: east ? 1 : north ? -1 : 1}, active * (.45 * load + open), view);
      if (staff) aim(c, 'R', east ? -79 : north ? -87 : -93, raise);
      openPalm(c, bases, 'L', east ? -125 : north ? 130 : -130, open * active);
      body(c, {forward: .035 * open, up: -.075 * load + .04 * raise, lean: -2.5 * raise, yaw: -5 * load + 8 * open, roll: (north ? -1 : 1) * 2.3 * open});
      step(c, 'R', .045, -.105, p, .05, .27, .77, .98, .025);
      step(c, 'L', -.03, .105, p, .10, .32, .80, .99, .025);
      c.charge = raise; c.emit = open;
    }
    fingerPoses(out, co, active > .03);
  }
  function healSkill(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north', staff = co.weaponFamily === 'staff';
    const active = pulse(p, 0, .15, .84, 1), gather = pulse(p, .01, .26, .34, .58);
    if (def.skillIndex === 0) {
      const offer = pulse(p, .28, .50, .70, .97);
      arm(c, bases, 'R', {wrist: east ? [staff ? .29 : .14 + .07 * offer, .29] : signedPoint(view, staff ? -.205 : -.075, .29)}, active * (staff ? .88 : .55), view);
      arm(c, bases, 'L', {wrist: east ? [.11 + .40 * offer, .21 + .015 * offer] : signedPoint(view, -.055 - .10 * offer, .19 + (north ? -.17 : .16) * offer)}, active * (.55 * gather + offer), view);
      if (staff) aim(c, 'R', east ? -42 : north ? -52 : -130, offer);
      openPalm(c, bases, 'L', east ? -84 : north ? -160 : -8, active * offer);
      body(c, {forward: .095 * offer, up: -.085 * offer, lean: 6 * offer, yaw: -4 * offer, roll: (north ? -1 : 1) * -1.8 * offer});
      step(c, 'L', .17, .025, p, .17, .43, .72, .97, .026);
      step(c, 'R', .035, -.025, p, .29, .50, .77, .99, .016);
      c.charge = gather; c.emit = offer;
    } else {
      const raise = pulse(p, .14, .47, .71, .94), bless = pulse(p, .29, .54, .79, .99), raisedPole = east ? 1 : north ? 1 : -1;
      arm(c, bases, 'R', {wrist: east ? [.15 + .18 * raise, .24 - .34 * raise] : signedPoint(view, -.08 - .14 * raise, .26 - .30 * raise), pole: raisedPole}, active, view);
      arm(c, bases, 'L', {wrist: east ? [.13 + .28 * bless, .22 - .33 * bless] : signedPoint(view, .01 + .08 * bless, .24 - .36 * bless), pole: east ? 1 : north ? -1 : 1}, active * bless, view);
      if (staff) aim(c, 'R', east ? -84 : north ? -87 : -93, raise);
      openPalm(c, bases, 'L', east ? -155 : north ? -170 : 170, active * bless);
      body(c, {forward: -.02 * raise, up: -.035 * gather + .027 * raise, lean: -1.8 * raise, yaw: 1.8 * bless, roll: 0});
      step(c, 'R', .02, -.05, p, .05, .25, .82, .98, .016);
      step(c, 'L', -.02, .05, p, .08, .29, .83, .99, .016);
      c.charge = raise; c.emit = bless;
    }
    fingerPoses(out, co, active > .03);
  }
  function dodge(out, def, p, co, view, bases) {
    const c = out.controls, east = view === 'east', north = view === 'north';
    const away = pulse(p, .035, .28, .53, .93), low = pulse(p, 0, .17, .58, .99), guard = pulse(p, 0, .16, .73, 1);
    const spec = {
      sword: {forward: -.075, lateral: .17, down: .065, lean: -2.5, roll: -2.5},
      brawler: {forward: -.055, lateral: -.115, down: .135, lean: 5.5, roll: 5.5},
      gunner: {forward: -.225, lateral: .025, down: .045, lean: -4.5, roll: -.7},
      rogue: {forward: -.095, lateral: .245, down: .155, lean: 8, roll: -3.5},
      cyborg: {forward: -.055, lateral: -.145, down: .085, lean: 3, roll: 1.4},
      strategist: {forward: -.06, lateral: -.19, down: .028, lean: -2, roll: 1.7},
      healer: {forward: -.155, lateral: .085, down: .055, lean: -2.3, roll: -1.3}
    }[def.classId];
    const forward = east && Math.abs(spec.lateral) > .10 ? -.18 - Math.abs(spec.lateral) * .25 : spec.forward;
    body(c, {forward: forward * away, lateral: spec.lateral * away, up: -spec.down * low, lean: spec.lean * away, roll: (north ? -1 : 1) * spec.roll * away, yaw: (def.classId === 'rogue' ? -5 : 2) * away});
    step(c, 'R', forward * .9, spec.lateral, p, .045, .25, .57, .92, def.classId === 'cyborg' ? .025 : .046);
    step(c, 'L', forward * .78, spec.lateral * .9, p, .12, .33, .64, .98, def.classId === 'cyborg' ? .022 : .04);
    if (def.classId === 'brawler') {
      // A planted boxing slip has a different support pattern from a dash.
      const sway = curve([[0, 0], [.20, -1], [.45, .65], [.68, .25], [1, 0]], p);
      c.root.lateral = .125 * sway;
      c.root.forward = east ? .09 * sway - .045 * low : -.045 * low;
      c.body.roll = (north ? -1 : 1) * 6.3 * sway;
      c.body.lean = east ? 4.5 * low - 4 * sway : 3 * low;
      for (const side of ['R', 'L']) c.legs[side] = {...c.legs[side], forward: 0, lateral: 0, lift: 0, pitch: 0, stance: true};
    }
    if (def.classId === 'gunner') {
      c.body.yaw = 0; c.kick = c.kickL = 0;
      c.shotPhasesByHand = {R: [], L: []};
      return;
    }
    if (def.classId === 'brawler' || def.classId === 'cyborg') {
      for (const side of ['R', 'L']) arm(c, bases, side, {wrist: east ? [.07 + (side === 'L' ? .04 : 0), .06] : signedPoint(view, side === 'R' ? -.055 : .055, .065)}, guard * .62, view);
    } else if (def.classId === 'sword') {
      arm(c, bases, 'R', {wrist: east ? [.055, .17] : signedPoint(view, .055, .22)}, guard * .67, view);
      aim(c, 'R', east ? -56 : north ? -70 : -62, guard * .55);
      armDelta(c, bases, 'L', east ? 14 : north ? -12 : 12, east ? -22 : north ? 18 : -18, guard * .65);
    } else if (def.classId === 'rogue') {
      for (const side of ['R', 'L']) arm(c, bases, side, {wrist: east ? [side === 'R' ? .055 : -.025, .18] : signedPoint(view, side === 'R' ? -.10 : .10, .19)}, guard * .8, view);
    } else {
      const staff = co.weaponFamily === 'staff';
      arm(c, bases, 'R', {wrist: east ? [staff ? .27 : .07, staff ? .28 : .16] : signedPoint(view, staff ? -.17 : -.075, staff ? .32 : .15)}, guard * (staff ? .70 : .55), view);
      arm(c, bases, 'L', {wrist: east ? [.13, .17] : signedPoint(view, -.065, .20)}, guard * .7, view);
      if (staff) aim(c, 'R', east ? -32 : north ? -52 : -128, guard * .85);
    }
    if (def.classId === 'strategist') {
      const hop = pulse(p, .17, .30, .42, .65);
      c.root.up += .09 * hop;
      for (const side of ['R', 'L']) c.legs[side].lift += .065 * hop;
      c.secondary.hair = -1.8 * hop;
    }
  }
  function lockMountedGrips(out, idle, p, co, view) {
    const c = out.controls, mounted = ['gauntlet', 'mechanical_fist', 'arm_cannon'].includes(co.weaponFamily);
    if (mounted) {
      const bones = co.rigManifest?.rig?.skeletons?.[view]?.bones;
      const weight = pulse(p, 0, .13, .85, 1);
      for (const side of ['R', 'L']) {
        const t = c.screenTargets?.[side], elbow = bones?.['forearm' + side]?.position, wrist = bones?.['hand' + side]?.position;
        if (!t?.elbow || !t?.wrist || !elbow || !wrist) continue;
        const direction = Math.atan2(t.wrist[1] - t.elbow[1], t.wrist[0] - t.elbow[0]) / RAD;
        const rest = Math.atan2(wrist[1] - elbow[1], wrist[0] - elbow[0]) / RAD;
        const idleAim = idle.controls.weaponAim?.[side];
        const base = idle.controls.handAngles[side] ?? (Number.isFinite(idleAim) ? idleAim - rest : restArms(idle, co, view)[side].handAngle || 0);
        c.handAngles[side] = mix(base, short(base, direction - rest), weight);
        c.weaponAim[side] = null;
        if (c.handFollowsForearm) c.handFollowsForearm[side] = 0;
        if (c.independentWeaponAim) c.independentWeaponAim[side] = false;
      }
      c.mountedGripLock = weight;
    }
    // Facing away, a palm offered forward belongs in front of the chest and is
    // therefore hidden by the actual torso. The source hand art stays intact.
    if (view === 'north' && out.controls.screenTargets && p > .035 && p < .97) {
      const crossesTorso = ['R', 'L'].some(side => {
        const t = c.screenTargets[side];
        return t && (side === 'R' ? -1 : 1) * t.wrist[0] > .035;
      });
      c.northForearmOcclusion = c.northForearmOcclusion || crossesTorso;
    }
  }
  function metadata(def, context) {
    return {...clone(def), uiKind: def.kind, kind: def.motionKind, weaponFamily: context?.weaponFamily,
      contactFrame: def.contactPhases.length ? def.contactPhases[0] * def.frameCount : null,
      method: 'v6-distinct-skill-choreography-refined', movementId: def.id};
  }
  function sample(id, timeMs, view = 'south', value) {
    const def = byId[id];
    if (!def) return V6.sample(id, timeMs, view, value);
    const co = Timeline.context(value), physical = view === 'west' ? 'east' : view;
    const time = clamp(Number(timeMs) || 0, 0, def.durationMs), p = time / def.durationMs;
    const idle = clone(V6.sample('idle', 0, physical, co));
    let out = clone(idle);
    if (p > 0 && p < 1) {
      if (def.classId === 'gunner' && def.kind === 'skill') out = gunSkill(def, p, co, physical);
      else {
        const bases = restArms(idle, co, physical);
        if (def.kind === 'dodge') dodge(out, def, p, co, physical, bases);
        else ({sword: bladeSkill, brawler: fistSkill, rogue: rogueSkill, cyborg: cyborgSkill, strategist: magicSkill, healer: healSkill}[def.classId])(out, def, p, co, physical, bases);
      }
      lockMountedGrips(out, idle, p, co, physical);
      // Keep the approved bridge policy through the entire clip. Switching the
      // bridge rotation mode on the first animated frame would pop a sleeve.
      out.controls.v6JointContinuity = !!idle.controls.v6JointContinuity;
      out.controls.secondary.coatR = -out.controls.body.yaw * .13 - out.controls.root.forward * 4;
      out.controls.secondary.coatL = -out.controls.body.yaw * .10 - out.controls.root.forward * 3;
      out.controls.secondary.hair = (out.controls.secondary.hair || 0) - out.controls.body.lean * .10;
    }
    const stage = def.stages.find(s => p >= s.from && (p < s.to || s.to === 1)) || def.stages[def.stages.length - 1];
    return {...out, ...metadata(def, co), id: def.id, requestedId: id, classId: def.classId,
      timeMs: time, phase: p, phaseLabel: stage.label, controls: out.controls,
      contact: def.contactPhases.some(q => Math.abs(p - q) < .023), isGait: false,
      groundMotion: 0, effect: null, expansion: true, visualOnly: true};
  }
  Timeline.resolve = id => byId[id] ? id : V6.resolve(id);
  Timeline.meta = (id, value) => byId[id] ? metadata(byId[id], Timeline.context(value)) : V6.meta(id, value);
  Timeline.sample = sample;
  Timeline.actionsForClass = (value, family) => {
    const context = Timeline.context(typeof value === 'string' ? {classId: value, weaponFamily: family} : value);
    return V6.actionsForClass(value, family).concat(actions.filter(d => d.classId === context.classId).map(d => metadata(d, context)));
  };
  Timeline.actions = V6.actions.concat(actions.map(d => metadata(d, {})));
  Timeline.__expansionInstalled = true;
  root.KaizokuExpansion = {version: 'v6-expansion-review-2', actions: clone(actions), classes: classNames,
    getAction: id => byId[id] ? clone(byId[id]) : null,
    actionsForClass: id => clone(actions.filter(d => d.classId === id)),
    sample, source: 'Personagem, articulações e texturas originais V6; movimentos novos para 14 habilidades e 7 esquivas.',
    baseTimeline: V6};
  if (node) module.exports = root.KaizokuExpansion;
})(typeof globalThis !== 'undefined' ? globalThis : this);

# Combat feedback

`combat-feedback.js` renders transient Canvas labels with the existing world or
replay clock. Its public API is `create`, `enqueue`, `style`, `layout` and `draw`.
It does not modify combat state or create animation loops, DOM elements or image
requests. `game.js` and the Coliseu renderer share this implementation.

## Labels and layout

Supported types are `normal`, `critical`, `incoming`, `heal`, `energy`, `dodge`,
`miss`, `block`, `shield` and `status`. Numbers are real Canvas text using the
local `Kaizoku Inter` font, a short dark contour and curved Canvas ink marks.
Damage uses a minus sign, recovery a plus sign. Critical incoming damage retains
the incoming color and uses the larger critical ornament. Positive fractions
below one keep up to two decimal places; amounts below 0.01 display `<0,01`.

`enqueue` keeps at most three vertical slots per target and 48 labels globally.
Overflow of the same numeric kind is summed. Other VFX remain in their existing
array. Reduced motion disables drift, scale changes, symbol rotation and transient
accents; the new shapes stay visible and the final opacity fade remains. Text
measurements use one bounded cache entry per live effect; `maxWidth` includes
the contour and the full entrance animation. The renderer accepts
an inverse scene scale so font size and slot spacing stay consistent on screen.

## Motion and ink treatment

The combat-only refinement uses manga-like brush shapes instead of square badges:
curved cuts for damage (mirrored for incoming), an irregular impact for criticals,
wind curls for dodge, a rounded cross for healing and a curved energy spark.
Parry has its own deflection mark; shield keeps a rounded protective outline.
Every symbol has a dark ink contour for contrast against bright arena floors.

Numbers enter with a small scale anticipation, impact and settle in 170–200 ms.
Criticals range from 0.86 to at most 1.045 scale; continuous regeneration is quieter
(0.96 to 1.01) and has no transient accents. Numbers never rotate or shake.
At most two small accent strokes fade within 280–360 ms, confined to the symbol's
18 px slot (20 px for criticals). There are no persistent halos, emitted particles,
image downloads, textures, blurs, timers or additional animation loops.

Position, scale and accents depend only on `life / max`, so pausing, replay seeking
and changing playback speed preserve the exact frame. Horizontal centers remain
fixed. The width budget reserves the entrance scale before measuring text; bounds
returned by `draw` cover the entire animated label. Existing 38 px vertical slots,
three labels per target, 48 global labels and aggregation rules stay unchanged.

`tests/combat-feedback-motion.test.cjs` checks the visible short pop, actual pixel
bounds at narrow widths and several scales, still reduced-motion frames,
deterministic replay, queue limits and the real Coliseu renderer at 320 px with
both device pixel ratios. The authority and recovery tests remain separate from
this presentation-only tuning.

## Confirmed resource receipts

The server emits `heal` and `energy` events only for positive, actually recovered
amounts after the existing maximum-resource clamp. Skills, lifesteal, food,
Phoenix, Guardian Angel and allied recovery use their original calculations.
Manual and automatic potions share one `potion` receipt and do not emit a second
`heal`/`energy` receipt for that same recovery.

`world-battle.cjs` exports `recordRecovery` and `flushRecovery`. Active recovery
is emitted immediately. Continuous regeneration is first summed across internal
substeps and then accumulated for 500 ms in the optional server-owned field:

```json
{
  "resourceVisuals": {
    "heal": {"amount": 0.5, "startedAt": 1000},
    "energy": {"amount": 1, "startedAt": 1000}
  }
}
```

There are at most two pending entries and no history list. Empty entries and the
empty field are removed. No combat rule reads these amounts; they describe
recovery that already happened. This JSON field must survive worker rehydration.
The real `storeBattle` and `readBattle` functions retain the complete simulation
object. The battle database constraint permits additional object fields and
limits the whole simulation to 262144 bytes. No database migration or client
command field is added.

The PvP worker runs every 50 ms and the adapters use 50 ms simulation substeps.
The client's real-time poll scheduler checks every 50 ms, with a 100 ms minimum
request period and a single request in flight. Before batching, continuous HP
and energy could produce 40 receipts per second and exhaust the 24-event ring
within 600 ms. The new envelope produces at most four continuous receipts per
second during sustained recovery. A one-second regression retains 20 prior
impacts plus the four recovery receipts with identical recovered totals.

Resource cap, KO, area changes and encounter finalization flush pending amounts
without waiting for the deadline. Coliseu flushes before its final replay frame;
Duelo and God Valley flush at their terminal boundaries, including server return
flows. Flushing consumes the pending entry before emitting, so repeating it does
not duplicate a receipt. Tests compare continuous execution with JSON rehydration
after every 50 ms tick and exercise the actual storage/read projection.

## Damage authority and compatibility

Incoming labels use the confirmed `hurt.amount`. Outgoing PvE uses the confirmed
event amount or the event's own `hpBefore`/`hpAfter` fields. An explicit
`actualAmount` takes precedence when available. The live PvP outgoing protocol
currently supplies a pre-defense amount without a paired opponent receipt; that
existing fallback remains. The renderer never estimates healing or new damage
from differences between successive snapshots. The legacy encounter path keeps
its preexisting damage-only fallback.

Coliseu has both outgoing and incoming receipts and pairs them by actor, target,
frame and order, retaining critical metadata while showing effective HP loss.
Its replay event collector retains `continuous` and confirmed resource amounts.

The exact previous live rules hash is accepted without resetting HP, energy,
pending actions, cooldowns or reward receipts. Unknown old rule versions retain
the existing migration behavior. Server changes require the normal backend
rollout; publishing only static files does not enable new server receipts.

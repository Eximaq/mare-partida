# Combat feedback

`combat-feedback.js` renders transient Canvas labels with the existing world or
replay clock. Its public API is `create`, `enqueue`, `style`, `layout` and `draw`.
It does not modify combat state or create animation loops, DOM elements or image
requests. `game.js` and the Coliseu renderer share this implementation.

## Labels and layout

Supported types are `normal`, `critical`, `incoming`, `heal`, `energy`, `dodge`,
`miss`, `block`, `shield` and `status`. Numbers are real Canvas text using the
local `Kaizoku Inter` font, a short dark contour and geometric Canvas ornaments.
Damage uses a minus sign, recovery a plus sign. Critical incoming damage retains
the incoming color and uses the larger critical ornament. Positive fractions
below one keep up to two decimal places; amounts below 0.01 display `<0,01`.

`enqueue` keeps at most three vertical slots per target and 48 labels globally.
Overflow of the same numeric kind is summed. Other VFX remain in their existing
array. Reduced motion disables label drift. Text measurements use one bounded
cache entry per live effect; `maxWidth` includes the contour. The renderer accepts
an inverse scene scale so font size and slot spacing stay consistent on screen.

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

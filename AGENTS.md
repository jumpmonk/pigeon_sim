# PIGEON SIM — AI Agent & Engineering Directives

## Target Flight Feel
Our goal is authentic **real-world Flybarless (FBL) 3D helicopter feel**—comparable in crispness, symmetry, and predictability to **HELI-X** (implemented cleanly from first principles in this codebase). Every physics change should move the airframe closer to locked-in, linear, symmetric FBL response.

---

## Core Physics Rules

1. **Single Source of Truth (Core-Only Physics Changes)**
   - **All flight dynamics changes must be made strictly inside `js/physics/`** (`inputConditioner.js`, `fblAttitude.js`, `rotorForces.js`, `heliPhysics.js`, `constants.js`, `groundContact.js`).
   - **Never** apply ad-hoc velocity boosts, attitude overrides, stick-shaping hacks, or force patches inside renderers (`js/render/`), input handlers (`js/input/`), or `js/main.js`. Scattering parameter adjustments across multiple layers makes tuning impossible and breaks symmetry.

2. **Single-Pass Input Conditioning**
   - Stick expo and deadzone shaping happen **once** in `js/physics/inputConditioner.js` (`conditionInputs`).
   - Input readers (`mode2Input.js`, `touchSticks.js`) must output clean, normalized `[-1, 1]` stick values without pre-applying expo curves.

3. **Strict Upright / Inverted Symmetry**
   - Blade-element thrust, induced inflow damping, collective servo rates, and cyclic/tail FBL rates must remain **strictly symmetric** between upright (`+collective`) and inverted (`-collective`) flight.
   - Do not introduce asymmetric sign-dependent drag, lag, or lift multipliers that cause altitude drops or pitch jumps during flips and rolls.

4. **Continuous, Jerk-Free FBL Control Laws**
   - Attitude and rate solvers (`js/physics/fblAttitude.js`) must use smooth, continuous critically-damped responses.
   - Avoid discontinuous threshold jumps (such as binary `stopMult` switches or conditional rate clamps) that create angular jerk spikes during stick reversals or ramp transitions.

5. **Decouple Visuals & Audio from Physics**
   - Creature rigs (Osprey, Pigeon, Harpy, Dragonfly, Dolphin) and audio engines are **consumers** of `HeliPhysics` state (`q`, `vx/vy/vz`, `collectiveDeg`, `rpm`, `airspeed`, `upright`).
   - Visual animations (such as inverted wing posture or glide blending) must adapt to `heli.upright` and signed collective without altering `HeliPhysics` state.

---

## Mandatory Physics Verification (`./scripts/run-tests.sh`)

Before finishing or committing any change to `js/physics/`, `js/core/presets.js`, or `js/input/`, you **must** run the physics audit suite:

```bash
./scripts/run-tests.sh
```

These tests are our primary quantitative indicator of FBL physics compliance. Verify that:
- **Upright vs. Inverted Hover Symmetry (Test 1):** Symmetry delta `< 0.05 deg` (`0.000 deg` baseline).
- **Full Collective Punch (Test 2):** Identical upright `+14°` and inverted `-14°` climb rates and vertical speeds.
- **Cyclic Stop & Bounce (Test 4):** Crisp stop with residual rate `< 0.5 deg/s` after 70 ms.
- **Half-Piroflip Plane Retention (Test 7):** Off-axis skew error `< 5.0 deg` (`0.0 deg` baseline).
- **2.0 Hz Tic-Toc / Piro-Stir Tracking (Test 8):** Rate amplitude retained `> 92%` and phase lag `< 12 ms`.
- **Stick-to-Rate Linearity (Test 17):** `0.00 deg/s` error across `10%–100%` stick throws.
- **Cross-Coupling & Swirl Purity (Tests 9, 19, 20, 21):** `0.000 deg/s` parasitic yaw and cross-plane roll/pitch leakage.
- **Zero syntax errors:** Run `node --check` on any modified JS files.

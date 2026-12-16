# PIGEON SIM

[![CI & Deploy](https://github.comjumpmonk/pigeon_sim/actions/workflows/ci.yml/badge.svg)](https://github.comjumpmonk/pigeon_sim/actions/workflows/ci.yml)

**An RC Helicopter Aviary & Musical Interface** — built from first principles with a deterministic 6-DOF Flybarless (FBL) physics solver, Three.js WebGL rendering, and real-time Web Audio synthesis/DSP.

**[Fly Live on GitHub Pages →](https://jumpmonk.github.io/pigeon_sim/)**

---

## Architecture

```text
┌──────────────────────┐      ┌─────────────────────────────────────────┐
│   Input Layer        │      │         6-DOF FBL Physics Core          │
│ • USB HID Gamepad    │─────▶│ • inputConditioner.js (single-pass expo)│
│ • Keyboard (Mode 2)  │      │ • fblAttitude.js (quaternion rate loop) │
│ • Mobile Touch/Tilt  │      │ • rotorForces.js (symmetric BEMT + VRS) │
└──────────────────────┘      │ • thermals.js & groundContact.js        │
                              └────────────────────┬────────────────────┘
                                                   │ immutable state
                         ┌─────────────────────────┴─────────────────────────┐
                         ▼                                                   ▼
┌─────────────────────────────────────────┐     ┌─────────────────────────────────────────┐
│        Three.js WebGL Renderer          │     │       Web Audio Musical Interface       │
│ • Articulated Skinned Bird & Animal Rigs│     │ • Monk, Coltrane & Mingus Jazz Engines  │
│ • Real-time Silhouette Ground Shadows   │     │ • Ali Farka Touré Kora & Desert Blues   │
│ • SRTM/AWS DEM + Satellite Terrain      │     │ • MPE Chromatic Synth & DJ Track DSP    │
└─────────────────────────────────────────┘     └─────────────────────────────────────────┘
```

## Verification & Local Development

```bash
# Run static checks, FBL-V2 physics audit, and Vitest unit tests
npm test

# Run headless Chromium WebGL smoke test
npx playwright install chromium
npm run test:e2e

# Build single-file production bundle (dist/index.html)
npm run build
```

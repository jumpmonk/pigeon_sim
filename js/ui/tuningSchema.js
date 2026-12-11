import { getLaunchPad } from '../core/config.js';

export const PAGES = [
  { id: 'radio', label: 'Radio Setup' },
  { id: 'heli', label: 'Heli Setup' },
  { id: 'env', label: 'Env Setup' },
  { id: 'audio', label: 'Audio Setup' }
];

export const SECTIONS_BY_PAGE = {
  heli: [
    {
      title: 'Rotor & Power',
      items: [
        { id: 'rpm', type: 'range', label: 'Head Speed (RPM)', desc: 'Governor target rotor speed', min: 1400, max: 2450, step: 25, fmt: (v) => `${v} RPM` },
        { id: 'maxCollectiveDeg', type: 'range', label: 'Max Blade Pitch (±°)', desc: 'Full positive & negative collective range', min: 9, max: 15, step: 0.5, fmt: (v) => `±${Number(v).toFixed(1)}°` },
        { id: 'collectivePop', type: 'range', label: 'Collective Pop / Feedforward', desc: 'Crispness of collective pitch punches', min: 60, max: 170, step: 5, fmt: (v) => `${v}%` },
        { id: 'collectiveExpo', type: 'range', label: 'Collective Expo', desc: 'Negative = sharper center response', min: -35, max: 40, step: 2, fmt: (v) => `${v}%` }
      ]
    },
    {
      title: 'FBL Cyclic & Tail Rates',
      items: [
        { id: 'style', type: 'range', label: 'FBL Flight Style', desc: '0% Smooth/Scale • 100% Crisp Robotic 3D', min: 0, max: 100, step: 5, fmt: (v) => `${v}%` },
        { id: 'cyclicRate', type: 'range', label: 'Cyclic Max Rate', desc: 'Max aileron & elevator roll/flip speed', min: 220, max: 840, step: 15, fmt: (v) => `${v} °/s` },
        { id: 'yawRate', type: 'range', label: 'Tail Yaw Max Rate', desc: 'Max pirouette rotation rate', min: 240, max: 900, step: 15, fmt: (v) => `${v} °/s` },
        { id: 'cyclicExpo', type: 'range', label: 'Cyclic Expo', desc: 'Softens center stick around hover', min: 0, max: 50, step: 2, fmt: (v) => `${v}%` },
        { id: 'yawExpo', type: 'range', label: 'Tail Yaw Expo', desc: 'Softens center rudder input', min: 0, max: 50, step: 2, fmt: (v) => `${v}%` }
      ]
    },
    {
      title: 'Autorotation Aerodynamics',
      items: [
        { id: 'autoDragScale', type: 'range', label: 'Blade Profile Drag', desc: 'Higher = faster RPM bleed in auto', min: 50, max: 160, step: 5, fmt: (v) => `${v}%` },
        { id: 'flareGain', type: 'range', label: 'Cyclic Flare Lift & RPM', desc: 'Energy recovered when flaring into wind', min: 50, max: 160, step: 5, fmt: (v) => `${v}%` },
        { id: 'windmillGain', type: 'range', label: 'Negative-Pitch Windmill', desc: 'RPM built during -3° to -5° descent', min: 50, max: 160, step: 5, fmt: (v) => `${v}%` },
        { id: 'vrsPenalty', type: 'range', label: 'Vortex Ring State Loss', desc: 'Lift drop in vertical zero-speed sink', min: 0, max: 150, step: 10, fmt: (v) => `${v}%` }
      ]
    }
  ],
  env: [
    {
      title: 'Field & Atmosphere',
      items: [
        {
          id: 'setLaunchHere',
          type: 'button',
          action: 'setLaunchHere',
          label: 'Launch Pad Location',
          desc: 'Moves the helipad & reset point to the heli’s current X/Z ground position (saved per field)',
          btnText: 'Set Launch Point Here',
          btnClass: 'active-ok',
          fmtValue: (cfg) => {
            const p = getLaunchPad(cfg);
            return `X:${p.x.toFixed(1)}m  Z:${p.z.toFixed(1)}m`;
          }
        },
        { id: 'windMode', type: 'select', label: 'Wind Source', desc: 'Live 80m Open-Meteo or fixed wind', options: [['live', 'Live (Open-Meteo 80m)'], ['0', 'Calm (0 mph)'], ['10', 'Light Breeze (10 mph)'], ['20', 'Strong Wind (20 mph)'], ['30', 'Gale / Slope Soaring (30 mph)']] },
        { id: 'lightingMode', type: 'select', label: 'Sky Lighting', desc: 'Daylight sun & clouds or dusk mode', options: [['day', 'Daylight (Sun & Clouds)'], ['night', 'Dusk / Night']] },
        { id: 'heliModel', type: 'select', label: 'Airframe Model', desc: '700-class canopy & frame style', options: [['pro700', 'Pro 700-Class (Q700 Orange / Carbon)'], ['classic', 'Classic Pod & Boom (Amber)']] },
        { id: 'heliScale', type: 'range', label: 'Visual Heli Scale', desc: 'Visual aircraft size only (does not alter physics)', min: 1.0, max: 1.8, step: 0.05, fmt: (v) => `${Number(v).toFixed(2)}x` },
        { id: 'cameraZoom', type: 'range', label: 'Pilot Zoom Level', desc: 'Optical FOV zoom multiplier', min: 0.6, max: 2.0, step: 0.1, fmt: (v) => `${Number(v).toFixed(1)}x` }
      ]
    }
  ],
  audio: [
    {
      title: 'Custom Audio Track',
      items: [
        {
          id: 'loadTrackFile',
          type: 'file',
          accept: 'audio/*',
          label: 'Load Audio Track',
          desc: 'Select a local MP3/WAV/OGG file to modulate with flight dynamics',
          btnText: 'Choose Audio File...'
        }
      ]
    },
    {
      title: 'Chromatic & Synthesis Tuning',
      items: [
        { id: 'seaboardSnap', type: 'range', label: 'Seaboard Note Snap', desc: '0% fretless slide • 100% discrete steps + bends', min: 0, max: 100, step: 5, fmt: (v) => `${v}%` }
      ]
    }
  ],
  env: [
    {
      title: 'Field & Atmosphere',
      items: [
        {
          id: 'setLaunchHere',
          type: 'button',
          action: 'setLaunchHere',
          label: 'Launch Pad Location',
          desc: 'Moves the helipad & reset point to the heli’s current X/Z ground position (saved per field)',
          btnText: 'Set Launch Point Here',
          btnClass: 'active-ok',
          fmtValue: (cfg) => {
            const p = getLaunchPad(cfg);
            return `X:${p.x.toFixed(1)}m  Z:${p.z.toFixed(1)}m`;
          }
        },
        { id: 'windMode', type: 'select', label: 'Wind Source', desc: 'Live 80m Open-Meteo or fixed wind', options: [['live', 'Live (Open-Meteo 80m)'], ['0', 'Calm (0 mph)'], ['10', 'Light Breeze (10 mph)'], ['20', 'Strong Wind (20 mph)'], ['30', 'Gale / Slope Soaring (30 mph)']] },
        { id: 'lightingMode', type: 'select', label: 'Sky Lighting', desc: 'Daylight sun & clouds or dusk mode', options: [['day', 'Daylight (Sun & Clouds)'], ['night', 'Dusk / Night']] },
        { id: 'heliModel', type: 'select', label: 'Airframe Model', desc: '700-class canopy & frame style', options: [['pro700', 'Pro 700-Class (Q700 Orange / Carbon)'], ['classic', 'Classic Pod & Boom (Amber)']] },
        { id: 'heliScale', type: 'range', label: 'Visual Heli Scale', desc: 'Visual aircraft size only (does not alter physics)', min: 1.0, max: 1.8, step: 0.05, fmt: (v) => `${Number(v).toFixed(2)}x` },
        { id: 'cameraZoom', type: 'range', label: 'Pilot Zoom Level', desc: 'Optical FOV zoom multiplier', min: 0.6, max: 2.0, step: 0.1, fmt: (v) => `${Number(v).toFixed(1)}x` }
      ]
    }
  ],
  audio: [
    {
      title: 'Audio Context & Routing',
      items: [
        {
          id: 'audioMode',
          type: 'select',
          label: 'Output Mode [M]',
          desc: 'Starts muted by default; selection persists across updates & resets',
          options: [
            ['off', 'Muted / Off'],
            ['rotor', 'Rotor Synth Only'],
            ['music', 'Music Only'],
            ['all', 'Music + Rotor']
          ]
        },
        {
          id: 'scaleId',
          type: 'select',
          label: 'Interactive Sound / Scale',
          desc: 'Flight-reactive synth engine or loaded audio track',
          options: [
            ['monk_everything', 'Monk: Whole-Tone & Bebop'],
            ['mingus_soul', 'Mingus: Gospel & Blues'],
            ['blues_elvin', 'Coltrane / Elvin Modal'],
            ['seaboard_chromatic', 'Seaboard Chromatic'],
            ['boyrei', 'Kora: Boyrei'],
            ['jarabi', 'Kora: Jarabi'],
            ['track_jam', 'Custom Audio Track']
          ]
        },
        {
          id: 'loadTrackFile',
          type: 'file',
          accept: 'audio/*',
          label: 'Load Audio Track',
          desc: 'Select a local MP3/WAV/OGG file to modulate with flight dynamics',
          btnText: 'Choose Audio File...'
        }
      ]
    },
    {
      title: 'Chromatic & Synthesis Tuning',
      items: [
        { id: 'seaboardSnap', type: 'range', label: 'Seaboard Note Snap', desc: '0% fretless slide • 100% discrete steps + bends', min: 0, max: 100, step: 5, fmt: (v) => `${v}%` }
      ]
    }
  ]
};

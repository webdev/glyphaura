// Effect registry — defines all SDF effects with default controls + categories.
// Each effect spec maps to a fragment shader id in shaders.html.

window.EFFECT_LIBRARY = [
  // ---- physical / material ----
  {
    id: 'fire', emoji: '🔥', name: 'On Fire', tag: 'physical', fs: 'fs-fire-render',
    blurb: 'flickering blackbody flames',
    multiPass: 'fire',
    uniforms: {
      u_heat:         { value: 1.0, type: 'float', min: 0.2, max: 2.0, step: 0.05, label: 'Heat' },
      u_buoyancy:     { value: 1.0, type: 'float', min: 0.2, max: 3.0, step: 0.05, label: 'Buoyancy' },
      u_curl:         { value: 0.5, type: 'float', min: 0.0, max: 1.5, step: 0.05, label: 'Turbulence' },
      u_emberDensity: { value: 0.6, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Embers' },
      u_baseColor:    { value: [1.0, 0.25, 0.05], type: 'color', label: 'Base' },
      u_tipColor:     { value: [1.0, 0.85, 0.2],  type: 'color', label: 'Tip' }
    }
  },
  {
    id: 'sweat', emoji: '💧', name: 'Sweating', tag: 'physical', fs: 'fs-fx-sweat',
    blurb: 'beads + drips',
    uniforms: {
      u_dripSpeed:   { value: 1.2, type: 'float', min: 0.0, max: 3.0, step: 0.1, label: 'Drip Speed' },
      u_dripDensity: { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Drip Density' },
      u_dripLength:  { value: 0.6, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Trail Length' },
      u_glossy:      { value: 0.7, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Glossy' },
      u_dripColor:   { value: [0.55, 0.85, 1.0], type: 'color', label: 'Liquid' }
    }
  },
  {
    id: 'frost', emoji: '❄️', name: 'Frostbite', tag: 'physical', fs: 'fs-fx-frost',
    blurb: 'ice crystals',
    uniforms: {
      u_crystalDensity: { value: 1.6, type: 'float', min: 0.5, max: 3.0, step: 0.05, label: 'Crystal Density' },
      u_growthRate:     { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Growth' },
      u_glint:          { value: 1.2, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Glint' },
      u_frostBleed:     { value: 0.04, type: 'float', min: 0.0, max: 0.1, step: 0.005, label: 'Bleed' },
      u_iceColor:       { value: [0.78, 0.92, 1.0], type: 'color', label: 'Ice' }
    }
  },
  {
    id: 'smoke', emoji: '🌫️', name: 'Smoking', tag: 'physical', fs: 'fs-fx-smoke',
    blurb: 'wispy plumes',
    uniforms: {
      u_density:    { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Density' },
      u_drift:      { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Drift' },
      u_rise:       { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Rise' },
      u_smokeColor: { value: [0.4, 0.4, 0.45], type: 'color', label: 'Smoke' }
    }
  },
  {
    id: 'melt', emoji: '🌋', name: 'Melting', tag: 'physical', fs: 'fs-fx-melt',
    blurb: 'wax drips',
    uniforms: {
      u_gravity:   { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Gravity' },
      u_viscosity: { value: 1.5, type: 'float', min: 0.5, max: 3.0, step: 0.05, label: 'Viscosity' },
      u_meltColor: { value: [0.85, 0.5, 0.15], type: 'color', label: 'Wax' }
    }
  },
  // ---- atmospheric ----
  {
    id: 'holo', emoji: '🌈', name: 'Holographic', tag: 'atmos', fs: 'fs-fx-holo',
    blurb: 'iridescent foil',
    uniforms: {
      u_iridescence:  { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Iridescence' },
      u_scanlines:    { value: 0.4, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Scanlines' },
      u_shimmerSpeed: { value: 1.0, type: 'float', min: 0.0, max: 3.0, step: 0.05, label: 'Shimmer' }
    }
  },
  {
    id: 'lightning', emoji: '⚡', name: 'Electric', tag: 'atmos', fs: 'fs-fx-lightning',
    blurb: 'arc strikes',
    uniforms: {
      u_strikeRate: { value: 2.0, type: 'float', min: 0.5, max: 3.0, step: 0.05, label: 'Strike Rate' },
      u_jaggedness: { value: 1.5, type: 'float', min: 0.0, max: 3.0, step: 0.05, label: 'Jaggedness' },
      u_glowRadius: { value: 0.06, type: 'float', min: 0.0, max: 0.3, step: 0.005, label: 'Glow' },
      u_boltColor:  { value: [0.6, 0.85, 1.0], type: 'color', label: 'Bolt' }
    }
  },
  // ---- organic ----
  {
    id: 'vines', emoji: '🌿', name: 'Overgrown', tag: 'organic', fs: 'fs-fx-vines',
    blurb: 'creeping vines',
    uniforms: {
      u_growth:    { value: 0.6, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Growth' },
      u_thickness: { value: 0.6, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Thickness' },
      u_density:   { value: 1.2, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Density' },
      u_vineColor: { value: [0.18, 0.4, 0.18], type: 'color', label: 'Vine' },
      u_leafColor: { value: [0.45, 0.7, 0.3],  type: 'color', label: 'Leaf' }
    }
  },
  {
    id: 'rust', emoji: '🦠', name: 'Rusting', tag: 'organic', fs: 'fs-fx-rust',
    blurb: 'oxidation, decay',
    uniforms: {
      u_decay:     { value: 0.5, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Decay' },
      u_grain:     { value: 1.0, type: 'float', min: 0.0, max: 3.0, step: 0.05, label: 'Grain' },
      u_baseColor: { value: [0.55, 0.4, 0.25], type: 'color', label: 'Metal' },
      u_rustColor: { value: [0.62, 0.22, 0.08], type: 'color', label: 'Rust' }
    }
  },
  // ---- mechanical ----
  {
    id: 'crt', emoji: '📺', name: 'CRT Glitch', tag: 'mech', fs: 'fs-fx-crt',
    blurb: 'broken TV',
    uniforms: {
      u_chroma:     { value: 0.006, type: 'float', min: 0.0, max: 0.05, step: 0.001, label: 'Chroma' },
      u_scanline:   { value: 0.6, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Scanline' },
      u_glitchFreq: { value: 1.0, type: 'float', min: 0.0, max: 3.0, step: 0.05, label: 'Glitch' },
      u_curvature:  { value: 0.1, type: 'float', min: 0.0, max: 0.5, step: 0.02, label: 'Curve' }
    }
  },
  {
    id: 'chroma', emoji: '🎞️', name: 'Chromatic', tag: 'mech', fs: 'fs-fx-chroma',
    blurb: 'rgb split',
    uniforms: {
      u_split: { value: 0.012, type: 'float', min: 0.0, max: 0.05, step: 0.001, label: 'Split' },
      u_drift: { value: 1.0, type: 'float', min: 0.0, max: 3.0, step: 0.05, label: 'Drift' }
    }
  },
  // ---- type-art ----
  {
    id: 'ascii', emoji: '▓', name: 'ASCII', tag: 'type', fs: 'fs-fx-ascii',
    blurb: 'character art',
    uniforms: {
      u_cellSize: { value: 100, type: 'float', min: 30, max: 200, step: 5, label: 'Cells' },
      u_animate:  { value: 0.5, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Animate' },
      u_color:    { value: [0.1, 0.95, 0.4], type: 'color', label: 'Color' }
    }
  },
  {
    id: 'halftone', emoji: '⚙️', name: 'Halftone', tag: 'type', fs: 'fs-fx-halftone',
    blurb: 'newsprint dots',
    uniforms: {
      u_dotSize:  { value: 100, type: 'float', min: 30, max: 300, step: 5, label: 'Dot Size' },
      u_angle:    { value: 0.4, type: 'float', min: 0, max: 3.14, step: 0.05, label: 'Angle' },
      u_rotate:   { value: 0.0, type: 'float', min: 0, max: 3.0, step: 0.05, label: 'Rotate' },
      u_dotColor: { value: [0.05, 0.05, 0.05], type: 'color', label: 'Dots' },
      u_bgColor:  { value: [1.0, 1.0, 1.0],   type: 'color', label: 'Bg' }
    }
  },
  // ---- motion ----
  {
    id: 'jelly', emoji: '〰️', name: 'Jelly', tag: 'motion', fs: 'fs-fx-jelly',
    blurb: 'wobble + squash',
    uniforms: {
      u_squish:       { value: 1.0, type: 'float', min: 0.0, max: 2.0, step: 0.05, label: 'Squish' },
      u_wobbleSpeed:  { value: 2.0, type: 'float', min: 0.0, max: 5.0, step: 0.05, label: 'Speed' },
      u_squashAmount: { value: 0.08, type: 'float', min: 0.0, max: 0.3, step: 0.01, label: 'Squash' },
      u_color:        { value: [1.0, 0.55, 0.6], type: 'color', label: 'Color' }
    }
  },
  {
    id: 'magnet', emoji: '🧲', name: 'Magnet', tag: 'motion', fs: 'fs-fx-magnet',
    blurb: 'cursor pull',
    uniforms: {
      u_strength: { value: 1.2, type: 'float', min: -2.0, max: 2.0, step: 0.05, label: 'Strength' },
      u_radius:   { value: 0.35, type: 'float', min: 0.05, max: 1.0, step: 0.02, label: 'Radius' },
      u_color:    { value: [0.9, 0.9, 0.9], type: 'color', label: 'Color' }
    }
  },
  // ---- core base layers ----
  {
    id: 'fill', emoji: '◼', name: 'Fill', tag: 'base', fs: 'fs-fx-fill',
    blurb: 'solid color',
    uniforms: {
      u_color:    { value: [0.1, 0.1, 0.1], type: 'color', label: 'Color' },
      u_softness: { value: 0.005, type: 'float', min: 0.0, max: 0.05, step: 0.001, label: 'Softness' }
    }
  },
  {
    id: 'outline', emoji: '▢', name: 'Outline', tag: 'base', fs: 'fs-fx-outline',
    blurb: 'edge stroke',
    uniforms: {
      u_color: { value: [0.95, 0.2, 0.2], type: 'color', label: 'Color' },
      u_width: { value: 0.025, type: 'float', min: 0.005, max: 0.1, step: 0.001, label: 'Width' },
      u_dash:  { value: 0.0, type: 'float', min: 0.0, max: 1.0, step: 0.05, label: 'Dash' }
    }
  },
  {
    id: 'glow', emoji: '✨', name: 'Glow', tag: 'base', fs: 'fs-fx-glow',
    blurb: 'soft halo',
    uniforms: {
      u_color:      { value: [0.0, 0.6, 1.0], type: 'color', label: 'Color' },
      u_radius:     { value: 0.15, type: 'float', min: 0.0, max: 0.5, step: 0.005, label: 'Radius' },
      u_pulseSpeed: { value: 1.5, type: 'float', min: 0.0, max: 5.0, step: 0.05, label: 'Pulse' },
      u_intensity:  { value: 1.5, type: 'float', min: 0.0, max: 5.0, step: 0.05, label: 'Intensity' }
    }
  },
  {
    id: 'shadow', emoji: '🌑', name: 'Shadow', tag: 'base', fs: 'fs-fx-shadow',
    blurb: 'drop shadow',
    uniforms: {
      u_color:   { value: [0.0, 0.0, 0.0], type: 'color', label: 'Color' },
      u_offsetX: { value: 0.012, type: 'float', min: -0.1, max: 0.1, step: 0.002, label: 'Offset X' },
      u_offsetY: { value: -0.012, type: 'float', min: -0.1, max: 0.1, step: 0.002, label: 'Offset Y' },
      u_blur:    { value: 0.04, type: 'float', min: 0.005, max: 0.2, step: 0.002, label: 'Blur' }
    }
  }
];

window.EFFECT_TAGS = [
  { id: 'all',      label: 'All' },
  { id: 'physical', label: 'Physical' },
  { id: 'atmos',    label: 'Atmos' },
  { id: 'organic',  label: 'Organic' },
  { id: 'mech',     label: 'Mechanical' },
  { id: 'type',     label: 'Type' },
  { id: 'motion',   label: 'Motion' },
  { id: 'base',     label: 'Base' }
];

// ----------------------------------------------------------------
// Preset stacks — combinations of effects for the gallery
// Each preset is a list of layers: { effectId, overrides }
// ----------------------------------------------------------------

window.PRESETS = [
  {
    id: 'inferno', name: 'Inferno', author: 'system',
    layers: [
      { effectId: 'shadow', overrides: { u_color: [0.4, 0.1, 0.0], u_blur: 0.06 } },
      { effectId: 'fire' },
      { effectId: 'glow', overrides: { u_color: [1.0, 0.4, 0.1], u_radius: 0.18, u_intensity: 1.0 } }
    ]
  },
  {
    id: 'glacier', name: 'Glacier', author: 'system',
    layers: [
      { effectId: 'frost' },
      { effectId: 'glow', overrides: { u_color: [0.5, 0.85, 1.0], u_radius: 0.1, u_intensity: 0.6, u_pulseSpeed: 0.5 } }
    ]
  },
  {
    id: 'wetpaint', name: 'Wet Paint', author: 'system',
    layers: [
      { effectId: 'fill', overrides: { u_color: [0.95, 0.2, 0.35] } },
      { effectId: 'sweat', overrides: { u_dripColor: [0.95, 0.2, 0.35] } }
    ]
  },
  {
    id: 'dialup', name: 'Dial-up', author: 'maker',
    layers: [
      { effectId: 'crt' },
      { effectId: 'chroma', overrides: { u_split: 0.008 } }
    ]
  },
  {
    id: 'holo-card', name: 'Holo Card', author: 'maker',
    layers: [
      { effectId: 'holo' },
      { effectId: 'outline', overrides: { u_color: [0.0, 0.0, 0.0], u_width: 0.012 } }
    ]
  },
  {
    id: 'mossy', name: 'Mossy', author: 'system',
    layers: [
      { effectId: 'fill', overrides: { u_color: [0.1, 0.08, 0.06] } },
      { effectId: 'vines' }
    ]
  },
  {
    id: 'haunted', name: 'Haunted', author: 'system',
    layers: [
      { effectId: 'smoke', overrides: { u_smokeColor: [0.55, 0.25, 0.55], u_density: 1.2 } },
      { effectId: 'glow',  overrides: { u_color: [0.7, 0.3, 0.85], u_radius: 0.2, u_intensity: 1.2 } }
    ]
  },
  {
    id: 'newsprint', name: 'Newsprint', author: 'maker',
    layers: [
      { effectId: 'halftone' }
    ]
  },
  {
    id: 'thunder', name: 'Thunder', author: 'system',
    layers: [
      { effectId: 'fill', overrides: { u_color: [0.04, 0.05, 0.1] } },
      { effectId: 'lightning' }
    ]
  },
  {
    id: 'jellybean', name: 'Jellybean', author: 'maker',
    layers: [
      { effectId: 'shadow', overrides: { u_color: [0.6, 0.1, 0.2], u_blur: 0.05 } },
      { effectId: 'jelly' }
    ]
  },
  {
    id: 'rusted', name: 'Rusted', author: 'system',
    layers: [
      { effectId: 'rust' }
    ]
  },
  {
    id: 'ascii-cli', name: 'Terminal', author: 'maker',
    layers: [
      { effectId: 'ascii' }
    ]
  }
];

// ----------------------------------------------------------------
// AI variant generator — maps a free-text prompt to 4 candidate stacks
// Uses heuristics + (when available) window.claude.complete to refine.
// ----------------------------------------------------------------

window.PROMPT_HEURISTICS = [
  { kw: ['fire','flame','burn','inferno','blaze','hell','lava'],     effects: ['fire','glow'] },
  { kw: ['sweat','wet','drip','liquid','water','rain','damp','ooze'],effects: ['sweat'] },
  { kw: ['ice','frost','cold','freeze','glac','snow','arctic'],      effects: ['frost'] },
  { kw: ['smoke','fog','mist','vapor','haze'],                       effects: ['smoke'] },
  { kw: ['melt','wax','candle','sag','ooze','dissolve'],             effects: ['melt'] },
  { kw: ['holo','iridesc','foil','rainbow','prism','chrome'],        effects: ['holo'] },
  { kw: ['lightning','electric','thunder','spark','volt','shock','tesla'], effects: ['lightning'] },
  { kw: ['vine','grow','jungle','forest','plant','overgrown','moss','green'], effects: ['vines'] },
  { kw: ['rust','decay','old','aged','weather','oxid','corrod'],     effects: ['rust'] },
  { kw: ['crt','glitch','vhs','tv','retro','broken','error','corrupt'], effects: ['crt'] },
  { kw: ['chrom','rgb','split','aberr'],                              effects: ['chroma'] },
  { kw: ['ascii','terminal','code','matrix','hack','console'],        effects: ['ascii','fill'] },
  { kw: ['halftone','print','newsprint','dot','riso','comic'],        effects: ['halftone'] },
  { kw: ['jelly','wobble','squish','bounce','blob','rubber'],         effects: ['jelly'] },
  { kw: ['magnet','pull','attract','repel','gravity','warp'],         effects: ['magnet'] },
  { kw: ['ghost','haunt','spook','spirit','phantom','eerie'],         effects: ['smoke','glow'] },
  { kw: ['neon','cyberpunk','retrowave','synthwave','vapor'],         effects: ['glow','outline','holo'] },
  { kw: ['shadow','drop'],                                            effects: ['shadow'] },
  { kw: ['outline','stroke','border','line'],                         effects: ['outline'] }
];

// Adjective tweaks — modify uniform values
window.PROMPT_ADJECTIVES = {
  intense:   { multipliers: { intensity: 1.6, density: 1.4, heat: 1.4 } },
  subtle:    { multipliers: { intensity: 0.5, density: 0.5, heat: 0.6, opacity: 0.7 } },
  fast:      { multipliers: { speed: 1.8, flicker: 1.6, pulseSpeed: 1.6 } },
  slow:      { multipliers: { speed: 0.4, flicker: 0.4, pulseSpeed: 0.4 } },
  big:       { multipliers: { radius: 1.6, blur: 1.6, glowRadius: 1.6 } },
  small:     { multipliers: { radius: 0.5, blur: 0.5 } }
};

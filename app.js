// SDF LAB — engine + UI
// Depends on effects.js (EFFECT_LIBRARY, PRESETS, PROMPT_HEURISTICS) and shaders.html (script tag shaders)

(function() {
  'use strict';

  // ---------- WebGL setup ----------
  const canvas = document.getElementById('glCanvas');
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
  function showError(msg) {
    const el = document.getElementById('error-overlay');
    el.textContent = msg; el.classList.add('show');
  }
  if (!gl) { showError('WebGL not supported.'); return; }

  const extFloat = gl.getExtension('OES_texture_float');
  const extHalfFloat = gl.getExtension('OES_texture_half_float');
  const extFloatLin = gl.getExtension('OES_texture_float_linear');
  const extHalfFloatLin = gl.getExtension('OES_texture_half_float_linear');
  if (!extFloat && !extHalfFloat) { showError('WebGL float extension required.'); return; }
  const FLOAT_TYPE = extFloat ? gl.FLOAT : extHalfFloat.HALF_FLOAT_OES;
  const SIM_FILTER = (extFloat && extFloatLin) || (extHalfFloat && extHalfFloatLin) ? 'LINEAR' : 'NEAREST';

  function shaderSrc(id) { return document.getElementById(id).textContent; }
  let _lastShaderError = null;
  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      _lastShaderError = log;
      console.error('Shader compile error:', log, '\n', src);
      gl.deleteShader(sh); return null;
    }
    return sh;
  }
  function program(vsSrc, fsSrc) {
    _lastShaderError = null;
    const vs = compile(gl.VERTEX_SHADER, vsSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(p);
      _lastShaderError = log;
      console.error('Link error:', log); return null;
    }
    return p;
  }
  function tryCompileFragment(fsSrc) {
    const p = program(VS, fsSrc);
    return { prog: p, error: p ? null : (_lastShaderError || 'unknown compile error') };
  }
  const VS = shaderSrc('vs-quad');

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

  function drawQuad(prog) {
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    const loc = gl.getAttribLocation(prog, 'a_position');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // ---------- Bitmap → SDF ----------
  const offscreen = document.createElement('canvas');
  const ctx = offscreen.getContext('2d');
  let SDF_RES = 1024;
  let currentText = 'EFFECT';
  let currentFont = 'Bricolage Grotesque';
  let bitmapTex = null;

  function renderBitmap() {
    const s = SDF_RES;
    offscreen.width = s; offscreen.height = s;
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,s,s);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = s * 0.45;
    ctx.font = `800 ${fs}px "${currentFont}", sans-serif`;
    let m = ctx.measureText(currentText);
    while (m.width > s * 0.88 && fs > 24) {
      fs -= 6;
      ctx.font = `800 ${fs}px "${currentFont}", sans-serif`;
      m = ctx.measureText(currentText);
    }
    ctx.fillText(currentText, s/2, s/2);
  }
  function uploadBitmap() {
    renderBitmap();
    if (!bitmapTex) bitmapTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, bitmapTex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, offscreen);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function makeFBO(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, FLOAT_TYPE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex };
  }

  let fboA, fboB, sdfFBO;
  function initFBOs() {
    [fboA, fboB, sdfFBO].forEach(f => f && (gl.deleteTexture(f.tex), gl.deleteFramebuffer(f.fbo)));
    fboA = makeFBO(SDF_RES, SDF_RES);
    fboB = makeFBO(SDF_RES, SDF_RES);
    sdfFBO = makeFBO(SDF_RES, SDF_RES);
  }

  const seedProg = program(VS, shaderSrc('fs-jfa-seed'));
  const stepProg = program(VS, shaderSrc('fs-jfa-step'));
  const distProg = program(VS, shaderSrc('fs-jfa-distance'));

  function generateSDF() {
    initFBOs(); uploadBitmap();
    const s = SDF_RES;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fboA.fbo);
    gl.viewport(0,0,s,s);
    gl.useProgram(seedProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bitmapTex);
    gl.uniform1i(gl.getUniformLocation(seedProg, 'u_bitmap'), 0);
    gl.uniform2f(gl.getUniformLocation(seedProg, 'u_resolution'), s, s);
    gl.uniform2f(gl.getUniformLocation(seedProg, 'u_offset'), 0, 0);
    gl.uniform1f(gl.getUniformLocation(seedProg, 'u_scale'), 1);
    drawQuad(seedProg);

    let read = fboA, write = fboB;
    const passes = Math.ceil(Math.log2(s));
    for (let i = 0; i < passes; i++) {
      const stepSize = Math.pow(2, passes - 1 - i);
      gl.bindFramebuffer(gl.FRAMEBUFFER, write.fbo);
      gl.viewport(0,0,s,s);
      gl.useProgram(stepProg);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, read.tex);
      gl.uniform1i(gl.getUniformLocation(stepProg, 'u_input'), 0);
      gl.uniform2f(gl.getUniformLocation(stepProg, 'u_resolution'), s, s);
      gl.uniform1f(gl.getUniformLocation(stepProg, 'u_stepSize'), stepSize);
      gl.uniform2f(gl.getUniformLocation(stepProg, 'u_offset'), 0, 0);
      gl.uniform1f(gl.getUniformLocation(stepProg, 'u_scale'), 1);
      drawQuad(stepProg);
      [read, write] = [write, read];
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, sdfFBO.fbo);
    gl.viewport(0,0,s,s);
    gl.useProgram(distProg);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, read.tex);
    gl.uniform1i(gl.getUniformLocation(distProg, 'u_jfa'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, bitmapTex);
    gl.uniform1i(gl.getUniformLocation(distProg, 'u_bitmap'), 1);
    gl.uniform2f(gl.getUniformLocation(distProg, 'u_resolution'), s, s);
    gl.uniform1f(gl.getUniformLocation(distProg, 'u_maxDist'), s * 0.15);
    gl.uniform2f(gl.getUniformLocation(distProg, 'u_offset'), 0, 0);
    gl.uniform1f(gl.getUniformLocation(distProg, 'u_scale'), 1);
    drawQuad(distProg);
  }

  // ---------- Effect program registry ----------
  const effectPrograms = {};
  function ensureProgram(spec) {
    if (effectPrograms[spec.id]) return effectPrograms[spec.id];
    const src = spec.fsSource ? spec.fsSource : shaderSrc(spec.fs);
    const prog = program(VS, src);
    if (prog) effectPrograms[spec.id] = prog;
    return prog;
  }
  EFFECT_LIBRARY.forEach(ensureProgram);

  // ---------- Multi-pass: Fire fluid sim ----------
  // Ping-pong sim FBOs at SIM_RES²; channels: r=density g=temp b=vx a=vy
  const SIM_RES = 256;
  const fireProgs = {
    inject: program(VS, shaderSrc('fs-fire-inject')),
    advect: program(VS, shaderSrc('fs-fire-advect')),
    vort:   program(VS, shaderSrc('fs-fire-vort'))
  };

  function makeSimFBO() {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, SIM_RES, SIM_RES, 0, gl.RGBA, FLOAT_TYPE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl[SIM_FILTER]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl[SIM_FILTER]);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex };
  }

  function ensureFireSim(layer) {
    if (layer._sim) return layer._sim;
    layer._sim = { a: makeSimFBO(), b: makeSimFBO() };
    return layer._sim;
  }

  function freeFireSim(layer) {
    if (!layer._sim) return;
    [layer._sim.a, layer._sim.b].forEach(f => { gl.deleteTexture(f.tex); gl.deleteFramebuffer(f.fbo); });
    layer._sim = null;
  }

  // run inject → advect → vorticity. Result ends up in _sim.a (read for render).
  function stepFireSim(layer, dt) {
    const sim = ensureFireSim(layer);
    const dtClamped = Math.min(dt, 1/30); // physics dt clamp
    // helper: run one pass reading from `read`, writing to `write`
    function pass(prog, read, write, setUniforms) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, write.fbo);
      gl.viewport(0, 0, SIM_RES, SIM_RES);
      gl.useProgram(prog);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, read.tex);
      gl.uniform1i(gl.getUniformLocation(prog, 'u_sim'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sdfFBO.tex);
      gl.uniform1i(gl.getUniformLocation(prog, 'u_sdf'), 1);
      const uOff = gl.getUniformLocation(prog, 'u_offset'); if (uOff) gl.uniform2f(uOff, 0, 0);
      const uSc  = gl.getUniformLocation(prog, 'u_scale');  if (uSc)  gl.uniform1f(uSc, 1);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), state.time);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_dt'), dtClamped);
      gl.uniform2f(gl.getUniformLocation(prog, 'u_simRes'), SIM_RES, SIM_RES);
      if (setUniforms) setUniforms(prog);
      drawQuad(prog);
    }

    const u = layer.uniforms;
    // ping-pong: inject A→B
    pass(fireProgs.inject, sim.a, sim.b, (p) => {
      gl.uniform1f(gl.getUniformLocation(p, 'u_heat'), u.u_heat ? u.u_heat.value : 1.0);
    });
    // advect B→A
    pass(fireProgs.advect, sim.b, sim.a, (p) => {
      gl.uniform1f(gl.getUniformLocation(p, 'u_buoyancy'), u.u_buoyancy ? u.u_buoyancy.value : 1.6);
    });
    // vorticity A→B then swap so .a holds result
    pass(fireProgs.vort, sim.a, sim.b, (p) => {
      gl.uniform1f(gl.getUniformLocation(p, 'u_curl'), u.u_curl ? u.u_curl.value : 0.5);
    });
    [sim.a, sim.b] = [sim.b, sim.a];
    return sim.a; // texture to use for render
  }

  // ---------- App state ----------
  const state = {
    layers: [],          // [{id, effectId, enabled, expanded, opacity, blend, mask, uniforms, source}]
    selectedId: null,
    playing: true,
    speed: 1.0,
    time: 0,
    lastTs: 0,
    mouseX: 0.5, mouseY: 0.5,
    transformOX: 0, transformOY: 0, scale: 1.0,
    // gallery presets
  };
  let layerIdSeq = 1;

  function defaultUniforms(spec) {
    const out = {};
    for (const [k, def] of Object.entries(spec.uniforms)) {
      out[k] = {
        value: def.type === 'color' ? [...def.value] : def.value,
        type: def.type, min: def.min, max: def.max, step: def.step, label: def.label
      };
    }
    return out;
  }

  function findEffect(id) { return EFFECT_LIBRARY.find(e => e.id === id); }

  function makeLayer(effectId, overrides, source='preset') {
    const spec = findEffect(effectId);
    if (!spec) return null;
    const u = defaultUniforms(spec);
    if (overrides) {
      for (const [k, v] of Object.entries(overrides)) {
        if (u[k]) u[k].value = u[k].type === 'color' ? [...v] : v;
      }
    }
    return {
      id: layerIdSeq++,
      effectId, enabled: true, expanded: false,
      opacity: 1.0, blend: 'normal', mask: 'none',
      uniforms: u, source, name: spec.name
    };
  }

  function addLayer(effectId, overrides, source) {
    const l = makeLayer(effectId, overrides, source);
    if (!l) return;
    state.layers.unshift(l); // top of stack = top of list visually
    state.selectedId = l.id;
    renderLayerStack();
  }

  function applyPreset(preset) {
    // Hydrate any AI effects bundled with this preset before referencing them.
    if (Array.isArray(preset.aiEffects)) {
      for (const spec of preset.aiEffects) {
        if (!findEffect(spec.id)) {
          EFFECT_LIBRARY.push(spec);
          ensureProgram(spec); // compile inline GLSL; logs error if it fails
        }
      }
    }
    state.layers = preset.layers.map(l => makeLayer(l.effectId, l.overrides, 'preset')).filter(Boolean);
    state.selectedId = state.layers[0]?.id ?? null;
    renderLayerStack();
  }

  // ---------- Render loop ----------
  function setBlend(mode) {
    gl.enable(gl.BLEND);
    if (mode === 'add')        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    else if (mode === 'multiply') gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
    else if (mode === 'screen')   gl.blendFuncSeparate(gl.ONE_MINUS_DST_COLOR, gl.ONE, gl.ONE, gl.ONE);
    else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // Read parent (stage) size — canvas is absolutely positioned and uses 100% width.
    // Reading canvas.clientWidth can be unreliable while the layout is being computed.
    const parent = canvas.parentElement;
    const w = parent ? parent.clientWidth : canvas.clientWidth;
    const h = parent ? parent.clientHeight : canvas.clientHeight;
    canvas.width = Math.max(2, Math.floor(w * dpr));
    canvas.height = Math.max(2, Math.floor(h * dpr));
    gl.viewport(0,0,canvas.width, canvas.height);
  }
  window.addEventListener('resize', () => { resizeCanvas(); });

  function render(ts) {
    if (!state.lastTs) state.lastTs = ts;
    const dt = (ts - state.lastTs) / 1000;
    state.lastTs = ts;
    if (state.playing) state.time += dt * state.speed;

    if (!sdfFBO) { requestAnimationFrame(render); return; }
    if (canvas.width !== canvas.clientWidth * (window.devicePixelRatio||1) ||
        canvas.height !== canvas.clientHeight * (window.devicePixelRatio||1)) resizeCanvas();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0,0,canvas.width, canvas.height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    // Render bottom-to-top: layers[] index 0 is on top, draw last
    for (let i = state.layers.length - 1; i >= 0; i--) {
      const layer = state.layers[i];
      if (!layer.enabled) continue;
      const spec = findEffect(layer.effectId);
      const prog = effectPrograms[layer.effectId];
      if (!prog) continue;

      // Multi-pass effects: run sim first, bind result as u_sim
      let extraTex = null;
      if (spec && spec.multiPass === 'fire') {
        extraTex = stepFireSim(layer, dt);
        // restore main framebuffer
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
      }

      setBlend(layer.blend);
      gl.useProgram(prog);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sdfFBO.tex);
      gl.uniform1i(gl.getUniformLocation(prog, 'u_sdf'), 0);
      if (extraTex) {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, extraTex.tex);
        gl.uniform1i(gl.getUniformLocation(prog, 'u_sim'), 1);
      }
      gl.uniform1f(gl.getUniformLocation(prog, 'u_time'), state.time);
      gl.uniform2f(gl.getUniformLocation(prog, 'u_resolution'), canvas.width, canvas.height);
      gl.uniform2f(gl.getUniformLocation(prog, 'u_mouse'), state.mouseX, state.mouseY);
      gl.uniform2f(gl.getUniformLocation(prog, 'u_offset'), state.transformOX, state.transformOY);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), state.scale);
      gl.uniform1f(gl.getUniformLocation(prog, 'u_opacity'), layer.opacity);
      for (const [name, u] of Object.entries(layer.uniforms)) {
        const loc = gl.getUniformLocation(prog, name);
        if (!loc) continue;
        if (u.type === 'color') gl.uniform3fv(loc, u.value);
        else gl.uniform1f(loc, u.value);
      }
      drawQuad(prog);
    }
    gl.disable(gl.BLEND);
    requestAnimationFrame(render);
  }

  // ---------- Mouse on canvas ----------
  let dragging = false, dragStart = null;
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouseX = (e.clientX - r.left) / r.width;
    state.mouseY = 1.0 - (e.clientY - r.top) / r.height;
    if (dragging) {
      state.transformOX = dragStart.ox + (e.clientX - dragStart.x) / canvas.width * 2;
      state.transformOY = dragStart.oy - (e.clientY - dragStart.y) / canvas.height * 2;
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    dragging = true;
    dragStart = { x: e.clientX, y: e.clientY, ox: state.transformOX, oy: state.transformOY };
  });
  window.addEventListener('mouseup', () => { dragging = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const d = e.deltaY > 0 ? 0.94 : 1.06;
    state.scale = Math.max(0.2, Math.min(3, state.scale * d));
  }, { passive: false });
  canvas.addEventListener('dblclick', () => {
    state.transformOX = 0; state.transformOY = 0; state.scale = 1.0;
  });

  // ---------- Font loading ----------
  const FONT_LIST = [
    'Bricolage Grotesque','Inter','Playfair Display','Bebas Neue','Anton','Bungee',
    'Monoton','Black Ops One','Press Start 2P','Pacifico','Lobster','Permanent Marker',
    'Alfa Slab One','Audiowide','Orbitron','Special Elite','Rubik Mono One','Archivo Black',
    'Major Mono Display','Big Shoulders Display','Unbounded'
  ];
  const fontsLoaded = new Set();
  function loadFont(name) {
    if (fontsLoaded.has(name)) return Promise.resolve();
    fontsLoaded.add(name);
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}:wght@400;700;800&display=swap`;
    document.head.appendChild(link);
    return document.fonts.load(`800 64px "${name}"`).catch(() => {});
  }
  FONT_LIST.forEach(loadFont);

  // ---------- UI rendering ----------
  function el(tag, opts={}, ...kids) {
    const e = document.createElement(tag);
    if (opts.class) e.className = opts.class;
    if (opts.text != null) e.textContent = opts.text;
    if (opts.html != null) e.innerHTML = opts.html;
    if (opts.title) e.title = opts.title;
    if (opts.attrs) for (const [k,v] of Object.entries(opts.attrs)) e.setAttribute(k, v);
    if (opts.style) Object.assign(e.style, opts.style);
    if (opts.on) for (const [k,v] of Object.entries(opts.on)) e.addEventListener(k, v);
    for (const k of kids) if (k != null) e.appendChild(typeof k === 'string' ? document.createTextNode(k) : k);
    return e;
  }

  // Library
  const libGrid = document.getElementById('lib-grid');
  const libFilter = document.getElementById('lib-filter');
  let libCurTag = 'all';
  function renderLibrary() {
    libFilter.innerHTML = '';
    EFFECT_TAGS.forEach(t => {
      libFilter.appendChild(el('button', {
        text: t.label, class: t.id === libCurTag ? 'active' : '',
        on: { click: () => { libCurTag = t.id; renderLibrary(); } }
      }));
    });
    libGrid.innerHTML = '';
    EFFECT_LIBRARY
      .filter(e => libCurTag === 'all' || e.tag === libCurTag)
      .forEach(spec => {
        const card = el('button', {
          class: 'lib-card', title: `Add ${spec.name}`,
          on: { click: () => addLayer(spec.id, null, 'library') }
        },
          el('div', { class: 'lib-emoji', text: spec.emoji }),
          el('div', { class: 'lib-name', text: spec.name }),
          el('div', { class: 'lib-tag', text: spec.blurb })
        );
        libGrid.appendChild(card);
      });
  }

  // Layer stack
  const stackEl = document.getElementById('layer-stack');
  const layerCountEl = document.getElementById('layer-count');
  const BLEND_MODES = ['normal', 'add', 'multiply', 'screen'];

  function renderLayerStack() {
    stackEl.innerHTML = '';
    layerCountEl.textContent = state.layers.length;
    if (state.layers.length === 0) {
      stackEl.appendChild(el('div', { class: 'layer-empty', html:
        '<strong>No layers yet</strong>Stack effects from the library<br>or summon one with a prompt'
      }));
      return;
    }

    state.layers.forEach((layer, idx) => {
      const spec = findEffect(layer.effectId);
      const isSel = layer.id === state.selectedId;

      const item = el('div', { class: 'layer' + (isSel ? ' selected' : ''), attrs: { 'data-id': layer.id, draggable: 'true' }});

      const row = el('div', { class: 'layer-row',
        on: { click: () => { state.selectedId = layer.id; layer.expanded = !layer.expanded || !isSel; if (isSel) layer.expanded = !layer.expanded; renderLayerStack(); } }
      });

      const grip = el('span', { class: 'grip', text: '⋮⋮' });
      const preview = el('div', { class: 'preview', text: spec.emoji });
      const meta = el('div', { class: 'meta' },
        el('div', { class: 'name', text: layer.name }),
        el('div', { class: 'source ' + (layer.source === 'ai' ? 'ai' : ''), text: layer.source === 'ai' ? '✦ AI · ' + spec.tag.toUpperCase() : spec.tag.toUpperCase() })
      );
      const actions = el('div', { class: 'actions' });
      actions.appendChild(el('button', { text: layer.enabled ? '◉' : '○', title: 'Toggle',
        class: layer.enabled ? '' : 'off',
        on: { click: (e) => { e.stopPropagation(); layer.enabled = !layer.enabled; renderLayerStack(); } }
      }));
      actions.appendChild(el('button', { text: '✕', title: 'Remove',
        on: { click: (e) => { e.stopPropagation(); freeFireSim(layer); state.layers = state.layers.filter(l => l.id !== layer.id); renderLayerStack(); } }
      }));
      row.append(grip, preview, meta, actions);
      item.appendChild(row);

      if (isSel && layer.expanded) {
        const insp = el('div', { class: 'layer-inspector' });
        // params
        for (const [k, u] of Object.entries(layer.uniforms)) {
          if (u.type === 'color') {
            const colEl = el('div', { class: 'param param-color' });
            const colInput = el('input', { attrs: { type: 'color' }});
            colInput.value = rgbToHex(u.value);
            colInput.addEventListener('input', e => { u.value = hexToRgb(e.target.value); });
            colEl.append(colInput,
              el('div', { class: 'param-head', style: { flex: 1 } },
                el('span', { class: 'lbl', text: u.label || k }),
              )
            );
            insp.appendChild(colEl);
          } else {
            const head = el('div', { class: 'param-head' },
              el('span', { class: 'lbl', text: u.label || k }),
              el('span', { class: 'val', text: formatNum(u.value) })
            );
            const range = el('input', { attrs: { type: 'range', min: u.min, max: u.max, step: u.step }});
            range.value = u.value;
            range.addEventListener('input', e => {
              u.value = parseFloat(e.target.value);
              head.children[1].textContent = formatNum(u.value);
            });
            insp.appendChild(el('div', { class: 'param' }, head, range));
          }
        }
        // blend row
        const blendRow = el('div', { class: 'blend-row' });
        const blendSel = el('select', { class: 'mini-select' });
        BLEND_MODES.forEach(m => {
          const opt = el('option', { text: m, attrs: { value: m }});
          if (m === layer.blend) opt.selected = true;
          blendSel.appendChild(opt);
        });
        blendSel.addEventListener('change', e => layer.blend = e.target.value);
        const opSel = el('select', { class: 'mini-select opacity' });
        [1.0, 0.85, 0.7, 0.5, 0.35, 0.2].forEach(v => {
          const o = el('option', { text: Math.round(v*100)+'%', attrs: { value: v }});
          if (Math.abs(v - layer.opacity) < 0.01) o.selected = true;
          opSel.appendChild(o);
        });
        opSel.addEventListener('change', e => layer.opacity = parseFloat(e.target.value));
        blendRow.append(
          el('span', { class: 'lbl', text: 'BLEND', style: { fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--ink-3)', letterSpacing: '0.06em' }}),
          blendSel, opSel
        );
        insp.appendChild(blendRow);
        item.appendChild(insp);
      }

      // drag-reorder
      item.addEventListener('dragstart', (e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(layer.id));
        item.classList.add('dragging');
      });
      item.addEventListener('dragend', () => item.classList.remove('dragging'));
      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        const rect = item.getBoundingClientRect();
        const before = (e.clientY - rect.top) < rect.height / 2;
        item.classList.toggle('drop-above', before);
        item.classList.toggle('drop-below', !before);
      });
      item.addEventListener('dragleave', () => { item.classList.remove('drop-above','drop-below'); });
      item.addEventListener('drop', (e) => {
        e.preventDefault();
        const fromId = parseInt(e.dataTransfer.getData('text/plain'));
        if (isNaN(fromId) || fromId === layer.id) return;
        const fromIdx = state.layers.findIndex(l => l.id === fromId);
        const toIdx = state.layers.findIndex(l => l.id === layer.id);
        const [m] = state.layers.splice(fromIdx, 1);
        const rect = item.getBoundingClientRect();
        const before = (e.clientY - rect.top) < rect.height / 2;
        const insertIdx = before ? toIdx : toIdx + 1;
        state.layers.splice(insertIdx, 0, m);
        renderLayerStack();
      });

      stackEl.appendChild(item);
    });
  }

  function rgbToHex(rgb) {
    const c = rgb.map(v => Math.round(Math.max(0,Math.min(1,v)) * 255).toString(16).padStart(2,'0')).join('');
    return '#' + c;
  }
  function hexToRgb(hex) {
    const m = hex.replace('#','').match(/.{2}/g);
    return m.map(s => parseInt(s,16)/255);
  }
  function formatNum(v) {
    if (Math.abs(v) >= 100) return v.toFixed(0);
    if (Math.abs(v) >= 10) return v.toFixed(1);
    return v.toFixed(3).replace(/\.?0+$/,'');
  }

  // Gallery (presets)
  const galleryStrip = document.getElementById('gallery-strip');
  function renderGallery() {
    galleryStrip.innerHTML = '';
    PRESETS.forEach(p => {
      const card = el('div', { class: 'preset-card', on: { click: () => applyPreset(p) }});
      const cv = el('div', { class: 'pcanvas' });
      const c = document.createElement('canvas'); cv.appendChild(c);
      card.appendChild(cv);
      card.appendChild(el('div', { class: 'pmeta' },
        el('div', { class: 'pname', text: p.name }),
        el('div', { class: 'pauthor', text: p.author === 'system' ? '✺ system' : '♥ ' + (p.author || 'maker') })
      ));
      galleryStrip.appendChild(card);
      // micro-preview: render a still SDF text "Aa" with the preset's stack
      schedulePreview(c, p.layers);
    });
    // Add "save" card at end
    const addCard = el('div', { class: 'preset-card add', text: '+ Save current', on: { click: savePreset }});
    galleryStrip.appendChild(addCard);
  }
  function savePreset() {
    if (state.layers.length === 0) return;
    const name = window.prompt('Preset name?', 'My Preset');
    if (!name) return;

    // Bundle inline-shader AI effects so the preset is self-contained.
    const aiEffects = [];
    const seen = new Set();
    for (const layer of state.layers) {
      if (seen.has(layer.effectId)) continue;
      seen.add(layer.effectId);
      const spec = findEffect(layer.effectId);
      if (spec && spec.fsSource) {
        const uniformsSchema = {};
        for (const [k, u] of Object.entries(spec.uniforms)) {
          uniformsSchema[k] = u.type === 'color'
            ? { type: 'color', value: [...u.value], label: u.label }
            : { type: 'float', value: u.value, min: u.min, max: u.max, step: u.step, label: u.label };
        }
        aiEffects.push({
          id: spec.id, emoji: spec.emoji, name: spec.name, tag: spec.tag,
          blurb: spec.blurb, fsSource: spec.fsSource, uniforms: uniformsSchema
        });
      }
    }

    const preset = {
      id: 'user-' + Date.now(), name, author: 'you', source: 'localStorage',
      layers: state.layers.map(l => ({
        effectId: l.effectId,
        overrides: Object.fromEntries(Object.entries(l.uniforms).map(([k,u]) => [k, u.type === 'color' ? [...u.value] : u.value]))
      })),
      ...(aiEffects.length ? { aiEffects } : {})
    };
    PRESETS.unshift(preset);
    persistUserPresets();
    renderGallery();
  }

  // ---------- localStorage persistence ----------
  const PRESET_STORAGE_KEY = 'sdfLab.userPresets.v1';

  function persistUserPresets() {
    try {
      const userPresets = PRESETS.filter(p => p.source === 'localStorage');
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify(userPresets));
    } catch (e) { console.warn('persistUserPresets failed:', e.message); }
  }

  function loadUserPresets() {
    try {
      const raw = localStorage.getItem(PRESET_STORAGE_KEY);
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      // Pre-register AI effects so renderGallery's preview doesn't choke.
      for (const p of arr) {
        if (Array.isArray(p.aiEffects)) {
          for (const spec of p.aiEffects) {
            if (!findEffect(spec.id)) {
              EFFECT_LIBRARY.push(spec);
              ensureProgram(spec);
            }
          }
        }
      }
      // Newest user presets first; system presets stay where they are.
      PRESETS.unshift(...arr);
    } catch (e) { console.warn('loadUserPresets failed:', e.message); }
  }

  // Lightweight offline preview: render to a tiny canvas using a single static SDF for "Aa"
  let previewSdfTex = null;
  let previewQueue = [];
  let previewBuilding = false;
  function schedulePreview(canvasEl, layerSpecs) {
    previewQueue.push({ canvasEl, layerSpecs });
    if (!previewBuilding) {
      previewBuilding = true;
      requestAnimationFrame(processPreviewQueue);
    }
  }
  // Simple fallback — draw colored 2D representation for previews so we don't fight WebGL contexts
  function processPreviewQueue() {
    while (previewQueue.length) {
      const { canvasEl, layerSpecs } = previewQueue.shift();
      drawSimplePreview(canvasEl, layerSpecs);
    }
    previewBuilding = false;
  }
  function drawSimplePreview(c, layerSpecs) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = c.clientWidth * dpr;
    c.height = c.clientHeight * dpr;
    const ctx2 = c.getContext('2d');
    // bg gradient based on first effect
    const top = layerSpecs[layerSpecs.length-1] || layerSpecs[0];
    const colorMap = {
      fire: ['#1a0500', '#7a1a05'], frost: ['#0a1820', '#1c4055'], smoke: ['#0c0d10', '#2d2e34'],
      melt: ['#100805', '#4a210a'], holo: ['#1a0a2a', '#2a0a3a'], lightning: ['#04060a', '#0c1830'],
      vines: ['#06100a', '#1a2810'], rust: ['#170d05', '#3a1e0c'], crt: ['#020410', '#0a0815'],
      chroma: ['#0a0a0a', '#1a1a1a'], ascii: ['#000', '#001a05'], halftone: ['#fff', '#fff'],
      jelly: ['#220515', '#5a1030'], magnet: ['#0a0a0a', '#1c1c1c'], sweat: ['#05101a', '#0c2030']
    };
    const cols = colorMap[top.effectId] || ['#111','#1a1a1a'];
    const grad = ctx2.createLinearGradient(0,0,0,c.height);
    grad.addColorStop(0, cols[0]); grad.addColorStop(1, cols[1]);
    ctx2.fillStyle = grad; ctx2.fillRect(0,0,c.width,c.height);

    // Sample uniform colors to paint the text
    let textCol = '#fff';
    for (const ls of layerSpecs) {
      const spec = findEffect(ls.effectId);
      if (!spec) continue;
      // pick a color uniform
      for (const [k, def] of Object.entries(spec.uniforms)) {
        if (def.type === 'color') {
          const v = (ls.overrides && ls.overrides[k]) || def.value;
          textCol = `rgb(${Math.round(v[0]*255)},${Math.round(v[1]*255)},${Math.round(v[2]*255)})`;
          break;
        }
      }
    }
    ctx2.font = `800 ${Math.round(c.height*0.6)}px "Bricolage Grotesque", sans-serif`;
    ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
    ctx2.fillStyle = textCol;
    // glow-ish shadow for some
    if (['fire','glow','lightning','holo','frost'].includes(top.effectId)) {
      ctx2.shadowColor = textCol; ctx2.shadowBlur = c.height * 0.2;
    }
    ctx2.fillText('Aa', c.width/2, c.height/2);
  }

  // ---------- Brand canvas (header live SDF) ----------
  const brandCv = document.getElementById('brand-canvas');
  if (brandCv) {
    const ctxB = brandCv.getContext('2d');
    function paintBrand() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      brandCv.width = 28 * dpr; brandCv.height = 28 * dpr;
      ctxB.fillStyle = '#1a1a1a'; ctxB.fillRect(0,0,brandCv.width, brandCv.height);
      const t = performance.now() * 0.002;
      const grad = ctxB.createLinearGradient(0,0,brandCv.width, brandCv.height);
      grad.addColorStop(0, `hsl(${(t*60)%360}, 90%, 65%)`);
      grad.addColorStop(1, `hsl(${(t*60+90)%360}, 90%, 50%)`);
      ctxB.fillStyle = grad;
      ctxB.font = `800 ${Math.round(brandCv.height*0.7)}px "Bricolage Grotesque", sans-serif`;
      ctxB.textAlign = 'center'; ctxB.textBaseline = 'middle';
      ctxB.fillText('S', brandCv.width/2, brandCv.height/2 + 1);
      requestAnimationFrame(paintBrand);
    }
    paintBrand();
  }

  // ---------- Topbar wiring ----------
  const textIn = document.getElementById('text-input');
  textIn.value = currentText;
  textIn.addEventListener('input', debounce((e) => {
    currentText = (e.target.value || ' ').toUpperCase();
    generateSDF();
  }, 180));

  const fontSel = document.getElementById('font-select');
  FONT_LIST.forEach(f => {
    const o = el('option', { text: f, attrs: { value: f }});
    if (f === currentFont) o.selected = true;
    fontSel.appendChild(o);
  });
  fontSel.addEventListener('change', (e) => {
    currentFont = e.target.value;
    loadFont(currentFont).then(() => generateSDF());
  });

  const playBtn = document.getElementById('play-btn');
  playBtn.addEventListener('click', () => {
    state.playing = !state.playing;
    playBtn.textContent = state.playing ? '⏸' : '▶';
  });
  const scrub = document.getElementById('scrubber');
  scrub.addEventListener('input', (e) => {
    state.time = parseFloat(e.target.value);
    state.playing = false; playBtn.textContent = '▶';
  });
  setInterval(() => {
    if (state.playing) scrub.value = (state.time % 20).toFixed(2);
    document.getElementById('scrub-time').textContent = state.time.toFixed(1) + 's';
  }, 60);

  const speedSel = document.getElementById('speed-select');
  speedSel.addEventListener('change', e => state.speed = parseFloat(e.target.value));

  // Tools — eyedropper, copy code, export, etc
  document.querySelectorAll('.hud-tool').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.hud-tool').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    const tool = b.dataset.tool;
    if (tool === 'png') exportPNG();
    if (tool === 'reset') { state.transformOX = state.transformOY = 0; state.scale = 1.0; }
  }));

  function exportPNG() {
    const link = document.createElement('a');
    link.download = `sdf-${currentText.toLowerCase().replace(/\W+/g,'-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  // ---------- Summon (LLM gallery) ----------
  const summonInput = document.getElementById('summon-input');
  const summonBtn = document.getElementById('summon-btn');
  const summonStatus = document.getElementById('summon-status');
  document.querySelectorAll('.summon-tag').forEach(t => t.addEventListener('click', () => {
    summonInput.value = t.textContent.trim();
    summonInput.focus();
  }));
  summonBtn.addEventListener('click', () => runSummon(summonInput.value));
  summonInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) runSummon(summonInput.value);
  });

  const modal = document.getElementById('summon-modal');
  const modalPrompt = document.getElementById('modal-prompt');
  const modalBody = document.getElementById('modal-body');
  document.getElementById('modal-close').addEventListener('click', () => modal.classList.remove('open'));
  modal.addEventListener('click', e => { if (e.target === modal) modal.classList.remove('open'); });

  async function runSummon(promptText) {
    promptText = (promptText || '').trim();
    if (!promptText) return;
    summonStatus.textContent = 'Summoning…';
    modalPrompt.textContent = promptText;
    modalBody.innerHTML = '';
    modal.classList.add('open');

    // Always render 4 placeholder cards immediately
    const placeholders = [];
    for (let i = 0; i < 4; i++) {
      const v = el('div', { class: 'variant loading' });
      const cv = el('div', { class: 'vcanvas' });
      cv.appendChild(el('div', { text: i === 0 ? 'asking Claude…' : 'compositing…' }));
      const sh = el('div', { class: 'shimmer' });
      cv.appendChild(sh);
      v.appendChild(cv);
      v.appendChild(el('div', { class: 'vmeta' },
        el('div', { class: 'vname', text: i === 0 ? '✦ AI shader' : '— variant ' + (i+1) + ' —' }),
        el('div', { class: 'vctrls' })
      ));
      modalBody.appendChild(v);
      placeholders.push(v);
    }

    // Kick off heuristic variants (instant) and AI variant (slow) in parallel
    const heuristicP = generateVariants(promptText);
    const aiP = runAiSummon(promptText).catch(err => ({ error: err?.message || String(err) }));

    // Render heuristic variants into slots 1..3 first
    const variants = await heuristicP;
    for (let i = 1; i < 4; i++) {
      renderVariantCard(placeholders[i], variants[i - 1]);
    }

    summonStatus.innerHTML = '<span class="dot"></span>WAITING ON CLAUDE…';
    const ai = await aiP;
    if (ai && ai.variant) {
      renderVariantCard(placeholders[0], ai.variant, true);
    } else {
      placeholders[0].classList.remove('loading');
      placeholders[0].innerHTML = '';
      placeholders[0].appendChild(el('div', { class: 'vcanvas', style: { padding: '14px', fontSize: '11px', color: 'var(--ink-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }, text: 'Claude unavailable — ' + (ai?.error || 'unknown') }));
      placeholders[0].appendChild(el('div', { class: 'vmeta' }, el('div', { class: 'vname', text: 'AI shader failed' })));
    }
    summonStatus.innerHTML = '<span class="dot"></span>READY';
  }

  function renderVariantCard(slot, variant, isAi) {
    slot.classList.remove('loading');
    slot.innerHTML = '';
    const cv = el('div', { class: 'vcanvas' });
    const c = document.createElement('canvas'); cv.appendChild(c);
    slot.appendChild(cv);
    const ctrls = el('div', { class: 'vctrls' });
    (variant.controlNames || []).forEach(n => ctrls.appendChild(el('span', { class: 'vctrl', text: n })));
    slot.appendChild(el('div', { class: 'vmeta' },
      el('div', { class: 'vname', text: (isAi ? '✦ ' : '') + variant.name }),
      ctrls,
      el('div', { class: 'vfoot' },
        el('span', { class: 'vid', text: variant.layerSpecs.map(l => l.effectId).join(' + ') }),
        el('button', { text: 'Add to stack ↗', class: 'btn tiny',
          on: { click: () => { applyVariant(variant); modal.classList.remove('open'); } }
        })
      )
    ));
    schedulePreview(c, variant.layerSpecs);
  }

  // ---------- AI shader summon (server-side Claude call + client-side compile/retry) ----------
  async function runAiSummon(prompt, maxRetries = 2) {
    let lastShader = null, lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const body = lastShader
        ? { prompt, retry: { error: lastError, lastShader } }
        : { prompt };
      const res = await fetch('/api/summon', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`/api/summon ${res.status}: ${txt.slice(0, 200)}`);
      }
      const json = await res.json();
      const { name, blurb, glsl, controls = [], colors = [] } = json;
      if (!glsl) throw new Error('no glsl in response');

      // Try to compile
      const { prog, error } = tryCompileFragment(glsl);
      if (prog) {
        // Build effect spec, register, return variant
        const spec = buildAiEffectSpec({ name, blurb, glsl, controls, colors });
        EFFECT_LIBRARY.push(spec);
        effectPrograms[spec.id] = prog;
        const overrides = {};
        for (const c of controls) overrides[c.key] = c.default;
        for (const cc of colors) overrides[cc.key] = cc.default;
        return {
          variant: {
            name: name || 'AI shader',
            layerSpecs: [{ effectId: spec.id, overrides }],
            controlNames: controls.map(c => c.label).slice(0, 4),
          },
        };
      }
      lastShader = glsl;
      lastError = error || 'compile failed';
      console.warn(`AI shader compile failed (attempt ${attempt + 1}/${maxRetries + 1}):`, lastError);
    }
    throw new Error('shader failed to compile after ' + (maxRetries + 1) + ' attempts: ' + lastError);
  }

  function buildAiEffectSpec({ name, blurb, glsl, controls, colors }) {
    const id = 'ai-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
    const uniforms = {};
    for (const c of controls || []) {
      uniforms[c.key] = {
        value: c.default ?? 1.0,
        type: 'float',
        min: c.min ?? 0.0,
        max: c.max ?? 2.0,
        step: c.step ?? 0.05,
        label: c.label || c.key,
      };
    }
    for (const cc of colors || []) {
      uniforms[cc.key] = {
        value: Array.isArray(cc.default) ? cc.default.slice(0, 3) : [1, 1, 1],
        type: 'color',
        label: cc.label || cc.key,
      };
    }
    return {
      id,
      emoji: '✦',
      name: name || 'AI shader',
      tag: 'ai',
      blurb: blurb || 'AI-generated SDF effect',
      fsSource: glsl,
      uniforms,
    };
  }

  function pickEffectsForPrompt(prompt) {
    const lower = prompt.toLowerCase();
    const matched = [];
    for (const h of PROMPT_HEURISTICS) {
      if (h.kw.some(k => lower.includes(k))) matched.push(...h.effects);
    }
    return [...new Set(matched)];
  }

  async function generateVariants(prompt) {
    const matched = pickEffectsForPrompt(prompt);
    const lower = prompt.toLowerCase();

    // Build 4 variants by combining matched effects with stylistic siblings
    const baseSet = matched.length ? matched : ['fill', 'glow'];
    const variants = [];

    // Build 4 distinct stacks
    function compose(name, effects, mods) {
      const layerSpecs = effects.map(eid => {
        const spec = findEffect(eid);
        if (!spec) return null;
        const overrides = {};
        for (const [k, def] of Object.entries(spec.uniforms)) {
          if (def.type === 'float') {
            let v = def.value;
            if (mods.intensify && (k.includes('intensity') || k.includes('density') || k.includes('heat'))) v *= 1.5;
            if (mods.calm) v *= 0.6;
            if (mods.fast && (k.includes('speed') || k.includes('flicker') || k.includes('pulse'))) v *= 1.6;
            v = Math.max(def.min, Math.min(def.max, v));
            overrides[k] = v;
          }
          if (def.type === 'color' && mods.tint) {
            overrides[k] = mods.tint;
          }
        }
        return { effectId: eid, overrides };
      }).filter(Boolean);
      // friendly control names
      const controlNames = layerSpecs.flatMap(ls => {
        const spec = findEffect(ls.effectId);
        return Object.values(spec.uniforms).slice(0,2).map(u => u.label);
      }).slice(0,4);
      return { name, layerSpecs, controlNames };
    }

    const adj = ['fierce', 'soft', 'manic', 'minimal'];
    const tweaks = [
      { intensify: true, fast: true },
      { calm: true },
      { fast: true },
      { intensify: false }
    ];
    // Generate 4 distinct compositions
    const variantNames = generateVariantNames(prompt);
    for (let i = 0; i < 4; i++) {
      const effs = baseSet.slice();
      // add some flavor effect alternates
      if (i === 0 && !effs.includes('glow')) effs.push('glow');
      if (i === 1 && !effs.includes('shadow')) effs.unshift('shadow');
      if (i === 2 && !effs.includes('outline')) effs.push('outline');
      if (i === 3) {
        // surprise — pick a random co-traveler
        const all = ['holo', 'jelly', 'chroma', 'rust', 'lightning'];
        const co = all[Math.floor(Math.random() * all.length)];
        if (!effs.includes(co)) effs.unshift(co);
      }
      variants.push(compose(variantNames[i], effs.slice(0,3), tweaks[i] || {}));
    }

    // Try Claude refinement (for nicer names + a 5th rerolled idea — just first 4 for grid)
    try {
      if (window.claude && window.claude.complete) {
        const sysPrompt = `You name SDF text-effect variants. Given a prompt, return JSON: {"names":["name1","name2","name3","name4"]}. Each name: short, evocative, 1-3 words, like a font specimen. No quotes around individual words. ONLY return JSON.`;
        const res = await Promise.race([
          window.claude.complete({
            messages: [{ role: 'user', content: `${sysPrompt}\n\nPrompt: "${prompt}"` }]
          }),
          new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 4000))
        ]);
        const parsed = JSON.parse(res.match(/\{[\s\S]*\}/)[0]);
        if (parsed.names && parsed.names.length >= 4) {
          for (let i = 0; i < 4; i++) variants[i].name = parsed.names[i];
        }
      }
    } catch(e) { /* swallow */ }

    return variants;
  }

  function generateVariantNames(prompt) {
    // fallback names
    const adj = ['Fierce', 'Hush', 'Manic', 'Pure'];
    const word = prompt.split(/\s+/).slice(0,2).map(w => w[0]?.toUpperCase()+w.slice(1)).join(' ').slice(0,18);
    return adj.map(a => `${a} ${word}`.trim() || a);
  }

  function applyVariant(variant) {
    // Add as one or more layers with source = 'ai'
    variant.layerSpecs.slice().reverse().forEach(ls => {
      const layer = makeLayer(ls.effectId, ls.overrides, 'ai');
      if (layer) state.layers.unshift(layer);
    });
    state.selectedId = state.layers[0]?.id ?? null;
    renderLayerStack();
  }

  // ---------- Init ----------
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

  function start() {
    resizeCanvas();
    loadUserPresets();
    loadFont(currentFont).then(() => {
      generateSDF();
      // Seed with the "Inferno" preset for an interesting first look (or fire-only if ?debug=fire)
      if (location.hash.includes('fireonly')) {
        applyPreset({ id: 'debug', name: 'Fire only', layers: [{ effectId: 'fire' }] });
      } else {
        applyPreset(PRESETS[0]);
      }
    });
    renderLibrary();
    renderLayerStack();
    renderGallery();
    requestAnimationFrame(render);
  }

  // wait for fonts then start
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(start);
  else start();

})();

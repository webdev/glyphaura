import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
import crypto from 'node:crypto';
import Anthropic from '@anthropic-ai/sdk';

const PORT = Number(process.env.PORT || 8765);
const ROOT = path.dirname(url.fileURLToPath(import.meta.url));

// Load .env manually so it overrides empty values inherited from the parent env.
// Node's --env-file flag refuses to override existing keys, even when they are empty strings.
function loadDotenv(file) {
  let raw;
  try { raw = fs.readFileSync(file, 'utf8'); } catch { return; }
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const m = trimmed.match(/^(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/i);
    if (!m) continue;
    let val = m[2];
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}
loadDotenv(path.join(ROOT, '.env'));

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-4-7';

if (!process.env.ANTHROPIC_API_KEY) {
  console.warn('[warn] ANTHROPIC_API_KEY is not set — /api/summon will 500.');
}
const anthropic = new Anthropic();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css':  'text/css; charset=utf-8',
  '.js':   'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png':  'image/png',
  '.jpg':  'image/jpeg',
  '.svg':  'image/svg+xml',
  '.ico':  'image/x-icon',
};

const SHADER_CONTRACT = `\
You write WebGL 1.0 fragment shaders for the SDF Lab — a tool that renders text effects by sampling a signed-distance field of glyphs.

CONTRACT — every shader MUST conform exactly:

#version: WebGL 1.0 / GLSL ES 100. Do NOT include "#version" in the source. Do NOT use any GLSL ES 300 features (no "in"/"out", no "texture(...)", no layout qualifiers).

Required header (copy verbatim):

  precision highp float;
  varying vec2 v_uv;
  uniform sampler2D u_sdf;
  uniform float u_time;
  uniform float u_opacity;
  uniform vec2 u_resolution;

The SDF: texture2D(u_sdf, uv).r is in roughly [0..1] with ~0.5 at the glyph edge, < 0.5 INSIDE the text, > 0.5 OUTSIDE. To compute a signed distance in pixels: float sd = (0.5 - texture2D(u_sdf, uv).r) * u_resolution.x; (negative inside, positive outside, in screen pixels).

You may also declare additional uniforms — float scalars (4D number knobs the user controls) and vec3 colors. Each declared uniform must be named u_<lowercase_word> and be reported in the JSON's "controls" or "colors" array with sane min/max/default. Up to 6 floats and 3 colors.

You can transform the text — this is encouraged. Before sampling u_sdf, you may scale, rotate, displace, ripple, twist, or otherwise warp the lookup uv. Examples:
  - Pulse-scale:  vec2 uv = (v_uv - 0.5) / scale + 0.5;
  - Rotate:       float c = cos(a), s = sin(a); vec2 uv = mat2(c,-s,s,c) * (v_uv - 0.5) + 0.5;
  - Wobble:       vec2 uv = v_uv + amp * vec2(sin(v_uv.y*10.0 + u_time), cos(v_uv.x*10.0 + u_time));
The SDF is generated each frame from the current text, so transformed lookups produce live transformed text.

Your main() must write gl_FragColor = vec4(rgb, alpha) where alpha is multiplied by u_opacity at the end. Premultiplied alpha is fine. Compose against transparent black: alpha=0 means "show whatever is below in the layer stack."

CRITICAL — effects MUST be local to the text. The canvas is large and your shader runs at every pixel; without a mask the noise/fbm/glow you compute will saturate the entire viewport and drown the composition.

You MUST expose a u_reach float control (min=10, max=300, default ~60) representing the halo radius in screen pixels.

The LAST four lines of your main() MUST be exactly this epilog (use these variable names; do not modify):

  float __sdBase = (0.5 - texture2D(u_sdf, v_uv).r) * u_resolution.x;
  float __halo   = smoothstep(u_reach, 0.0, max(__sdBase, 0.0));
  float __inside = 1.0 - smoothstep(-1.0, 1.0, __sdBase);
  gl_FragColor = vec4(col * (__halo + __inside), alpha * clamp(__halo + __inside, 0.0, 1.0) * u_opacity);

This means the variables you accumulate INTO must be named "col" (vec3) and "alpha" (float). Build them up however you want — but at the very end, write the four-line epilog above verbatim and do nothing else. Do NOT also write your own gl_FragColor before it. Do NOT clamp(alpha+x,0,1) outside the epilog. Do NOT compute the mask using y-coordinate bands or screen-space rectangles — only via __sdBase from u_sdf.

The epilog ensures: (1) color is multiplied by the local mask, so noise far from the glyph emits black, not a bright fbm field; (2) alpha is multiplied by the local mask, so transparent pixels stay transparent. Together they confine the effect to a halo of radius u_reach around the text plus the text interior.

Exception: ONLY if the user prompt EXPLICITLY contains "ambient", "atmospheric", "background", "scene", or "whole frame" should you skip the epilog and write your own gl_FragColor. Otherwise the epilog is mandatory.

Animate richly using u_time. Use multiple octaves of noise, blackbody-style color ramps, anisotropic features, rim lights, and aspect-corrected coordinates (vec2 ar = vec2(u_resolution.x/u_resolution.y, 1.0); use v_uv * ar for noise). Avoid flat fbm-and-tint shaders — go for textured, structural, physically-suggestive looks.

OUTPUT FORMAT — respond with ONE JSON object and nothing else (no markdown fences, no preamble). Schema:

{
  "name": "Short evocative name (1-3 words, no quotes)",
  "blurb": "8-12 word description of the look",
  "controls": [
    {"key": "u_intensity", "label": "Intensity", "min": 0.0, "max": 2.0, "default": 1.0, "step": 0.05}
  ],
  "colors": [
    {"key": "u_color1", "label": "Glow", "default": [1.0, 0.4, 0.1]}
  ],
  "glsl": "<the entire fragment shader source as a single string, with \\n for newlines>"
}

Hard rules:
- The "glsl" field is a STRING. Use \\n for newlines in JSON.
- Every uniform you reference (besides the required header ones) MUST appear in either "controls" or "colors".
- Test your shader mentally for syntax: matched braces, semicolons, all calls valid in GLSL ES 100, no recursion, no while-loops with non-constant bounds.
- Default colors are [r,g,b] floats in 0..1.
- Keep it under ~120 lines of GLSL.

If you are given an ERROR from a previous attempt, fix the specific compile/link error reported and return a corrected JSON object with the SAME "name" but corrected "glsl".`;

function buildUserMessage({ prompt, retry }) {
  if (retry) {
    return `Your previous shader for prompt "${prompt}" failed to compile.\n\nERROR:\n${retry.error}\n\nPREVIOUS SHADER:\n${retry.lastShader}\n\nReturn a corrected JSON object.`;
  }
  return `User prompt: "${prompt}"\n\nReturn the JSON envelope for one striking, photoreal-leaning SDF text effect.`;
}

function extractFirstJsonObject(text) {
  const start = text.indexOf('{');
  if (start < 0) throw new Error('no JSON object in model output');
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else {
      if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}') { depth--; if (depth === 0) return text.slice(start, i + 1); }
    }
  }
  throw new Error('unterminated JSON object');
}

// Hash the system prompt so cache invalidates automatically when SHADER_CONTRACT changes.
const SYSTEM_HASH = crypto.createHash('sha256').update(SHADER_CONTRACT).digest('hex').slice(0, 12);
const CACHE_DIR = path.join(ROOT, '.cache', 'summon');
fs.mkdirSync(CACHE_DIR, { recursive: true });

function cacheKey({ prompt, retry }) {
  const payload = JSON.stringify({ prompt, retry: retry || null, model: MODEL, sys: SYSTEM_HASH });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function cacheGet(key) {
  const file = path.join(CACHE_DIR, key + '.json');
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw);
  } catch { return null; }
}

function cacheSet(key, value) {
  const file = path.join(CACHE_DIR, key + '.json');
  try { fs.writeFileSync(file, JSON.stringify(value)); } catch (e) { console.warn('[cache] write failed:', e.message); }
}

async function summon({ prompt, retry }) {
  const stream = anthropic.messages.stream({
    model: MODEL,
    max_tokens: 8000,
    thinking: { type: 'adaptive' },
    system: [
      { type: 'text', text: SHADER_CONTRACT, cache_control: { type: 'ephemeral' } },
    ],
    messages: [{ role: 'user', content: buildUserMessage({ prompt, retry }) }],
  });
  const message = await stream.finalMessage();
  const textBlock = message.content.find((b) => b.type === 'text');
  if (!textBlock) throw new Error('no text in response');
  const json = extractFirstJsonObject(textBlock.text);
  const parsed = JSON.parse(json);
  if (!parsed.glsl || typeof parsed.glsl !== 'string') throw new Error('missing glsl field');
  return {
    ...parsed,
    _usage: {
      input: message.usage?.input_tokens,
      output: message.usage?.output_tokens,
      cache_read: message.usage?.cache_read_input_tokens,
      cache_create: message.usage?.cache_creation_input_tokens,
    },
  };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('body too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function safeJoin(root, urlPath) {
  const decoded = decodeURIComponent(urlPath.split('?')[0]);
  const rel = decoded === '/' ? '/index.html' : decoded;
  const full = path.normalize(path.join(root, rel));
  if (!full.startsWith(root)) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/summon') {
    const t0 = Date.now();
    try {
      const raw = await readBody(req);
      const body = raw ? JSON.parse(raw) : {};
      if (!body.prompt || typeof body.prompt !== 'string') {
        return send(res, 400, { error: 'prompt is required' });
      }
      console.log(`[summon] start prompt="${body.prompt.slice(0,60)}" retry=${!!body.retry}`);
      const key = cacheKey(body);
      const noCache = body.noCache === true;
      if (!noCache) {
        const hit = cacheGet(key);
        if (hit) {
          const dt = Date.now() - t0;
          console.log(`[summon] cache HIT ${key.slice(0,8)} in ${dt}ms — name="${hit.name}"`);
          return send(res, 200, { ...hit, _cache: 'hit' });
        }
      }
      const result = await summon(body);
      cacheSet(key, result);
      const dt = Date.now() - t0;
      console.log(`[summon] done in ${dt}ms — name="${result.name}" glsl=${result.glsl?.length}b usage=${JSON.stringify(result._usage)} cached=${key.slice(0,8)}`);
      return send(res, 200, { ...result, _cache: 'miss' });
    } catch (err) {
      const dt = Date.now() - t0;
      const status = err?.status || 500;
      const message = err?.message || String(err);
      console.error(`[summon] error in ${dt}ms:`, message);
      return send(res, status, { error: message });
    }
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    const file = safeJoin(ROOT, req.url || '/');
    if (!file) return send(res, 400, { error: 'bad path' });
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404, { 'content-type': 'text/plain' });
        res.end('not found');
        return;
      }
      const ext = path.extname(file).toLowerCase();
      const mime = MIME[ext] || 'application/octet-stream';
      res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-cache' });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    });
    return;
  }

  send(res, 405, { error: 'method not allowed' });
});

server.listen(PORT, () => {
  console.log(`SDF Lab listening on http://localhost:${PORT}/  (model: ${MODEL})`);
});

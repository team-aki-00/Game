'use strict';
// Stockfish REST API - zero dependencies, Node 18+.
//  - Always runs at maximum strength (no rating/level control, MultiPV fixed at 1)
//  - Built-in installer + automatic updates to the latest official Stockfish release
//  - Threads detected from the server's real CPU allowance, hash 2 GB
//  - No API key and no rate limit by default

const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { pipeline } = require('stream/promises');
const { Readable } = require('stream');
const { spawn, spawnSync } = require('child_process');

// ============================================================================
// FIXED LIMITS (cannot be exceeded, not even through the REST config)
// ============================================================================
const LIMITS = Object.freeze({
  depth: 50,
  movetime: 50000, // ms (50 seconds)
  hashMb: 2048,
  multipv: 1,
});

const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const ADMIN_KEY = process.env.ADMIN_KEY || ''; // optional: protects config/engine endpoints only. Empty = open.
const LOG_REQUESTS = process.env.LOG_REQUESTS !== 'false';
const CONFIG_FILE = process.env.CONFIG_FILE || path.join(__dirname, 'config.json');
const RELEASES_API = process.env.STOCKFISH_RELEASES_API || 'https://api.github.com/repos/official-stockfish/Stockfish/releases';
const STARTED_AT = Date.now();

const log = (...a) => console.log(new Date().toISOString(), ...a);
const httpError = (status, message) => Object.assign(new Error(message), { status });
const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(v)));

// ============================================================================
// SERVER RESOURCES (CPU threads and memory, detected from the real container limits)
// ============================================================================
function detectCpus() {
  const logical = typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
  let quota = null;
  try { // cgroup v2
    const [q, per] = fs.readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim().split(/\s+/);
    if (q !== 'max' && Number(q) > 0 && Number(per) > 0) quota = Number(q) / Number(per);
  } catch (_) {}
  if (quota === null) {
    try { // cgroup v1
      const q = Number(fs.readFileSync('/sys/fs/cgroup/cpu/cpu.cfs_quota_us', 'utf8'));
      const per = Number(fs.readFileSync('/sys/fs/cgroup/cpu/cpu.cfs_period_us', 'utf8'));
      if (q > 0 && per > 0) quota = q / per;
    } catch (_) {}
  }
  return { logical, quota, effective: quota ? Math.min(logical, quota) : logical };
}

// whole cores only: the fractional part is left for Node and the OS
const autoThreads = () => Math.max(1, Math.min(32, Math.floor(detectCpus().effective)));

function memoryLimitMb() {
  let limit = os.totalmem();
  for (const f of ['/sys/fs/cgroup/memory.max', '/sys/fs/cgroup/memory/memory.limit_in_bytes']) {
    try {
      const v = Number(fs.readFileSync(f, 'utf8').trim());
      if (Number.isFinite(v) && v > 0 && v < limit) limit = v;
    } catch (_) {}
  }
  return Math.floor(limit / 1048576);
}

// ============================================================================
// RUNTIME CONFIG (changeable through REST, saved to config.json)
// ============================================================================
const SPEC = {
  threads:             { min: 0,  max: 32,              def: Number(process.env.THREADS) || 0 }, // 0 = automatic
  hashMb:              { min: 16, max: LIMITS.hashMb,   def: Number(process.env.HASH_MB) || 2048 },
  maxDepth:            { min: 1,  max: LIMITS.depth,    def: LIMITS.depth },
  maxMovetime:         { min: 50, max: LIMITS.movetime, def: LIMITS.movetime },
  defaultDepth:        { min: 1,  max: LIMITS.depth,    def: LIMITS.depth },
  defaultMovetime:     { min: 50, max: LIMITS.movetime, def: 1000 },
  queueLimit:          { min: 0,  max: 1000,            def: 200 }, // memory guard only; 0 = unlimited
  autoUpdate:          { min: 0,  max: 1,               def: 1 },
  updateIntervalHours: { min: 1,  max: 168,             def: 24 },
};
const config = {};

function resetConfig() {
  for (const [k, s] of Object.entries(SPEC)) config[k] = clampInt(s.def, s.min, s.max);
}

function loadConfig() {
  resetConfig();
  try {
    const saved = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    for (const [k, s] of Object.entries(SPEC)) {
      if (Number.isFinite(saved[k])) config[k] = clampInt(saved[k], s.min, s.max);
    }
    log('Loaded config from', CONFIG_FILE);
  } catch (_) { /* no saved config yet */ }
}

function saveConfig() {
  try {
    const tmp = CONFIG_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(config, null, 2));
    fs.renameSync(tmp, CONFIG_FILE);
  } catch (e) {
    log('Could not save config (continuing in memory):', e.message);
  }
}

const effectiveThreads = () => config.threads || autoThreads();
// never let the hash table use more than 60% of the memory this server really has
const effectiveHash = () => Math.max(16, Math.min(config.hashMb, Math.floor(memoryLimitMb() * 0.6)));

// ============================================================================
// STOCKFISH INSTALLER + AUTO-UPDATER
// ============================================================================
const ENGINE_DIR = path.join(__dirname, 'engine');
const NEW_DIR = ENGINE_DIR + '.new';
const OLD_DIR = ENGINE_DIR + '.old';
const FALLBACK_TAG = 'sf_19'; // only used if the GitHub API cannot be reached on a first install
const FALLBACK_ASSETS = {
  'linux-x64': 'stockfish-linux-x86-64-universal.tar.gz',
  'linux-arm64': 'stockfish-linux-arm64-universal.tar.gz',
  'linux-riscv64': 'stockfish-linux-riscv64-universal.tar.gz',
  'darwin-x64': 'stockfish-macos-universal.tar.gz',
  'darwin-arm64': 'stockfish-macos-universal.tar.gz',
  'win32-x64': 'stockfish-windows-x86-64-universal.zip',
  'win32-arm64': 'stockfish-windows-arm64-universal.zip',
};
const slog = (...a) => console.log('[stockfish-setup]', ...a);

function walk(dir) {
  let out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(walk(p));
    else out.push(p);
  }
  return out;
}

function findBinary(dir = ENGINE_DIR) {
  if (!fs.existsSync(dir)) return null;
  const skip = /\.(tar|gz|zip|md|txt|nnue|json|html)$/i;
  return walk(dir).find((f) => {
    const n = path.basename(f);
    return /^stockfish/i.test(n) && !skip.test(n) && fs.statSync(f).size > 1024 * 1024;
  }) || null;
}

async function download(url, dest) {
  const res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'stockfish-api' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(dest));
  const size = fs.statSync(dest).size;
  if (size < 5 * 1024 * 1024) throw new Error(`file too small (${size} bytes), probably not the archive`);
}

function verifyBinary(bin) {
  const r = spawnSync(bin, [], { input: 'uci\nquit\n', encoding: 'utf8', timeout: 20000 });
  if (r.error) throw r.error;
  if (!/uciok/.test(r.stdout || '')) throw new Error('binary did not answer "uci" correctly');
  return (r.stdout.match(/^id name (.+)$/m) || [])[1] || 'unknown';
}

async function downloadAndExtract(urls, dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const archive = path.join(os.tmpdir(), `${Date.now()}-stockfish-archive`);
  let ok = false;
  for (const url of urls) {
    try { slog('Downloading', url); await download(url, archive); ok = true; break; }
    catch (e) { slog('Failed:', e.message); }
  }
  if (!ok) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error('All download sources failed (does this server allow outbound internet?)');
  }
  slog('Extracting...');
  const x = spawnSync('tar', ['-xf', archive, '-C', dir], { encoding: 'utf8' });
  fs.rmSync(archive, { force: true });
  if (x.status !== 0) throw new Error('tar failed: ' + (x.stderr || x.error));
  const bin = findBinary(dir);
  if (!bin) throw new Error('Extracted archive but could not find the stockfish binary');
  if (process.platform !== 'win32') fs.chmodSync(bin, 0o755);
  return { bin, name: verifyBinary(bin) }; // a build that cannot run on this CPU is rejected here
}

const writeVersion = (dir, info) =>
  fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify({ ...info, installedAt: new Date().toISOString() }, null, 2));

function currentVersion() {
  try { return JSON.parse(fs.readFileSync(path.join(ENGINE_DIR, 'version.json'), 'utf8')); } catch (_) {}
  const bin = findBinary(ENGINE_DIR);
  if (!bin) return null;
  try { // binary installed without a version file: read the version from the engine itself
    const name = verifyBinary(bin);
    const m = name.match(/(\d+(?:\.\d+)*)/);
    return { tag: m ? 'sf_' + m[1] : 'unknown', engine: name };
  } catch (_) { return null; }
}

const parseVer = (t) => { const m = String(t).match(/\d+(?:\.\d+)*/); return m ? m[0].split('.').map(Number) : null; };
function isNewer(latest, current) {
  const a = parseVer(latest);
  const b = parseVer(current);
  if (!a || !b) return latest !== current;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

// pick the best matching release file for this OS/CPU
const ARCH_RE = {
  x64: /x86-64|x86_64|x64|amd64/i,
  arm64: /arm64|aarch64|armv8|apple-silicon|\bm1\b/i,
  riscv64: /riscv/i,
  other: /ppc|power|loong|armv7|s390/i,
};

function cpuFlags() {
  try {
    const m = fs.readFileSync('/proc/cpuinfo', 'utf8').match(/^flags\s*:\s*(.+)$/m);
    return new Set(m ? m[1].split(/\s+/) : []);
  } catch (_) { return new Set(); }
}

function pickAsset(assets) {
  const platRe = { linux: /linux|ubuntu/i, darwin: /mac/i, win32: /windows|win64/i }[process.platform];
  if (!platRe || !ARCH_RE[process.arch]) return null;
  const flags = cpuFlags();
  const has = (f) => flags.size === 0 || flags.has(f); // unknown CPU flags: allow, verification will catch a bad build
  let best = null;
  let bestScore = -Infinity;
  for (const a of assets) {
    const n = a.name || '';
    if (!/\.(tar|tar\.gz|tgz|zip)$/i.test(n) || /src|source|debug|dbg/i.test(n)) continue;
    if (!platRe.test(n)) continue;
    if (Object.entries(ARCH_RE).some(([k, re]) => k !== process.arch && re.test(n))) continue;
    const universal = /universal/i.test(n);
    if (!universal && !ARCH_RE[process.arch].test(n)) continue;
    let score = universal ? 1000 : 0; // a "universal" build picks the fastest code path for the CPU at runtime
    if (!universal && process.arch === 'x64') {
      if (/avx512|vnni|bmi2|icl/i.test(n)) continue;
      if (/avx2/i.test(n)) { if (!has('avx2')) continue; score += 300; }
      else if (/sse41/i.test(n)) { if (!has('sse4_1') || !has('popcnt')) continue; score += 200; }
      else if (/ssse3/i.test(n)) { if (!has('ssse3')) continue; score += 100; }
      else if (/sse3/i.test(n)) score += 50;
      else score += 10;
    }
    if (score > bestScore) { best = a; bestScore = score; }
  }
  return best;
}

async function fetchLatestRelease() {
  const res = await fetch(`${RELEASES_API}?per_page=30`, {
    headers: { 'User-Agent': 'stockfish-api', Accept: 'application/vnd.github+json' },
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw new Error(`release API HTTP ${res.status}`);
  const list = await res.json();
  if (!Array.isArray(list)) throw new Error('unexpected release API reply');
  // official releases only (tags like sf_19 / sf_19.1), never dev builds or pre-releases
  const official = list.filter((r) => !r.draft && !r.prerelease && /^sf_\d/.test(r.tag_name || ''));
  if (!official.length) throw new Error('no official Stockfish release found');
  official.sort((x, y) => (isNewer(x.tag_name, y.tag_name) ? -1 : isNewer(y.tag_name, x.tag_name) ? 1 : 0));
  return official[0];
}

// Downloads the newest release into engine.new (does NOT touch the running engine)
async function prepareLatest(force) {
  const rel = await fetchLatestRelease();
  const asset = pickAsset(rel.assets || []);
  if (!asset) throw new Error(`No ${process.platform}/${process.arch} build in release ${rel.tag_name}`);
  const cur = currentVersion();
  if (!force && cur && !isNewer(rel.tag_name, cur.tag)) return { upToDate: true, installed: cur.tag, latest: rel.tag_name };
  const { name } = await downloadAndExtract([asset.browser_download_url], NEW_DIR);
  writeVersion(NEW_DIR, { tag: rel.tag_name, asset: asset.name, engine: name });
  return { upToDate: false, installed: cur ? cur.tag : null, latest: rel.tag_name, asset: asset.name, engine: name };
}

async function prepareFallback() {
  const asset = FALLBACK_ASSETS[`${process.platform}-${process.arch}`];
  if (!asset) throw new Error(`No Stockfish build for ${process.platform}/${process.arch}`);
  const { name } = await downloadAndExtract([
    `https://github.com/official-stockfish/Stockfish/releases/download/${FALLBACK_TAG}/${asset}`,
    `https://sourceforge.net/projects/stockfish.mirror/files/${FALLBACK_TAG}/${asset}/download`,
  ], NEW_DIR);
  writeVersion(NEW_DIR, { tag: FALLBACK_TAG, asset, engine: name });
}

// engine.new -> engine (old one kept as engine.old until the new one is confirmed working)
function swapDirs() {
  fs.rmSync(OLD_DIR, { recursive: true, force: true });
  if (fs.existsSync(ENGINE_DIR)) fs.renameSync(ENGINE_DIR, OLD_DIR);
  fs.renameSync(NEW_DIR, ENGINE_DIR);
  return () => { // undo
    fs.rmSync(ENGINE_DIR, { recursive: true, force: true });
    if (fs.existsSync(OLD_DIR)) fs.renameSync(OLD_DIR, ENGINE_DIR);
  };
}

async function ensureStockfish() {
  if (process.env.STOCKFISH_PATH) {
    if (!fs.existsSync(process.env.STOCKFISH_PATH)) throw new Error('STOCKFISH_PATH does not exist');
    return process.env.STOCKFISH_PATH;
  }
  const existing = findBinary();
  if (existing) return existing;

  // first install: newest official release, or the pinned fallback if GitHub's API is unreachable
  try {
    const r = await prepareLatest(true);
    slog('Installing', r.latest, '-', r.engine);
  } catch (e) {
    slog('Latest-release lookup failed (' + e.message + '), using fallback', FALLBACK_TAG);
    await prepareFallback();
  }
  swapDirs();
  fs.rmSync(OLD_DIR, { recursive: true, force: true });
  const bin = findBinary();
  slog('Installed:', verifyBinary(bin), '->', bin);
  return bin;
}

// ============================================================================
// REQUEST PLAN: maximum strength, MultiPV 1, only depth/movetime are chosen
// ============================================================================
const truthy = (v) => v === true || v === 1 || /^(true|1|yes|max)$/i.test(String(v));

function buildPlan(p) {
  const clamped = [];
  const wantMax = truthy(p.max);
  const pick = (name, hi, def) => {
    const v = p[name];
    if (wantMax || (typeof v === 'string' && v.trim().toLowerCase() === 'max')) return hi;
    if (v === undefined || v === null || v === '') return Math.min(def, hi);
    const n = Number(v);
    if (!Number.isFinite(n)) throw httpError(400, `${name} must be a number or "max"`);
    const c = clampInt(n, name === 'depth' ? 1 : 50, hi);
    if (c !== Math.round(n)) clamped.push(name);
    return c;
  };
  const depth = pick('depth', config.maxDepth, config.defaultDepth);
  const movetime = pick('movetime', config.maxMovetime, config.defaultMovetime);
  const ignored = ['rating', 'level', 'multipv'].filter((k) => p[k] !== undefined);
  return {
    clamped, ignored, depth, movetime,
    fresh: truthy(p.fresh),
    applied: { depth, movetime, multipv: 1, strength: 'maximum', threads: effectiveThreads(), hashMb: effectiveHash() },
  };
}

// ============================================================================
// FEN VALIDATION
// ============================================================================
function normalizeFen(fen) {
  if (typeof fen !== 'string' || fen.length > 120) return null;
  const p = fen.trim().split(/\s+/);
  if (p.length < 4 || p.length > 6) return null;
  const [board, side, castling, ep] = p;
  const rows = board.split('/');
  if (rows.length !== 8) return null;
  for (const r of rows) {
    let n = 0;
    for (const ch of r) {
      if (/[1-8]/.test(ch)) n += Number(ch);
      else if (/[pnbrqkPNBRQK]/.test(ch)) n++;
      else return null;
    }
    if (n !== 8) return null;
  }
  if ((board.match(/K/g) || []).length !== 1 || (board.match(/k/g) || []).length !== 1) return null;
  if (/[pP]/.test(rows[0] + rows[7])) return null;
  if (!/^[wb]$/.test(side)) return null;
  if (!/^(-|[KQkqA-Ha-h]+)$/.test(castling)) return null;
  if (!/^(-|[a-h][36])$/.test(ep)) return null;
  if (p.length === 4) p.push('0', '1');
  if (p.length === 5) p.push('1');
  return p.join(' ');
}

// ============================================================================
// UCI ENGINE WRAPPER (one process, jobs run one at a time, auto-restart)
// ============================================================================
class Engine {
  constructor(bin) {
    this.bin = bin;
    this.proc = null;
    this.name = 'Stockfish';
    this.options = {};   // option name -> supported by this engine build
    this.applied = {};   // options currently set on the running process
    this.onLine = null;
    this.onExit = null;
    this.chain = Promise.resolve();
    this.pending = 0;
    this.cache = new Map();
    this.stats = { served: 0, errors: 0, restarts: 0, cacheHits: 0, totalMs: 0 };
  }

  _spawn() {
    const proc = spawn(this.bin, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = proc;
    readline.createInterface({ input: proc.stdout }).on('line', (l) => this.onLine && this.onLine(l.trim()));
    proc.stderr.on('data', () => {});
    proc.stdin.on('error', () => {});
    const gone = () => {
      if (this.proc !== proc) return;
      this.proc = null;
      if (this.onExit) this.onExit();
    };
    proc.on('exit', gone);
    proc.on('error', gone);
  }

  _kill() {
    const p = this.proc;
    this.proc = null;
    this.applied = {};
    if (p) { p.removeAllListeners('exit'); p.kill('SIGKILL'); }
  }

  _run(cmds, doneRe, timeoutMs) {
    return new Promise((resolve, reject) => {
      const lines = [];
      const finish = (err, val) => {
        clearTimeout(timer);
        this.onLine = null;
        this.onExit = null;
        err ? reject(err) : resolve(val);
      };
      const timer = setTimeout(() => { this._kill(); finish(new Error('Engine timed out')); }, timeoutMs);
      this.onLine = (line) => { lines.push(line); if (doneRe.test(line)) finish(null, lines); };
      this.onExit = () => finish(new Error('Engine process exited'));
      if (!this.proc) return finish(new Error('Engine is not running'));
      for (const c of cmds) this.proc.stdin.write(c + '\n');
    });
  }

  async _setOptions(map) {
    const cmds = [];
    for (const [k, v] of Object.entries(map)) {
      if (v === undefined || !(k in this.options) || this.applied[k] === v) continue;
      cmds.push(`setoption name ${k} value ${v}`);
      this.applied[k] = v;
    }
    if (cmds.length) {
      cmds.push('isready');
      await this._run(cmds, /^readyok/, 30000);
    }
  }

  _resourceOptions() {
    return {
      Threads: effectiveThreads(),
      Hash: effectiveHash(),
      MultiPV: 1,
      UCI_LimitStrength: false, // always maximum strength
      'Skill Level': 20,
    };
  }

  async ensure() {
    if (this.proc) return;
    this.applied = {};
    this.options = {};
    this._spawn();
    const lines = await this._run(['uci'], /^uciok/, 20000);
    for (const l of lines) {
      if (l.startsWith('id name ')) this.name = l.slice(8);
      const m = l.match(/^option name (.+?) type /);
      if (m) this.options[m[1]] = true;
    }
    await this._setOptions(this._resourceOptions());
  }

  enqueue(fn) {
    if (config.queueLimit && this.pending >= config.queueLimit) {
      return Promise.reject(httpError(503, 'Server busy, try again'));
    }
    this.pending++;
    const job = this.chain.then(fn).finally(() => this.pending--);
    this.chain = job.catch(() => {});
    return job;
  }

  analyse(fen, plan, isCancelled) {
    const key = `${fen}|${plan.depth}|${plan.movetime}`;
    if (!plan.fresh && this.cache.has(key)) {
      const hit = this.cache.get(key);
      this.cache.delete(key);
      this.cache.set(key, hit); // refresh LRU order
      this.stats.cacheHits++;
      return Promise.resolve({ ...hit, cached: true, timeMs: 0 });
    }

    return this.enqueue(async () => {
      if (isCancelled && isCancelled()) return null; // client left while waiting in the queue
      const t0 = Date.now();
      try {
        await this.ensure();
        await this._setOptions(this._resourceOptions());
        const lines = await this._run(
          [`position fen ${fen}`, `go depth ${plan.depth} movetime ${plan.movetime}`],
          /^bestmove/,
          plan.movetime + 15000
        );
        const result = this._parse(lines, fen);
        result.timeMs = Date.now() - t0;
        this.stats.served++;
        this.stats.totalMs += result.timeMs;
        this.cache.set(key, result);
        if (this.cache.size > 500) this.cache.delete(this.cache.keys().next().value);
        return result;
      } catch (e) {
        this.stats.errors++;
        throw e.status ? e : httpError(500, 'Engine error: ' + e.message);
      }
    });
  }

  _parse(lines, fen) {
    const sign = fen.split(' ')[1] === 'b' ? -1 : 1; // scores are reported from White's point of view
    let line = null;
    for (const l of lines) {
      if (!l.startsWith('info') || / (lowerbound|upperbound) /.test(l) || !/ pv /.test(l)) continue;
      const score = l.match(/score (cp|mate) (-?\d+)/);
      if (!score) continue;
      const g = (re) => { const m = l.match(re); return m ? Number(m[1]) : 0; };
      line = {
        multipv: 1,
        depth: g(/ depth (\d+)/),
        score: { type: score[1], value: sign * Number(score[2]) },
        nodes: g(/ nodes (\d+)/),
        nps: g(/ nps (\d+)/),
        pv: l.split(' pv ')[1].trim().split(/\s+/),
      };
    }
    const bm = lines[lines.length - 1].split(/\s+/);
    return {
      fen,
      bestmove: bm[1] && bm[1] !== '(none)' ? bm[1] : null, // null = game over
      ponder: bm[2] === 'ponder' ? bm[3] : null,
      depth: line ? line.depth : 0,
      evaluation: line ? line.score : null,
      lines: line ? [line] : [],
      engine: this.name,
    };
  }

  restart() {
    return this.enqueue(async () => {
      this._kill();
      this.cache.clear();
      this.stats.restarts++;
      await this.ensure();
    });
  }

  newGame() {
    return this.enqueue(async () => {
      await this.ensure();
      await this._run(['ucinewgame', 'isready'], /^readyok/, 30000);
      this.cache.clear();
    });
  }

  reconfigure() {
    return this.enqueue(async () => {
      await this.ensure();
      await this._setOptions(this._resourceOptions());
      this.cache.clear();
    });
  }
}

// ============================================================================
// HTTP HELPERS
// ============================================================================
function send(res, status, obj) {
  if (res.headersSent || res.destroyed) return;
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJson(req, limit = 10000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(httpError(413, 'Body too large')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8').trim();
      if (!text) return resolve({});
      try {
        const v = JSON.parse(text);
        if (v === null || typeof v !== 'object' || Array.isArray(v)) throw new Error();
        resolve(v);
      } catch (_) { reject(httpError(400, 'Body must be a JSON object')); }
    });
    req.on('error', reject);
  });
}

const adminOk = (req) => !ADMIN_KEY || req.headers['x-admin-key'] === ADMIN_KEY;
const requireAdmin = (req) => { if (!adminOk(req)) throw httpError(401, 'Invalid or missing x-admin-key'); };

// ============================================================================
// MAIN
// ============================================================================
async function main() {
  // `node server.js --setup` only installs Stockfish and exits (used by npm postinstall)
  if (process.argv.includes('--setup')) {
    try { slog('Ready:', await ensureStockfish()); }
    catch (e) { slog('Setup failed (will retry on server start):', e.message); }
    return; // never fail `npm install`
  }

  loadConfig();
  const bin = await ensureStockfish();
  const engine = new Engine(bin);
  await engine.ensure();
  const updater = { enabled: !process.env.STOCKFISH_PATH, running: false, last: null, installed: currentVersion() };
  log(`Engine ready: ${engine.name} (${bin}) | threads=${effectiveThreads()} hash=${effectiveHash()}MB`);

  // ---- updating Stockfish while the server keeps running ----
  async function runUpdate(force) {
    if (!updater.enabled) throw httpError(400, 'Updates are disabled because STOCKFISH_PATH is set');
    if (updater.running) throw httpError(409, 'An update is already running');
    updater.running = true;
    const at = new Date().toISOString();
    try {
      const info = await prepareLatest(force);
      if (info.upToDate) {
        updater.last = { at, result: 'up-to-date', installed: info.installed, latest: info.latest };
        return updater.last;
      }
      await engine.enqueue(async () => { // runs between searches, nothing is cut off
        engine._kill();
        const undo = swapDirs();
        try {
          engine.bin = findBinary(ENGINE_DIR);
          engine.cache.clear();
          engine.stats.restarts++;
          await engine.ensure();
          fs.rmSync(OLD_DIR, { recursive: true, force: true });
        } catch (e) { // new build failed to start: go back to the old one
          undo();
          engine.bin = findBinary(ENGINE_DIR);
          engine._kill();
          await engine.ensure();
          throw e;
        }
      });
      updater.installed = currentVersion();
      updater.last = { at, result: 'updated', from: info.installed, to: info.latest, engine: engine.name };
      log('Stockfish updated:', updater.last.from, '->', updater.last.to, `(${engine.name})`);
      return updater.last;
    } catch (e) {
      updater.last = { at, result: 'failed', error: e.message };
      fs.rmSync(NEW_DIR, { recursive: true, force: true });
      throw e;
    } finally {
      updater.running = false;
    }
  }

  const scheduleUpdate = (delayMs) => {
    setTimeout(async () => {
      if (config.autoUpdate && updater.enabled) {
        try { await runUpdate(false); } catch (e) { log('Auto-update failed:', e.message); }
      }
      scheduleUpdate(config.updateIntervalHours * 3600 * 1000);
    }, delayMs).unref();
  };
  scheduleUpdate(60 * 1000); // first check one minute after start, then every updateIntervalHours

  // automatic threads follow the server if its CPU allowance changes
  setInterval(() => {
    if (!config.threads && engine.proc && autoThreads() !== engine.applied.Threads) {
      engine.reconfigure().catch((e) => log('Thread update failed:', e.message));
    }
  }, 10 * 60 * 1000).unref();

  // ---- routes ----
  const limitsView = () => ({
    maxDepth: config.maxDepth,
    maxMovetime: config.maxMovetime,
    defaultDepth: Math.min(config.defaultDepth, config.maxDepth),
    defaultMovetime: Math.min(config.defaultMovetime, config.maxMovetime),
    multipv: 1,
    strength: 'maximum',
    threads: effectiveThreads(),
    hashMb: effectiveHash(),
    hint: 'Send "depth":"max" and/or "movetime":"max" (or "max":true) to /analyze to use the maximum limits.',
  });

  const configView = () => ({
    config: { ...config },
    effective: { threads: effectiveThreads(), hashMb: effectiveHash() },
    limits: { ...LIMITS },
    hint: 'PATCH /config with any of: ' + Object.keys(SPEC).join(', ') + ' (threads 0 = automatic)',
  });

  const health = () => [200, {
    status: 'ok',
    engine: engine.name,
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
    usage: 'POST /analyze {"fen":"...","depth":1-' + config.maxDepth + ' | "max","movetime":50-' + config.maxMovetime + ' | "max"}',
  }];

  const routes = {
    'GET /': health,
    'GET /health': health,
    'GET /limits': () => [200, limitsView()],
    'GET /config': () => [200, configView()],

    'GET /status': () => {
      const s = engine.stats;
      return [200, {
        engine: engine.name,
        uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
        queue: engine.pending,
        served: s.served,
        errors: s.errors,
        restarts: s.restarts,
        cacheHits: s.cacheHits,
        cacheSize: engine.cache.size,
        avgMs: s.served ? Math.round(s.totalMs / s.served) : 0,
        memoryMb: Math.round(process.memoryUsage().rss / 1048576),
        cpu: detectCpus(),
        memoryLimitMb: memoryLimitMb(),
        threadsInUse: engine.applied.Threads || null,
        hashInUseMb: engine.applied.Hash || null,
      }];
    },

    'GET /engine/version': () => [200, {
      engine: engine.name,
      installed: updater.installed,
      autoUpdate: !!config.autoUpdate && updater.enabled,
      updateIntervalHours: config.updateIntervalHours,
      updating: updater.running,
      lastCheck: updater.last,
    }],
  };

  const patchConfig = async (req) => {
    requireAdmin(req);
    const body = await readJson(req);
    const unknown = Object.keys(body).filter((k) => !(k in SPEC));
    if (unknown.length) throw httpError(400, `Unknown setting(s): ${unknown.join(', ')}`);
    const clamped = [];
    const next = {};
    for (const [k, raw] of Object.entries(body)) {
      const v = typeof raw === 'boolean' ? Number(raw) : raw;
      if (typeof v !== 'number' || !Number.isFinite(v)) throw httpError(400, `${k} must be a number`);
      next[k] = clampInt(v, SPEC[k].min, SPEC[k].max);
      if (next[k] !== Math.round(v)) clamped.push(k);
    }
    Object.assign(config, next);
    saveConfig();
    if ('threads' in next || 'hashMb' in next) await engine.reconfigure();
    else engine.cache.clear();
    return [200, { ...configView(), changed: Object.keys(next), clamped }];
  };
  routes['PATCH /config'] = patchConfig;
  routes['PUT /config'] = patchConfig;
  routes['POST /config'] = patchConfig;

  routes['POST /config/reset'] = async (req) => {
    requireAdmin(req);
    resetConfig();
    saveConfig();
    await engine.reconfigure();
    return [200, configView()];
  };

  routes['POST /engine/restart'] = async (req) => {
    requireAdmin(req);
    await engine.restart();
    return [200, { status: 'restarted', engine: engine.name }];
  };

  routes['POST /engine/newgame'] = async (req) => {
    requireAdmin(req);
    await engine.newGame();
    return [200, { status: 'ok' }];
  };

  // starts in the background (downloading takes a while); follow progress with GET /engine/version
  routes['POST /engine/update'] = async (req) => {
    requireAdmin(req);
    const body = await readJson(req);
    if (!updater.enabled) throw httpError(400, 'Updates are disabled because STOCKFISH_PATH is set');
    if (updater.running) throw httpError(409, 'An update is already running');
    runUpdate(truthy(body.force)).catch((e) => log('Update failed:', e.message));
    return [202, { status: 'started', hint: 'Check GET /engine/version for the result' }];
  };

  const analyze = async (req, res, url) => {
    const params = req.method === 'POST' ? await readJson(req) : Object.fromEntries(url.searchParams);
    const fen = normalizeFen(params.fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    if (!fen) throw httpError(400, 'Invalid FEN');
    const plan = buildPlan(params);
    const result = await engine.analyse(fen, plan, () => res.destroyed);
    if (!result) return null; // client disconnected, nothing to send
    const out = { ...result, applied: plan.applied };
    if (plan.clamped.length) out.clamped = plan.clamped;
    if (plan.ignored.length) out.ignored = plan.ignored; // rating/level/multipv no longer exist
    return [200, out];
  };
  routes['POST /analyze'] = analyze;
  routes['GET /analyze'] = analyze;

  const server = http.createServer(async (req, res) => {
    const t0 = Date.now();
    res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-admin-key');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, OPTIONS');
    if (LOG_REQUESTS) {
      res.on('finish', () => log(`${req.method} ${req.url.split('?')[0]} ${res.statusCode} ${Date.now() - t0}ms`));
    }
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }

    try {
      const url = new URL(req.url, 'http://localhost');
      const pathname = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname;
      const handler = routes[`${req.method} ${pathname}`];
      if (!handler) {
        const known = Object.keys(routes).some((k) => k.endsWith(' ' + pathname));
        return send(res, known ? 405 : 404, { error: known ? 'Method not allowed' : 'Not found' });
      }
      const out = await handler(req, res, url);
      if (out) send(res, out[0], out[1]);
    } catch (e) {
      if (!e.status) log('Unhandled error:', e);
      send(res, e.status || 500, { error: e.status ? e.message : 'Internal error' });
    }
  });

  server.requestTimeout = 30000;
  server.headersTimeout = 15000;
  server.keepAliveTimeout = 65000;
  server.listen(PORT, HOST, () => log(`Stockfish API listening on http://${HOST}:${PORT}`));

  const stop = () => {
    log('Shutting down...');
    engine._kill();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

process.on('unhandledRejection', (e) => log('unhandledRejection:', e));
process.on('uncaughtException', (e) => log('uncaughtException:', e));

if (require.main === module) {
  main().catch((e) => { console.error('Fatal:', e.message); process.exit(1); });
} else {
  module.exports = { pickAsset, isNewer, normalizeFen, buildPlan, autoThreads, detectCpus, memoryLimitMb, config, loadConfig };
}

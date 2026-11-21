const fs = require('fs');
const os = require('os');
const path = require('path');

const IS_WIN = process.platform === 'win32';

if (process.platform === 'darwin') {
  const parts = (process.env.PATH || '').split(':').filter(Boolean);
  for (const dir of ['/opt/homebrew/bin', '/opt/homebrew/sbin', '/usr/local/bin', path.join(os.homedir(), '.local', 'bin')]) {
    if (!parts.includes(dir)) parts.push(dir);
  }
  process.env.PATH = parts.join(':');
}

const DEFAULT_DATA_DIR = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Ailu')
  : process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'Ailu')
  : path.join(os.homedir(), '.cache', 'ailu');

const CONFIG_DIR = IS_WIN
  ? path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Ailu')
  : process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'Ailu')
  : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'ailu');
const CONFIG_PATH = path.join(CONFIG_DIR, 'config.json');

function migrateLegacyLinuxData() {
  if (process.platform !== 'linux') return;
  try {
    const legacyConfigDir = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'devsize');
    const legacyDataDir = path.join(os.homedir(), '.cache', 'devsize');

    if (fs.existsSync(legacyConfigDir) && !fs.existsSync(CONFIG_DIR)) {
      try {
        fs.mkdirSync(CONFIG_DIR, { recursive: true });
        for (const item of fs.readdirSync(legacyConfigDir)) {
          const src = path.join(legacyConfigDir, item);
          const dst = path.join(CONFIG_DIR, item);
          if (!fs.existsSync(dst)) {
            const st = fs.statSync(src);
            if (st.isFile()) fs.copyFileSync(src, dst);
          }
        }
      } catch (_) {}
    }

    if (fs.existsSync(legacyDataDir) && !fs.existsSync(DEFAULT_DATA_DIR)) {
      try {
        fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
        for (const item of fs.readdirSync(legacyDataDir)) {
          const src = path.join(legacyDataDir, item);
          const dst = path.join(DEFAULT_DATA_DIR, item);
          if (!fs.existsSync(dst)) {
            const st = fs.statSync(src);
            if (st.isFile()) fs.copyFileSync(src, dst);
          }
        }
      } catch (_) {}
    }
  } catch (_) {}
}
migrateLegacyLinuxData();

function readConfig() {
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    return {};
  }
}

function resolveDataDir() {
  const override = process.env.AILU_DATA_DIR;
  if (override && override.trim()) {
    try { return path.resolve(override.trim()); } catch (e) {}
  }
  const configured = readConfig().dataDir;
  if (configured && typeof configured === 'string' && configured.trim()) {
    try { return path.resolve(configured.trim()); } catch (e) {}
  }
  return DEFAULT_DATA_DIR;
}

function writeJsonAtomicSync(targetPath, data) {
  const dir = path.dirname(targetPath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, data, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, targetPath);
}

function setDataDir(dir) {
  const cfg = readConfig();
  if (dir && String(dir).trim()) cfg.dataDir = path.resolve(String(dir).trim());
  else delete cfg.dataDir;
  writeJsonAtomicSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  return cfg.dataDir || DEFAULT_DATA_DIR;
}

function resolveDownloadDir() {
  const configured = readConfig().downloadDir;
  if (configured && typeof configured === 'string' && configured.trim()) {
    try { return path.resolve(configured.trim()); } catch (e) {}
  }
  return null;
}

function defaultDownloadDir() {
  if (IS_WIN) {
    const drive = 'D:\\';
    try {
      fs.accessSync(drive, fs.constants.W_OK);
      return path.join(drive, 'Downloads');
    } catch (e) {}
  }
  try { return require('electron').app.getPath('downloads'); } catch (e) { return path.join(os.homedir(), 'Downloads'); }
}

function setDownloadDir(dir) {
  const cfg = readConfig();
  if (dir && String(dir).trim()) cfg.downloadDir = path.resolve(String(dir).trim());
  else delete cfg.downloadDir;
  writeJsonAtomicSync(CONFIG_PATH, JSON.stringify(cfg, null, 2));
  return cfg.downloadDir || null;
}

const DATA_DIR = resolveDataDir();

const CACHE_DIR = path.join(DATA_DIR, 'tracks');
const CUSTOM_LYRICS_DIR = path.join(DATA_DIR, 'custom-lyrics');
const LYRICS_DIR = path.join(DATA_DIR, 'lyrics');
const THUMBNAILS_DIR = path.join(DATA_DIR, 'thumbnails');
const METADATA_PATH = path.join(DATA_DIR, 'metadata.json');
const LIBRARY_DIR = path.join(DATA_DIR, 'library');
const LIBRARY_PATH = path.join(DATA_DIR, 'library.json');
const BIN_DIR = path.join(DATA_DIR, 'bin');
const TUTORIAL_MARKER = IS_WIN ? 'C:\\Ailu\\.ailututorial' : path.join(os.homedir(), '.ailututorial');
const TUTORIAL_MARKER_FALLBACK = path.join(DATA_DIR, '.ailututorial');
const STARTUP_PATH = path.join(DATA_DIR, 'startup.json');
let _startupCfgCache = null;
function readStartupConfig() {
  if (_startupCfgCache !== null) return { ..._startupCfgCache };
  try {
    const parsed = JSON.parse(fs.readFileSync(STARTUP_PATH, 'utf8'));
    _startupCfgCache = parsed && typeof parsed === 'object' ? parsed : {};
  } catch (e) {
    _startupCfgCache = {};
  }
  return { ..._startupCfgCache };
}
function writeStartupConfig(patch) {
  try {
    const next = { ...readStartupConfig(), ...patch };
    writeJsonAtomicSync(STARTUP_PATH, JSON.stringify(next));
    _startupCfgCache = next;
    return true;
  } catch (e) { return false; }
}
const APP_VERSION = (() => { try { return require('../../package.json').version || '0'; } catch (e) { return '0'; } })();
function tutorialDone() {
  for (const file of [TUTORIAL_MARKER, TUTORIAL_MARKER_FALLBACK]) {
    try {
      if (!fs.existsSync(file)) continue;
      const v = fs.readFileSync(file, 'utf8').trim();
      if (v === APP_VERSION || v) return true;
    } catch (e) {}
  }
  return false;
}
function markTutorialDone() {
  for (const file of [TUTORIAL_MARKER, TUTORIAL_MARKER_FALLBACK]) {
    try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, APP_VERSION); return true; } catch (e) {}
  }
  return false;
}

async function copyDirContents(fromDir, toDir, skipNames = new Set(['config.json'])) {
  await fs.promises.mkdir(toDir, { recursive: true });
  const entries = await fs.promises.readdir(fromDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipNames.has(entry.name)) continue;
    const src = path.join(fromDir, entry.name);
    const dest = path.join(toDir, entry.name);
    if (entry.isDirectory()) await copyDirContents(src, dest, skipNames);
    else if (entry.isFile()) await fs.promises.copyFile(src, dest);
  }
}

async function removeDirContents(dir, skipNames = new Set(['config.json'])) {
  const entries = await fs.promises.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipNames.has(entry.name)) continue;
    const target = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await removeDirContents(target, skipNames);
      try { await fs.promises.rmdir(target); } catch (e) {}
    } else if (entry.isFile()) {
      try { await fs.promises.unlink(target); } catch (e) {}
    }
  }
}

const AILU_DATA_ENTRIES = [
  'tracks', 'custom-lyrics', 'lyrics', 'thumbnails', 'library', 'bin', 'plugins', 'themes', 'logs', 'i18n',
  'metadata.json', 'library.json', 'startup.json', 'yt-cookies.txt', 'google-oauth.enc', 'spotify-auth.enc',
  '.yt-logged-out', '.ailututorial'
];

async function copyDataEntries(fromDir, toDir) {
  await fs.promises.mkdir(toDir, { recursive: true });
  for (const name of AILU_DATA_ENTRIES) {
    const src = path.join(fromDir, name);
    let st;
    try { st = await fs.promises.stat(src); } catch (e) { continue; }
    const dest = path.join(toDir, name);
    if (st.isDirectory()) await copyDirContents(src, dest);
    else if (st.isFile()) await fs.promises.copyFile(src, dest);
  }
}

async function removeDataEntries(dir) {
  for (const name of AILU_DATA_ENTRIES) {
    try { await fs.promises.rm(path.join(dir, name), { recursive: true, force: true }); } catch (e) {}
  }
}

async function moveAiluDataDir(fromDir, toDir) {
  await copyDataEntries(fromDir, toDir);
  await removeDataEntries(fromDir);
}

function isExecutableFile(p) {
  try {
    fs.accessSync(p, fs.constants.X_OK);
    return fs.statSync(p).isFile();
  } catch (e) {
    return false;
  }
}

function findInPath(name, env = process.env, platform = process.platform) {
  const win = platform === 'win32';
  const dirs = (env.PATH || env.Path || '').split(win ? ';' : ':').filter(Boolean);
  const extra = platform === 'darwin' ? ['/opt/homebrew/bin', '/usr/local/bin'] : [];
  const exts = win ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of dirs.concat(extra)) {
    for (const ext of exts) {
      const candidate = path.join(dir, name + ext);
      if (isExecutableFile(candidate)) return candidate;
    }
  }
  return null;
}

function findBinaryInWinGetPackages(packagesDir, exe) {
  try {
    if (!fs.existsSync(packagesDir)) return null;
    function search(dir, depth) {
      if (depth > 3) return null;
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch (_) {
        return null;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (depth === 0 && !/yt-dlp|ffmpeg/i.test(entry.name)) {
            continue;
          }
          const hit = search(full, depth + 1);
          if (hit) return hit;
        } else if (entry.isFile() && entry.name.toLowerCase() === exe.toLowerCase()) {
          if (isExecutableFile(full)) return full;
        }
      }
      return null;
    }
    return search(packagesDir, 0);
  } catch (_) {
    return null;
  }
}

const binaryCache = {};

function resolveBinary(name) {
  if (name in binaryCache) {
    const cached = binaryCache[name];
    if (cached === null || isExecutableFile(cached)) return cached;
    delete binaryCache[name];
  }
  const exe = IS_WIN ? `${name}.exe` : name;
  const envKey = `AILU_${name.replace(/[^a-z0-9]/gi, '').toUpperCase()}`;
  const candidates = [
    process.env[envKey],
    path.join(BIN_DIR, exe),
    process.resourcesPath && path.join(process.resourcesPath, 'bin', exe),
    path.join(__dirname, '../../bin', exe)
  ].filter(Boolean);
  if (IS_WIN) {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    candidates.push(
      path.join(localAppData, 'Microsoft', 'WinGet', 'Links', exe),
      path.join(os.homedir(), 'scoop', 'shims', exe),
      path.join('C:\\ProgramData\\chocolatey\\bin', exe)
    );
    const packagesDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
    const pkgHit = findBinaryInWinGetPackages(packagesDir, exe);
    if (pkgHit) candidates.push(pkgHit);
  }
  let found = candidates.find(isExecutableFile) || findInPath(name);
  if (!found && !IS_WIN) {
    const local = path.join(os.homedir(), '.local', 'bin', exe);
    if (isExecutableFile(local)) found = local;
  }
  binaryCache[name] = found || null;
  return binaryCache[name];
}

function ytDlpCommand(args) {
  const bin = resolveBinary('yt-dlp');
  if (!bin) {
    throw new Error('yt-dlp not found. Put yt-dlp and ffmpeg into the bin folder next to the app, or add them to PATH.');
  }
  const ffmpeg = resolveBinary('ffmpeg');
  const extra = ffmpeg && !args.includes('--ffmpeg-location') ? ['--ffmpeg-location', path.dirname(ffmpeg)] : [];
  return { bin, args: extra.concat(args) };
}

function jsRuntime() {
  if (findInPath('node') || !process.versions.electron) return { spec: 'node', env: {} };
  return { spec: `node:${process.execPath}`, env: { ELECTRON_RUN_AS_NODE: '1' } };
}

function clearBinaryCache() {
  Object.keys(binaryCache).forEach((k) => delete binaryCache[k]);
}

function cookieJarHasYtLogin(text) {
  try {
    let hasLoginInfo = false;
    let hasSapisid = false;
    let hasSid = false;
    for (const line of String(text || '').split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const parts = line.split('\t');
      if (parts.length < 7) continue;
      const domain = String(parts[0] || '').toLowerCase().replace(/^\./, '');
      if (domain !== 'youtube.com' && !domain.endsWith('.youtube.com')) continue;
      const name = parts[5];
      if (name === 'LOGIN_INFO') hasLoginInfo = true;
      else if (name === 'SAPISID') hasSapisid = true;
      else if (name === 'SID') hasSid = true;
    }
    return hasLoginInfo || (hasSapisid && hasSid);
  } catch (_) {
    return false;
  }
}

module.exports = {
  clearBinaryCache,
  IS_WIN, DATA_DIR, DEFAULT_DATA_DIR, CONFIG_DIR, CONFIG_PATH, BIN_DIR, CACHE_DIR, CUSTOM_LYRICS_DIR, LYRICS_DIR, THUMBNAILS_DIR, METADATA_PATH,
  LIBRARY_DIR, LIBRARY_PATH, STARTUP_PATH,
  findInPath, resolveBinary, ytDlpCommand, jsRuntime, cookieJarHasYtLogin,
  tutorialDone, markTutorialDone,
  readStartupConfig, writeStartupConfig,
  readConfig, resolveDataDir, setDataDir, resolveDownloadDir, defaultDownloadDir, setDownloadDir, copyDirContents, removeDirContents,
  AILU_DATA_ENTRIES, copyDataEntries, removeDataEntries, moveAiluDataDir
};

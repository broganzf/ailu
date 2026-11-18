const { execFile } = require('child_process');

const BT_MAC_RE = /^[0-9A-Fa-f]{2}(:[0-9A-Fa-f]{2}){5}$/;
const CACHE_TTL_MS = 5000;
let cachedInfo = null;
let cachedAt = 0;
let inflightPromise = null;

function runExecFile(cmd, args, timeout = 1500) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout }, (err, stdout) => {
      resolve(err ? '' : String(stdout || ''));
    });
  });
}

async function querySystemAudioOutputInfo() {
  if (process.platform === 'linux') {
    let name = '';
    let btAddress = '';

    const stdout = await runExecFile('wpctl', ['inspect', '@DEFAULT_AUDIO_SINK@'], 1500);
    if (stdout) {
      const descMatch = stdout.match(/node\.description\s*=\s*"([^"]+)"/);
      if (descMatch) name = descMatch[1].trim();
      const addrMatch = stdout.match(/api\.bluez5\.address\s*=\s*"([^"]+)"/);
      if (addrMatch) {
        const candidate = addrMatch[1].trim();
        if (BT_MAC_RE.test(candidate)) btAddress = candidate;
      }
    }

    if (!name) {
      const pactlInfo = await runExecFile('pactl', ['info'], 1500);
      const defMatch = pactlInfo.match(/Default Sink:\s*([^\r\n]+)/);
      if (defMatch) {
        const defSink = defMatch[1].trim();
        const pactlSinks = await runExecFile('pactl', ['list', 'sinks'], 1500);
        if (pactlSinks) {
          const sinkBlocks = pactlSinks.split(/Sink #\d+/);
          const sinkBlock = sinkBlocks.find((b) => b.includes(defSink));
          if (sinkBlock) {
            const dMatch = sinkBlock.match(/Description:\s*([^\r\n]+)/);
            if (dMatch) name = dMatch[1].trim();
          }
        }
      }
    }

    let battery = null;
    const upowerOut = await runExecFile('upower', ['-d'], 1500);
    if (upowerOut) {
      const devices = upowerOut.split(/Device:\s*/);
      for (const dev of devices) {
        if (
          dev.includes('headset') ||
          (btAddress && dev.includes(btAddress.replace(/:/g, '_'))) ||
          (name && dev.includes(name))
        ) {
          const pctMatch = dev.match(/percentage:\s*(\d+)%/);
          if (pctMatch) {
            battery = parseInt(pctMatch[1], 10);
            break;
          }
        }
      }
    }

    if (battery === null) {
      const btArgs = btAddress && BT_MAC_RE.test(btAddress) ? ['info', btAddress] : ['info'];
      const btOut = await runExecFile('bluetoothctl', btArgs, 1500);
      if (btOut) {
        const bMatch = btOut.match(/Battery Percentage:\s*(?:0x[0-9a-fA-F]+\s*)?\(?(\d+)\)?/);
        if (bMatch) battery = parseInt(bMatch[1], 10);
        if (!name) {
          const aMatch = btOut.match(/Alias:\s*([^\r\n]+)/) || btOut.match(/Name:\s*([^\r\n]+)/);
          if (aMatch) name = aMatch[1].trim();
        }
      }
    }

    return { name: name || 'Default output', battery };
  }

  if (process.platform === 'darwin') {
    const stdout = await runExecFile('/usr/sbin/system_profiler', ['SPAudioDataType', '-json'], 4000);
    let name = '';
    if (stdout) {
      try {
        const groups = JSON.parse(stdout).SPAudioDataType || [];
        for (const group of groups) {
          const device = (group._items || []).find((d) => d.coreaudio_default_audio_output_device === 'spaudio_yes');
          if (device && device._name) {
            name = String(device._name);
            break;
          }
        }
      } catch (_) {}
    }
    return { name: name || 'Default output', battery: null };
  }

  return { name: 'Default output', battery: null };
}

function getSystemAudioOutputInfo() {
  const now = Date.now();
  if (cachedInfo && (now - cachedAt) < CACHE_TTL_MS) {
    return Promise.resolve(cachedInfo);
  }
  if (inflightPromise) return inflightPromise;
  inflightPromise = querySystemAudioOutputInfo()
    .then((res) => {
      cachedInfo = res;
      cachedAt = Date.now();
      return res;
    })
    .finally(() => {
      inflightPromise = null;
    });
  return inflightPromise;
}

module.exports = { getSystemAudioOutputInfo };

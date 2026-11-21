"use strict";

const fs = require("fs");
const path = require("path");
const { parseByteRange } = require("../utils/network");

let cleanTrackId = (id) => id;
let findCachedFile = async () => null;
let getTrackMetadataIndex = () => ({});
let streamFileToResponse = (stream, res) => stream.pipe(res);
let getDownloadsDir = () => "";
let AUDIO_EXTENSIONS = new Set();
let CACHE_DIR = "";
let LIBRARY_DIR = "";
let libraryIndex = {};
let getLibraryIndex = () => libraryIndex;

function initLocalMediaController(deps) {
  if (deps.cleanTrackId) cleanTrackId = deps.cleanTrackId;
  if (deps.findCachedFile) findCachedFile = deps.findCachedFile;
  if (deps.getTrackMetadataIndex) getTrackMetadataIndex = deps.getTrackMetadataIndex;
  if (deps.getLibraryIndex) getLibraryIndex = deps.getLibraryIndex;
  if (deps.libraryIndex) libraryIndex = deps.libraryIndex;
  if (deps.streamFileToResponse) streamFileToResponse = deps.streamFileToResponse;
  if (deps.getDownloadsDir) getDownloadsDir = deps.getDownloadsDir;
  if (deps.AUDIO_EXTENSIONS) AUDIO_EXTENSIONS = deps.AUDIO_EXTENSIONS;
  if (deps.CACHE_DIR) CACHE_DIR = deps.CACHE_DIR;
  if (deps.LIBRARY_DIR) LIBRARY_DIR = deps.LIBRARY_DIR;
}
async function handleLocalTrack(req, res, trackId) {
  const cleanId = cleanTrackId(trackId);
  let filePath = await findCachedFile(cleanId, { touch: true });
  if (!filePath) {
    for (const [cid, meta] of Object.entries(getTrackMetadataIndex())) {
      if (cid === cleanId || (meta && meta.title && cleanTrackId(meta.title) === cleanId)) {
        const extensions = ['.opus', '.webm', '.m4a', '.mp3'];
        for (const ext of extensions) {
          const fp = path.join(CACHE_DIR, `${cid}${ext}`);
          if (fs.existsSync(fp)) { filePath = fp; break; }
        }
      }
      if (filePath) break;
    }
  }

  if (!filePath) {
    res.writeHead(404);
    return res.end('File not found in local cache');
  }

  try {
    const stat = await fs.promises.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes = {
      '.opus': 'audio/ogg; codecs=opus',
      '.webm': 'audio/webm',
      '.m4a': 'audio/mp4',
      '.mp3': 'audio/mpeg'
    };
    const contentType = mimeTypes[ext] || 'audio/mpeg';

    if (range) {
      const parsed = parseByteRange(range, fileSize);
      if (!parsed) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }
      const { start, end } = parsed;
      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };
      res.writeHead(206, head);
      streamFileToResponse(file, res);
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      };
      res.writeHead(200, head);
      streamFileToResponse(fs.createReadStream(filePath), res);
    }
  } catch (e) {
    res.writeHead(500);
    res.end('Error reading local file');
  }
}

const LIBRARY_MIME_TYPES = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.opus': 'audio/ogg; codecs=opus',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
  '.weba': 'audio/webm'
};

async function handleLibraryFile(req, res, trackId) {
  const lib = typeof getLibraryIndex === 'function' ? getLibraryIndex() : libraryIndex;
  const item = lib && lib[trackId];
  if (!item || !item.file) {
    res.writeHead(404);
    res.end('File not found in library');
    return true;
  }

  const filePath = path.join(LIBRARY_DIR, item.file);
  try {
    const stat = await fs.promises.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    const ext = path.extname(filePath).toLowerCase();
    const contentType = LIBRARY_MIME_TYPES[ext] || 'audio/mpeg';

    if (range) {
      const parsed = parseByteRange(range, fileSize);
      if (!parsed) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return true;
      }
      const { start, end } = parsed;
      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };
      res.writeHead(206, head);
      streamFileToResponse(file, res);
      return true;
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      };
      res.writeHead(200, head);
      streamFileToResponse(fs.createReadStream(filePath), res);
      return true;
    }
  } catch (e) {
    res.writeHead(404);
    res.end('File not found in library');
    return true;
  }
}

async function handleDownloadedTrack(req, res, name) {
  const safeName = path.basename(String(name || ''));
  const ext = path.extname(safeName).toLowerCase();
  const dir = getDownloadsDir();
  const filePath = path.join(dir, safeName);

  if (!safeName || !AUDIO_EXTENSIONS.has(ext) || path.dirname(filePath) !== dir) {
    res.writeHead(404);
    return res.end('File not found in downloads');
  }

  try {
    const stat = await fs.promises.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.range;

    const contentType = LIBRARY_MIME_TYPES[ext] || 'audio/mpeg';

    if (range) {
      const parsed = parseByteRange(range, fileSize);
      if (!parsed) {
        res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
        res.end();
        return;
      }
      const { start, end } = parsed;
      const chunksize = (end - start) + 1;
      const file = fs.createReadStream(filePath, { start, end });
      const head = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunksize,
        'Content-Type': contentType,
      };
      res.writeHead(206, head);
      streamFileToResponse(file, res);
    } else {
      const head = {
        'Content-Length': fileSize,
        'Content-Type': contentType,
        'Accept-Ranges': 'bytes'
      };
      res.writeHead(200, head);
      streamFileToResponse(fs.createReadStream(filePath), res);
    }
  } catch (e) {
    res.writeHead(404);
    res.end('File not found in downloads');
  }
}

module.exports = {
  initLocalMediaController,
  handleLocalTrack,
  handleLibraryFile,
  handleDownloadedTrack
};

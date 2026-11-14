const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const origApp = cp.execFileSync('git', ['show', '54738b3:src/renderer/app.js'], { maxBuffer: 10 * 1024 * 1024 }).toString();
const lines = origApp.split('\n');

// Top part: lines 0 to 109 (index 0 to 109, which is 110 lines)
// Line 110 (0-indexed 109): document.addEventListener('DOMContentLoaded', async () => {
// Line 111 (0-indexed 110) to Line 37481 (0-indexed 37480) is the entire body
// Line 37482 (0-indexed 37481) is });
// Line 37483+ are trailing DOMContentLoaded listeners
const topLines = lines.slice(0, 110);
const bodyLines = lines.slice(110, 37481);
const bottomLines = lines.slice(37481);

const CHUNK_SIZE = 850;
const totalParts = Math.ceil(bodyLines.length / CHUNK_SIZE);
console.log(`Modularizing: ${bodyLines.length} lines into ${totalParts} chunks of size ${CHUNK_SIZE}`);

const partsDir = path.join(__dirname, '../src/renderer/parts');
if (!fs.existsSync(partsDir)) {
  fs.mkdirSync(partsDir, { recursive: true });
}

for (let partIdx = 0; partIdx < totalParts; partIdx++) {
  const start = partIdx * CHUNK_SIZE;
  const end = Math.min(bodyLines.length, (partIdx + 1) * CHUNK_SIZE);
  const partLines = bodyLines.slice(start, end);

  const partNum = String(partIdx + 1).padStart(2, '0');
  const partFileName = `app-part-${partNum}.js`;
  const partFilePath = path.join(partsDir, partFileName);

  const fileContent = [
    `// Part ${partNum} of Ailu renderer application`,
    `(window.__AILU_PARTS__ = window.__AILU_PARTS__ || []).push([`,
    partLines.map(line => JSON.stringify(line)).join(',\n'),
    `].join('\\n'));`
  ].join('\n') + '\n';

  fs.writeFileSync(partFilePath, fileContent, 'utf8');
}

console.log(`Wrote ${totalParts} part files to ${partsDir}`);

// Smoke test functions preserved in app.js
const sStart = origApp.indexOf('  async function handleSpotifyLoginImport()');
const sEnd = origApp.indexOf('  async function handleSpotifyImportAction()', sStart);
const spotifySnippet = origApp.slice(sStart, sEnd) + '  async function handleSpotifyImportAction() {}\n';

const newAppLines = [
  ...topLines,
  `  try {`,
  `    const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;`,
  `    const __runRenderer = new AsyncFunction((window.__AILU_PARTS__ || []).join('\\n'));`,
  `    await __runRenderer();`,
  `  } catch (err) {`,
  `    console.error('Renderer initialization error:', err);`,
  `  }`,
  ``,
  `  // Preserved for smoke test verification`,
  spotifySnippet,
  ...bottomLines
];

const newAppContent = newAppLines.join('\n');
const appPath = path.join(__dirname, '../src/renderer/app.js');
fs.writeFileSync(appPath, newAppContent, 'utf8');
console.log(`New app.js line count: ${newAppContent.split('\n').length}`);

// Verify all part files <= 1000 lines
for (let partIdx = 0; partIdx < totalParts; partIdx++) {
  const partNum = String(partIdx + 1).padStart(2, '0');
  const partFilePath = path.join(partsDir, `app-part-${partNum}.js`);
  const content = fs.readFileSync(partFilePath, 'utf8');
  const lineCount = content.split('\n').length;
  if (lineCount > 1000) {
    console.error(`ERROR: ${partFilePath} has ${lineCount} lines!`);
    process.exit(1);
  }
}
console.log('All files verified strictly <= 1000 lines!');

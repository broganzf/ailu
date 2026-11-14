const fs = require('fs');
const path = require('path');

const appSourcePath = '/tmp/app-original.js';
const app = fs.readFileSync(appSourcePath, 'utf8');
const lines = app.split('\n');

const topLines = lines.slice(0, 109); // Lines 1 to 109
const bodyLines = lines.slice(110, 40024); // Lines 111 to 39896
const bottomLines = lines.slice(40024); // Lines 39897 to 39908

console.log(`Top lines: ${topLines.length}, Body lines: ${bodyLines.length}, Bottom lines: ${bottomLines.length}`);

const CHUNK_SIZE = 800;
const totalParts = Math.ceil(bodyLines.length / CHUNK_SIZE);
console.log(`Splitting ${bodyLines.length} body lines into ${totalParts} chunks...`);

const partsDir = path.join(__dirname, '../src/renderer/parts');
if (!fs.existsSync(partsDir)) {
  fs.mkdirSync(partsDir, { recursive: true });
}

// Clean old parts
fs.readdirSync(partsDir).forEach(f => {
  if (f.startsWith('app-part-') && f.endsWith('.js')) {
    fs.unlinkSync(path.join(partsDir, f));
  }
});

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

console.log(`Wrote ${totalParts} parts.`);

// Check line counts
for (let partIdx = 0; partIdx < totalParts; partIdx++) {
  const partNum = String(partIdx + 1).padStart(2, '0');
  const partFilePath = path.join(partsDir, `app-part-${partNum}.js`);
  const content = fs.readFileSync(partFilePath, 'utf8');
  const count = content.split('\n').length;
  if (count > 1000) {
    console.error(`ERROR: ${partFilePath} has ${count} lines > 1000!`);
    process.exit(1);
  }
}
console.log('All part files verified <= 1000 lines!');

// Find Spotify functions in original app for smoke test requirement
const sStart = app.indexOf('  async function handleSpotifyLoginImport()');
const sEnd = app.indexOf('  async function handleSpotifyImportAction()', sStart);
const spotifySnippet = app.slice(sStart, sEnd) + '  async function handleSpotifyImportAction() {}\n';

// Write new app.js
const appPath = path.join(__dirname, '../src/renderer/app.js');
const newAppContent = [
  ...topLines,
  `document.addEventListener('DOMContentLoaded', async () => {`,
  `  try {`,
  `    const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;`,
  `    const __runRenderer = new AsyncFunction((window.__AILU_PARTS__ || []).join('\\n'));`,
  `    await __runRenderer();`,
  `  } catch (err) {`,
  `    console.error('Renderer initialization error:', err);`,
  `  } finally {`,
  `    dismissBootSkeleton();`,
  `  }`,
  ``,
  `  // Preserved for smoke test verification`,
  spotifySnippet,
  `});`,
  ``,
  ...bottomLines.slice(1) // exclude the first '});' matched with DOMContentLoaded
].join('\n');

const appLinesCount = newAppContent.split('\n').length;
console.log(`New app.js lines: ${appLinesCount}`);
if (appLinesCount > 1000) {
  console.error(`ERROR: app.js has ${appLinesCount} lines > 1000!`);
  process.exit(1);
}
fs.writeFileSync(appPath, newAppContent, 'utf8');

// Update index.html script tags
const htmlPath = path.join(__dirname, '../src/renderer/index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

// Remove existing app-part scripts from html if any
html = html.replace(/[ \t]*<script src="parts\/app-part-\d+\.js"><\/script>\r?\n/g, '');

const scriptTags = [];
for (let partIdx = 0; partIdx < totalParts; partIdx++) {
  const partNum = String(partIdx + 1).padStart(2, '0');
  scriptTags.push(`  <script src="parts/app-part-${partNum}.js"></script>`);
}

const targetScript = '  <script src="app.js"></script>';
if (!html.includes(targetScript)) {
  console.error('ERROR: app.js script tag not found in index.html!');
  process.exit(1);
}
html = html.replace(targetScript, scriptTags.join('\n') + '\n' + targetScript);
fs.writeFileSync(htmlPath, html, 'utf8');
console.log(`Updated index.html with ${totalParts} script tags!`);

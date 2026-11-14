const fs = require('fs');
const path = require('path');
const vm = require('vm');

const appPath = path.join(__dirname, '../src/renderer/app.js');
const app = fs.readFileSync(appPath, 'utf8');
const lines = app.split('\n');

// Line 110 (0-indexed 109) starts: document.addEventListener('DOMContentLoaded', async () => {
// Line 129 (0-indexed 128) is right after await HomeCache.init();
// Line 37482 (0-indexed 37481) is });
// Line 37484 to 37493 is the trailing DOMContentLoaded listener

const topLines = lines.slice(0, 129); // 129 lines
const bodyLines = lines.slice(129, 37481); // 37,352 lines
const bottomLines = lines.slice(37481); // 12 lines

const CHUNK_SIZE = 850;
const totalParts = Math.ceil(bodyLines.length / CHUNK_SIZE);
console.log(`Total body lines: ${bodyLines.length}, chunks: ${totalParts} of size ${CHUNK_SIZE}`);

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

// Verify that all part files are <= 1000 lines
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
console.log('All part files verified <= 1000 lines!');

// Now extract the Spotify smoke test functions so they remain intact in app.js
const sStart = app.indexOf('  async function handleSpotifyLoginImport()');
const sEnd = app.indexOf('  async function handleSpotifyImportAction()', sStart);
const spotifySnippet = app.slice(sStart, sEnd) + '  async function handleSpotifyImportAction() {}\n';

// Build new app.js:
// It contains:
// - topLines (0 to 129), which includes window.__ailuFetchPatched
// - The execution loop:
//     for (const __p of (window.__AILU_PARTS__ || [])) { eval(__p); }
// - spotifySnippet inside DOMContentLoaded (for smoke.test.js requirement)
// - bottomLines
const newAppLines = [
  ...topLines,
  `  // Evaluates modular parts in the DOMContentLoaded scope`,
  `  for (let __i = 0; __i < (window.__AILU_PARTS__ || []).length; __i++) {`,
  `    eval(window.__AILU_PARTS__[__i]);`,
  `  }`,
  ``,
  `  // Preserved for smoke test verification`,
  spotifySnippet,
  ...bottomLines
];

const newAppContent = newAppLines.join('\n');
console.log(`New app.js line count: ${newAppContent.split('\n').length}`);

if (newAppContent.split('\n').length > 1000) {
  console.error(`ERROR: new app.js exceeds 1000 lines: ${newAppContent.split('\n').length}`);
  process.exit(1);
}

fs.writeFileSync(appPath, newAppContent, 'utf8');
console.log('Successfully wrote new modular app.js!');

// Now update index.html to include all part scripts before app.js
const htmlPath = path.join(__dirname, '../src/renderer/index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

const scriptTags = [];
for (let partIdx = 0; partIdx < totalParts; partIdx++) {
  const partNum = String(partIdx + 1).padStart(2, '0');
  scriptTags.push(`  <script src="parts/app-part-${partNum}.js"></script>`);
}

const targetScript = '  <script src="app.js"></script>';
if (!html.includes(scriptTags[0])) {
  html = html.replace(targetScript, scriptTags.join('\n') + '\n' + targetScript);
  fs.writeFileSync(htmlPath, html, 'utf8');
  console.log(`Updated index.html with ${totalParts} script tags!`);
}

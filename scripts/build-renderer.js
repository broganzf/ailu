#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const rootDir = path.resolve(__dirname, '..');
const mainEntry = path.join(rootDir, 'src/renderer/main.js');
const bundlePath = path.join(rootDir, 'src/renderer/app.bundle.js');
const stylesEntry = path.join(rootDir, 'src/renderer/styles.css');
const stylesBundlePath = path.join(rootDir, 'src/renderer/styles.bundle.css');
const htmlEntry = path.join(rootDir, 'src/renderer/index.html');
const htmlBundlePath = path.join(rootDir, 'src/renderer/index.bundle.html');

function buildRendererBundle() {
  try {
    esbuild.buildSync({
      entryPoints: [mainEntry],
      outfile: bundlePath,
      bundle: true,
      format: 'iife',
      platform: 'browser',
      target: ['chrome130'],
      minifyWhitespace: true,
      minifySyntax: true,
      minifyIdentifiers: true,
      treeShaking: true,
      sourcemap: true
    });
    const sizeMb = (fs.statSync(bundlePath).size / 1024 / 1024).toFixed(2);
    console.log(`[build-renderer] esbuild bundled ${path.relative(rootDir, mainEntry)} -> ${path.relative(rootDir, bundlePath)} (${sizeMb} MB) + sourcemap`);
  } catch (err) {
    console.error('[build-renderer] Build error in renderer bundle:', err.message);
    process.exit(1);
  }

  buildStylesBundle();
  buildHtmlBundle();
}

function buildStylesBundle() {
  if (!fs.existsSync(stylesEntry)) return;
  const rendererDir = path.dirname(stylesEntry);
  const rootCss = fs.readFileSync(stylesEntry, 'utf8');
  const importRe = /^\s*@import\s+url\(['"]?([^'")]+)['"]?\)\s*;\s*$/gm;
  const cssParts = [];
  let match;
  let count = 0;

  while ((match = importRe.exec(rootCss)) !== null) {
    const relTarget = match[1].trim();
    if (/^https?:\/\//i.test(relTarget)) continue;
    const targetPath = path.resolve(rendererDir, relTarget);
    if (!fs.existsSync(targetPath)) {
      console.error(`[build-renderer] Missing CSS import: ${relTarget}`);
      process.exit(1);
    }
    let content = fs.readFileSync(targetPath, 'utf8');
    // Normalize relative ../../../../assets/ or ../../../assets/ URLs for src/renderer/styles.bundle.css
    content = content.replace(/url\(\s*(['"]?)(?:\.\.\/){3,}assets\//g, 'url($1../../assets/');
    cssParts.push(content);
    count++;
  }

  const combinedCss = cssParts.join('\n');
  const cssResult = esbuild.transformSync(combinedCss, {
    loader: 'css',
    minify: true,
    sourcefile: 'styles.bundle.css'
  });
  fs.writeFileSync(stylesBundlePath, cssResult.code, 'utf8');
  const cssKb = (fs.statSync(stylesBundlePath).size / 1024).toFixed(1);
  console.log(`[build-renderer] Bundled ${count} CSS files -> ${path.relative(rootDir, stylesBundlePath)} (${cssKb} KB)`);
}

function deduplicateInlineSvgs(html) {
  const svgRe = /<svg\b([^>]*)>([\s\S]*?)<\/svg>/gi;
  const unsafeInnerRe = /\bid\s*=|<(?:linearGradient|radialGradient|clipPath|mask|filter|defs|svg)\b|\bon[a-z]+\s*=/i;
  const unsafeAttrRe = /\bon[a-z]+\s*=/i;
  const viewBoxRe = /\bviewBox\s*=\s*["']([^"']+)["']/i;
  const childTagRe = /<(?:path|circle|rect|line|polygon|polyline|ellipse|g|text|tspan|use)\b/gi;

  const groups = new Map();
  let match;

  while ((match = svgRe.exec(html)) !== null) {
    const attrs = match[1];
    const inner = match[2];
    if (unsafeAttrRe.test(attrs) || unsafeInnerRe.test(inner)) continue;

    const normInner = inner.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
    if (!normInner) continue;

    const vbMatch = attrs.match(viewBoxRe);
    const viewBox = vbMatch ? vbMatch[1].trim() : '';
    const key = `${viewBox}||${normInner}`;

    let group = groups.get(key);
    if (!group) {
      group = { count: 0, viewBox, inner: normInner, symbolId: null };
      groups.set(key, group);
    }
    group.count += 1;
  }

  const symbols = [];
  let symbolIndex = 0;
  let replacedInstances = 0;
  let childNodesBefore = 0;
  let childNodesAfter = 0;

  for (const group of groups.values()) {
    if (group.count < 2) continue;
    symbolIndex += 1;
    group.symbolId = `ailu-sym-${symbolIndex}`;
    const vbAttr = group.viewBox ? ` viewBox="${group.viewBox}"` : '';
    symbols.push(`<symbol id="${group.symbolId}"${vbAttr}>${group.inner}</symbol>`);

    const childCount = (group.inner.match(childTagRe) || []).length;
    childNodesBefore += childCount * group.count;
    childNodesAfter += childCount + group.count;
  }

  if (symbols.length === 0) {
    return { html, symbolsCount: 0, replacedInstances: 0, netSavedChildNodes: 0 };
  }

  const deduped = html.replace(svgRe, (full, attrs, inner) => {
    if (unsafeAttrRe.test(attrs) || unsafeInnerRe.test(inner)) return full;
    const normInner = inner.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
    if (!normInner) return full;

    const vbMatch = attrs.match(viewBoxRe);
    const viewBox = vbMatch ? vbMatch[1].trim() : '';
    const group = groups.get(`${viewBox}||${normInner}`);
    if (!group || !group.symbolId) return full;

    replacedInstances += 1;
    return `<svg${attrs}><use href="#${group.symbolId}"></use></svg>`;
  });

  const sprite = `<svg id="ailu-svg-sprite" style="display:none" aria-hidden="true"><defs>${symbols.join('')}</defs></svg>`;
  const withSprite = deduped.replace(/(<body\b[^>]*>)/i, `$1\n${sprite}`);

  return {
    html: withSprite,
    symbolsCount: symbols.length,
    replacedInstances,
    netSavedChildNodes: childNodesBefore - childNodesAfter
  };
}

function buildHtmlBundle() {
  if (!fs.existsSync(htmlEntry)) return;
  const raw = fs.readFileSync(htmlEntry, 'utf8');
  const preserved = [];
  const withPlaceholders = raw.replace(
    /<(script|style|pre|textarea)\b[^>]*>[\s\S]*?<\/\1>/gi,
    (match) => {
      const idx = preserved.push(match) - 1;
      return `\u0000__AILU_HTML_PRESERVE_${idx}__\u0000`;
    }
  );

  const stripped = withPlaceholders
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n');

  const svgResult = deduplicateInlineSvgs(stripped);

  const minified = svgResult.html.replace(
    /\u0000__AILU_HTML_PRESERVE_(\d+)__\u0000/g,
    (_, idx) => preserved[Number(idx)]
  );

  fs.writeFileSync(htmlBundlePath, minified, 'utf8');
  const beforeBytes = Buffer.byteLength(raw, 'utf8');
  const afterBytes = Buffer.byteLength(minified, 'utf8');
  const beforeKb = (beforeBytes / 1024).toFixed(1);
  const afterKb = (afterBytes / 1024).toFixed(1);
  const savedPct = beforeBytes > 0 ? (((beforeBytes - afterBytes) / beforeBytes) * 100).toFixed(1) : '0.0';
  console.log(
    `[build-renderer] Minified ${path.relative(rootDir, htmlEntry)} -> ${path.relative(rootDir, htmlBundlePath)} (${beforeKb} KB -> ${afterKb} KB, -${savedPct}%; SVG sprite: ${svgResult.symbolsCount} symbols, ${svgResult.replacedInstances} instances, -${svgResult.netSavedChildNodes} child nodes)`
  );
}

if (require.main === module) {
  buildRendererBundle();
}

module.exports = { buildRendererBundle };

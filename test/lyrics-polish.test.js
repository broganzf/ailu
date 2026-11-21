'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const { isLyricCreditLine, isPlaceholderLyrics, stripLyricCreditLines } = require('../src/server/controllers/lyrics.controller');

test('lyrics-polish: stripLyricCreditLines removes Chinese & English source credit tags while keeping real lyrics', () => {
  const sample = [
    '[00:00.00] Broke Boi - PLAYBOI CARTI Explicit',
    '[00:00.00] 作词 : Jordan Carter/Richard Ortiz/Mark Williams/Raul Cubina',
    '[00:00.50] 作曲 : Jordan Carter/Richard Ortiz/Mark Williams/Raul Cubina',
    '[00:01.00] 编曲 : F1LTHY',
    '[00:01.10] Writers ：Guru/Dinco D/Sticky Fingaz/Travis Scott/Mike Dean/Drake',
    '[00:01.15] Samples ：Hot Shit —Big Hawk (2001)',
    '[00:01.16] Stomp —Three 6 Mafia (1996)',
    '[00:01.17] I Wanna Rock —Luke (Doo Doo Brown 1992)',
    '[00:01.20] Lyrics by: Playboi Carti',
    '[00:01.50] Synced by: Musixmatch',
    '[00:08.40] Everybody getting loose',
    '[00:11.20] Turn the lights down low'
  ].join('\n');

  const cleaned = stripLyricCreditLines(sample, 'Broke Boi', 'Playboi Carti');
  assert.equal(cleaned.includes('Broke Boi'), false, 'must strip title-artist Explicit header line');
  assert.equal(cleaned.includes('Writers'), false, 'must strip Writers ： line');
  assert.equal(cleaned.includes('Samples'), false, 'must strip Samples ： line');
  assert.equal(cleaned.includes('Three 6 Mafia'), false, 'must strip sample citation line');
  assert.equal(cleaned.includes('Doo Doo Brown'), false, 'must strip sample citation line with album/year');
  assert.equal(cleaned.includes('作词'), false, 'must strip 作词');
  assert.equal(cleaned.includes('作曲'), false, 'must strip 作曲');
  assert.equal(cleaned.includes('编曲'), false, 'must strip 编曲');
  assert.equal(cleaned.includes('Lyrics by'), false, 'must strip Lyrics by');
  assert.equal(cleaned.includes('Synced by'), false, 'must strip Synced by');
  assert.ok(cleaned.includes('Everybody getting loose'), 'must keep real lyric line 1');
  assert.ok(cleaned.includes('Turn the lights down low'), 'must keep real lyric line 2');
  assert.equal(isLyricCreditLine('制作人：Someone'), true);
  assert.equal(isLyricCreditLine('I remember every word you said'), false);
  assert.equal(isPlaceholderLyrics('[99:00.00] 纯音乐，请欣赏', 'Doja', 'Central Cee'), true, 'must reject NetEase instrumental placeholder so fallback providers run');
  assert.equal(isPlaceholderLyrics('[00:08.40] How can I be homophobic', 'Doja', 'Central Cee'), false, 'must accept real lyrics');
  const introStripped = stripLyricCreditLines('[00:08.40] Doja by Central Cee from the album Doja. How can I be homophobic?', 'Doja', 'Central Cee');
  assert.equal(introStripped, '[00:08.40] How can I be homophobic?', 'must strip inline "<Title> by <Artist> from the album <Album>." prefix while preserving timestamp and lyric');
});

test('lyrics-polish: server timeouts are tightened and queue lyrics prefetch is wired', () => {
  const ctrl = fs.readFileSync(path.join(ROOT, 'src/server/controllers/lyrics.controller.js'), 'utf8');
  assert.equal(ctrl.includes('timeout: 8000'), false, '8000ms blocking timeouts should be tightened');
  assert.equal(ctrl.includes('AbortSignal.timeout(6000)'), false, '6000ms AbortSignal timeouts should be tightened');

  const autoplay = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/autoplay.js'), 'utf8');
  assert.ok(autoplay.includes('playback-paused'), 'autoplay.js must toggle playback-paused body class');
  assert.ok(autoplay.includes('prefetchUpcomingQueueLyrics'), 'autoplay.js must prefetch upcoming queue lyrics on play');
});

test('lyrics-polish: lyrics-view.css collapses sidebar lyrics when paused and animates lyrics reveal', () => {
  const css = fs.readFileSync(path.join(ROOT, 'src/renderer/styles/components/lyrics-view.css'), 'utf8');
  assert.ok(css.includes('body.playback-paused #right-panel .lyrics-section'), 'must collapse lyrics section when paused');
  assert.ok(css.includes('body.playback-paused #right-panel.has-credits #rp-credits-card'), 'must show credits card when paused');
  assert.ok(css.includes('@keyframes lyricsReveal'), 'must define smooth lyricsReveal animation');
  assert.ok(css.includes('margin-inline: -16px'), 'lyrics-container must bleed full width so glows never clip on the left/right edges');
  assert.ok(css.includes('padding: 8px 28px !important;'), 'lyric-gap must keep 28px horizontal room for note glow');
  assert.match(css, /\.lyric-gap-wrap\s*\{[^}]*overflow:\s*visible;/, 'lyric-gap-wrap must not clip its note glow');
});

test('lyrics-polish: lyrics and credits are pre-cached before clicking songs and credits stay populated for pause', () => {
  const lyricsJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/lyrics/lyrics.js'), 'utf8');
  const searchJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/search/search.js'), 'utf8');
  const discoverJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/home/discover.js'), 'utf8');
  const panelJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/now-playing-panel.js'), 'utf8');
  const metaCtrl = fs.readFileSync(path.join(ROOT, 'src/server/controllers/metadata.controller.js'), 'utf8');

  assert.ok(lyricsJs.includes('/api/track-credits'), 'prefetchLyricsForTrack must pre-warm /api/track-credits');
  assert.ok(lyricsJs.includes('app.fn.prefetchTrackMetaList = prefetchTrackMetaList'), 'must export prefetchTrackMetaList');
  assert.ok(searchJs.includes('app.fn.prefetchLyricsForTrack(track, { priority: true })'), 'hover prefetch must warm lyrics and credits');
  assert.ok(searchJs.includes('app.fn.prefetchTrackMetaList(tracks, 5)'), 'visible track lists must pre-warm lyrics and credits');
  assert.ok(discoverJs.includes('app.fn.prefetchTrackMetaList(filteredTracks, 4)'), 'home cards must pre-warm lyrics and credits');
  assert.equal(panelJs.includes('hasInlineLyricsAfterFetch'), false, 'now-playing-panel must populate credits even when inline lyrics are present');
  assert.ok(panelJs.includes('creditsSessionCache'), 'now-playing-panel must check client creditsSessionCache for 0ms hits');
  assert.ok(lyricsJs.includes('app.vars.lyricsSessionCache.set(metaCacheKey, data)'), 'prefetchLyricsForTrack must populate client lyricsSessionCache');
  assert.ok(metaCtrl.includes('creditsInFlight'), 'server fetchTrackCredits must deduplicate in-flight requests');

  const transportJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/transport.js'), 'utf8');
  const vizJs = fs.readFileSync(path.join(ROOT, 'src/renderer/features/playback/visualizer-and-clock.js'), 'utf8');
  const mediaRoutes = fs.readFileSync(path.join(ROOT, 'src/server/controllers/media-routes.controller.js'), 'utf8');
  assert.ok(transportJs.includes("document.body.classList.remove('playback-paused')"), 'playSmooth must clear playback-paused so sidebar lyrics un-collapse');
  assert.equal(vizJs.includes('if (isTvkNoLyrics || vizStyle === \'swift\')'), false, 'fullscreen must not draw duplicate wavy cover over square cover');
  assert.ok(mediaRoutes.includes('lyricsWordsCache'), 'server /api/lyrics-words must cache and deduplicate word-level lyrics');
});

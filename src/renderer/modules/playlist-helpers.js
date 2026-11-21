'use strict';

function formatRelativeTime(ts, langOverride, nowMs = Date.now()) {
  const lang = String(
    langOverride ||
    (typeof localStorage !== 'undefined' && (localStorage.getItem('ailu_ui_lang') || localStorage.getItem('ailu_lang'))) ||
    'en'
  ).toLowerCase();

  if (!ts || typeof ts !== 'number' || Number.isNaN(ts)) {
    if (lang === 'ru') return 'только что';
    if (lang === 'uk') return 'щойно';
    return 'just now';
  }
  const diffSec = Math.floor((nowMs - ts) / 1000);
  if (diffSec < 60) {
    if (lang === 'ru') return 'только что';
    if (lang === 'uk') return 'щойно';
    return 'just now';
  }
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) {
    if (lang === 'ru') return `${diffMin} мин. назад`;
    if (lang === 'uk') return `${diffMin} хв. тому`;
    return `${diffMin} min ago`;
  }
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) {
    if (lang === 'ru') return `${diffHr} ч. назад`;
    if (lang === 'uk') return `${diffHr} год. тому`;
    return `${diffHr} h ago`;
  }
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) {
    if (lang === 'ru') return `${diffDays} дн. назад`;
    if (lang === 'uk') return `${diffDays} дн. тому`;
    return `${diffDays} d ago`;
  }
  const diffMonths = Math.floor(diffDays / 30);
  if (diffMonths < 12) {
    if (lang === 'ru') return `${diffMonths} мес. назад`;
    if (lang === 'uk') return `${diffMonths} міс. тому`;
    return `${diffMonths} mo ago`;
  }
  const diffYears = Math.floor(diffMonths / 12);
  if (lang === 'ru') return `${diffYears} г. назад`;
  if (lang === 'uk') return `${diffYears} р. тому`;
  return `${diffYears} y ago`;
}

function getPlaylistImportInfo(pl, nowMs = Date.now()) {
  if (!pl || typeof pl !== 'object') return null;

  let platform = pl.importedPlatform || pl.importPlatform;
  const syncPlatform = pl.syncPlatform ? String(pl.syncPlatform).toLowerCase() : '';
  const syncUrl = String(pl.syncUrl || pl.sourceUrl || '').toLowerCase();

  if (!platform && syncPlatform) {
    platform = syncPlatform;
  }

  if (!platform && syncUrl) {
    if (syncUrl.includes('spotify.com')) platform = 'spotify';
    else if (syncUrl.includes('apple.com') || syncUrl.includes('itunes.apple.com')) platform = 'apple';
    else if (syncUrl.includes('music.yandex') || syncUrl.includes('yandex.')) platform = 'yandex';
    else if (syncUrl.includes('vk.com')) platform = 'vk';
    else if (syncUrl.includes('soundcloud.com')) platform = 'soundcloud';
    else if (syncUrl.includes('music.youtube.com')) platform = 'ytmusic';
    else if (syncUrl.includes('youtube.com') || syncUrl.includes('youtu.be')) platform = 'youtube';
    else if (syncUrl.includes('tiktok.com')) platform = 'tiktok';
    else if (syncUrl.includes('deezer.com')) platform = 'deezer';
  }

  if (!platform && pl.importedFrom) {
    platform = pl.importedFrom;
  }

  if (!platform && typeof pl.name === 'string') {
    const lowerName = pl.name.toLowerCase().trim();
    if (lowerName === 'spotify playlist' || lowerName.includes('spotify import')) platform = 'spotify';
    else if (lowerName === 'apple music playlist' || lowerName.includes('apple music')) platform = 'apple';
    else if (lowerName === 'yandex music playlist' || lowerName.includes('yandex music')) platform = 'yandex';
    else if (lowerName === 'vk music' || lowerName.includes('vk import')) platform = 'vk';
    else if (lowerName === 'tiktok track') platform = 'tiktok';
    else if (lowerName === 'imported playlist') platform = 'file';
  }

  if (!platform && pl.isImported) {
    platform = 'file';
  }

  if (!platform) return null;

  platform = String(platform).toLowerCase().trim();
  if (platform === 'applemusic') platform = 'apple';
  if (platform === 'yandexmusic') platform = 'yandex';
  if (platform === 'vkmusic') platform = 'vk';

  let rawTs = pl.importedAt ?? pl.lastSyncedAt ?? pl.createdAt;
  if (!rawTs && Array.isArray(pl.tracks) && pl.tracks[0] && typeof pl.tracks[0].addedAt === 'number') {
    rawTs = pl.tracks[0].addedAt;
  }
  let importedAt = nowMs;
  if (typeof rawTs === 'number' && !Number.isNaN(rawTs) && rawTs > 0) {
    importedAt = rawTs;
  } else if (typeof rawTs === 'string' && rawTs.trim()) {
    const parsed = new Date(rawTs).getTime();
    if (!Number.isNaN(parsed) && parsed > 0) importedAt = parsed;
  }

  return {
    platform,
    importedAt
  };
}

module.exports = {
  formatRelativeTime,
  getPlaylistImportInfo
};

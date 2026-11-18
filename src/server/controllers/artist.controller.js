'use strict';

const https = require('https');
const crypto = require('crypto');

let fetch = globalThis.fetch;
let fetchHtmlWithRedirects = async () => ({ body: '' });
let fetchItunesJson = async () => null;
let boundMap = (m, max) => m;
let searchYtmTracks = async () => [];
const artistCache = new Map();
let normalizeArtistName = (s) => (s || '').trim();
let httpGetJson = async () => null;
let cleanTitleForMatching = (s) => (s || '').trim().toLowerCase();
let isTextExplicit = () => false;
let fetchSoundCloudSearch = async () => [];
let refreshSoundCloudClientId = async () => '';
let parseSmartArtistAndTitle = (s) => ({ artist: '', title: s || '' });
let normalizeSoundCloudUrl = (u) => u;
let hydrateSavedIdsOnTracks = (tracks) => tracks;
let enqueueShadowIdHydration = () => {};

function initArtistController(deps) {
  if (deps.fetch) fetch = deps.fetch;
  if (deps.fetchHtmlWithRedirects) fetchHtmlWithRedirects = deps.fetchHtmlWithRedirects;
  if (deps.fetchItunesJson) fetchItunesJson = deps.fetchItunesJson;
  if (deps.boundMap) boundMap = deps.boundMap;
  if (deps.searchYtmTracks) searchYtmTracks = deps.searchYtmTracks;
  if (deps.normalizeArtistName) normalizeArtistName = deps.normalizeArtistName;
  if (deps.httpGetJson) httpGetJson = deps.httpGetJson;
  if (deps.cleanTitleForMatching) cleanTitleForMatching = deps.cleanTitleForMatching;
  if (deps.isTextExplicit) isTextExplicit = deps.isTextExplicit;
  if (deps.fetchSoundCloudSearch) fetchSoundCloudSearch = deps.fetchSoundCloudSearch;
  if (deps.refreshSoundCloudClientId) refreshSoundCloudClientId = deps.refreshSoundCloudClientId;
  if (deps.parseSmartArtistAndTitle) parseSmartArtistAndTitle = deps.parseSmartArtistAndTitle;
  if (deps.normalizeSoundCloudUrl) normalizeSoundCloudUrl = deps.normalizeSoundCloudUrl;
  if (typeof deps.hydrateSavedIdsOnTracks === 'function') hydrateSavedIdsOnTracks = deps.hydrateSavedIdsOnTracks;
  if (typeof deps.enqueueShadowIdHydration === 'function') enqueueShadowIdHydration = deps.enqueueShadowIdHydration;
}

function upgradeArtworkUrl(u) {
  if (!u || typeof u !== 'string') return '';
  return u
    .replace(new RegExp('\\/(\\d{2,3})x(\\d{2,3})(bb|cc|sr)?\\.(jpg|png|webp)', 'i'), '/1200x1200bb.$4')
    .replace(new RegExp('\\/picture\\/([^/]+)\\/\\d+x\\d+-', 'i'), '/picture/$1/1000x1000-')
    .replace(new RegExp('=w\\d+-h\\d+[^&?]*', 'i'), '=w1400-h1400-l90-rj')
    .replace(new RegExp('-(?:large|t500x500|crop)\\.(jpg|png)', 'i'), '-t1080x1080.$1');
}

async function fetchItunesArtistAlbums(artistName) {
  if (!artistName || !artistName.trim()) return [];
  try {
    const target = artistName.toLowerCase().trim();
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=album&limit=35`;
    const data = await fetchItunesJson(url);
    const results = (data && Array.isArray(data.results)) ? data.results : [];
    return results
      .filter(r => r && String(r.artistName || '').toLowerCase().trim() === target && (r.trackCount || 0) >= 2)
      .map(r => ({
        id: String(r.collectionId),
        title: r.collectionName,
        artist: r.artistName,
        cover: upgradeArtworkUrl(r.artworkUrl100 || ''),
        year: r.releaseDate ? r.releaseDate.slice(0, 4) : '',
        trackCount: r.trackCount || 0,
        source: 'itunes'
      }));
  } catch (e) {
    return [];
  }
}

const geniusArtCache = new Map();

async function fetchGeniusArtistArt(artistName, hintTrack = '') {
  const clean = (artistName || '').replace(/ - Topic|VEVO|Official|Records/gi, '').trim();
  if (!clean) return null;
  const cleanHint = (hintTrack || '').trim();

  const cacheKey = (clean + '::' + cleanHint).toLowerCase();
  if (geniusArtCache.has(cacheKey)) return geniusArtCache.get(cacheKey);

  try {
    const nc = normalizeArtistName(clean);
    let artistObj = null;

    if (cleanHint) {
      const hintData = await httpGetJson(`https://genius.com/api/search/multi?q=${encodeURIComponent(clean + ' ' + cleanHint)}`, 5000, {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });
      const hintSections = hintData?.response?.sections || [];
      const normHint = cleanTitleForMatching(cleanHint);
      for (const sType of ['top_hit', 'song']) {
        const sec = hintSections.find(s => s && s.type === sType);
        if (sec && Array.isArray(sec.hits)) {
          for (const h of sec.hits) {
            const res = h?.result;
            const pa = res?.primary_artist;
            const cTit = cleanTitleForMatching(res?.title || res?.name || '');
            if (pa && pa.name && normalizeArtistName(pa.name) === nc && cTit && normHint && (cTit === normHint || cTit.includes(normHint) || normHint.includes(cTit))) {
              artistObj = pa;
              break;
            }
          }
        }
        if (artistObj) break;
      }
    }

    const data = !artistObj ? await httpGetJson(`https://genius.com/api/search/multi?q=${encodeURIComponent(clean)}`, 5000, {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    }) : null;
    const sections = data?.response?.sections || [];

    const artistSection = sections.find(s => s && s.type === 'artist');
    if (!artistObj && artistSection && Array.isArray(artistSection.hits) && artistSection.hits.length > 0) {
      const match = artistSection.hits.find(h => {
        const na = normalizeArtistName(h.result?.name);
        return na && nc && na === nc;
      });
      if (match) {
        artistObj = match.result;
      }
    }

    if (!artistObj) {
      for (const sType of ['top_hit', 'song']) {
        const sec = sections.find(s => s && s.type === sType);
        if (sec && Array.isArray(sec.hits) && sec.hits.length > 0) {
          for (const h of sec.hits) {
            const cand = (h.result?._type === 'artist' || h.type === 'artist') ? h.result : h.result?.primary_artist;
            if (cand && cand.name) {
              const na = normalizeArtistName(cand.name);
              if (na && nc && na === nc) {
                artistObj = cand;
                break;
              }
            }
          }
          if (artistObj) break;
        }
      }
    }

    if (!artistObj) return null;
    const na = normalizeArtistName(artistObj.name);
    if (!na || !nc || na !== nc) return null;

    const isDefault = u => !u || /default_avatar|default_cover|assets\.genius\.com/i.test(u);
    let banner = !isDefault(artistObj.header_image_url) ? artistObj.header_image_url : '';
    let avatar = !isDefault(artistObj.image_url) ? artistObj.image_url : '';

    if (artistObj.id && !banner) {
      try {
        const artistData = await httpGetJson(`https://genius.com/api/artists/${artistObj.id}?text_format=plain`, 5000, {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        });
        const a = artistData?.response?.artist;
        if (a) {
          if (!banner && !isDefault(a.header_image_url)) banner = a.header_image_url;
          if (!avatar && !isDefault(a.image_url)) avatar = a.image_url;
        }
      } catch (_) {}
    }

    const res = {
      banner,
      avatar,
      name: artistObj.name || clean,
      id: artistObj.id
    };
    geniusArtCache.set(cacheKey, res);
    if (typeof boundMap === 'function') boundMap(geniusArtCache, 50);
    return res;
  } catch (_) {
    return null;
  }
}

async function fetchMusicBio(artistName, geniusArtistId = null) {
  const clean = (artistName || '').trim();
  if (!clean) return '';

  try {
    const lfmUrl = `https://ws.audioscrobbler.com/2.0/?method=artist.getinfo&artist=${encodeURIComponent(clean)}&api_key=4cb074e4b8ec4ee9ad3eb37d6f7eb240&format=json`;
    const lfmData = await httpGetJson(lfmUrl, 3500);
    const bioSummary = lfmData?.artist?.bio?.summary || lfmData?.artist?.bio?.content || '';
    if (bioSummary) {
      const cleanBio = bioSummary.replace(/<[^>]*>/g, '').replace(/\s*Read more on Last\.fm.*/i, '').trim();
      if (cleanBio.length > 20) return cleanBio;
    }
  } catch (_) {}

  let artistId = geniusArtistId;
  if (!artistId) {
    try {
      const gArt = await fetchGeniusArtistArt(clean);
      if (gArt && gArt.id) artistId = gArt.id;
    } catch (_) {}
  }

  if (artistId) {
    try {
      const gData = await httpGetJson(`https://genius.com/api/artists/${artistId}?text_format=plain`, 5000, {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });
      let plain = gData?.response?.artist?.description?.plain;
      if (!plain && gData?.response?.artist?.description?.dom) {
        const extractDom = (node) => {
          if (!node) return '';
          if (typeof node === 'string') return node;
          if (Array.isArray(node)) return node.map(extractDom).join('');
          if (node.children) return extractDom(node.children);
          return '';
        };
        plain = extractDom(gData.response.artist.description.dom);
      }
      if (plain && typeof plain === 'string') {
        let cleanBio = plain
          .replace(/\n\s*(?:Дискография|Discography|Альбомы|Albums|Треки|Tracks|Официальный сайт|Сообщество ВКонтакте|Страница ВКонтакте|Телеграм-канал|YouTube|TikTok|SoundCloud|Twitch|Instagram|Twitter|VK|Ссылки|Contacts)[\s\S]*$/i, '')
          .replace(/<[^>]*>/g, '')
          .trim();
        if (cleanBio.length > 30) return cleanBio;
      }
    } catch (_) {}
  }

  return '';
}

async function fetchGeniusArtistAlbums(artistName, geniusArtistId = null) {
  if (!artistName) return [];
  const clean = (artistName || '').replace(/ - Topic|VEVO|Official|Records/gi, '').trim();
  if (!clean) return [];
  const targetNorm = normalizeArtistName(clean);
  const out = [];
  const seenTitles = new Set();

  let gId = geniusArtistId;
  if (!gId) {
    try {
      const gArt = await fetchGeniusArtistArt(clean);
      if (gArt && gArt.id) gId = gArt.id;
    } catch (_) {}
  }

  const addGeniusAlbum = (alb) => {
    if (!alb || !alb.name || !alb.id) return;
    const albArtist = alb.artist?.name || clean;
    if (alb.artist?.name && normalizeArtistName(alb.artist.name) !== targetNorm && !normalizeArtistName(alb.artist.name).includes(targetNorm)) {
      return;
    }
    const normTitle = cleanTitleForMatching(alb.name);
    if (!normTitle || seenTitles.has(normTitle)) return;
    seenTitles.add(normTitle);
    const isDef = u => !u || /default_avatar|default_cover|assets\.genius\.com/i.test(u);
    const cover = !isDef(alb.cover_art_url) ? alb.cover_art_url : (!isDef(alb.cover_art_thumbnail_url) ? alb.cover_art_thumbnail_url : '');
    const year = alb.release_date_components?.year ? String(alb.release_date_components.year) : (alb.release_date_for_display ? String(alb.release_date_for_display).slice(-4) : '');
    out.push({
      id: `gn_alb_${alb.id}`,
      title: alb.name,
      artist: albArtist,
      cover,
      year: /^\d{4}$/.test(year) ? year : '',
      trackCount: 0,
      recordType: 'album',
      source: 'genius'
    });
  };

  if (gId) {
    try {
      const gAlbData = await httpGetJson(`https://genius.com/api/artists/${gId}/albums?per_page=50`, 5000, {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });
      const list = gAlbData?.response?.albums || [];
      for (const a of list) addGeniusAlbum(a);
    } catch (_) {}
  }

  try {
    const searchData = await httpGetJson(`https://genius.com/api/search/album?q=${encodeURIComponent(clean)}`, 5000, {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
    });
    const hits = searchData?.response?.sections?.[0]?.hits || searchData?.response?.hits || [];
    for (const h of hits) {
      if (h?.result) addGeniusAlbum(h.result);
    }
  } catch (_) {}

  return out;
}

async function fetchArchivedAlbums(artistName) {
  if (!artistName) return [];
  const norm = s => (s || '').toLowerCase().replace(/[^a-z0-9а-яё]/gi, '').trim();
  const targetNorm = norm(artistName);
  const archived = [];
  const seenTitles = new Set();

  
  try {
    const mbUrl = `https://musicbrainz.org/ws/2/release-group?query=artist:%22${encodeURIComponent(artistName)}%22+AND+(type:album+OR+type:ep)&fmt=json&limit=50`;
    const mbData = await httpGetJson(mbUrl, 5000, {
      'User-Agent': 'AiluMusic/1.0.0 (contact@ailumusic.app)',
      'Accept': 'application/json'
    });

    if (mbData && Array.isArray(mbData['release-groups'])) {
      for (const rg of mbData['release-groups']) {
        if (!rg || !rg.title || !rg.id) continue;
        const cTitle = norm(rg.title);
        if (!cTitle || seenTitles.has(cTitle)) continue;

        const credits = Array.isArray(rg['artist-credit']) ? rg['artist-credit'] : [];
        const matchesArtist = credits.some(c => c && (norm(c.name) === targetNorm || norm(c.artist?.name) === targetNorm)) || credits.length === 0;
        if (!matchesArtist) continue;

        seenTitles.add(cTitle);
        const year = rg['first-release-date'] ? rg['first-release-date'].slice(0, 4) : '';
        const cover = `https://coverartarchive.org/release-group/${rg.id}/front-250`;
        archived.push({
          id: `mb_${rg.id}`,
          title: rg.title,
          artist: artistName,
          cover: cover,
          year: year,
          trackCount: rg.count || 0,
          recordType: (rg['primary-type'] || 'album').toLowerCase(),
          source: 'musicbrainz-archive',
          isArchived: true
        });
      }
    }
  } catch (_) {}

  
  try {
    const iaUrl = `https://archive.org/advancedsearch.php?q=creator:(%22${encodeURIComponent(artistName)}%22)%20AND%20mediatype:(audio)&fl[]=identifier,title,year,publicdate,creator&rows=25&output=json`;
    const iaData = await httpGetJson(iaUrl, 4500, {
      'User-Agent': 'AiluMusic/1.0.0 (contact@ailumusic.app)',
      'Accept': 'application/json'
    });

    if (iaData && iaData.response && Array.isArray(iaData.response.docs)) {
      const escapedArtist = String(artistName || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      for (const doc of iaData.response.docs) {
        if (!doc || !doc.title || !doc.identifier) continue;
        let cleanTitle = doc.title.replace(new RegExp(`^${escapedArtist}\\s*[-–—:]\\s*`, 'i'), '').trim();
        const cTitle = norm(cleanTitle);
        if (!cTitle || seenTitles.has(cTitle)) continue;

        seenTitles.add(cTitle);
        const year = doc.year ? String(doc.year) : (doc.publicdate ? String(doc.publicdate).slice(0, 4) : '');
        const cover = `https://archive.org/services/img/${doc.identifier}`;
        archived.push({
          id: `ia_${doc.identifier}`,
          title: cleanTitle,
          artist: artistName,
          cover: cover,
          year: year,
          trackCount: 0,
          recordType: 'album',
          source: 'internet-archive',
          isArchived: true
        });
      }
    }
  } catch (_) {}

  
  try {
    const itUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=album&limit=25`;
    const itData = await fetchItunesJson(itUrl).catch(() => null);
    if (itData && Array.isArray(itData.results)) {
      for (const alb of itData.results) {
        if (!alb || !alb.collectionName || !alb.collectionId) continue;
        const cTitle = norm(alb.collectionName);
        if (!cTitle || seenTitles.has(cTitle)) continue;
        if (norm(alb.artistName) !== targetNorm && !norm(alb.artistName).includes(targetNorm)) continue;

        seenTitles.add(cTitle);
        const year = alb.releaseDate ? alb.releaseDate.slice(0, 4) : '';
        const cover = alb.artworkUrl100 ? alb.artworkUrl100.replace('100x100', '600x600') : '';
        archived.push({
          id: String(alb.collectionId),
          title: alb.collectionName,
          artist: artistName,
          cover: cover,
          year: year,
          trackCount: alb.trackCount || 0,
          recordType: 'album',
          source: 'itunes',
          isArchived: false
        });
      }
    }
  } catch (_) {}

  return archived;
}

async function fetchLastFmArtistPhotos(artistName) {
  const clean = (artistName || '').trim();
  if (!clean) return [];
  try {
    const artistSlug = encodeURIComponent(clean).replace(/%20/g, '+');
    const fetched = await fetchHtmlWithRedirects(`https://www.last.fm/music/${artistSlug}/+images`, 4, 6000);
    const html = (fetched && fetched.body) ? fetched.body : '';
    if (!html) return [];
    const urls = [];
    const seenHashes = new Set();
    const re = /(?:lastfm\.freetls\.fastly\.net\/i\/u\/(?:avatar170s|300x300|ar0|770x0|300x300)\/|\/\+images\/)([a-f0-9]{32})/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
      const hash = m[1].toLowerCase();
      if (!hash || hash === '2a96cbd8b46e442fc41c2b86b821562f' || seenHashes.has(hash)) continue;
      seenHashes.add(hash);
      urls.push(`https://lastfm.freetls.fastly.net/i/u/770x0/${hash}.jpg`);
      if (urls.length >= 8) break;
    }
    return urls;
  } catch (_) {
    return [];
  }
}

async function fetchArtistInfo(artistName, hintTrack = '') {
  const cleanName = (artistName || '').replace(/ - Topic|VEVO/gi, '').trim();
  if (!cleanName) {
    return { name: '', bio: '', avatar: '', banner: '', albums: [], isVerified: false, isKnownArtist: false, fans: 0, monthlyListeners: '', tracks: [] };
  }
  const norm = (s) => (s || '').toLowerCase().trim();
  const normClean = norm(cleanName);
  const normTranslit = (s) => {
    const cyrMap = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', і: 'i', ї: 'yi', є: 'ye', ґ: 'g' };
    return String(s || '').toLowerCase()
      .split('').map(c => cyrMap[c] !== undefined ? cyrMap[c] : c).join('')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const matchesTargetArtist = (trackArtist, trackTitle) => {
    const rawArtist = String(trackArtist || '').trim();
    if (!rawArtist) return false;
    const tokens = rawArtist.split(/[,;&\/]|\b(?:feat\.?|ft\.?)\b/i).map(s => s.trim()).filter(Boolean);
    const hasArtistToken = tokens.some(tok => norm(tok) === normClean || normTranslit(tok) === normTranslit(cleanName));
    if (!hasArtistToken) return false;

    const isRemixOrVariant = /\b(remix|bootleg|mashup|nightcore|karaoke|tribute|cover|8d|reworked)\b/i.test(String(trackTitle || ''));
    if (isRemixOrVariant && norm(rawArtist) !== normClean) {
      return false;
    }
    return true;
  };
  const cacheKey = 'v4::' + (cleanName + '::' + (hintTrack || '')).toLowerCase();
  if (artistCache.has(cacheKey)) return artistCache.get(cacheKey);

  let bio = '';
  let avatar = '';
  let banner = '';
  let isVerified = false;
  let isKnownArtist = false;
  let fansCount = 0;
  let monthlyListeners = '';
  let tracks = [];
  let albums = [];
  let resolvedName = cleanName;

  const geniusArt = await fetchGeniusArtistArt(cleanName, hintTrack).catch(() => null);
  if (geniusArt && geniusArt.banner) {
    banner = geniusArt.banner;
  }
  if (!avatar && geniusArt && geniusArt.avatar) {
    avatar = geniusArt.avatar;
  }

  let artistMatch = null;
  try {
    if (hintTrack) {
      const cleanHint = cleanTitleForMatching(hintTrack);
      if (cleanHint) {
        const dzTrackRes = await httpGetJson(`https://api.deezer.com/search?q=${encodeURIComponent(cleanName + ' ' + hintTrack)}&limit=15`, 4500).catch(() => null);
        const dzTracks = (dzTrackRes && Array.isArray(dzTrackRes.data)) ? dzTrackRes.data : [];
        for (const item of dzTracks) {
          const cTit = cleanTitleForMatching(item?.title_short || item?.title || '');
          const artName = item?.artist?.name || '';
          if (item?.artist?.id && cTit && (cTit === cleanHint || cTit.includes(cleanHint) || cleanHint.includes(cTit)) && (norm(artName) === normClean || normTranslit(artName) === normTranslit(cleanName))) {
            const fullArtist = await httpGetJson(`https://api.deezer.com/artist/${item.artist.id}`, 4000).catch(() => null);
            artistMatch = (fullArtist && fullArtist.id) ? fullArtist : item.artist;
            break;
          }
        }
      }
    }

    if (!artistMatch) {
      const dzSearchUrl = `https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=25`;
      const dzRes = await new Promise((resolve) => {
        const req = https.get(dzSearchUrl, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4500 }, (dRes) => {
          let d = '';
          dRes.on('data', c => d += c);
          dRes.on('end', () => {
            try { resolve(JSON.parse(d)); } catch (_) { resolve(null); }
          });
        });
        req.on('timeout', () => { req.destroy(); resolve(null); });
        req.on('error', () => resolve(null));
      });

      const candidates = (dzRes && Array.isArray(dzRes.data)) ? dzRes.data : [];
      let matchingCandidates = candidates.filter(c => c && norm(c.name) === normClean);
      if (!matchingCandidates.length) {
        matchingCandidates = candidates.filter(c => c && normTranslit(c.name) === normTranslit(cleanName));
      }

      if (matchingCandidates.length > 0) {
        if (hintTrack) {
          const cleanHint = cleanTitleForMatching(hintTrack);
          for (const cand of matchingCandidates) {
            try {
              const candTop = await httpGetJson(`https://api.deezer.com/artist/${cand.id}/top?limit=25`, 4000).catch(() => null);
              const topList = (candTop && Array.isArray(candTop.data)) ? candTop.data : [];
              const hasMatch = topList.some(t => {
                const cTit = cleanTitleForMatching(t.title);
                return cTit && cleanHint && (cTit.includes(cleanHint) || cleanHint.includes(cTit));
              });
              if (hasMatch) {
                artistMatch = cand;
                break;
              }
            } catch (_) {}
          }
        } else {
          artistMatch = matchingCandidates[0];
        }
      }
    }
  } catch (_) {}

  if (artistMatch && artistMatch.id) {
    resolvedName = artistMatch.name || cleanName;
    avatar = upgradeArtworkUrl(artistMatch.picture_xl || artistMatch.picture_big || artistMatch.picture_medium || '');
    banner = (geniusArt && geniusArt.banner) ? geniusArt.banner : avatar;
    fansCount = artistMatch.nb_fan || 0;
    isKnownArtist = true;
    isVerified = fansCount > 30000;

    try {
      const [topData, albData] = await Promise.all([
        new Promise((resolve) => {
          const req = https.get(`https://api.deezer.com/artist/${artistMatch.id}/top?limit=100`, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4500 }, (res) => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => {
              try { resolve(JSON.parse(d)); } catch (_) { resolve(null); }
            });
          });
          req.on('timeout', () => { req.destroy(); resolve(null); });
          req.on('error', () => resolve(null));
        }),
        new Promise((resolve) => {
          const req = https.get(`https://api.deezer.com/artist/${artistMatch.id}/albums?limit=40`, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout: 4500 }, (res) => {
            let d = '';
            res.on('data', c => d += c);
            res.on('end', () => {
              try { resolve(JSON.parse(d)); } catch (_) { resolve(null); }
            });
          });
          req.on('timeout', () => { req.destroy(); resolve(null); });
          req.on('error', () => resolve(null));
        })
      ]);

      if (topData && Array.isArray(topData.data)) {
        const filtered = topData.data.filter(t => t && (t.artist?.id === artistMatch.id || (t.contributors || []).some(c => c && c.id === artistMatch.id)));
        tracks = filtered.map(item => {
          const dur = item.duration || 180;
          const cover = item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || avatar;
          return {
            id: `dz_${item.id}`,
            title: item.title || 'untitled',
            artist: item.artist?.name || resolvedName,
            duration: dur,
            durationMs: dur * 1000,
            thumbnail: cover,
            url: `https://www.youtube.com/results?search_query=${encodeURIComponent((item.artist?.name || resolvedName) + ' - ' + (item.title || '') + ' official audio')}`,
            searchQuery: `${item.artist?.name || resolvedName} - ${item.title || ''} official audio`,
            platform: 'youtube',
            isCached: false,
            isExplicit: Boolean(item.explicit_lyrics || item.explicit_content_lyrics === 1 || item.explicit_content_lyrics || isTextExplicit(item.title || ''))
          };
        });
      }

      if (albData && Array.isArray(albData.data)) {
        const rawAlbums = albData.data.filter(a => a && a.title && (a.artist?.id === artistMatch.id || norm(a.artist?.name || artistMatch.name) === normClean));
        albums = [];
        const existingTrackTitles = new Set(tracks.map(t => cleanTitleForMatching(t.title)));
        for (const a of rawAlbums) {
          const isSingle = a.nb_tracks === 1 || (a.record_type === 'single' && (!a.nb_tracks || a.nb_tracks <= 1));
          if (isSingle) {
            const cTitle = cleanTitleForMatching(a.title);
            if (cTitle && !existingTrackTitles.has(cTitle)) {
              existingTrackTitles.add(cTitle);
              tracks.push({
                id: `dz_s_${a.id}`,
                title: a.title,
                artist: artistMatch.name || resolvedName,
                duration: 180,
                durationMs: 180000,
                thumbnail: upgradeArtworkUrl(a.cover_xl || a.cover_big || a.cover_medium || avatar),
                url: '',
                searchQuery: `${artistMatch.name || resolvedName} - ${a.title}`,
                platform: 'ytmusic',
                isCached: false,
                isExplicit: Boolean(a.explicit_lyrics || isTextExplicit(a.title))
              });
            }
          } else {
            albums.push({
              id: String(a.id),
              title: a.title,
              artist: artistMatch.name,
              cover: upgradeArtworkUrl(a.cover_xl || a.cover_big || a.cover_medium || ''),
              year: a.release_date ? a.release_date.slice(0, 4) : '',
              trackCount: a.nb_tracks || 0,
              recordType: a.record_type || 'album',
              source: 'deezer'
            });
          }
        }
      }
    } catch (_) {}
  } else {
    const ytmTracks = await searchYtmTracks(cleanName, 25).catch(() => []);
    const filteredYtm = (ytmTracks || []).filter(t => t && matchesTargetArtist(t.artist, t.title));
    if (filteredYtm.length >= 4) {
      tracks = filteredYtm;
    }

    if (tracks.length < 4) {
      try {
        const itunesSearchSongsUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(cleanName)}&entity=song&limit=30`;
        const itunesSongsData = await fetchItunesJson(itunesSearchSongsUrl).catch(() => null);
        if (itunesSongsData && Array.isArray(itunesSongsData.results)) {
          const itTracks = itunesSongsData.results
            .filter(item => item && item.wrapperType === 'track' && matchesTargetArtist(item.artistName, item.trackName))
            .map(item => {
              const dur = Math.round((item.trackTimeMillis || 0) / 1000);
              const cover = item.artworkUrl100 ? item.artworkUrl100.replace('100x100', '600x600') : '';
              return {
                id: `it_${item.trackId}`,
                title: item.trackName || 'untitled',
                artist: item.artistName || resolvedName,
                duration: dur,
                durationMs: item.trackTimeMillis || dur * 1000,
                thumbnail: cover,
                url: `https://www.youtube.com/results?search_query=${encodeURIComponent((item.artistName || resolvedName) + ' - ' + (item.trackName || '') + ' official audio')}`,
                searchQuery: `${item.artistName || resolvedName} - ${item.trackName || ''} official audio`,
                platform: 'youtube',
                isCached: false,
                isExplicit: Boolean(item.trackExplicitness === 'explicit' || isTextExplicit(item.trackName || ''))
              };
            });
          if (itTracks.length > 0) {
            tracks = itTracks;
          }
        }
      } catch (_) {}
    }

    if (tracks.length === 0 && filteredYtm.length > 0) {
      tracks = filteredYtm;
    }
  }

  if (tracks.length < 5) {
    const existingNormTitles = new Set(tracks.map(t => cleanTitleForMatching(t.title)));
    const scTracks = await fetchSoundCloudSearch(cleanName, 35).catch(() => []);
    let scRawCollection = [];
    try {
      const cid = await refreshSoundCloudClientId(false);
      const sr = await fetch(`https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(cleanName)}&limit=35&client_id=${cid}`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(4500)
      });
      if (sr.ok) {
        const sj = await sr.json();
        if (Array.isArray(sj?.collection)) scRawCollection = sj.collection;
      }
    } catch (_) {}

    const findScMatch = (tTitle) => {
      const normT = cleanTitleForMatching(tTitle);
      if (!normT) return null;
      const rawHit = scRawCollection.find(x => x && cleanTitleForMatching(x.title).includes(normT));
      const cleanHit = (scTracks || []).find(x => x && cleanTitleForMatching(x.title).includes(normT));
      return { rawHit, cleanHit };
    };

     
    try {
      const gSongsUrl = geniusArt?.id
        ? `https://genius.com/api/artists/${geniusArt.id}/songs?sort=popularity&per_page=30`
        : `https://genius.com/api/search/song?q=${encodeURIComponent(cleanName)}`;
      const gData = await httpGetJson(gSongsUrl, 4500, {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      });
      const rawGSongs = geniusArt?.id
        ? (gData?.response?.songs || [])
        : ((gData?.response?.sections?.[0]?.hits || gData?.response?.hits || []).map(h => h?.result).filter(Boolean));
      for (const s of rawGSongs) {
        if (!s || !s.title) continue;
        const primaryArtist = s.primary_artist?.name || s.artist_names || '';
        if (!matchesTargetArtist(primaryArtist, s.title)) continue;
        const cTitle = cleanTitleForMatching(s.title);
        if (!cTitle || existingNormTitles.has(cTitle)) continue;
        existingNormTitles.add(cTitle);
        const isDefImg = u => !u || /default_avatar|default_cover|assets\.genius\.com/i.test(u);
        const scMatch = findScMatch(s.title);
        const scRaw = scMatch?.rawHit;
        const scClean = scMatch?.cleanHit;
        const scCover = scRaw?.artwork_url ? scRaw.artwork_url.replace('-large', '-t500x500') : (scClean?.thumbnail || '');
        const cover = (!isDefImg(s.song_art_image_thumbnail_url) ? s.song_art_image_thumbnail_url : (!isDefImg(s.song_art_image_url) ? s.song_art_image_url : (scCover || avatar))) || '';
        const scPlays = Number(scRaw?.playback_count) || 0;
        const gnViews = Number(s.stats?.pageviews) || 0;
        const bestPlays = Math.max(scPlays, gnViews);
        const dur = scClean?.duration || (scRaw?.duration ? Math.round(scRaw.duration / 1000) : 160);
        tracks.push({
          id: scClean?.id ? String(scClean.id) : `gn_${s.id}`,
          title: s.title,
          artist: s.primary_artist?.name || resolvedName,
          duration: dur,
          durationMs: dur * 1000,
          thumbnail: cover,
          cover: cover,
          playCount: bestPlays > 0 ? bestPlays : undefined,
          playsText: bestPlays > 0 ? bestPlays.toLocaleString('en-US') : undefined,
          url: scClean?.url || scRaw?.permalink_url || '',
          searchQuery: `${s.primary_artist?.name || resolvedName} - ${s.title}`,
          platform: (scClean?.url || scRaw?.permalink_url) ? 'soundcloud' : 'ytmusic',
          fromGenius: true,
          isCached: false,
          isExplicit: isTextExplicit(s.title)
        });
      }
    } catch (_) {}

     
    for (const rawSc of scRawCollection) {
      if (!rawSc || !rawSc.title) continue;
      const scArtist = (rawSc.user && (rawSc.user.username || rawSc.user.name)) || '';
      const parsed = parseSmartArtistAndTitle(rawSc.title, scArtist);
      if (!matchesTargetArtist(parsed.artist, parsed.title) && !matchesTargetArtist(scArtist, rawSc.title)) continue;
      const cTitle = cleanTitleForMatching(parsed.title);
      if (!cTitle || existingNormTitles.has(cTitle)) continue;
      existingNormTitles.add(cTitle);
      const cover = rawSc.artwork_url ? rawSc.artwork_url.replace('-large', '-t500x500') : (avatar || '');
      const plays = Number(rawSc.playback_count) || 0;
      const dur = Math.round((rawSc.duration || 160000) / 1000);
      tracks.push({
        id: String(rawSc.id),
        title: parsed.title,
        artist: resolvedName,
        duration: dur,
        durationMs: dur * 1000,
        thumbnail: cover,
        cover: cover,
        playCount: plays > 0 ? plays : undefined,
        playsText: plays > 0 ? plays.toLocaleString('en-US') : undefined,
        url: normalizeSoundCloudUrl(rawSc.permalink_url || ''),
        searchQuery: `${resolvedName} - ${parsed.title}`,
        platform: 'soundcloud',
        isCached: false,
        isExplicit: isTextExplicit(parsed.title)
      });
    }

     
    if (tracks.length < 10) {
      try {
        const lfmTopUrl = `https://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist=${encodeURIComponent(cleanName)}&api_key=4cb074e4b8ec4ee9ad3eb37d6f7eb240&format=json&limit=25`;
        const lfmTopData = await httpGetJson(lfmTopUrl, 4000);
        const lfmList = lfmTopData?.toptracks?.track;
        const arr = Array.isArray(lfmList) ? lfmList : (lfmList ? [lfmList] : []);
        for (const item of arr) {
          if (!item || !item.name) continue;
          const artName = item.artist?.name || resolvedName;
          if (!matchesTargetArtist(artName, item.name)) continue;
          const cTitle = cleanTitleForMatching(item.name);
          if (!cTitle || existingNormTitles.has(cTitle)) continue;
          existingNormTitles.add(cTitle);
          const scMatch = findScMatch(item.name);
          const scRaw = scMatch?.rawHit;
          const scClean = scMatch?.cleanHit;
          const imgs = Array.isArray(item.image) ? item.image : [];
          const rawImg = (imgs.find(x => x.size === 'extralarge') || imgs[imgs.length - 1])?.['#text'] || '';
          const scCover = scRaw?.artwork_url ? scRaw.artwork_url.replace('-large', '-t500x500') : '';
          const validImg = (rawImg && !rawImg.includes('2a96cbd8b46e442fc41c2b86b821562f')) ? rawImg : (scCover || avatar || '');
          const playcount = Math.max(Number(scRaw?.playback_count) || 0, parseInt(item.playcount || '0', 10));
          const dur = scClean?.duration || (Number(item.duration) > 0 ? Number(item.duration) : 180);
          tracks.push({
            id: scClean?.id ? String(scClean.id) : `lfm_${crypto.createHash('md5').update(artName + '::' + item.name).digest('hex').slice(0, 10)}`,
            title: item.name,
            artist: artName,
            duration: dur,
            durationMs: dur * 1000,
            thumbnail: validImg,
            cover: validImg,
            playCount: playcount > 0 ? playcount : undefined,
            playsText: playcount > 0 ? playcount.toLocaleString('en-US') : undefined,
            url: scClean?.url || scRaw?.permalink_url || '',
            searchQuery: `${artName} - ${item.name}`,
            platform: (scClean?.url || scRaw?.permalink_url) ? 'soundcloud' : 'ytmusic',
            isCached: false,
            isExplicit: isTextExplicit(item.name)
          });
        }
      } catch (_) {}
    }
  }

  if (geniusArt && geniusArt.banner) {
    banner = geniusArt.banner;
  }
  if (!avatar && geniusArt && geniusArt.avatar) {
    avatar = geniusArt.avatar;
  }

  bio = await fetchMusicBio(cleanName, geniusArt?.id);

  try {
    const lfmUrl = `https://ws.audioscrobbler.com/2.0/?method=artist.getinfo&artist=${encodeURIComponent(cleanName)}&api_key=4cb074e4b8ec4ee9ad3eb37d6f7eb240&format=json`;
    const lfmData = await httpGetJson(lfmUrl, 4000);
    if (lfmData && lfmData.artist) {
      const lfmListeners = parseInt(lfmData.artist.stats?.listeners || '0', 10);
      if (lfmListeners > 0) {
        fansCount = Math.max(fansCount, lfmListeners);
        monthlyListeners = `${lfmListeners.toLocaleString()} monthly listeners`;
      }
    }
  } catch (_) {}

  if (fansCount > 12000 || (tracks && tracks.length >= 5)) {
    isVerified = true;
    isKnownArtist = true;
  }

  try {
    const fetchDisambiguatedItunesAlbums = async () => {
      if (!hintTrack) return [];
      const cleanHint = cleanTitleForMatching(hintTrack);
      const itSongData = await fetchItunesJson(`https://itunes.apple.com/search?term=${encodeURIComponent(cleanName + ' ' + hintTrack)}&entity=song&limit=15`).catch(() => null);
      const songResults = Array.isArray(itSongData?.results) ? itSongData.results : [];
      const matchedSong = songResults.find(r => {
        const cTit = cleanTitleForMatching(r?.trackName || '');
        const cArt = r?.artistName || '';
        return r?.artistId && cTit && cleanHint && (cTit === cleanHint || cTit.includes(cleanHint) || cleanHint.includes(cTit)) && (norm(cArt) === normClean || normTranslit(cArt) === normTranslit(cleanName));
      });
      if (!matchedSong || !matchedSong.artistId) return [];
      const lookupData = await fetchItunesJson(`https://itunes.apple.com/lookup?id=${encodeURIComponent(matchedSong.artistId)}&entity=album&limit=40`).catch(() => null);
      const colls = Array.isArray(lookupData?.results) ? lookupData.results : [];
      return colls
        .filter(c => c && c.wrapperType === 'collection' && c.collectionName && (c.trackCount || 0) >= 2 && !/\s-\s*Single$/i.test(c.collectionName))
        .map(c => ({
          id: String(c.collectionId),
          title: c.collectionName,
          artist: c.artistName || resolvedName,
          cover: upgradeArtworkUrl(c.artworkUrl100 || ''),
          year: c.releaseDate ? c.releaseDate.slice(0, 4) : '',
          trackCount: c.trackCount || 0,
          recordType: 'album',
          source: 'itunes'
        }));
    };

    const [geniusAlbums, extraAlbums, lfmTopData] = await Promise.all([
      (!hintTrack || geniusArt?.id) ? fetchGeniusArtistAlbums(resolvedName || cleanName, geniusArt?.id).catch(() => []) : Promise.resolve([]),
      hintTrack ? fetchDisambiguatedItunesAlbums().catch(() => []) : (albums.length === 0 ? fetchArchivedAlbums(resolvedName || cleanName).catch(() => []) : Promise.resolve([])),
      httpGetJson(`https://ws.audioscrobbler.com/2.0/?method=artist.gettoptracks&artist=${encodeURIComponent(cleanName)}&api_key=4cb074e4b8ec4ee9ad3eb37d6f7eb240&format=json&limit=50`, 4000).catch(() => null)
    ]);

    const existingTitles = new Set(albums.map(a => (a.title || '').toLowerCase().replace(/[^a-z0-9а-яё]/gi, '').trim()));
    for (const galb of [...(extraAlbums || []), ...(geniusAlbums || [])]) {
      const normT = (galb.title || '').toLowerCase().replace(/[^a-z0-9а-яё]/gi, '').trim();
      if (normT && !existingTitles.has(normT)) {
        existingTitles.add(normT);
        albums.push(galb);
      }
    }

    const lfmPlaysMap = new Map();
    const lfmTrackList = lfmTopData?.toptracks?.track;
    const lfmArr = Array.isArray(lfmTrackList) ? lfmTrackList : (lfmTrackList ? [lfmTrackList] : []);
    for (const lt of lfmArr) {
      if (lt && lt.name && lt.playcount) {
        const ct = cleanTitleForMatching(lt.name);
        const cnt = parseInt(lt.playcount, 10) || 0;
        if (ct && cnt > 0) lfmPlaysMap.set(ct, Math.max(lfmPlaysMap.get(ct) || 0, cnt));
      }
    }

    tracks.forEach((t, idx) => {
      const ct = cleanTitleForMatching(t.title);
      const lfmCnt = ct ? (lfmPlaysMap.get(ct) || 0) : 0;
      const curCnt = Number(t.playCount || t.plays || t.listeners || 0);
      const best = Math.max(curCnt, lfmCnt);
      if (best > 0) {
        t.playCount = best;
        t.playsText = best.toLocaleString('en-US');
      } else if (!t.playCount) {
        t._origOrder = idx;
      }
    });

    tracks.sort((a, b) => {
      const pa = Number(a.playCount || a.plays || a.listeners || 0);
      const pb = Number(b.playCount || b.plays || b.listeners || 0);
      if (pb !== pa) return pb - pa;
      return (a._origOrder ?? 0) - (b._origOrder ?? 0);
    });
  } catch (_) {}

  const lfmPhotos = await fetchLastFmArtistPhotos(resolvedName || cleanName).catch(() => []);
  let uniqueBanners = [];
  if (lfmPhotos.length > 0) {
    uniqueBanners = lfmPhotos;
  } else {
    const singleFallback = geniusArt?.banner || banner || avatar || '';
    if (singleFallback) uniqueBanners = [singleFallback];
  }

  if (!avatar && lfmPhotos.length > 0) {
    avatar = lfmPhotos[0];
  }
  if (!avatar) {
    try {
      const dzFallback = await httpGetJson(`https://api.deezer.com/search/artist?q=${encodeURIComponent(cleanName)}&limit=5`, 3500);
      const dzCand = Array.isArray(dzFallback?.data)
        ? dzFallback.data.find(a => a && (a.picture_xl || a.picture_big) && !/\/images\/artist\/\/|default/i.test(a.picture_xl || a.picture_big || ''))
        : null;
      if (dzCand) avatar = upgradeArtworkUrl(dzCand.picture_xl || dzCand.picture_big || dzCand.picture_medium || '');
    } catch (_) {}
  }

  const slicedTracks = tracks.slice(0, 100);
  hydrateSavedIdsOnTracks(slicedTracks);
  enqueueShadowIdHydration(slicedTracks, async (t) => {
    const q = `${t.artist || ''} - ${t.title || ''}`.trim();
    const hits = await searchYtmTracks(q, 2).catch(() => []);
    return hits && hits[0] ? hits[0] : null;
  }, 6);

  const result = {
    name: resolvedName,
    bio: (bio || '').trim(),
    avatar: avatar || (lfmPhotos[0] || ''),
    banner: uniqueBanners[0] || '',
    banners: uniqueBanners,
    albums: albums,
    isVerified: isVerified,
    isKnownArtist: isKnownArtist,
    fans: fansCount,
    monthlyListeners: monthlyListeners,
    tracks: slicedTracks
  };

  artistCache.set(cacheKey, result);
  boundMap(artistCache, 35);
  return result;
}


module.exports = {
  initArtistController,
  upgradeArtworkUrl,
  fetchItunesArtistAlbums,
  fetchGeniusArtistArt,
  fetchMusicBio,
  fetchGeniusArtistAlbums,
  fetchArchivedAlbums,
  fetchLastFmArtistPhotos,
  fetchArtistInfo,
  artistCache
};

/* ==========================================================================
   LOGOS MULTIVERSE - MULTI-TRANSLATION BIBLE AUDIO SERVICE (KinhThanh.com)
   Resolves authentic human-narrated chapter MP3s + real per-verse timings
   for 14 matching Bible translations via /api/bible_audio with local cache
   and graceful fallbacks to legacy BTT Studio HD / Web Speech TTS.
   ========================================================================== */

import { getChapterAudioUrl } from './portal-data.js';

export const NT_BOOK_IDS = new Set([
  'MAT', 'MRK', 'LUK', 'JHN', 'ACT',
  'ROM', '1CO', '2CO', 'GAL', 'EPH',
  'PHP', 'COL', '1TH', '2TH', '1TI',
  '2TI', 'TIT', 'PHM', 'HEB', 'JAS',
  '1PE', '2PE', '1JN', '2JN', '3JN',
  'JUD', 'REV'
]);

export const KINHTHANH_AUDIO_VERSIONS = [
  { id: 'BTT', ktCode: 'VIE1925', shortLabel: 'BTT 1925', label: 'Bản Truyền Thống 1925', category: 'Tiếng Việt', scope: 'all', hasTimings: true },
  { id: 'KTHD', ktCode: 'OVCB', shortLabel: 'KTHD', label: 'Kinh Thánh Hiện Đại (KTHD)', category: 'Tiếng Việt', scope: 'all', hasTimings: true },
  { id: 'BTHD', ktCode: 'VIE2010', shortLabel: 'BTHD 2010', label: 'Bản Truyền Thống Hiệu Đính 2010', category: 'Tiếng Việt', scope: 'all', hasTimings: true },
  { id: 'BDM', ktCode: 'NVB', shortLabel: 'BDM 2002', label: 'Bản Dịch Mới 2002', category: 'Tiếng Việt', scope: 'all', hasTimings: true },
  { id: 'CGKPV', ktCode: 'KTCG', shortLabel: 'CGKPV', label: 'Bản Công Giáo (CGKPV)', category: 'Tiếng Việt', scope: 'all', hasTimings: true },
  { id: 'JARAI', ktCode: 'JBSV', shortLabel: 'Gia-rai', label: 'Hră Ơi Adai Pơhiăp 2016 (Gia-rai)', category: 'Sắc Tộc', scope: 'all', hasTimings: true },
  { id: 'HMONG_W', ktCode: 'HWB', shortLabel: 'H’Mông Trắng', label: 'Vajtswv Txojlus (H’Mông Trắng)', category: 'Sắc Tộc', scope: 'all', hasTimings: true },
  { id: 'DAO', ktCode: 'IUMINR', shortLabel: 'Dao', label: 'Ging-Sou (Tiếng Dao / Iu Mien)', category: 'Sắc Tộc', scope: 'all', hasTimings: true },
  { id: 'EDE', ktCode: 'RRB', shortLabel: 'Ê-đê (TƯ)', label: 'Klei Aê Diê Blŭ 2015 (Ê-đê — Tân Ước)', category: 'Sắc Tộc', scope: 'nt', hasTimings: true },
  { id: 'BRU', ktCode: 'BRU', shortLabel: 'Bru (TƯ)', label: 'Parnai Yiang Sursĩ (Bru-Vân Kiều — Tân Ước)', category: 'Sắc Tộc', scope: 'nt', hasTimings: true },
  { id: 'NKJV', ktCode: 'NKJV', shortLabel: 'NKJV', label: 'New King James Version (NKJV)', category: 'Quốc Tế', scope: 'all', hasTimings: false },
  { id: 'NIV', ktCode: 'NIV', shortLabel: 'NIV', label: 'New International Version (NIV)', category: 'Quốc Tế', scope: 'all', hasTimings: false },
  { id: 'RCUV', ktCode: 'RCUV', shortLabel: 'RCUV', label: '和合本修訂版 (Hoa Phồn Thể)', category: 'Quốc Tế', scope: 'all', hasTimings: false },
  { id: 'RCUVSS', ktCode: 'RCUVSS', shortLabel: 'RCUVSS', label: '和合本修订版 (Hoa Giản Thể)', category: 'Quốc Tế', scope: 'all', hasTimings: false }
];

const AUDIO_VERSION_MAP = new Map(KINHTHANH_AUDIO_VERSIONS.map(v => [v.id, v]));

const VERSION_ALIASES = {
  VI1934: 'BTT',
  RVV11: 'BTHD',
  NVB: 'BDM',
  RRB: 'EDE',
  JBSV: 'JARAI',
  HMOWSV: 'HMONG_W',
  IUMINR: 'DAO',
  VIE1925: 'BTT',
  OVCB: 'KTHD',
  VIE2010: 'BTHD',
  KTCG: 'CGKPV',
  HWB: 'HMONG_W'
};

export const TTS_FALLBACK_LANG = {
  BTT: 'vi-VN',
  KTHD: 'vi-VN',
  BTHD: 'vi-VN',
  BDM: 'vi-VN',
  CGKPV: 'vi-VN',
  BD2011: 'vi-VN',
  BPT: 'vi-VN',
  BDY: 'vi-VN',
  CSB: 'en-US',
  NKJV: 'en-US',
  NIV: 'en-US',
  KJV: 'en-US',
  ESV: 'en-US',
  RCUV: 'zh-TW',
  RCUVSS: 'zh-CN',
  HMONG_B: null,
  MNONG: null,
  EDE: null,
  BRU: null,
  JARAI: null,
  HMONG_W: null,
  DAO: null
};

const CACHE_STORAGE_KEY = 'logos_kt_audio_cache_v1';
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 250;
const memoryCache = new Map();

export function normalizeAudioVersionId(versionId) {
  const clean = String(versionId || '').trim().toUpperCase();
  if (!clean) return 'BTT';
  return VERSION_ALIASES[clean] || clean;
}

export function getAudioVersionMeta(versionId) {
  const canon = normalizeAudioVersionId(versionId);
  return AUDIO_VERSION_MAP.get(canon) || null;
}

export function hasKinhthanhAudio(versionId, bookId = null) {
  const meta = getAudioVersionMeta(versionId);
  if (!meta) return false;
  if (bookId && meta.scope === 'nt') {
    return NT_BOOK_IDS.has(String(bookId).trim().toUpperCase());
  }
  return true;
}

export function buildRealVerseTimingMap(timingsObj, verses = [], duration = 0) {
  if (!timingsObj || typeof timingsObj !== 'object') return [];

  const entries = Object.entries(timingsObj)
    .map(([k, v]) => ({
      verseNum: parseInt(k, 10),
      startTime: Number(v)
    }))
    .filter(item => Number.isFinite(item.verseNum) && item.verseNum > 0 && Number.isFinite(item.startTime) && item.startTime >= 0)
    .sort((a, b) => a.verseNum - b.verseNum);

  if (!entries.length) return [];

  const validVerseSet = Array.isArray(verses) && verses.length > 0
    ? new Set(verses.map(v => parseInt(v.verse_num, 10)).filter(n => n > 0))
    : null;

  const filtered = validVerseSet
    ? entries.filter(e => validVerseSet.has(e.verseNum))
    : entries;

  const source = filtered.length > 0 ? filtered : entries;
  const totalDur = Number.isFinite(duration) && duration > 0 ? duration : 0;

  return source.map((item, idx) => {
    const startTime = Math.round(item.startTime * 100) / 100;
    const nextStart = idx < source.length - 1 ? source[idx + 1].startTime : 0;
    const rawEnd = idx < source.length - 1
      ? Math.max(startTime + 0.25, nextStart)
      : Math.max(startTime + 2, totalDur || startTime + 10);
    const endTime = Math.round(rawEnd * 100) / 100;
    return {
      verseNum: item.verseNum,
      startTime,
      endTime,
      duration: Math.round(Math.max(0.25, endTime - startTime) * 100) / 100
    };
  });
}

function readPersistentCache() {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writePersistentCache(cacheObj) {
  if (typeof localStorage === 'undefined') return;
  try {
    const keys = Object.keys(cacheObj);
    if (keys.length > CACHE_MAX_ENTRIES) {
      keys
        .sort((a, b) => (cacheObj[a]?.savedAt || 0) - (cacheObj[b]?.savedAt || 0))
        .slice(0, keys.length - CACHE_MAX_ENTRIES)
        .forEach(k => delete cacheObj[k]);
    }
    localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(cacheObj));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function getCachedAudio(cacheKey) {
  const now = Date.now();
  const mem = memoryCache.get(cacheKey);
  if (mem && (now - mem.savedAt) < CACHE_TTL_MS) {
    return mem.value;
  }
  const store = readPersistentCache();
  const item = store[cacheKey];
  if (item && (now - (item.savedAt || 0)) < CACHE_TTL_MS && item.value) {
    memoryCache.set(cacheKey, item);
    return item.value;
  }
  return null;
}

function setCachedAudio(cacheKey, value) {
  const record = { savedAt: Date.now(), value };
  memoryCache.set(cacheKey, record);
  const store = readPersistentCache();
  store[cacheKey] = record;
  writePersistentCache(store);
}

export function clearAudioCache() {
  memoryCache.clear();
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.removeItem(CACHE_STORAGE_KEY);
    } catch {
      // ignore
    }
  }
}

export async function resolveChapterAudio(versionId, bookId, chapterNum, options = {}) {
  const vId = normalizeAudioVersionId(versionId);
  const bId = String(bookId || 'GEN').trim().toUpperCase();
  const ch = parseInt(chapterNum, 10) || 1;
  const meta = getAudioVersionMeta(vId);
  const label = options.label || meta?.label || vId;
  const fetchFn = options.fetchFn || (typeof fetch === 'function' ? fetch : null);

  if (!meta) {
    const ttsLang = TTS_FALLBACK_LANG[vId] ?? null;
    if (ttsLang) {
      return {
        mode: 'tts',
        lang: ttsLang,
        versionId: vId,
        label,
        source: 'webspeech'
      };
    }
    return {
      mode: 'unavailable',
      reason: 'no_audio_recording',
      versionId: vId,
      label
    };
  }

  if (meta.scope === 'nt' && !NT_BOOK_IDS.has(bId)) {
    return {
      mode: 'unavailable',
      reason: 'nt_only',
      versionId: vId,
      label: meta.label,
      ktCode: meta.ktCode
    };
  }

  const cacheKey = `${vId}:${bId}:${ch}`;
  if (!options.bypassCache) {
    const cached = getCachedAudio(cacheKey);
    if (cached) return cached;
  }

  if (fetchFn) {
    const apiUrl = `/api/bible_audio?version=${encodeURIComponent(vId)}&book=${encodeURIComponent(bId)}&chapter=${ch}`;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 12000) : null;
    try {
      const resp = await fetchFn(apiUrl, controller ? { signal: controller.signal } : undefined);
      if (resp && resp.ok) {
        const data = await resp.json();
        if (data && data.ok && data.available && data.audio_url) {
          const resolved = {
            mode: 'mp3',
            url: data.audio_url,
            nextAudioUrl: data.next_audio_url || null,
            timings: data.timings || null,
            source: 'kinhthanh.com',
            versionId: vId,
            ktCode: meta.ktCode,
            label: meta.label
          };
          setCachedAudio(cacheKey, resolved);
          return resolved;
        }
        if (data && data.ok && !data.available) {
          const ttsLang = TTS_FALLBACK_LANG[vId] ?? null;
          if (ttsLang) {
            return {
              mode: 'tts',
              lang: ttsLang,
              reason: data.reason || 'chapter_audio_missing',
              versionId: vId,
              label: meta.label,
              ktCode: meta.ktCode,
              source: 'webspeech'
            };
          }
          return {
            mode: 'unavailable',
            reason: data.reason || 'chapter_audio_missing',
            versionId: vId,
            label: meta.label,
            ktCode: meta.ktCode
          };
        }
      }
    } catch {
      // Fall through to offline/static fallback below
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  // Fallback when /api/bible_audio is unreachable (e.g., local static server)
  if (vId === 'BTT') {
    const legacyUrl = getChapterAudioUrl(bId, ch);
    if (legacyUrl) {
      return {
        mode: 'mp3',
        url: legacyUrl,
        nextAudioUrl: null,
        timings: null,
        source: 'wordproaudio',
        versionId: 'BTT',
        ktCode: meta.ktCode,
        label: meta.label,
        apiFallback: true
      };
    }
  }

  const fallbackTtsLang = TTS_FALLBACK_LANG[vId] ?? null;
  if (fallbackTtsLang && ['KTHD', 'BTHD', 'BDM', 'CGKPV', 'NKJV', 'NIV'].includes(vId)) {
    return {
      mode: 'tts',
      lang: fallbackTtsLang,
      versionId: vId,
      label: meta.label,
      source: 'webspeech',
      apiFallback: true
    };
  }

  return {
    mode: 'unavailable',
    reason: 'api_unreachable',
    versionId: vId,
    label: meta.label,
    ktCode: meta.ktCode
  };
}

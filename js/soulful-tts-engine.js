/* ==========================================================================
   LOGOS MULTIVERSE - SOULFUL NEURAL TTS & EXPRESSIVE PROSODY ENGINE (v4.8.0)
   - True Neural Voices (NamMinhNeural / HoaiMyNeural) via /api/tts on Vercel
   - Context-aware emotional phrasing (headings, Scripture quotes, questions,
     exclamations) with organic human breathing pauses between phrases
   - Web Audio API Studio Mastering Chain (Warm Radio EQ + Gentle Compressor)
   - Gapless prefetch queue for zero stutter between sentences/paragraphs
   - Seamless Web Speech API fallback when offline or on static local servers
   ========================================================================== */

export const SOULFUL_VOICE_PROFILES = {
  alden: {
    id: 'alden',
    shortLabel: 'Giọng ALDEN Studio',
    badgeHtml: '<i class="fa-solid fa-microphone"></i> Giọng ALDEN Studio',
    statusLabel: 'ALDEN Studio (Trầm Sâu Tự Sự)',
    desc: 'Giọng nam trầm sâu, khoan thai như đài Radio Sách Nói',
    gender: 'male',
    webPitch: 0.84,
    webRateFactor: 0.90,
    warmGainDb: 3.4,
    warmFreq: 155,
    presenceGainDb: 1.6,
    deEssDb: -1.0
  },
  namminh: {
    id: 'namminh',
    shortLabel: 'Giọng Nam Trầm (Nam Minh)',
    badgeHtml: '<i class="fa-solid fa-volume-high"></i> Giọng Nam Trầm',
    statusLabel: 'Nam Minh Neural (Nam Trầm Đĩnh Đạc)',
    desc: 'Giọng nam trầm ấm, dõng dạc, chuẩn mực truyền cảm',
    gender: 'male',
    webPitch: 0.90,
    webRateFactor: 0.95,
    warmGainDb: 2.4,
    warmFreq: 165,
    presenceGainDb: 1.5,
    deEssDb: -0.8
  },
  hoaimy: {
    id: 'hoaimy',
    shortLabel: 'Giọng Nữ Truyền Cảm (Hoài My)',
    badgeHtml: '<i class="fa-solid fa-feather-pointed"></i> Giọng Nữ Truyền Cảm',
    statusLabel: 'Hoài My Neural (Nữ Truyền Cảm)',
    desc: 'Giọng nữ dịu êm, ấm áp, mượt mà giàu cảm xúc',
    gender: 'female',
    webPitch: 0.96,
    webRateFactor: 0.94,
    warmGainDb: 2.2,
    warmFreq: 185,
    presenceGainDb: 1.2,
    deEssDb: -1.8
  },
  hoaimy_soft: {
    id: 'hoaimy_soft',
    shortLabel: 'Giọng Nữ Tĩnh Nguyện',
    badgeHtml: '<i class="fa-solid fa-moon"></i> Giọng Nữ Tĩnh Nguyện',
    statusLabel: 'Hoài My Tĩnh Nguyện (Chậm Sâu Lắng)',
    desc: 'Giọng nữ chậm rãi, sâu lắng, phù hợp suy gẫm buổi tối',
    gender: 'female',
    webPitch: 0.93,
    webRateFactor: 0.87,
    warmGainDb: 2.8,
    warmFreq: 180,
    presenceGainDb: 1.0,
    deEssDb: -2.2
  }
};

export function getVoiceProfile(voiceId) {
  return SOULFUL_VOICE_PROFILES[voiceId] || SOULFUL_VOICE_PROFILES.alden;
}

/**
 * Split a normalized paragraph into expressive phrases with emotional mood
 * and natural breathing pause durations so narration sounds soulful, never robotic.
 */
export function segmentParagraphIntoSoulfulPhrases(text, tagName = 'P') {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  const upperTag = (tagName || 'P').toUpperCase();
  const isHeading = /^H[1-6]$/.test(upperTag);
  const isBlockquote = upperTag === 'BLOCKQUOTE';

  if (isHeading) {
    return [{
      text: clean,
      mood: 'heading',
      pauseAfterMs: 620
    }];
  }

  // Split by sentence-ending punctuation while preserving punctuation marks
  const rawSentences = clean
    .split(/(?<=[.?!…;])\s+(?=[^\s])/)
    .map(s => s.trim())
    .filter(Boolean);

  // Merge very short fragments (< 45 chars) with neighbor unless question/exclamation,
  // and split overly long sentences (> 260 chars) gently at commas/colons.
  const chunks = [];
  for (const sent of rawSentences) {
    if (sent.length <= 260) {
      if (chunks.length > 0 && chunks[chunks.length - 1].length < 48 && !/[?!]$/.test(chunks[chunks.length - 1]) && (chunks[chunks.length - 1].length + sent.length) < 220) {
        chunks[chunks.length - 1] += ' ' + sent;
      } else {
        chunks.push(sent);
      }
    } else {
      // Gently break long sentence at clause boundaries (, : —)
      const subParts = sent.split(/(?<=[,:—–])\s+/);
      let buf = '';
      for (const part of subParts) {
        if ((buf.length + part.length) > 220 && buf.length >= 60) {
          chunks.push(buf.trim());
          buf = part;
        } else {
          buf = buf ? `${buf} ${part}` : part;
        }
      }
      if (buf.trim()) chunks.push(buf.trim());
    }
  }

  return chunks.map((chunk, idx) => {
    const isLast = idx === chunks.length - 1;
    let mood = isBlockquote ? 'quote' : 'normal';
    let pauseAfterMs = isLast ? 520 : 270;

    if (chunk.endsWith('?')) {
      mood = 'question';
      pauseAfterMs = isLast ? 620 : 480;
    } else if (chunk.endsWith('!')) {
      mood = 'exclaim';
      pauseAfterMs = isLast ? 560 : 400;
    } else if (isBlockquote || /[“"«].+[”"»]/.test(chunk)) {
      mood = 'quote';
      pauseAfterMs = isLast ? 560 : 340;
    } else if (chunk.length > 150) {
      pauseAfterMs = isLast ? 540 : 340;
    }

    return { text: chunk, mood, pauseAfterMs };
  });
}

export class SoulfulTTSEngine {
  constructor() {
    this.sessionId = 0;
    this.audioEl = null;
    this.audioCtx = null;
    this.mediaSource = null;
    this.warmFilter = null;
    this.presenceFilter = null;
    this.deEssFilter = null;
    this.compressor = null;
    this.blobCache = new Map(); // cacheKey -> objectURL
    this.inflight = new Map();  // cacheKey -> Promise<objectURL|null>
    this.pauseTimer = null;
    this.neuralAvailable = null; // null = untested, true = /api/tts live, false = fallback Web Speech
    this.isPaused = false;
    this.activeAbort = null;
    this._voicesReadyPromise = null;
  }

  ensureVoicesLoaded() {
    if (typeof window === 'undefined' || !window.speechSynthesis) return Promise.resolve([]);
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) return Promise.resolve(list);
    if (!this._voicesReadyPromise) {
      this._voicesReadyPromise = new Promise(resolve => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          resolve(window.speechSynthesis.getVoices() || []);
        };
        try {
          window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
        } catch (e) {}
        setTimeout(finish, 450);
      });
    }
    return this._voicesReadyPromise;
  }

  initMasteringChain(audioEl, profile) {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    try {
      if (!this.audioCtx) {
        this.audioCtx = new AudioCtx();
        this.mediaSource = this.audioCtx.createMediaElementSource(audioEl);

        // 1. Radio Warmth Low-Shelf Filter
        this.warmFilter = this.audioCtx.createBiquadFilter();
        this.warmFilter.type = 'lowshelf';
        this.warmFilter.frequency.value = 160;
        this.warmFilter.gain.value = 2.6;

        // 2. Vocal Intimacy & Breath Clarity Presence Peak
        this.presenceFilter = this.audioCtx.createBiquadFilter();
        this.presenceFilter.type = 'peaking';
        this.presenceFilter.frequency.value = 2750;
        this.presenceFilter.Q.value = 1.1;
        this.presenceFilter.gain.value = 1.4;

        // 3. Silky High-Shelf De-esser (eliminates harsh sibilance)
        this.deEssFilter = this.audioCtx.createBiquadFilter();
        this.deEssFilter.type = 'highshelf';
        this.deEssFilter.frequency.value = 6200;
        this.deEssFilter.gain.value = -1.2;

        // 4. Gentle Broadcast Compressor for even, comforting volume
        this.compressor = this.audioCtx.createDynamicsCompressor();
        this.compressor.threshold.value = -18;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 2.8;
        this.compressor.attack.value = 0.015;
        this.compressor.release.value = 0.22;

        this.mediaSource.connect(this.warmFilter);
        this.warmFilter.connect(this.presenceFilter);
        this.presenceFilter.connect(this.deEssFilter);
        this.deEssFilter.connect(this.compressor);
        this.compressor.connect(this.audioCtx.destination);
      }

      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }

      if (profile) {
        this.warmFilter.frequency.value = profile.warmFreq || 160;
        this.warmFilter.gain.value = profile.warmGainDb ?? 2.5;
        this.presenceFilter.gain.value = profile.presenceGainDb ?? 1.4;
        this.deEssFilter.gain.value = profile.deEssDb ?? -1.2;
      }
    } catch (err) {
      // Safe fallback: plays directly without Web Audio EQ if browser restricts AudioContext
      console.warn('Studio mastering chain skipped:', err);
    }
  }

  getAudioElement() {
    if (typeof document === 'undefined') return null;
    if (!this.audioEl) {
      let el = document.getElementById('logos-soulful-tts-audio');
      if (!el) {
        el = document.createElement('audio');
        el.id = 'logos-soulful-tts-audio';
        el.preload = 'auto';
        el.crossOrigin = 'anonymous';
        document.body.appendChild(el);
      }
      this.audioEl = el;
    }
    return this.audioEl;
  }

  makeCacheKey(text, voiceId, mood, speed) {
    return `${voiceId}|${mood}|${Number(speed).toFixed(2)}|${text}`;
  }

  async fetchNeuralPhraseUrl(text, voiceId, mood = 'normal', speed = 1.0, signal = null) {
    if (this.neuralAvailable === false) return null;
    const key = this.makeCacheKey(text, voiceId, mood, speed);
    if (this.blobCache.has(key)) return this.blobCache.get(key);
    if (this.inflight.has(key)) return this.inflight.get(key);

    const promise = (async () => {
      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, voice: voiceId, mood, speed }),
          signal
        });
        const cType = (res.headers.get('content-type') || '').toLowerCase();
        if (!res.ok || !cType.includes('audio')) {
          if (res.status === 404 || res.status === 405 || cType.includes('text/html')) {
            // Local static python server without Vercel serverless API -> remember fallback
            this.neuralAvailable = false;
          }
          return null;
        }
        const blob = await res.blob();
        if (!blob || blob.size < 400) return null;
        this.neuralAvailable = true;
        const url = URL.createObjectURL(blob);
        // Bound RAM cache to 45 phrases
        if (this.blobCache.size > 45) {
          const oldestKey = this.blobCache.keys().next().value;
          const oldUrl = this.blobCache.get(oldestKey);
          try { URL.revokeObjectURL(oldUrl); } catch (e) {}
          this.blobCache.delete(oldestKey);
        }
        this.blobCache.set(key, url);
        return url;
      } catch (err) {
        if (err && err.name === 'AbortError') return null;
        return null;
      } finally {
        this.inflight.delete(key);
      }
    })();

    this.inflight.set(key, promise);
    return promise;
  }

  prefetchPhrases(phrases, voiceId, speed = 1.0) {
    if (this.neuralAvailable === false || !Array.isArray(phrases)) return;
    phrases.slice(0, 2).forEach(p => {
      if (p && p.text) {
        this.fetchNeuralPhraseUrl(p.text, voiceId, p.mood || 'normal', speed).catch(() => {});
      }
    });
  }

  stop() {
    this.sessionId++;
    this.isPaused = false;
    if (this.pauseTimer) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.activeAbort) {
      try { this.activeAbort.abort(); } catch (e) {}
      this.activeAbort = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.onended = null;
        this.audioEl.onerror = null;
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
      } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      try { window.speechSynthesis.cancel(); } catch (e) {}
    }
  }

  pause() {
    this.isPaused = true;
    if (this.pauseTimer) {
      clearTimeout(this.pauseTimer);
      this.pauseTimer = null;
    }
    if (this.audioEl && !this.audioEl.paused) {
      try { this.audioEl.pause(); } catch (e) {}
    }
    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.speaking) {
      try { window.speechSynthesis.pause(); } catch (e) {}
    }
  }

  resume() {
    this.isPaused = false;
    if (this.audioEl && this.audioEl.src && this.audioEl.paused && this.audioEl.currentTime > 0 && !this.audioEl.ended) {
      this.audioEl.play().catch(() => {});
      return true;
    }
    if (typeof window !== 'undefined' && window.speechSynthesis && window.speechSynthesis.paused) {
      try { window.speechSynthesis.resume(); } catch (e) {}
      return true;
    }
    return false;
  }

  setLivePlaybackRate(speed) {
    if (this.audioEl && !this.audioEl.paused) {
      // Neural audio already baked speed, so adjust lightly only if live speed changes mid-phrase
      try { this.audioEl.playbackRate = Math.max(0.75, Math.min(1.5, speed)); } catch (e) {}
    }
  }

  /**
   * Speak a sequence of expressive phrases for 1 paragraph.
   * Uses Vercel Neural TTS (/api/tts) + Studio Warmth EQ first,
   * falling back automatically to expressive Web Speech API if offline.
   */
  async speakPhrases({ phrases, voiceId = 'alden', speed = 1.0, nextParagraphPhrases = [], onEngineMode, onFinished }) {
    const mySession = ++this.sessionId;
    this.isPaused = false;
    const profile = getVoiceProfile(voiceId);

    if (!phrases || phrases.length === 0) {
      if (onFinished) onFinished();
      return;
    }

    for (let i = 0; i < phrases.length; i++) {
      if (this.sessionId !== mySession) return;

      const phrase = phrases[i];
      // Prefetch next phrase(s) so transitions are completely gapless
      const lookahead = phrases.slice(i + 1, i + 3);
      if (lookahead.length < 2 && nextParagraphPhrases && nextParagraphPhrases.length > 0) {
        lookahead.push(...nextParagraphPhrases.slice(0, 2 - lookahead.length));
      }
      this.prefetchPhrases(lookahead, voiceId, speed);

      const playedNeural = await this._playSinglePhraseNeural(phrase, voiceId, speed, profile, mySession, onEngineMode);
      if (this.sessionId !== mySession) return;

      if (!playedNeural) {
        if (onEngineMode) onEngineMode('webspeech', profile);
        await this._playSinglePhraseWebSpeech(phrase, voiceId, speed, profile, mySession);
        if (this.sessionId !== mySession) return;
      }

      // Organic breathing pause between phrases (scaled inversely with speed)
      const pauseMs = Math.round((phrase.pauseAfterMs || 280) / Math.max(0.8, Math.min(1.4, speed)));
      if (pauseMs > 0) {
        await this._sleepWithSession(pauseMs, mySession);
        if (this.sessionId !== mySession) return;
      }
    }

    if (this.sessionId === mySession && onFinished) {
      onFinished();
    }
  }

  async _playSinglePhraseNeural(phrase, voiceId, speed, profile, mySession, onEngineMode) {
    if (this.neuralAvailable === false) return false;
    const abortCtrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    this.activeAbort = abortCtrl;

    const url = await this.fetchNeuralPhraseUrl(phrase.text, voiceId, phrase.mood, speed, abortCtrl ? abortCtrl.signal : undefined);
    if (this.sessionId !== mySession || !url) return false;

    const audioEl = this.getAudioElement();
    if (!audioEl) return false;

    this.initMasteringChain(audioEl, profile);
    if (onEngineMode) onEngineMode('neural', profile);

    return new Promise((resolve) => {
      const cleanup = () => {
        audioEl.onended = null;
        audioEl.onerror = null;
      };
      audioEl.onended = () => {
        cleanup();
        resolve(true);
      };
      audioEl.onerror = () => {
        cleanup();
        resolve(false);
      };
      audioEl.src = url;
      audioEl.playbackRate = 1.0;
      audioEl.play().catch(() => {
        cleanup();
        resolve(false);
      });
    });
  }

  async _playSinglePhraseWebSpeech(phrase, voiceId, speed, profile, mySession) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;

    const voices = await this.ensureVoicesLoaded();
    if (this.sessionId !== mySession) return;

    return new Promise((resolve) => {
      const utterance = new SpeechSynthesisUtterance(phrase.text);
      utterance.lang = 'vi-VN';

      // Expressive mood modulation even in Web Speech fallback
      let moodRateDelta = 0;
      let moodPitchDelta = 0;
      if (phrase.mood === 'heading') { moodRateDelta = -0.06; moodPitchDelta = -0.03; }
      else if (phrase.mood === 'quote') { moodRateDelta = -0.04; moodPitchDelta = -0.01; }
      else if (phrase.mood === 'question') { moodPitchDelta = 0.03; }
      else if (phrase.mood === 'exclaim') { moodRateDelta = 0.03; moodPitchDelta = 0.02; }

      if (voiceId === 'hoaimy') {
        utterance.pitch = 0.96;
        utterance.rate = Math.max(0.7, speed * 0.94 + moodRateDelta);
      } else {
        utterance.pitch = Math.max(0.65, Math.min(1.25, (profile.webPitch || 0.88) + moodPitchDelta));
        utterance.rate = Math.max(0.7, speed * (profile.webRateFactor || 0.94) + moodRateDelta);
      }

      const viVoices = voices.filter(v => (v.lang || '').toLowerCase().includes('vi'));
      let selectedVoice = null;
      if (profile.gender === 'female') {
        selectedVoice = viVoices.find(v => /HoaiMy|Female.*Natural/i.test(v.name))
          || viVoices.find(v => /HoaiMy|Female|Linh|Mai|An|Google|Nu|Nữ/i.test(v.name));
      } else {
        selectedVoice = viVoices.find(v => /NamMinh|Male.*Natural/i.test(v.name))
          || viVoices.find(v => /NamMinh|Nam|Minh|Male/i.test(v.name));
      }
      if (!selectedVoice && viVoices.length > 0) {
        // Distinguish voice index if multiple Vietnamese voices exist
        selectedVoice = (profile.gender === 'female' && viVoices.length > 1) ? viVoices[1] : viVoices[0];
      }
      if (selectedVoice) utterance.voice = selectedVoice;

      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();

      try {
        window.speechSynthesis.speak(utterance);
      } catch (e) {
        resolve();
      }
    });
  }

  _sleepWithSession(ms, mySession) {
    return new Promise((resolve) => {
      const checkAndFinish = () => {
        if (this.sessionId !== mySession) { resolve(); return; }
        if (this.isPaused) {
          this.pauseTimer = setTimeout(checkAndFinish, 150);
          return;
        }
        resolve();
      };
      this.pauseTimer = setTimeout(checkAndFinish, ms);
    });
  }
}

export const soulfulTTSEngine = new SoulfulTTSEngine();

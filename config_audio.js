// =========================================================================
// [MODULE: CONFIG & AUDIO v17] 強化技能/揮砍/打擊聲效層次與全域設定
// =========================================================================

export const CONFIG = {
  CELL_SIZE: 8,
  VIEW_CHUNKS: 2,
  MOVE_SPEED: 8.6,
  DASH_SPEED: 21.5,
  DASH_DURATION: 0.24,
  DASH_COOLDOWN: 0.6,
  COMBO_NAMES: ['UN', 'DEUX', 'TROIS', 'QUATRE']
};

export const DIFFICULTY_PRESETS = {
  casual: {
    id: 'casual',
    name: 'CASUAL // 輕鬆體驗',
    hpMult: 0.75,
    dmgMult: 0.70,
    cdMult: 1.35,
    windupMult: 1.35,
    allowAdvancedMoves: false
  },
  standard: {
    id: 'standard',
    name: 'STANDARD // 標準挑戰',
    hpMult: 1.0,
    dmgMult: 1.0,
    cdMult: 1.05,
    windupMult: 1.15,
    allowAdvancedMoves: true
  },
  seraph: {
    id: 'seraph',
    name: 'SE.RA.PH // 櫻之深淵',
    hpMult: 1.45,
    dmgMult: 1.30,
    cdMult: 0.82,
    windupMult: 0.90,
    allowAdvancedMoves: true
  }
};

export const IS_MOBILE_TOUCH = (() => {
  if (typeof window === 'undefined') return false;
  const hasTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)').matches : false;
  return hasTouch || coarse;
})();

let activeDifficultyKey = 'standard';
export function setDifficulty(key) {
  if (DIFFICULTY_PRESETS[key]) activeDifficultyKey = key;
}
export function getDifficultyConfig() {
  return DIFFICULTY_PRESETS[activeDifficultyKey];
}

export const FLOOR_THEMES = [
  {
    id: 'heel',
    name: '廢棄之踵 // BOTTOM HEEL',
    sub: 'SE.RA.PH STAGE 1・深海暗藍數據廢棄層',
    skyFile: 'sky_heel.jpg',
    bg: 0x041229,
    fog: 0x051836,
    fogDensity: 0.0088,
    hemiSky: 0xdbeafe,
    hemiGround: 0x0f2a59,
    dirColor: 0xe0f2fe,
    rimColor: 0x38bdf8,
    tileFill: 'rgba(12, 68, 146, 0.64)',
    tileGrid: 'rgba(105, 226, 255, 0.50)',
    tileCross: 'rgba(56, 189, 248, 0.78)',
    tileBorder: 'rgba(165, 243, 252, 0.96)',
    tileEmissive: 0x0b3a7a,
    rampEmissive: 0x1d4ed8,
    wallColor: 0x1e6ee8,
    wallEdge: 0x38bdf8,
    starColor: 0x7dd3fc,
    stoneColor: 0x6b88ab
  },
  {
    id: 'castle',
    name: '和風電腦都市 // CYBER CASTLE',
    sub: 'SE.RA.PH STAGE 2・深海天守閣與霓虹摩天輪',
    skyFile: 'sky_castle.jpg',
    bg: 0x061638,
    fog: 0x091d46,
    fogDensity: 0.0080,
    hemiSky: 0xe6f7ff,
    hemiGround: 0x1d346b,
    dirColor: 0xf8fbff,
    rimColor: 0x66e3ff,
    tileFill: 'rgba(16, 104, 178, 0.60)',
    tileGrid: 'rgba(130, 248, 255, 0.58)',
    tileCross: 'rgba(255, 118, 206, 0.80)',
    tileBorder: 'rgba(186, 250, 255, 0.98)',
    tileEmissive: 0x0f5690,
    rampEmissive: 0x0284c7,
    wallColor: 0x22a6e8,
    wallEdge: 0xff85c0,
    starColor: 0x93f5ff,
    stoneColor: 0x7a96bd
  },
  {
    id: 'body',
    name: '中樞軀幹領域 // CORE TORSO',
    sub: 'SE.RA.PH STAGE 3・巨型發光軀體電腦中樞',
    skyFile: 'sky_body.jpg',
    bg: 0x0c2142,
    fog: 0x143059,
    fogDensity: 0.0076,
    hemiSky: 0xf8fafc,
    hemiGround: 0x2c5282,
    dirColor: 0xf0f9ff,
    rimColor: 0xbae6fd,
    tileFill: 'rgba(148, 198, 236, 0.56)',
    tileGrid: 'rgba(224, 242, 254, 0.68)',
    tileCross: 'rgba(125, 211, 252, 0.88)',
    tileBorder: 'rgba(248, 250, 252, 0.98)',
    tileEmissive: 0x2a66a8,
    rampEmissive: 0x38bdf8,
    wallColor: 0x93c5fd,
    wallEdge: 0xf8fafc,
    starColor: 0xe0f2fe,
    stoneColor: 0x9eb8d6
  },
  {
    id: 'bodhisattva',
    name: '魔性菩薩・金色蓮花天國 // HEAVEN\'S HOLE',
    sub: 'SE.RA.PH FINAL・萬丈金光與無盡蓮池決戰領域',
    skyFile: 'sky_bodhisattva.jpg',
    bg: 0x382106,
    fog: 0x4c2d08,
    fogDensity: 0.0070,
    hemiSky: 0xfffbeb,
    hemiGround: 0x78350f,
    dirColor: 0xfff5d6,
    rimColor: 0xfbbf24,
    tileFill: 'rgba(196, 138, 24, 0.62)',
    tileGrid: 'rgba(254, 240, 138, 0.66)',
    tileCross: 'rgba(251, 191, 36, 0.90)',
    tileBorder: 'rgba(255, 251, 208, 0.98)',
    tileEmissive: 0x9a540c,
    rampEmissive: 0xd97706,
    wallColor: 0xf59e0b,
    wallEdge: 0xfef08a,
    starColor: 0xfde047,
    stoneColor: 0xc29b61
  }
];

export function showBanner(title, sub, duration = 2000, isCrimson = false) {
  const banner = document.getElementById('event-banner');
  document.getElementById('banner-title').textContent = title;
  document.getElementById('banner-sub').textContent = sub;
  banner.classList.toggle('crimson', isCrimson);
  banner.classList.add('show');
  clearTimeout(banner._timer);
  banner._timer = setTimeout(() => banner.classList.remove('show'), duration);
}

let isBossMusicMode = false;
export function setBossMusicMode(active) {
  isBossMusicMode = active;
}

export const SoundFX = (() => {
  const SFX_BASE_BOOST = 1.8;
  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let noiseBuffer = null;
  let muted = false;
  let masterVolume = 1.0;
  let synthBgmOn = false;
  let synthTimer = null;
  let stepIdx = 0;

  function updateMasterGain() {
    if (ctx && masterGain) {
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume * SFX_BASE_BOOST, ctx.currentTime);
    }
  }

  function setMasterVolume(vol) {
    masterVolume = Math.max(0, Math.min(1, Number(vol) || 0));
    muted = masterVolume <= 0.001;
    updateMasterGain();
  }

  function ensureCtx() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(muted ? 0 : masterVolume * SFX_BASE_BOOST, ctx.currentTime);

      compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-12, ctx.currentTime);
      compressor.knee.setValueAtTime(18, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.12, ctx.currentTime);

      masterGain.connect(compressor);
      compressor.connect(ctx.destination);
      const bufLen = ctx.sampleRate * 1.5;
      noiseBuffer = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (ctx.state === 'suspended') ctx.resume();
  }

  function playNoiseBurst(dur, filterFreq, qVal, gainVal, type = 'bandpass') {
    if (!ctx || !noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(qVal, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(masterGain);
    src.start(now);
    src.stop(now + dur);
  }

  function playSlash(pitch = 620, dur = 0.16) {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;

    playNoiseBurst(dur * 1.15, pitch * 2.4, 2.2, 0.14, 'bandpass');

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.25, now);
    osc.frequency.exponentialRampToValueAtTime(95, now + dur);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  function playHit(isHeavy = false) {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    const dur = isHeavy ? 0.28 : 0.14;

    playNoiseBurst(dur, isHeavy ? 950 : 1800, 1.4, isHeavy ? 0.24 : 0.13, 'highpass');

    const punch = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punch.type = 'sine';
    punch.frequency.setValueAtTime(isHeavy ? 155 : 220, now);
    punch.frequency.exponentialRampToValueAtTime(36, now + dur);
    punchGain.gain.setValueAtTime(isHeavy ? 0.28 : 0.15, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    punch.connect(punchGain);
    punchGain.connect(masterGain);
    punch.start(now);
    punch.stop(now + dur);

    if (isHeavy) {
      [1320, 1760].forEach((f, idx) => {
        const glint = ctx.createOscillator();
        const gGain = ctx.createGain();
        glint.type = 'sine';
        glint.frequency.setValueAtTime(f, now + idx * 0.03);
        glint.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.24);
        gGain.gain.setValueAtTime(0.06, now + idx * 0.03);
        gGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
        glint.connect(gGain);
        gGain.connect(masterGain);
        glint.start(now + idx * 0.03);
        glint.stop(now + 0.26);
      });
    }
  }

  function playSkillChime(freq1 = 520, freq2 = 880) {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;

    playNoiseBurst(0.32, 1400, 3.0, 0.09, 'bandpass');

    [1, 1.5, 2].forEach((mult, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq1 * mult, now + i * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq2 * mult, now + 0.34);
      gain.gain.setValueAtTime(0.08 / (i + 1), now + i * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.035);
      osc.stop(now + 0.38);
    });
  }

  function playChargeUp(dur = 0.9) {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    playNoiseBurst(dur, 720, 4.0, 0.10, 'bandpass');
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + dur);
    gain.gain.setValueAtTime(0.02, now);
    gain.gain.linearRampToValueAtTime(0.11, now + dur * 0.85);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + dur);
  }

  function playBeamLaser() {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    playNoiseBurst(0.5, 1100, 1.8, 0.20, 'bandpass');
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.48);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  function playNoblePhantasm() {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    playNoiseBurst(1.1, 1600, 1.5, 0.14, 'bandpass');
    [330, 440, 554.37, 659.25, 880].forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      gain.gain.setValueAtTime(0.08, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 1.25);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 1.25);
    });
  }

  function playPillarWail() {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    [130, 138, 195].forEach((baseFreq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.18, now + 0.45);
      osc.frequency.exponentialRampToValueAtTime(34, now + 2.65);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.7);

      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + 2.75);
    });
  }

  function playServantDissolve(isRespawn = false) {
    if (muted) return;
    ensureCtx();
    const now = ctx.currentTime;
    const notes = isRespawn ? [392, 493.88, 587.33, 783.99] : [783.99, 587.33, 493.88, 329.63];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.28);
      gain.gain.setValueAtTime(0.001, now + i * 0.28);
      gain.gain.linearRampToValueAtTime(0.08, now + i * 0.28 + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.28 + 1.4);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now + i * 0.28);
      osc.stop(now + i * 0.28 + 1.45);
    });
  }

  function setSynthBGM(enable) {
    if (synthBgmOn === enable) return;
    synthBgmOn = enable;
    const btn = document.getElementById('btn-synth-bgm');
    if (btn) {
      btn.textContent = `合成器BGM:${synthBgmOn ? '開' : '關'}`;
      btn.classList.toggle('active', synthBgmOn);
    }

    if (synthBgmOn) {
      ensureCtx();
      const scaleNormal = [220, 261.63, 329.63, 392.00, 440, 392.00, 329.63, 293.66];
      const scaleBoss = [146.83, 155.56, 220.00, 233.08, 293.66, 233.08, 220.00, 174.61];
      synthTimer = setInterval(() => {
        if (!synthBgmOn || muted) return;
        const seq = isBossMusicMode ? scaleBoss : scaleNormal;
        const freq = seq[stepIdx % seq.length];
        stepIdx++;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = isBossMusicMode ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.045, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(gain); gain.connect(masterGain);
        osc.start(now); osc.stop(now + 0.35);
      }, 360);
    } else {
      clearInterval(synthTimer);
    }
  }

  function unlock() {
    try {
      ensureCtx();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch (e) {}
  }

  return {
    playSlash, playHit, playChargeUp, playBeamLaser, playSkillChime, playNoblePhantasm,
    playPillarWail, playServantDissolve,
    setMasterVolume,
    unlock,
    toggleSynthBGM() { setSynthBGM(!synthBgmOn); },
    enableFallback() { setSynthBGM(true); },
    toggleMute() { muted = !muted; updateMasterGain(); return muted; }
  };
})();

window.enableSynthFallbackBGM = () => SoundFX.enableFallback();
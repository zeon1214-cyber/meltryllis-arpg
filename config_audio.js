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

let activeDifficultyKey = 'standard';
export function setDifficulty(key) {
  if (DIFFICULTY_PRESETS[key]) activeDifficultyKey = key;
}
export function getDifficultyConfig() {
  return DIFFICULTY_PRESETS[activeDifficultyKey];
}

export const FLOOR_THEMES = [
  {
    bg: 0x061633, fog: 0x061633,
    tileFill: 'rgba(22, 92, 178, 0.62)', tileEmissive: 0x10448a,
    wallColor: 0x2b7de9, wallEdge: 0xff66c4, stoneColor: 0x7b8fa8
  },
  {
    bg: 0x16092b, fog: 0x16092b,
    tileFill: 'rgba(82, 34, 156, 0.62)', tileEmissive: 0x3b1478,
    wallColor: 0x7c3aed, wallEdge: 0x5ce1e6, stoneColor: 0x8c7ea6
  },
  {
    bg: 0x240718, fog: 0x240718,
    tileFill: 'rgba(138, 24, 78, 0.62)', tileEmissive: 0x6b0f3b,
    wallColor: 0xdb2777, wallEdge: 0x80f4ff, stoneColor: 0xa37c8e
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

  return {
    playSlash, playHit, playChargeUp, playBeamLaser, playSkillChime, playNoblePhantasm,
    playPillarWail, playServantDissolve,
    setMasterVolume,
    toggleSynthBGM() { setSynthBGM(!synthBgmOn); },
    enableFallback() { setSynthBGM(true); },
    toggleMute() { muted = !muted; updateMasterGain(); return muted; }
  };
})();

window.enableSynthFallbackBGM = () => SoundFX.enableFallback();
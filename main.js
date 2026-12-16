// =========================================================================
// [MODULE: MAIN v28] 雙圖輪播首頁 + 難度啟動 + 動作取消(Action Cancel) + 打擊頓幀
// =========================================================================
import * as THREE from 'three';
import { CONFIG, SoundFX, showBanner, setBossMusicMode, setDifficulty } from './config_audio.js';
import {
  scene, camera, renderer, composer, dirLight, starField,
  applyFloorTheme, isWorldWalkable, isCorridorRampCell, isPositionClearOfObstacles,
  getGroundHeightAt, getCurrentPlatformSpawnPos, resetDynamicStageWorld,
  moveEntitySafely, updateWorldChunks,
  activeBridgeEntrancePos, sakuraShards, healingFountains, clearSakuraShards,
  DualBladeTrail, npTornado, spawnCrossGlint,
  spawnSlashWave, spawnShockwave, spawnSparks,
  spawnWaterFountainVFX, clearBlackHoles, spawnDamageNumber, updateVFXAndProjectiles,
  spawnDenseMistCloud
} from './world_vfx.js';
import { createMeltryllisModel } from './player_melt.js';
import {
  floorState, enemies, exitPortalGroup, portalRing, clearBossWarnings,
  updateBossHUD, onPlayerExplorationStep, onSakuraShardMissed, onSakuraShardCollected,
  spawnEnemy, spawnEnemiesInChunk, triggerBossDyingSequence, checkFloorEventsOnKill,
  updateEnemiesAndBoss
} from './enemies.js';

const SAVE_STORAGE_KEY = 'meltryllis_ccc_arpg_save_v28';

const TALENT_POOL = [
  {
    id: 'skill_e_lv2',
    tag: 'SKILL EVOLVE // E技能強化',
    icon: '🔥',
    title: '灼燒臟腑 Lv.2',
    desc: '解鎖靈基專屬連段：靈基1空中5連下刺／靈基3後空翻藍光飛踢。'
  },
  {
    id: 'blade_reach',
    tag: 'OFFENSE // 刃足延伸',
    icon: '⚔️',
    title: '利維坦巨刃延伸',
    desc: '普攻與技能判定範圍擴大 18%，刀光斬擊體積大幅提升。'
  },
  {
    id: 'aqua_echo',
    tag: 'COMBO // 水波追擊',
    icon: '🌊',
    title: '五弦水波追擊',
    desc: '普攻第 4 段終結技額外釋放一道穿透水刃波，造成範圍傷害。'
  },
  {
    id: 'cdr_haste',
    tag: 'SKILL // 演算加速',
    icon: '⚡',
    title: '高速演算迴路',
    desc: '主動技能（Q / E / R / F）冷卻時間縮短 14%。'
  },
  {
    id: 'np_efficiency',
    tag: 'NP // 魔力吸收',
    icon: '💠',
    title: '受虐體質・魔力吸收',
    desc: '攻擊命中敵人獲得的 NP 寶具能量提升 +30%。'
  },
  {
    id: 'ballet_tempo',
    tag: 'AGILITY // 芭蕾律動',
    icon: '🩰',
    title: '罪惡芭蕾步法',
    desc: '基礎移動速度 +12%，普攻連段出手速度加快 10%。'
  },
  {
    id: 'melt_drain',
    tag: 'SUSTAIN // 蜜汁溶解',
    icon: '💧',
    title: '蜜汁溶解吸收',
    desc: '每次攻擊命中敵人回復 10 點 HP，擊破敵人額外回復 50 點 HP。'
  },
  {
    id: 'crit_edge',
    tag: 'CRITICAL // 致命暴擊',
    icon: '✨',
    title: '加虐體質・致命刃',
    desc: '暴擊機率 +15%，暴擊傷害倍率額外提升 +35%。'
  },
  {
    id: 'mp_flow',
    tag: 'MANA // 魔力泉湧',
    icon: '🔮',
    title: '深海魔力泉湧',
    desc: '最大 MP 上限 +60，每秒 MP 自動回復速度提升 +45%。'
  },
  {
    id: 'saint_graph',
    tag: 'DEFENSE // 靈基外殼',
    icon: '🛡️',
    title: '靈基外殼強化',
    desc: '最大 HP 上限 +300 並立即回復，受到的所有傷害降低 10%。'
  }
];

// =========================================================================
// [VOICE SYSTEM] 角色語音播放系統（支援隨機台詞、防重疊、靜音連動）
// =========================================================================
// =========================================================================
// [AUDIO & VOICE SYSTEM] 4軌獨立音量控制（整體 / BGM / 語音 / 特效）+ 17段語音
// =========================================================================
const AUDIO_SAVE_KEY = 'meltryllis_audio_settings_v2';
const audioSettings = {
  muted: false,
  master: 0.60,
  bgm: 0.26,
  voice: 0.36,
  sfx: 0.95
};

try {
  const saved = JSON.parse(localStorage.getItem(AUDIO_SAVE_KEY) || 'null');
  if (saved) Object.assign(audioSettings, saved);
} catch (e) {}

function applyAudioSettings() {
  const effMaster = audioSettings.muted ? 0 : audioSettings.master;

  // 1. 連動本地 BGM 音量
  if (typeof LocalBGM !== 'undefined') {
    LocalBGM.updateVolume();
  }

  // 2. 連動現行播放中的角色語音音量
  if (VoiceFX.currentAudio) {
    VoiceFX.currentAudio.volume = Math.max(0, Math.min(1, effMaster * audioSettings.voice));
  }

  // 3. 連動 config_audio.js 的 SoundFX（若有對應屬性則一併寫入）
  if (SoundFX) {
    if (typeof SoundFX.setMasterVolume === 'function') {
      SoundFX.setMasterVolume(effMaster * audioSettings.sfx);
    } else if ('muted' in SoundFX) {
      SoundFX.muted = audioSettings.muted || effMaster * audioSettings.sfx <= 0.001;
    }
  }

  localStorage.setItem(AUDIO_SAVE_KEY, JSON.stringify(audioSettings));
}

const VoiceFX = {
  currentAudio: null,
  hurtCooldown: 0,
  bank: {
    battleStart: [
      './assets/voice/battle_start_01.mp3',
      './assets/voice/battle_start_02.mp3',
      './assets/voice/battle_start_03.mp3'
    ],
    skillQ: ['./assets/voice/skill_q.mp3'],
    skillE: ['./assets/voice/skill_e.mp3'],
    skillR: ['./assets/voice/skill_r.mp3'],
    skillF: ['./assets/voice/skill_f.mp3'],
    np: [
      './assets/voice/np_01.mp3',
      './assets/voice/np_02.mp3'
    ],
    hurt: [
      './assets/voice/hurt_01.mp3',
      './assets/voice/hurt_02.mp3'
    ],
    defeat: [
      './assets/voice/defeat_01.mp3',
      './assets/voice/defeat_02.mp3'
    ],
    victory: [
      './assets/voice/victory_01.mp3',
      './assets/voice/victory_02.mp3'
    ],
    ascSwitch: [
      './assets/voice/asc_switch_01.mp3',
      './assets/voice/asc_switch_02.mp3'
    ]
  },
  play(key, interrupt = true) {
    const list = this.bank[key];
    if (!list || list.length === 0) return;

    // 靜音或音量為 0 時不播放
    const effVol = audioSettings.muted ? 0 : audioSettings.master * audioSettings.voice;
    if (effVol <= 0.001) return;

    // 受擊語音加入 1.4 秒防洗版冷卻
    if (key === 'hurt') {
      const now = performance.now();
      if (now - this.hurtCooldown < 1400) return;
      this.hurtCooldown = now;
    }

    if (this.currentAudio && !this.currentAudio.paused) {
      if (!interrupt) return;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
    }

    const src = list[Math.floor(Math.random() * list.length)];
    const audio = new Audio(src);
    audio.volume = Math.max(0, Math.min(1, effVol));
    audio.play().catch(() => {});
    this.currentAudio = audio;
  }
};

// =========================================================================
// [LOCAL BGM SYSTEM] 3首迷宮探索 + 3首 Boss 戰（自動循環、隨機切換、音量連動）
// =========================================================================
const LocalBGM = {
  audio: new Audio(),
  mode: 'normal', // 'normal' | 'boss'
  index: 0,
  tracks: {
    title: [
      { name: '標題 BGM 01', src: './assets/bgm/title_01.mp3' }
    ],
    normal: [
      { name: '迷宮 BGM 01', src: './assets/bgm/normal_01.mp3' },
      { name: '迷宮 BGM 02', src: './assets/bgm/normal_02.mp3' },
      { name: '迷宮 BGM 03', src: './assets/bgm/normal_03.mp3' }
    ],
    boss: [
      { name: '決戰 BGM 01', src: './assets/bgm/boss_01.mp3' },
      { name: '決戰 BGM 02', src: './assets/bgm/boss_02.mp3' },
      { name: '決戰 BGM 03', src: './assets/bgm/boss_03.mp3' }
    ]
  },
  init() {
    this.audio.loop = true;
    this.updateVolume();
    const btnNext = document.getElementById('btn-bgm-next');
    if (btnNext) {
      btnNext.onclick = () => this.next();
    }

    // 嘗試直接播放標題 BGM；若被瀏覽器自動播放政策攔截，首次點擊畫面時自動補播
    const startTitleBGM = () => {
      if (this.mode === 'title' && this.audio.paused) {
        this.playMode('title', false);
      }
      window.removeEventListener('pointerdown', startTitleBGM);
      window.removeEventListener('keydown', startTitleBGM);
    };
    this.mode = 'title';
    this.playMode('title', false);
    window.addEventListener('pointerdown', startTitleBGM);
    window.addEventListener('keydown', startTitleBGM);
  },
  updateVolume() {
    const effMaster = audioSettings.muted ? 0 : audioSettings.master;
    this.audio.volume = Math.max(0, Math.min(1, effMaster * audioSettings.bgm));
  },
  playMode(mode, pickRandom = true) {
    this.mode = mode;
    const list = this.tracks[mode];
    if (!list || list.length === 0) return;
    if (pickRandom) {
      this.index = Math.floor(Math.random() * list.length);
    } else {
      this.index = this.index % list.length;
    }
    const track = list[this.index];
    this.audio.src = track.src;
    this.updateVolume();
    this.audio.play().catch(() => {});
    const label = document.getElementById('bgm-track-name');
    if (label) label.textContent = `曲目：${track.name}`;
  },
  next() {
    const list = this.tracks[this.mode];
    if (!list || list.length === 0) return;
    this.index = (this.index + 1) % list.length;
    this.playMode(this.mode, false);
  }
};
LocalBGM.init();

// 綁定音訊設定視窗 UI 事件
function initAudioSettingsUI() {
  const modal = document.getElementById('audio-modal');
  const btnOpen = document.getElementById('btn-open-audio');
  const btnClose = document.getElementById('btn-close-audio');
  if (!modal || !btnOpen || !btnClose) return;

  const chkMute = document.getElementById('chk-mute-all');
  const sMaster = document.getElementById('vol-master');
  const sBgm = document.getElementById('vol-bgm');
  const sVoice = document.getElementById('vol-voice');
  const sSfx = document.getElementById('vol-sfx');

  const syncLabels = () => {
    chkMute.checked = audioSettings.muted;
    sMaster.value = Math.round(audioSettings.master * 100);
    sBgm.value = Math.round(audioSettings.bgm * 100);
    sVoice.value = Math.round(audioSettings.voice * 100);
    sSfx.value = Math.round(audioSettings.sfx * 100);
    document.getElementById('val-master').textContent = audioSettings.muted ? 'MUTE' : `${sMaster.value}%`;
    document.getElementById('val-bgm').textContent = `${sBgm.value}%`;
    document.getElementById('val-voice').textContent = `${sVoice.value}%`;
    document.getElementById('val-sfx').textContent = `${sSfx.value}%`;
  };

  btnOpen.onclick = () => {
    isAudioModalOpen = true;
    isLeftMouseDown = false;
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
    syncLabels();
    modal.classList.add('show');
  };
  btnClose.onclick = () => {
    isAudioModalOpen = false;
    modal.classList.remove('show');
  };
  chkMute.onchange = () => { audioSettings.muted = chkMute.checked; applyAudioSettings(); syncLabels(); };
  sMaster.oninput = () => { audioSettings.master = sMaster.value / 100; audioSettings.muted = false; applyAudioSettings(); syncLabels(); };
  sBgm.oninput = () => { audioSettings.bgm = sBgm.value / 100; applyAudioSettings(); syncLabels(); };
  sVoice.oninput = () => { audioSettings.voice = sVoice.value / 100; applyAudioSettings(); syncLabels(); };
  sSfx.oninput = () => { audioSettings.sfx = sSfx.value / 100; applyAudioSettings(); syncLabels(); };

  syncLabels();
  applyAudioSettings();
}
initAudioSettingsUI();

const melt = createMeltryllisModel();
scene.add(melt.root);

const trailR = new DualBladeTrail(0xd8ffff, 0x2b6ce6);
const trailL = new DualBladeTrail(0xffb8ec, 0x7c3aed);
// 靈基 3 水波飛彈系統
const waterWaves = [];

function spawnWaterWaveProjectile(origin, yaw, isVertical, damage, reachMult = 1.0) {
  const group = new THREE.Group();
  const arcPivot = new THREE.Group();
  const mats = [];

  function makeCrescentLayer(radius, tube, colorHex, opacity, scaleX, scaleY, scaleZ) {
    const geo = new THREE.TorusGeometry(radius, tube, 8, 28, Math.PI * 0.92);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    mat.userData.baseOpacity = opacity;
    mats.push(mat);

    const m = new THREE.Mesh(geo, mat);
    m.rotation.z = -Math.PI * 0.46; // 預設在 XY 平面，開口朝左(-X)、凸面朝右(+X)
    m.scale.set(scaleX, scaleY, scaleZ);
    return m;
  }

  // 三層發光新月水刃波
  arcPivot.add(makeCrescentLayer(1.28, 0.22, 0x0088ff, 0.55, 1.05, 1.0, 0.35));
  arcPivot.add(makeCrescentLayer(1.25, 0.12, 0x00f0ff, 0.88, 1.02, 1.0, 0.28));
  arcPivot.add(makeCrescentLayer(1.22, 0.05, 0xffffff, 1.0, 1.0, 1.0, 0.22));

  // 先在內層決定「水平」或「垂直」，凸面統一朝向 +Z（角色前方）
  if (!isVertical) {
    // 第一下：完全平躺在水平面 (XZ)，凸面朝前(+Z)
    arcPivot.rotation.set(Math.PI / 2, 0, Math.PI / 2);
  } else {
    // 第二下：筆直垂直 (YZ)，凸面朝前(+Z)
    arcPivot.rotation.set(0, -Math.PI / 2, 0);
  }

  group.add(arcPivot);
  group.position.copy(origin).add(new THREE.Vector3(0, isVertical ? 1.35 : 1.05, 0));
  // 外層單純套用角色朝向，不會再互卡轉軸
  group.rotation.y = yaw;

  scene.add(group);

  const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw)).normalize();
  waterWaves.push({
    mesh: group,
    mats,
    dir,
    speed: 24.0,
    life: 0.62,
    maxLife: 0.62,
    damage,
    hitRadius: (isVertical ? 2.6 : 3.0) * reachMult,
    hitSet: new Set()
  });
}

const player = {
  pos: new THREE.Vector3(0, 0, 0),
  yaw: 0,
  level: 1,
  ascension: 1,
  atkMult: 1.0,
  hp: 1200, maxHp: 1200,
  mp: 300, maxMp: 300,
  np: 100,
  kills: 0,
  comboCount: 0,
  comboResetTimer: 0,
  state: 'idle',
  stateTimer: 0,
  stateDuration: 0,
  comboStep: 0,
  queuedNextAttack: false,
  slashSpawnedThisSwing: false,
  skillImpactDone: false,
  tickTimer: 0,
  hitEnemiesThisSwing: new Set(),
  dashCooldown: 0,
  hitStopTimer: 0,
  npFreezeTimer: 0,
  stunTimer: 0,
  dyingTimer: 0,
  respawnHoldTimer: 0,
  bulletTimeTimer: 0,
  dodgeWindowTimer: 0,
  perfectDodgeCooldown: 0,
  canCounter: false,
  cooldowns: { q: 0, e: 0, r: 0, f: 0 },
  buffTimer: 0,
  buffType: 'shield', // 'shield' (靈基1) | 'sadistic' (靈基3)
  sadisticStacks: 0,
  ascSwitchCooldown: 0,
  npCenter: new THREE.Vector3(),
  npData: null,
  lockedTarget: null,
  talents: {}
};

let isTalentModalOpen = false;
let isAudioModalOpen = false;
let isGameStarted = false;
let titleBgIndex = 0;

function toggleTitleBg() {
  titleBgIndex = (titleBgIndex + 1) % 2;
  const bg1 = document.getElementById('title-bg-1');
  const bg2 = document.getElementById('title-bg-2');
  if (bg1 && bg2) {
    bg1.style.opacity = titleBgIndex === 0 ? '1' : '0';
    bg2.style.opacity = titleBgIndex === 1 ? '1' : '0';
  }
}

// 每 6 秒自動輪播兩張首頁主視覺圖
const titleCarouselTimer = setInterval(() => {
  if (!isGameStarted) toggleTitleBg();
}, 6000);

document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setDifficulty(btn.dataset.diff);
    SoundFX.playSkillChime(580, 880);
  };
});

const btnToggleTitleBg = document.getElementById('btn-toggle-title-bg');
if (btnToggleTitleBg) {
  btnToggleTitleBg.onclick = () => {
    toggleTitleBg();
    SoundFX.playSlash(660, 0.08);
  };
}

const btnOpenGuide = document.getElementById('btn-open-guide');
if (btnOpenGuide) {
  btnOpenGuide.onclick = () => {
    document.getElementById('guide-modal').classList.add('show');
  };
}

const btnCloseGuide = document.getElementById('btn-close-guide');
if (btnCloseGuide) {
  btnCloseGuide.onclick = () => {
    document.getElementById('guide-modal').classList.remove('show');
  };
}

const btnGameStart = document.getElementById('btn-game-start');
if (btnGameStart) {
  btnGameStart.onclick = () => {
    LocalBGM.playMode('normal', true);
    isGameStarted = true;
    clearInterval(titleCarouselTimer);
    document.getElementById('title-screen').classList.add('hidden');
    SoundFX.playNoblePhantasm();
    VoiceFX.play('battleStart');
    showBanner('SE.RA.PH // 迷宮探索開始', '往平台深處探索前進，善用 Shift 完美閃避反擊！', 2400, false);
  };
}

function getTalentRank(id) {
  return player.talents[id] || 0;
}

function getTotalTalentCount() {
  return Object.values(player.talents).reduce((sum, v) => sum + v, 0);
}

function getComputedStats() {
  const reachRank = getTalentRank('blade_reach');
  const cdrRank = getTalentRank('cdr_haste');
  const npRank = getTalentRank('np_efficiency');
  const balletRank = getTalentRank('ballet_tempo');
  const drainRank = getTalentRank('melt_drain');
  const critRank = getTalentRank('crit_edge');
  const mpRank = getTalentRank('mp_flow');
  const defRank = getTalentRank('saint_graph');

  return {
    reachMult: 1 + reachRank * 0.18,
    cdrMult: Math.pow(0.86, cdrRank),
    npGainMult: 1 + npRank * 0.30,
    moveSpeedMult: 1 + balletRank * 0.12,
    atkSpeedMult: Math.pow(0.90, balletRank),
    lifestealHit: drainRank * 10,
    lifestealKill: drainRank * 50,
    critChance: 0.12 + critRank * 0.15,
    critDamageMult: 1.65 + critRank * 0.35,
    mpRegen: 9 * (1 + mpRank * 0.45),
    dmgTakenMult: Math.pow(0.90, defRank)
  };
}

function saveGameProgress() {
  try {
    const payload = {
      floor: floorState.floor,
      level: player.level,
      ascension: player.ascension,
      atkMult: player.atkMult,
      maxHp: player.maxHp,
      hp: player.hp,
      maxMp: player.maxMp,
      mp: player.mp,
      np: player.np,
      kills: player.kills,
      talents: player.talents
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

function loadGameProgress() {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    if (!data || typeof data.floor !== 'number') return false;

    floorState.floor = Math.max(1, data.floor);
    player.level = data.level || 1;
    player.ascension = data.ascension || 1;
    player.atkMult = data.atkMult || 1.0;
    player.maxHp = data.maxHp || 1200;
    player.hp = Math.min(player.maxHp, Math.max(200, data.hp || player.maxHp));
    player.maxMp = data.maxMp || 300;
    player.mp = Math.min(player.maxMp, data.mp || player.maxMp);
    player.np = data.np !== undefined ? data.np : 100;
    player.kills = data.kills || 0;
    player.talents = data.talents || {};

    applyFloorTheme(floorState.floor);
    switchAscension(player.ascension, false);
    document.getElementById('floor-title').textContent = `FLOOR - ${String(floorState.floor).padStart(2, '0')}`;
    document.getElementById('lv-text').textContent = `LV.${player.level}`;
    document.getElementById('kill-val').textContent = player.kills;
    return true;
  } catch (e) {
    return false;
  }
}

document.getElementById('btn-reset-save').onclick = () => {
  localStorage.removeItem(SAVE_STORAGE_KEY);
  window.location.reload();
};

function openTalentSelectionModal() {
  isTalentModalOpen = true;
  isLeftMouseDown = false;
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }

  const shuffled = [...TALENT_POOL].sort(() => Math.random() - 0.5);
  const picks = shuffled.slice(0, 3);

  const row = document.getElementById('talent-cards-row');
  row.innerHTML = '';

  picks.forEach(t => {
    const curRank = getTalentRank(t.id);
    const card = document.createElement('div');
    card.className = 'talent-card';
    card.innerHTML = `
      <div class="talent-tag">${t.tag}</div>
      <div class="talent-icon">${t.icon}</div>
      <div class="talent-title">${t.title}</div>
      <div class="talent-desc">${t.desc}</div>
      <div class="talent-rank">LV.${curRank} ➔ LV.${curRank + 1}</div>
    `;
    card.onclick = () => selectTalent(t);
    row.appendChild(card);
  });

  document.getElementById('talent-modal').classList.add('show');
}

function selectTalent(talent) {
  player.talents[talent.id] = (player.talents[talent.id] || 0) + 1;

  if (talent.id === 'mp_flow') {
    player.maxMp += 60;
    player.mp = player.maxMp;
  } else if (talent.id === 'saint_graph') {
    player.maxHp += 300;
    player.hp = Math.min(player.maxHp, player.hp + 300);
  }

  document.getElementById('talent-modal').classList.remove('show');
  isTalentModalOpen = false;
  SoundFX.playSkillChime(660, 1320);
  spawnShockwave(player.pos, 0xffd54f, 6.5, 0.5);
  showBanner(`獲得天賦：${talent.title}`, `LV.${player.talents[talent.id]} // 進度已自動存檔`, 2200, false);
  saveGameProgress();
}

const camState = {
  yaw: 0,
  pitch: 0.34,
  distance: 4.8,
  inspectMode: false,
  isDragging: false,
  lastX: 0,
  lastY: 0,
  shake: 0
};

function cycleLockOnTarget() {
  const candidates = enemies
    .filter(en => en.hp > 0 && !(en.dyingTimer > 0) && player.pos.distanceTo(en.group.position) <= 26)
    .sort((a, b) => player.pos.distanceTo(a.group.position) - player.pos.distanceTo(b.group.position));

  if (candidates.length === 0) {
    player.lockedTarget = null;
    return;
  }
  if (!player.lockedTarget) {
    player.lockedTarget = candidates[0];
    SoundFX.playSkillChime(660, 990);
    return;
  }
  const idx = candidates.indexOf(player.lockedTarget);
  if (idx === -1) {
    player.lockedTarget = candidates[0];
  } else if (idx + 1 < candidates.length) {
    player.lockedTarget = candidates[idx + 1];
    SoundFX.playSkillChime(660, 990);
  } else {
    player.lockedTarget = null;
    SoundFX.playSlash(440, 0.08);
  }
}

function updateLockOnReticle() {
  const reticle = document.getElementById('lockon-reticle');
  if (player.lockedTarget && (player.lockedTarget.hp <= 0 || player.lockedTarget.dyingTimer > 0 || !enemies.includes(player.lockedTarget))) {
    player.lockedTarget = null;
  }
  if (!player.lockedTarget || player.state === 'npMeltout') {
    reticle.style.display = 'none';
    return;
  }

  const target = player.lockedTarget;
  const focusPos = target.group.position.clone().add(new THREE.Vector3(0, target.isBoss ? 2.8 : (target.isMidBoss ? 2.0 : 1.15), 0));
  const projected = focusPos.clone().project(camera);

  if (projected.z > 1) {
    reticle.style.display = 'none';
    return;
  }

  const sx = (projected.x * 0.5 + 0.5) * window.innerWidth;
  const sy = (-projected.y * 0.5 + 0.5) * window.innerHeight;
  reticle.style.display = 'block';
  reticle.style.left = `${sx}px`;
  reticle.style.top = `${sy}px`;
  document.getElementById('lockon-label').textContent = `${target.displayName} (${Math.max(0, Math.round(target.hp))})`;
}

function toggleFreeMouseLook() {
  if (!isGameStarted || isTalentModalOpen) return;
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  } else {
    renderer.domElement.requestPointerLock();
  }
}

document.addEventListener('pointerlockchange', () => {
  const isLocked = document.pointerLockElement === renderer.domElement;
  const btn = document.getElementById('btn-free-look');
  btn.classList.toggle('active', isLocked);
  btn.textContent = isLocked ? '[ESC] 退出自由視角' : '[V] 滑鼠自由視角';
});
document.getElementById('btn-free-look').onclick = toggleFreeMouseLook;

function toggleInspectCamera() {
  camState.inspectMode = !camState.inspectMode;
  const btn = document.getElementById('btn-cam-inspect');
  btn.classList.toggle('active', camState.inspectMode);
  if (camState.inspectMode) {
    player.lockedTarget = null;
    camState.yaw = player.yaw + Math.PI - 0.25;
    camState.pitch = 0.14;
    camState.distance = 2.05;
    btn.textContent = '[C] 返回戰鬥視角';
  } else {
    camState.yaw = player.yaw;
    camState.pitch = 0.34;
    camState.distance = 4.8;
    btn.textContent = '[C] 角色特寫';
  }
}
document.getElementById('btn-cam-inspect').onclick = toggleInspectCamera;

const keys = {};
let isLeftMouseDown = false;

// =========================================================================
// [DEV MODE] 標題畫面依序輸入 "melt" 開啟開發者模式（自選起始樓層）
// =========================================================================
let devKeyBuffer = '';
let devPanelEl = null;

function openDevFloorPanel() {
  if (!devPanelEl) {
    devPanelEl = document.createElement('div');
    devPanelEl.style.cssText = `
      position: fixed; bottom: 64px; right: 5%; z-index: 150;
      background: rgba(12, 18, 42, 0.94); border: 2px solid #ff66c4;
      border-radius: 10px; padding: 14px 18px; color: #e6f4ff;
      box-shadow: 0 0 24px rgba(255, 102, 196, 0.55); font-size: 13px;
    `;
    devPanelEl.innerHTML = `
      <div style="font-weight:800; color:#ff85c0; letter-spacing:1.5px; margin-bottom:8px;">
        🛠 DEV MODE // 開發者測試模式
      </div>
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
        <label for="dev-floor-input">指定起始樓層：</label>
        <input id="dev-floor-input" type="number" min="1" max="99" value="${floorState.floor}"
          style="width:64px; padding:4px 6px; border-radius:4px; border:1px solid #5ce1e6; background:#061229; color:#fff; font-weight:700;" />
        <button id="dev-apply-floor"
          style="padding:4px 10px; border-radius:4px; border:1px solid #fde047; background:#db2777; color:#fff; font-weight:700; cursor:pointer;">
          套用樓層
        </button>
      </div>
      <div style="font-size:11px; color:#94a3b8;">
        提示：套用後按 GAME START 即可直接從該樓層開始（3F 起櫻蠕蟲登場）
      </div>
    `;
    document.body.appendChild(devPanelEl);

    document.getElementById('dev-apply-floor').onclick = () => {
      const targetFloor = Math.max(1, parseInt(document.getElementById('dev-floor-input').value, 10) || 1);
      floorState.floor = targetFloor;
      applyFloorTheme(targetFloor);
      document.getElementById('floor-title').textContent = `FLOOR - ${String(targetFloor).padStart(2, '0')}`;
      SoundFX.playSkillChime(880, 1760);
      showBanner(`DEV: 已切換至 FLOOR - ${String(targetFloor).padStart(2, '0')}`, '點擊 GAME START 立即進入測試', 2000, false);
    };
  }
  devPanelEl.style.display = 'block';
  SoundFX.playSkillChime(660, 1320);
}

window.addEventListener('keydown', e => {
  if (isGameStarted) return;
  if (e.key.length === 1) {
    devKeyBuffer = (devKeyBuffer + e.key.toLowerCase()).slice(-4);
    if (devKeyBuffer === 'melt') {
      openDevFloorPanel();
      devKeyBuffer = '';
    }
  }
});

window.addEventListener('keydown', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    cycleLockOnTarget();
    return;
  }
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === 'shift') startDash();
  if (k === 'q') triggerSkillQ();
  if (k === 'e') triggerSkillE();
  if (k === 'r') triggerSkillR();
  if (k === 'f') triggerSkillF();
  if (k === 'c') toggleInspectCamera();
  if (k === 'v') toggleFreeMouseLook();
  if (e.code === 'Space') { e.preventDefault(); triggerNoblePhantasm(); }
  if (k === '1') switchAscension(1, true);
  if (k === '3') switchAscension(3, true);
  if (k === 'm') SoundFX.toggleMute();
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

window.addEventListener('mousedown', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;
  if (e.target.tagName === 'BUTTON' || e.target.closest('.talent-card') || e.target.closest('#audio-modal')) return;
  if (e.button === 0) {
    isLeftMouseDown = true;
    triggerNormalAttack();
  } else if (e.button === 2) {
    camState.isDragging = true;
    camState.lastX = e.clientX;
    camState.lastY = e.clientY;
  }
});

window.addEventListener('mousemove', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.state === 'npMeltout') return;
  if (document.pointerLockElement === renderer.domElement) {
    camState.yaw -= e.movementX * 0.0038;
    camState.pitch = Math.max(-0.08, Math.min(1.15, camState.pitch + e.movementY * 0.0032));
    return;
  }
  if (!camState.isDragging) return;
  camState.yaw -= (e.clientX - camState.lastX) * 0.0065;
  camState.pitch = Math.max(-0.08, Math.min(1.15, camState.pitch + (e.clientY - camState.lastY) * 0.005));
  camState.lastX = e.clientX;
  camState.lastY = e.clientY;
});

window.addEventListener('mouseup', e => {
  if (e.button === 0) isLeftMouseDown = false;
  if (e.button === 2) camState.isDragging = false;
});
window.addEventListener('blur', () => {
  isLeftMouseDown = false;
  camState.isDragging = false;
});
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('wheel', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.state === 'npMeltout') return;
  camState.distance = Math.max(1.25, Math.min(11.0, camState.distance + e.deltaY * 0.004));
});

// 支援「動作取消（Action Cancel）」：allowCancelAttack = true 時可中斷普攻直接施放技能
function isBusy(allowCancelAttack = false) {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return true;
  if (player.state === 'npMeltout' || player.state === 'perfectDodge' || player.state === 'perfectCounter') return true;
  if (player.state.startsWith('skill') || player.state === 'dash') return true;
  if (!allowCancelAttack && player.state.startsWith('attack')) return true;
  return false;
}

function autoFaceTarget(maxRange = 7.0) {
  if (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0)) {
    player.yaw = Math.atan2(
      player.lockedTarget.group.position.x - player.pos.x,
      player.lockedTarget.group.position.z - player.pos.z
    );
    return;
  }

  let nearest = null;
  let minDist = maxRange;
  for (const en of enemies) {
    if (en.hp <= 0 || en.dyingTimer > 0) continue;
    const d = player.pos.distanceTo(en.group.position);
    if (d < minDist) { minDist = d; nearest = en; }
  }
  if (nearest) {
    player.yaw = Math.atan2(nearest.group.position.x - player.pos.x, nearest.group.position.z - player.pos.z);
  }
}

function applyPlayerStun(duration = 1.35) {
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 ||
    player.state === 'npMeltout' || player.state === 'dash' ||
    player.state === 'perfectDodge' || player.state === 'perfectCounter' ||
    player.state === 'skillQ'
  ) return;
  player.stunTimer = Math.max(player.stunTimer, duration);
  player.state = 'stunned';
  isLeftMouseDown = false;
  melt.tips.stunAura.visible = true;
  spawnDamageNumber(player.pos, 'STUNNED!', '#fbbf24', true);
}

function healPlayerFromFountain(hpAmt, mpAmt, fountainPos) {
  const prevHp = player.hp;
  player.hp = Math.min(player.maxHp, player.hp + hpAmt);
  player.mp = Math.min(player.maxMp, player.mp + mpAmt);
  const actualHeal = Math.round(player.hp - prevHp);
  if (actualHeal > 0) {
    spawnDamageNumber(fountainPos, `+${actualHeal} HP`, '#34d399', false);
  } else {
    spawnDamageNumber(fountainPos, `+${mpAmt} MP`, '#38bdf8', false);
  }
}

function takePlayerDamage(amount) {
  // 完美閃避、完美反擊、寶具、技能Q 全程無敵
  // [靈基 1 魔劍吉賽爾] 舉起右膝架勢期間受擊 -> 觸發「魔劍反擊」並免傷增傷！
  if (player.state === 'skillQ' && player.ascension === 1 && player.skillQ_data && player.stateTimer < 0.55) {
    if (!player.skillQ_data.countered) {
      player.skillQ_data.countered = true;
      camState.shake = 0.28;
      SoundFX.playSkillChime(880, 1760);
      spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0xffd54f, 4.8, 0.45);
      spawnShockwave(player.pos, 0xffd54f, 5.5, 0.35);
      showBanner('魔劍反擊！', '防禦成功 // 後續吉賽爾劈擊傷害大幅提升 +60%', 1500, false);
    }
    return;
  }

  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 ||
    player.state === 'npMeltout' || player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' || player.state === 'skillQ'
  ) return;

  // 在滑步或寬裕判定窗內閃避攻擊 -> 觸發【完美閃避】
  if (player.state === 'dash' || player.dodgeWindowTimer > 0) {
    if (player.perfectDodgeCooldown <= 0) {
      player.dodgeWindowTimer = 0;
      player.state = 'perfectDodge';
      player.stateTimer = 0;
      player.stateDuration = 1.05;
      player.bulletTimeTimer = 1.75;
      player.perfectDodgeCooldown = 0.8;
      player.canCounter = true;
      player.np = Math.min(100, player.np + 18);
      SoundFX.playSkillChime(880, 1760);
      spawnShockwave(player.pos, 0x80f4ff, 7.5, 0.5);
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, 0x80f4ff, 8, 5);
      showBanner('PERFECT DODGE!', '子彈時間啟動 // 按下 [滑鼠左鍵] 發動完美反擊！', 1600, false);
    }
    return;
  }

  const stats = getComputedStats();
  let buffMult = 1.0;
  if (player.buffTimer > 0) {
    buffMult = player.buffType === 'sadistic' ? 1.25 : 0.45;
  }
  // E 技能「灼燒臟腑」施放期間享有 60% 減傷
  const skillEArmor = player.state.startsWith('skillE') ? 0.40 : 1.0;
  const finalDmg = Math.max(1, Math.round(amount * buffMult * skillEArmor * stats.dmgTakenMult));
  player.hp = Math.max(0, player.hp - finalDmg);
  if (player.hp > 0) VoiceFX.play('hurt', false);
  camState.shake = 0.24;
  spawnDamageNumber(player.pos, `-${finalDmg}`, '#ff4d6d', false);

  // 角色 HP 歸零：啟動 3 秒「英靈退去」金色霧氣與白光靈基解體演出
  if (player.hp <= 0) {
    player.dyingTimer = 3.0;
    player.stunTimer = 0;
    melt.tips.stunAura.visible = false;
    isLeftMouseDown = false;
    SoundFX.playServantDissolve(false);
    VoiceFX.play('defeat', true);
    showBanner('英靈退去', 'SAINT GRAPH COLLAPSE // 靈基解體中...', 2800, true);
  }
}

function damageEnemy(en, baseDmg, pushVec, color = '#80f4ff', forceCrit = false, npGain = 5) {
  if (en.hp <= 0 || en.dyingTimer > 0) return;
  const stats = getComputedStats();
  const isCrit = forceCrit || Math.random() < stats.critChance;
  const critFactor = isCrit && !forceCrit ? stats.critDamageMult : (forceCrit ? 1 + (stats.critDamageMult - 1.65) : 1.0);
  const stanceAtkMult = player.ascension === 1 ? 1.18 : 1.0;
  const sadisticMult = (player.buffTimer > 0 && player.buffType === 'sadistic')
    ? (1 + player.sadisticStacks * 0.04)
    : 1.0;
  const dmg = Math.round(baseDmg * player.atkMult * stanceAtkMult * sadisticMult * critFactor);

  // 靈基 3 開啟「嗜虐體質」時，每次攻擊命中疊加攻擊力（上限 10 層 = +40%）
  if (player.buffTimer > 0 && player.buffType === 'sadistic' && player.sadisticStacks < 10) {
    player.sadisticStacks++;
  }

  en.hp = Math.max(0, en.hp - dmg);
  en.hitFlash = 0.14;
  if (pushVec && !en.isBoss && !en.isMidBoss) en.knockback.copy(pushVec);

  player.comboCount++;
  player.comboResetTimer = 2.8;
  player.np = Math.min(100, player.np + npGain * stats.npGainMult);

  if (stats.lifestealHit > 0) {
    player.hp = Math.min(player.maxHp, player.hp + stats.lifestealHit);
  }

  // 輕微打擊頓幀（Hit-stop），強化斬擊重量感
  if (isCrit) player.hitStopTimer = Math.max(player.hitStopTimer, 0.032);
  else player.hitStopTimer = Math.max(player.hitStopTimer, 0.018);

  const hitPos = en.group.position.clone().add(new THREE.Vector3(0, en.isBoss ? 1.8 : 1.0, 0));
  spawnSparks(hitPos, isCrit ? 12 : 6, isCrit ? 0xff66c4 : 0x5ce1e6);
  spawnDamageNumber(hitPos, isCrit ? `${dmg}!` : dmg, isCrit ? '#ffeb3b' : color, isCrit);
  SoundFX.playHit(isCrit);

  if (en.isBoss || en.isMidBoss) updateBossHUD(en);

  if (en.hp <= 0) {
    if (en.isBoss) {
      VoiceFX.play('victory', true);
      triggerBossDyingSequence(en, (s) => { camState.shake = s; });
      return;
    }

    if (en.kind === 'demonScale') {
      const idx = enemies.indexOf(en);
      if (idx !== -1) {
        spawnShockwave(en.group.position, 0xffd54f, 3.6, 0.45);
        scene.remove(en.group);
        enemies.splice(idx, 1);
        checkFloorEventsOnKill(en, player.pos, (s) => { camState.shake = s; });
      }
      return;
    }

    // 一般小怪與中級 Boss 啟動 0.42 秒霧氣碎裂消散動畫
    if (en.dyingTimer <= 0) {
      if (en.isMidBoss) VoiceFX.play('victory', true);
      en.dyingTimer = 0.42;
      if (stats.lifestealKill > 0) {
        player.hp = Math.min(player.maxHp, player.hp + stats.lifestealKill);
      }
    }
  }
}

function triggerNormalAttack() {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;

  // 子彈時間內按下滑鼠左鍵 -> 立即發動【完美反擊】
  if (player.canCounter && (player.state === 'perfectDodge' || player.bulletTimeTimer > 0)) {
    player.canCounter = false;
    player.bulletTimeTimer = 0;
    player.state = 'perfectCounter';
    player.stateTimer = 0;
    player.stateDuration = 1.65;
    player.skillImpactDone = false;
    autoFaceTarget(10.0);
    SoundFX.playSkillChime(740, 1480);
    showBanner('JUST COUNTER!', '完美反擊・刃足貫穿刺擊！', 1400, false);
    return;
  }

  if (player.state.startsWith('attack')) {
    if (player.comboStep < 4) player.queuedNextAttack = true;
    return;
  }
  if (isBusy()) return;
  startAttackStep(1);
}

function startAttackStep(step) {
  const stats = getComputedStats();
  const buffSpd = player.buffTimer > 0 ? 0.78 : 1.0;
  player.comboStep = step;
  player.state = `attack${step}`;
  player.stateTimer = 0;
  // 普攻節奏微幅放慢約 14%，讓每段芭蕾揮擊更有重量與打擊感
  const stanceSpd = player.ascension === 3 ? 0.84 : 1.0;
  player.stateDuration = (step === 4 ? 0.54 : 0.39) * buffSpd * stanceSpd * stats.atkSpeedMult;
  player.queuedNextAttack = false;
  player.slashSpawnedThisSwing = false;
  player.hitEnemiesThisSwing.clear();
  autoFaceTarget(7.0);
  SoundFX.playSlash(520 + step * 110, 0.14);
}

function startDash() {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 || player.dashCooldown > 0 || player.state === 'npMeltout') return;
  player.state = 'dash';
  player.stateTimer = 0;
  player.stateDuration = CONFIG.DASH_DURATION;
  player.dashCooldown = CONFIG.DASH_COOLDOWN;
  player.dodgeWindowTimer = 0.42;
  player.comboStep = 0;
  SoundFX.playSlash(780, 0.12);
  spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 8, 0x5ce1e6, 4, 2);
}

function triggerSkillQ() {
  VoiceFX.play('skillQ')
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.q > 0 || player.mp < 35) return;
  player.mp -= 35;
  player.cooldowns.q = 5.0 * stats.cdrMult;
  player.state = 'skillQ';
  player.stateTimer = 0;
  player.stateDuration = player.ascension === 3 ? 1.70 : 2.05;
  player.skillQ_data = {
    countered: false,
    sweepDone: false,
    slamDone: false
  };
  autoFaceTarget(10.0);
  SoundFX.playSkillChime(620, 1080);
}

function triggerSkillE() {
  VoiceFX.play('skillE');
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.e > 0 || player.mp < 50) return;
  player.mp -= 50;
  player.cooldowns.e = 6.5 * stats.cdrMult;
  player.state = 'skillE';
  player.stateTimer = 0;
  player.stateDuration = 0.68;
  player.skillImpactDone = false;
  autoFaceTarget(7.5);
  SoundFX.playSkillChime(440, 880);
}

function triggerSkillR() {
  VoiceFX.play('skillR');
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.r > 0 || player.mp < 65) return;
  player.mp -= 65;
  player.cooldowns.r = 8.5 * stats.cdrMult;
  player.state = 'skillR';
  player.stateTimer = 0;
  player.stateDuration = player.ascension === 1 ? 1.85 : 2.35;
  player.tickTimer = 0;
  player.skillR_data = {
    hitsDone: 0,
    endingDone: false,
    capturedTarget: null,
    orbitAngle: player.yaw + Math.PI
  };
  autoFaceTarget(10.0);
  SoundFX.playSkillChime(500, 960);
}

function triggerSkillF() {
  VoiceFX.play('skillF');
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.f > 0 || player.mp < 40) return;
  player.mp -= 40;
  player.cooldowns.f = 12.0 * stats.cdrMult;
  player.buffTimer = 8.0;
  player.state = 'skillF';
  player.stateTimer = 0;
  player.stateDuration = 0.48;

  if (player.ascension === 3) {
    player.buffType = 'sadistic';
    player.sadisticStacks = 0;
    melt.tips.shieldAura.visible = false;
    SoundFX.playSkillChime(740, 1480);
    spawnShockwave(player.pos, 0xff2a85, 5.2, 0.48);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 22, 0xff66c4, 7, 5);
    showBanner('嗜虐體質展開', '每次命中提升攻擊力（最高+40%），但受創略增 25%', 2000, false);
  } else {
    player.buffType = 'shield';
    player.sadisticStacks = 0;
    melt.tips.shieldAura.visible = true;
    SoundFX.playSkillChime(587, 1174);
    spawnShockwave(player.pos, 0xffd54f, 4.5, 0.48);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 20, 0xffd54f, 6, 5);
    showBanner('律動光盾展開', '獲得 55% 減傷護盾並加速 MP 回復', 1800, false);
  }
}

function triggerNoblePhantasm() {
  VoiceFX.play('np', true);
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 || player.state === 'npMeltout' || player.np < 100) return;
  player.np = 0;
  player.state = 'npMeltout';
  player.stateTimer = 0;
  player.stateDuration = 18.5;
  player.npFreezeTimer = 0;
  player.tickTimer = 0;
  autoFaceTarget(14.0);

  let targetEnemy = null;
  if (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0)) {
    targetEnemy = player.lockedTarget;
  } else {
    let minD = 18;
    for (const en of enemies) {
      if (en.hp <= 0 || en.dyingTimer > 0) continue;
      const d = player.pos.distanceTo(en.group.position);
      if (d < minD) { minD = d; targetEnemy = en; }
    }
  }

  const startPos = player.pos.clone();
  let targetCenter;
  if (targetEnemy) {
    targetCenter = targetEnemy.group.position.clone();
  } else {
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const tx = startPos.x + fwd.x * 5.5;
    const tz = startPos.z + fwd.z * 5.5;
    targetCenter = new THREE.Vector3(tx, getGroundHeightAt(tx, tz), tz);
  }

  const dirVec = targetCenter.clone().sub(startPos).setY(0);
  if (dirVec.lengthSq() < 0.01) dirVec.set(Math.sin(player.yaw), 0, Math.cos(player.yaw));
  dirVec.normalize();
  const baseYaw = Math.atan2(dirVec.x, dirVec.z);

  const behindPos1 = targetCenter.clone().addScaledVector(dirVec, 3.0);
  behindPos1.y = getGroundHeightAt(behindPos1.x, behindPos1.z);

  const behindPos2 = targetCenter.clone().addScaledVector(dirVec, -3.0);
  behindPos2.y = getGroundHeightAt(behindPos2.x, behindPos2.z);

  const exitPos = isWorldWalkable(behindPos2.x, behindPos2.z) ? behindPos2.clone() : startPos.clone();

  player.npCenter.copy(targetCenter);
  player.npData = {
    startPos,
    targetCenter,
    dirVec,
    baseYaw,
    behindPos1,
    behindPos2,
    exitPos,
    rippleTimer: 0,
    stage2HitDone: false,
    stage3HitDone: false,
    stage4Started: false,
    stage5GlintDone: false,
    stage6KickDone: false
  };

  npTornado.setVisible(false);
  showBanner('弁財天五弦琵琶', 'SARASWATI MELTOUT // NOBLE PHANTASM', 2800, false);
  SoundFX.playNoblePhantasm();
  spawnShockwave(startPos, 0x5ce1e6, 5.5, 0.65);
  spawnSparks(startPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 22, 0x80f4ff, 6, 6);
}

function initFloorStageState() {
  floorState.shardsCollected = 0;
  floorState.stageKills = 0;
  floorState.killsNeededForShard = 3;
  floorState.shardSpawnedInStage = false;
  floorState.awaitingBridgeTraversal = false;
  floorState.awaitingMidBossDefeat = false;
  floorState.lockedStageId = 0;
  floorState.explorationWalked = 0;
  floorState.explorationNeeded = 24;
  floorState.stageEnemiesUnlocked = false;
  floorState.shardRespawnKillsNeeded = 0;
  floorState.bossSpawned = false;
  floorState.bossDefeated = false;
  floorState.exitPortalPos = null;
  exitPortalGroup.visible = false;
  clearSakuraShards();
  resetDynamicStageWorld();
  updateWorldChunks(0, 0, spawnEnemiesInChunk);
}

function advanceToNextFloor() {
  LocalBGM.playMode('normal', true);
  floorState.floor++;
  clearBossWarnings();
  clearBlackHoles();
  setBossMusicMode(false);

  player.lockedTarget = null;
  player.level++;
  player.atkMult += 0.24;
  player.maxHp += 250;
  player.hp = player.maxHp;
  player.maxMp += 40;
  player.mp = player.maxMp;
  player.np = Math.min(100, player.np + 50);

  applyFloorTheme(floorState.floor);

  for (const en of enemies) scene.remove(en.group);
  enemies.length = 0;
  updateBossHUD(null);

  player.pos.set(0, 0, 0);
  initFloorStageState();

  document.getElementById('floor-title').textContent = `FLOOR - ${String(floorState.floor).padStart(2, '0')}`;
  document.getElementById('lv-text').textContent = `LV.${player.level}`;

  SoundFX.playNoblePhantasm();
  spawnShockwave(player.pos, 0x5ce1e6, 9.0, 0.6);
  saveGameProgress();

  VoiceFX.play('battleStart');
  openTalentSelectionModal();
}

const minimapCanvas = document.getElementById('minimap');
const mCtx = minimapCanvas.getContext('2d');

function updateMinimap() {
  const w = minimapCanvas.width, h = minimapCanvas.height;
  mCtx.clearRect(0, 0, w, h);
  const scale = 3.0, cx = w / 2, cy = h / 2;
  const pGx = Math.floor((player.pos.x + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
  const pGz = Math.floor((player.pos.z + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);

  for (let dx = -3; dx <= 3; dx++) {
    for (let dz = -3; dz <= 3; dz++) {
      const gx = pGx + dx, gz = pGz + dz;
      const wx = gx * CONFIG.CELL_SIZE;
      const wz = gz * CONFIG.CELL_SIZE;
      if (!isWorldWalkable(wx, wz)) continue;
      const sx = cx + (wx - player.pos.x) * scale;
      const sy = cy + (wz - player.pos.z) * scale;
      const size = CONFIG.CELL_SIZE * scale;
      const gh = getGroundHeightAt(wx, wz);

      mCtx.fillStyle = Math.abs(gh) > 0.3 ? 'rgba(92, 225, 230, 0.45)' : 'rgba(43, 158, 220, 0.26)';
      mCtx.strokeStyle = 'rgba(130, 235, 255, 0.7)';
      mCtx.lineWidth = 1;
      mCtx.fillRect(sx - size / 2, sy - size / 2, size, size);
      mCtx.strokeRect(sx - size / 2, sy - size / 2, size, size);
    }
  }

  for (const s of sakuraShards) {
    if (s.collected) continue;
    const sx = Math.max(6, Math.min(w - 6, cx + (s.pos.x - player.pos.x) * scale));
    const sy = Math.max(6, Math.min(h - 6, cy + (s.pos.z - player.pos.z) * scale));
    mCtx.fillStyle = '#ff85c0';
    mCtx.beginPath();
    mCtx.arc(sx, sy, 4.2, 0, Math.PI * 2);
    mCtx.fill();
  }

  for (const f of healingFountains) {
    const sx = Math.max(6, Math.min(w - 6, cx + (f.pos.x - player.pos.x) * scale));
    const sy = Math.max(6, Math.min(h - 6, cy + (f.pos.z - player.pos.z) * scale));
    mCtx.fillStyle = '#34d399';
    mCtx.beginPath();
    mCtx.arc(sx, sy, 4.0, 0, Math.PI * 2);
    mCtx.fill();
  }

  for (const en of enemies) {
    const sx = cx + (en.group.position.x - player.pos.x) * scale;
    const sy = cy + (en.group.position.z - player.pos.z) * scale;
    if (sx < 4 || sx > w - 4 || sy < 4 || sy > h - 4) continue;
    mCtx.fillStyle = (en.isBoss || en.isMidBoss) ? '#ff2a6d' : (en.kind === 'demonScale' ? '#fbbf24' : (en.kind === 'eater' ? '#ff9e00' : '#c084fc'));
    mCtx.beginPath();
    mCtx.arc(sx, sy, (en.isBoss || en.isMidBoss) ? 6.2 : 3.4, 0, Math.PI * 2);
    mCtx.fill();
  }

  if (floorState.exitPortalPos) {
    const sx = Math.max(8, Math.min(w - 8, cx + (floorState.exitPortalPos.x - player.pos.x) * scale));
    const sy = Math.max(8, Math.min(h - 8, cy + (floorState.exitPortalPos.z - player.pos.z) * scale));
    mCtx.fillStyle = '#ffd54f';
    mCtx.fillRect(sx - 4.5, sy - 4.5, 9, 9);
  }

  mCtx.save();
  mCtx.translate(cx, cy);
  mCtx.rotate(-player.yaw);
  mCtx.fillStyle = '#ffffff';
  mCtx.beginPath(); mCtx.moveTo(0, 6); mCtx.lineTo(-4.5, -5); mCtx.lineTo(0, -2.5); mCtx.lineTo(4.5, -5); mCtx.closePath();
  mCtx.fill();
  mCtx.restore();
}

function updateHUD() {
  document.getElementById('hp-bar').style.width = `${(player.hp / player.maxHp) * 100}%`;
  document.getElementById('hp-text').textContent = Math.round(player.hp);
  document.getElementById('mp-bar').style.width = `${(player.mp / player.maxMp) * 100}%`;
  document.getElementById('mp-text').textContent = Math.floor(player.mp);
  document.getElementById('np-bar').style.width = `${player.np}%`;
  document.getElementById('np-text').textContent = `${Math.floor(player.np)}%`;
  document.getElementById('talent-count-text').textContent = `${getTotalTalentCount()} 項`;
  document.getElementById('shard-status').textContent = `${floorState.shardsCollected} / ${floorState.targetShards}`;
  // 動態切換 F 技能名稱（靈基 1：完全流體 / 靈基 3：嗜虐體質）
  const nameF = document.getElementById('name-f');
  if (nameF) {
    nameF.textContent = player.ascension === 3 ? '嗜虐體質' : '完全流體';
  }

  // 更新 Q 左側閃避 (Shift) 冷卻顯示
  const cdDash = document.getElementById('cd-dash');
  if (cdDash) {
    if (player.dashCooldown > 0) {
      cdDash.style.opacity = '1';
      cdDash.textContent = player.dashCooldown.toFixed(1);
    } else {
      cdDash.style.opacity = '0';
    }
  }

  const compassEl = document.getElementById('stair-compass');
  if (floorState.awaitingBridgeTraversal && activeBridgeEntrancePos) {
    compassEl.style.display = 'flex';
    const dx = activeBridgeEntrancePos.x - player.pos.x;
    const dz = activeBridgeEntrancePos.z - player.pos.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const worldAngle = Math.atan2(dx, dz);
    const relAngle = worldAngle - camState.yaw;
    document.getElementById('compass-arrow').style.transform = `rotate(${-relAngle}rad)`;
    document.getElementById('compass-text').textContent = `前往新開啟樓梯 (${dist}m)`;
  } else {
    compassEl.style.display = 'none';
  }

  const objEl = document.getElementById('obj-status');
  if (player.dyingTimer > 0) {
    objEl.textContent = '英靈退去中...';
    objEl.style.color = '#fbbf24';
  } else if (player.respawnHoldTimer > 0) {
    objEl.textContent = '靈基重構中...';
    objEl.style.color = '#80f4ff';
  } else if (floorState.bossDefeated) {
    objEl.textContent = '傳送門已開啟（走入光門）';
    objEl.style.color = '#80f4ff';
  } else if (floorState.bossSpawned) {
    objEl.textContent = '魔神柱討伐戰中！';
    objEl.style.color = '#ff7597';
  } else if (floorState.awaitingMidBossDefeat) {
    objEl.textContent = '討伐中級守護者！';
    objEl.style.color = '#ff7597';
  } else if (floorState.awaitingBridgeTraversal) {
    objEl.textContent = '依箭頭前往新樓梯';
    objEl.style.color = '#80f4ff';
  } else if (!floorState.stageEnemiesUnlocked) {
    const walked = Math.min(floorState.explorationNeeded, Math.floor(floorState.explorationWalked));
    objEl.textContent = `探索新樓層 (${walked}/${floorState.explorationNeeded}m)`;
    objEl.style.color = '#80f4ff';
  } else if (!floorState.shardSpawnedInStage) {
    const need = floorState.shardRespawnKillsNeeded > 0
      ? floorState.shardRespawnKillsNeeded
      : Math.max(0, floorState.killsNeededForShard - floorState.stageKills);
    objEl.textContent = `擊敗 ${need} 隻怪後生成碎片`;
    objEl.style.color = '#ffd54f';
  } else {
    objEl.textContent = `拾取櫻花碎片 (${floorState.shardsCollected}/${floorState.targetShards})`;
    objEl.style.color = '#ff85c0';
  }

  const npReady = player.np >= 100;
  document.getElementById('np-bar').classList.toggle('ready', npReady);
  document.getElementById('np-slot').classList.toggle('ready', npReady);

  ['q', 'e', 'r', 'f'].forEach(k => {
    const ov = document.getElementById(`cd-${k}`);
    const cd = player.cooldowns[k];
    if (cd > 0) { ov.style.opacity = '1'; ov.textContent = cd.toFixed(1); }
    else ov.style.opacity = '0';
  });
  document.getElementById('slot-f').classList.toggle('active-buff', player.buffTimer > 0);

  const comboBox = document.getElementById('combo-box');
  if (player.comboCount > 0) {
    comboBox.style.opacity = '1';
    document.getElementById('combo-num').textContent = player.comboCount;
    const stepName = CONFIG.COMBO_NAMES[(player.comboStep || 1) - 1];
    document.getElementById('combo-text').textContent = `HITS // ${stepName}`;
  } else {
    comboBox.style.opacity = '0';
  }
}

function switchAscension(stage, shouldSave = true) {
  if (stage === player.ascension && shouldSave) return;
  if (shouldSave && player.ascSwitchCooldown > 0) return;
  if (shouldSave) {
    VoiceFX.play('ascSwitch');
    player.ascSwitchCooldown = 1.2;
    player.buffTimer = 0;
    player.sadisticStacks = 0;
    melt.tips.shieldAura.visible = false;
    SoundFX.playSkillChime(stage === 3 ? 660 : 440, stage === 3 ? 1320 : 880);
    spawnShockwave(player.pos, stage === 3 ? 0x80f4ff : 0x3b82f6, 4.8, 0.4);
    showBanner(
      stage === 3 ? '姿態切換：白紗晶刃（靈巧型）' : '姿態切換：黑藍刃裝（重裝型）',
      stage === 3 ? '攻速/移速提升・普攻附帶中距離水刃波・F鍵：嗜虐體質' : '普攻傷害提升・強擊退・F鍵：律動光盾',
      2000,
      false
    );
  }
  player.ascension = stage;
  melt.setAscension(stage);
  document.getElementById('btn-asc1').classList.toggle('active', stage === 1);
  document.getElementById('btn-asc3').classList.toggle('active', stage === 3);
  const portraitEl = document.getElementById('melt-portrait');
  if (portraitEl) {
    portraitEl.src = stage === 3 ? './melt_asc3.png' : './melt_asc1.png';
  }
  if (shouldSave) saveGameProgress();
}
document.getElementById('btn-asc1').onclick = () => switchAscension(1, true);
document.getElementById('btn-asc3').onclick = () => switchAscension(3, true);

loadGameProgress();
initFloorStageState();

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.05);

  if (!isGameStarted) {
    composer.render();
    return;
  }

  if (isTalentModalOpen || isAudioModalOpen) {
  updateHUD();
  composer.render();
  return;
}

  if (player.hitStopTimer > 0) {
    player.hitStopTimer -= rawDt;
    composer.render();
    return;
  }

  const dt = rawDt;
  const stats = getComputedStats();
  const prevPlayerPos = player.pos.clone();

  if (player.perfectDodgeCooldown > 0) player.perfectDodgeCooldown -= dt;
  if (player.dodgeWindowTimer > 0) player.dodgeWindowTimer -= dt;
  if (player.bulletTimeTimer > 0) {
    player.bulletTimeTimer -= dt;
    if (player.bulletTimeTimer <= 0) {
      player.bulletTimeTimer = 0;
      player.canCounter = false;
    }
  }
  const worldDt = player.bulletTimeTimer > 0 ? dt * 0.22 : dt;

  // --- 1. 角色 3 秒「英靈退去」金色霧氣與白光靈基解體演出 ---
  if (player.dyingTimer > 0) {
    player.dyingTimer -= dt;
    const dissolveRatio = Math.min(1, 1 - Math.max(0, player.dyingTimer / 3.0));
    melt.setDissolveEffect(dissolveRatio);

    if (Math.random() < 0.72) {
      spawnDenseMistCloud(player.pos, Math.random() < 0.5 ? 0xfbbf24 : 0xfef08a, 3, 0.95, 2.25, 0.62);
    }

    for (let g = 0; g < 2; g++) {
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.3 + Math.random() * 1.4;
      const goldPos = new THREE.Vector3(
        player.pos.x + Math.cos(ang) * rad,
        player.pos.y + 0.3 + Math.random() * 1.6,
        player.pos.z + Math.sin(ang) * rad
      );
      spawnSparks(goldPos, 2, g % 2 === 0 ? 0xfbbf24 : 0xfef08a, 4.2, 4.5);
    }

    if (player.dyingTimer <= 0) {
      player.dyingTimer = 0;
      const safeSpawn = getCurrentPlatformSpawnPos();
      player.pos.copy(safeSpawn);
      player.hp = player.maxHp;
      player.mp = player.maxMp;
      player.respawnHoldTimer = 3.0;
      player.state = 'idle';
      melt.setDissolveEffect(1.0);
      SoundFX.playServantDissolve(true);
      spawnShockwave(player.pos, 0xfbbf24, 6.5, 0.65);
      showBanner('靈基重構', 'SAINT GRAPH REBUILD // 於當前區域平台重塑靈基中...', 2800, false);
    }

    melt.root.position.copy(player.pos);
    melt.root.rotation.y = player.yaw;
    melt.updateAnimation(dt, 'idle', 0);
    
    updateVFXAndProjectiles(dt, clock.elapsedTime, player.pos, takePlayerDamage, healPlayerFromFountain, onSakuraShardMissed);
    updateWorldChunks(player.pos.x, player.pos.z, spawnEnemiesInChunk);
    updateHUD();
    composer.render();
    return;
  }

  // --- 2. 復活後停留原地 3 秒「靈基重構」光效凝聚 ---
  if (player.respawnHoldTimer > 0) {
    player.respawnHoldTimer -= dt;
    const holdRatio = Math.max(0, player.respawnHoldTimer / 3.0);
    melt.setDissolveEffect(holdRatio);
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

    if (Math.random() < 0.45) {
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 1, 0x80f4ff, 3.5, 3.5);
    }
    if (player.respawnHoldTimer <= 0) {
      player.respawnHoldTimer = 0;
      melt.setDissolveEffect(0);
      VoiceFX.play('battleStart');
    }
  } else {
    melt.setDissolveEffect(0);
  }

  if (player.stunTimer > 0) {
    player.stunTimer -= dt;
    melt.tips.stunAura.visible = true;
    melt.tips.stunAura.rotation.y += dt * 7.5;
    if (player.stunTimer <= 0) {
      player.stunTimer = 0;
      melt.tips.stunAura.visible = false;
      player.state = 'idle';
    }
  } else {
    melt.tips.stunAura.visible = false;
  }

  if (isLeftMouseDown && player.respawnHoldTimer <= 0 && player.stunTimer <= 0) {
    if (!isBusy()) startAttackStep(1);
    else if (player.state.startsWith('attack') && player.comboStep < 4) player.queuedNextAttack = true;
  }

  if (player.dashCooldown > 0) player.dashCooldown -= dt;
  if (player.ascSwitchCooldown > 0) player.ascSwitchCooldown -= dt;
  ['q', 'e', 'r', 'f'].forEach(k => { if (player.cooldowns[k] > 0) player.cooldowns[k] = Math.max(0, player.cooldowns[k] - dt); });
  if (player.comboResetTimer > 0) {
    player.comboResetTimer -= dt;
    if (player.comboResetTimer <= 0) player.comboCount = 0;
  }
  if (player.buffTimer > 0) {
    player.buffTimer -= dt;
    melt.tips.shieldAura.rotation.y += dt * 2.5;
    melt.tips.shieldAura.rotation.x += dt * 1.2;
    player.mp = Math.min(player.maxMp, player.mp + dt * (stats.mpRegen * 2.0));
    if (player.buffTimer <= 0) melt.tips.shieldAura.visible = false;
  } else {
    player.mp = Math.min(player.maxMp, player.mp + dt * stats.mpRegen);
  }

  let inX = 0, inZ = 0;
  if (player.respawnHoldTimer <= 0 && player.stunTimer <= 0) {
    if (keys['w']) inZ += 1;
    if (keys['s']) inZ -= 1;
    if (keys['a']) inX += 1;
    if (keys['d']) inX -= 1;
  }
  const hasMoveInput = inX !== 0 || inZ !== 0;

  const camForward = new THREE.Vector3(Math.sin(camState.yaw), 0, Math.cos(camState.yaw));
  const camRight = new THREE.Vector3(Math.cos(camState.yaw), 0, -Math.sin(camState.yaw));
  const moveDir = new THREE.Vector3().addScaledVector(camForward, inZ).addScaledVector(camRight, inX);
  if (moveDir.lengthSq() > 0) moveDir.normalize();

  let cinematicCamPos = null;
  let cinematicLookAt = null;

  if (player.respawnHoldTimer > 0) {
    player.state = 'idle';
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

  } else if (player.stunTimer > 0) {
    player.state = 'stunned';
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

  } else if (player.state === 'dash') {
    player.stateTimer += dt;
    moveEntitySafely(player.pos, Math.sin(player.yaw) * CONFIG.DASH_SPEED * dt, Math.cos(player.yaw) * CONFIG.DASH_SPEED * dt);
    if (player.stateTimer >= player.stateDuration) player.state = hasMoveInput ? 'run' : 'idle';

  } else if (player.state === 'perfectDodge') {
    player.stateTimer += dt;
    moveEntitySafely(player.pos, -Math.sin(player.yaw) * 4.2 * dt, -Math.cos(player.yaw) * 4.2 * dt);
    if (player.stateTimer >= player.stateDuration) {
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'perfectCounter') {
    player.stateTimer += dt;
    const p = Math.min(1, player.stateTimer / player.stateDuration);
    if (p >= 0.18 && !player.skillImpactDone) {
      player.skillImpactDone = true;
      camState.shake = 0.42;
      player.hitStopTimer = 0.06;
      SoundFX.playHit(true);

      const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      const strikePos = player.pos.clone().addScaledVector(fwd, 3.0);
      spawnCrossGlint(strikePos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0xffffff, 5.8, 0.55);
      spawnSlashWave(player.pos, player.yaw, 0.06, 0x80f4ff, 2.6 * stats.reachMult);
      spawnSlashWave(player.pos, player.yaw, -0.12, 0xff66c4, 2.2 * stats.reachMult);
      spawnShockwave(strikePos, 0x80f4ff, 8.2 * stats.reachMult, 0.45);

      for (const en of [...enemies]) {
        if (en.dyingTimer > 0) continue;
        const distFromStrike = en.group.position.distanceTo(strikePos);
        const distFromPlayer = en.group.position.distanceTo(player.pos);
        const hitRange = (en.isBoss ? 8.2 : 7.6) * stats.reachMult;
        if (distFromStrike < hitRange || distFromPlayer < 4.5 * stats.reachMult) {
          const toEn = en.group.position.clone().sub(player.pos).setY(0);
          const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
          const pushForce = pushDir.clone().multiplyScalar(18.0);
          if (en.isMidBoss) {
            moveEntitySafely(en.group.position, pushDir.x * 4.8, pushDir.z * 4.8, 0.85);
          }
          damageEnemy(en, 360, pushForce, '#ffeb3b', true, 22);
        }
      }
    }
    if (player.stateTimer >= player.stateDuration) {
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillQ') {
    player.stateTimer += dt;
    const pTime = player.stateTimer;
    const qd = player.skillQ_data || { countered: false, sweepDone: false, slamDone: false };
    const isAsc3 = player.ascension === 3;
    const t1 = isAsc3 ? 0.20 : 0.55;
    const t2 = t1 + 0.23;
    const t3 = t2 + 0.27;
    const t4 = t3 + 0.60;
    const counterMult = qd.countered ? 1.6 : 1.0;

    // 階段 02：左腳橫踢（靈基 3 發射橫向中距離藍色水波飛彈）
    if (pTime >= t1 + 0.08 && !qd.sweepDone) {
      qd.sweepDone = true;
      SoundFX.playSlash(700, 0.14);
      const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));

      if (isAsc3) {
        spawnWaterWaveProjectile(player.pos, player.yaw, false, 185, stats.reachMult);
        spawnShockwave(player.pos, 0x00f0ff, 4.2 * stats.reachMult, 0.30);
      } else {
        // 靈基 1：近距離強力橫掃
        spawnSlashWave(player.pos, player.yaw, 0.05, qd.countered ? 0xffd54f : 0x60a5fa, 1.8 * stats.reachMult);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          const d = Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
          if (d < 4.5 * stats.reachMult) {
            damageEnemy(en, Math.round(145 * counterMult), null, qd.countered ? '#ffeb3b' : '#93c5fd', qd.countered, 8);
          }
        }
      }
    }

    // 階段 04：前空翻劈下（靈基 1 重劈擊退 / 靈基 3 發射垂直中距離藍色水波飛彈）
    if (pTime >= t4 - 0.14 && !qd.slamDone) {
      qd.slamDone = true;
      camState.shake = qd.countered ? 0.48 : 0.34;
      player.hitStopTimer = 0.05;
      SoundFX.playHit(true);
      const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));

      if (isAsc3) {
        spawnWaterWaveProjectile(player.pos, player.yaw, true, 245, stats.reachMult);
        spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0x38bdf8, 4.8, 0.42);
      } else {
        // 靈基 1：重裝劈下＋擊退敵人
        const slamPos = player.pos.clone().addScaledVector(fwd, 2.4);
        spawnCrossGlint(slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), qd.countered ? 0xffeb3b : 0xe0f7ff, 6.0, 0.52);
        spawnShockwave(slamPos, qd.countered ? 0xffd54f : 0x60a5fa, 7.2 * stats.reachMult, 0.45);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          const d = Math.hypot(slamPos.x - en.group.position.x, slamPos.z - en.group.position.z);
          if (d < (en.isBoss ? 5.6 : 4.8) * stats.reachMult) {
            const toEn = en.group.position.clone().sub(player.pos).setY(0);
            const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
            damageEnemy(en, Math.round(310 * counterMult), dir.multiplyScalar(17.5), qd.countered ? '#ffeb3b' : '#e0f7ff', true, 14);
          }
        }
      }
    }

    if (player.stateTimer >= player.stateDuration) {
      player.skillQ_data = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillE') {
    player.stateTimer += dt;
    const p = Math.min(1, player.stateTimer / player.stateDuration);
    if (p >= 0.22 && p < 0.72) {
      moveEntitySafely(player.pos, Math.sin(player.yaw) * 21.5 * dt, Math.cos(player.yaw) * 21.5 * dt);
      // 突進期間噴出灼燒紅橘色火星
      if (Math.random() < 0.75) {
        const kneePos = new THREE.Vector3();
        melt.bones.kneeR.getWorldPosition(kneePos);
        spawnSparks(kneePos, 2, Math.random() < 0.5 ? 0xff2a2a : 0xff7b00, 4.5, 2.5);
      }
      if (!player.skillImpactDone && p >= 0.36) {
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          const dist = player.pos.distanceTo(en.group.position);
          if (dist < (en.isBoss ? 4.4 : 3.2) * stats.reachMult) {
            player.skillImpactDone = true;
            camState.shake = 0.34;
            player.hitStopTimer = 0.048;
            SoundFX.playHit(true);
            const hitSpot = en.group.position.clone().add(new THREE.Vector3(0, 1.15, 0));
            spawnCrossGlint(hitSpot, 0xff4d4d, 4.8, 0.55);
            spawnShockwave(en.group.position, 0xff2a2a, 6.2 * stats.reachMult, 0.42);
            const push = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw)).multiplyScalar(8.5);
            damageEnemy(en, 240, push, '#ff6b6b', true, 12);
            break;
          }
        }
      }
    }
    if (player.stateTimer >= player.stateDuration) {
      player.state = player.ascension === 1 ? 'skillE_asc1' : 'skillE_asc3';
      player.stateTimer = 0;
      player.stateDuration = player.ascension === 1 ? 2.25 : 2.55;
      player.tickTimer = 0;
      player.skillImpactDone = false;
      player.skillE_stompFlags = null;
      player.skillE_hitFlags = null;
      autoFaceTarget(8.5);
    }
  
  } else if (player.state === 'skillE_asc1') {
    // [靈基 1 強化連段] 總長 2.25 秒（與 player_melt.js 嚴格同步）
    player.stateTimer += dt;
    const totalDur = 2.25;
    const pTime = player.stateTimer;

    if (!player.skillE_stompFlags) {
      player.skillE_stompFlags = { hits: [false, false, false, false, false], final: false };
    }

    // 1. 0.42 ~ 1.32：連續下踩 5 次（鎖死滯空不位移、不擊退）
    if (pTime >= 0.42 && pTime < 1.32) {
      const localT = pTime - 0.42;
      const stepIdx = Math.min(4, Math.floor(localT / 0.18));
      const sub = (localT % 0.18) / 0.18;
      if (sub >= 0.45 && !player.skillE_stompFlags.hits[stepIdx]) {
        player.skillE_stompFlags.hits[stepIdx] = true;
        camState.shake = 0.16;
        SoundFX.playHit(false);
        const flashPos = player.pos.clone().add(new THREE.Vector3(0, 0.65, 0));
        spawnCrossGlint(flashPos, 0xe0f7ff, 3.6, 0.28);
        spawnShockwave(player.pos, 0xc8f2ff, 4.2 * stats.reachMult, 0.26);
        spawnSparks(flashPos, 8, 0xe0f7ff, 5.5, 3.5);

        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.2 : 4.2) * stats.reachMult) {
            damageEnemy(en, 95, null, '#e0f7ff', false, 5);
          }
        }
      }
    }

    // 2. 1.32 ~ 1.62：空中蓄力停頓
    if (pTime >= 1.32 && pTime < 1.62 && Math.random() < 0.65) {
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 2.8, 0)), 2, 0xe0f7ff, 4.0, 2.5);
    }

    // 3. 1.84：最後全力重踩 + 強力擊退
    if (pTime >= 1.84 && !player.skillE_stompFlags.final) {
      player.skillE_stompFlags.final = true;
      camState.shake = 0.46;
      player.hitStopTimer = 0.055;
      SoundFX.playHit(true);
      const impactPos = player.pos.clone().add(new THREE.Vector3(0, 0.85, 0));
      spawnCrossGlint(impactPos, 0xffffff, 6.8, 0.55);
      spawnShockwave(player.pos, 0x80f4ff, 8.2 * stats.reachMult, 0.48);
      spawnSparks(impactPos, 20, 0xe0f7ff, 8.0, 5.0);

      for (const en of [...enemies]) {
        if (en.dyingTimer > 0) continue;
        if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.6 : 4.8) * stats.reachMult) {
          const toEn = en.group.position.clone().sub(player.pos).setY(0);
          const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
          damageEnemy(en, 320, dir.multiplyScalar(18.0), '#e0f7ff', true, 16);
        }
      }
    }

    if (player.stateTimer >= totalDur) {
      player.skillE_stompFlags = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillE_asc3') {
    // [靈基 3 強化連段] 總長 2.55 秒（三次翻滾與飛踢皆改為全程持續掃描 Set，穩定不漏判）
    player.stateTimer += dt;
    const totalDur = 2.55;
    const pTime = player.stateTimer;

    if (!player.skillE_hitFlags) {
      player.skillE_hitFlags = {
        flip1HitSet: new Set(),
        flip2HitSet: new Set(),
        flip3HitSet: new Set(),
        kickHitSet: new Set(),
        fx1: false, fx2: false, fx3: false
      };
    }

    const dist2D = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

    // 1. 第 1 次後空翻持續掃描 (0.00 ~ 0.24)
    if (pTime < 0.24) {
      if (!player.skillE_hitFlags.fx1 && pTime >= 0.08) {
        player.skillE_hitFlags.fx1 = true;
        camState.shake = 0.20;
        SoundFX.playSlash(680, 0.12);
        spawnShockwave(player.pos, 0x38bdf8, 4.6 * stats.reachMult, 0.32);
      }
      for (const en of [...enemies]) {
        if (en.dyingTimer > 0 || player.skillE_hitFlags.flip1HitSet.has(en)) continue;
        if (dist2D(player.pos, en.group.position) < (en.isBoss ? 5.4 : 4.5) * stats.reachMult) {
          player.skillE_hitFlags.flip1HitSet.add(en);
          damageEnemy(en, 120, null, '#80f4ff', false, 5);
        }
      }
    }

    // 2. 第 2 次後空翻持續掃描 (0.46 ~ 0.70)
    if (pTime >= 0.46 && pTime < 0.70) {
      if (!player.skillE_hitFlags.fx2 && pTime >= 0.54) {
        player.skillE_hitFlags.fx2 = true;
        camState.shake = 0.20;
        SoundFX.playSlash(720, 0.12);
        spawnShockwave(player.pos, 0x38bdf8, 4.8 * stats.reachMult, 0.32);
      }
      for (const en of [...enemies]) {
        if (en.dyingTimer > 0 || player.skillE_hitFlags.flip2HitSet.has(en)) continue;
        if (dist2D(player.pos, en.group.position) < (en.isBoss ? 5.4 : 4.5) * stats.reachMult) {
          player.skillE_hitFlags.flip2HitSet.add(en);
          damageEnemy(en, 140, null, '#80f4ff', false, 5);
        }
      }
    }

    // 3. 第 3 次高空起跳持續掃描 (0.92 ~ 1.16)
    if (pTime >= 0.92 && pTime < 1.16) {
      if (!player.skillE_hitFlags.fx3 && pTime >= 1.00) {
        player.skillE_hitFlags.fx3 = true;
        camState.shake = 0.26;
        SoundFX.playSlash(780, 0.14);
        spawnShockwave(player.pos, 0x00f0ff, 5.4 * stats.reachMult, 0.35);
      }
      for (const en of [...enemies]) {
        if (en.dyingTimer > 0 || player.skillE_hitFlags.flip3HitSet.has(en)) continue;
        if (dist2D(player.pos, en.group.position) < (en.isBoss ? 5.6 : 4.6) * stats.reachMult) {
          player.skillE_hitFlags.flip3HitSet.add(en);
          damageEnemy(en, 160, null, '#00f0ff', true, 6);
        }
      }
    }

    // 4. 圖 1 腳尖藍光集氣粒子 (1.28 ~ 1.55)
    if (pTime >= 1.28 && pTime < 1.55 && Math.random() < 0.78) {
      const tipPos = new THREE.Vector3();
      melt.tips.bladeTipR.getWorldPosition(tipPos);
      spawnSparks(tipPos, 2, 0x00f0ff, 4.5, 3.0);
    }

    // 5. 圖 2 尖刺狀飛踢（1.55 ~ 1.88 全程持續掃描）
    if (pTime >= 1.55 && pTime < 1.88) {
      moveEntitySafely(player.pos, Math.sin(player.yaw) * 22.0 * dt, Math.cos(player.yaw) * 22.0 * dt);

      let hitAnyThisFrame = false;
      const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      const strikeCenter = player.pos.clone().addScaledVector(fwd, 1.2);

      for (const en of [...enemies]) {
        if (en.dyingTimer > 0 || player.skillE_hitFlags.kickHitSet.has(en)) continue;
        const dPlayer = dist2D(player.pos, en.group.position);
        const dStrike = dist2D(strikeCenter, en.group.position);
        if (Math.min(dPlayer, dStrike) < (en.isBoss ? 5.8 : 4.8) * stats.reachMult) {
          player.skillE_hitFlags.kickHitSet.add(en);
          hitAnyThisFrame = true;
          const toEn = en.group.position.clone().sub(player.pos).setY(0);
          const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
          damageEnemy(en, 380, dir.multiplyScalar(18.5), '#00f0ff', true, 16);
        }
      }

      if (hitAnyThisFrame) {
        camState.shake = 0.44;
        player.hitStopTimer = 0.055;
        SoundFX.playHit(true);
        spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0x00f0ff, 6.2, 0.65);
        spawnShockwave(player.pos, 0x38bdf8, 7.5 * stats.reachMult, 0.48);
      }
    }

    // 6. 圖 3 觸地緩衝後優雅後跳 (2.08 ~ 2.52)
    if (pTime >= 2.08 && pTime < 2.52) {
      moveEntitySafely(player.pos, -Math.sin(player.yaw) * 15.5 * dt, -Math.cos(player.yaw) * 15.5 * dt);
    }

    if (player.stateTimer >= totalDur) {
      player.skillE_hitFlags = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillR') {
    // [黑天鵝迴旋] 靈基 1：原地吸引 5 段 + 藍色半透明圓弧 + Ending Pose 擊退與藍白閃光
    //               靈基 3：向前捕捉 + 沿敵人繞圈 7 段 + Ending Pose 傷害後向後跳躍拉開距離
    player.stateTimer += dt;
    const totalDur = player.stateDuration;
    const p = Math.min(1, player.stateTimer / totalDur);
    const rd = player.skillR_data || { hitsDone: 0, endingDone: false, capturedTarget: null, orbitAngle: player.yaw + Math.PI };

    // 旋轉期間產生藍色半透明圓弧光影與粒子
    if (p < 0.80) {
      if (Math.random() < 0.72) {
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 2, 0x60a5fa, 5.5, 4.0);
      }
      if (player.tickTimer >= 0.14) {
        spawnSlashWave(player.pos, player.yaw + p * Math.PI * 10, 0.08, 0x3b82f6, 1.55 * stats.reachMult);
      }
    }

    if (player.ascension === 1) {
      // ---------- 靈基 1：原地旋轉吸引 5 段傷害 ----------
      for (const en of enemies) {
        if (en.isBoss || en.isMidBoss || en.kind === 'demonScale' || en.dyingTimer > 0) continue;
        const toCenter = player.pos.clone().sub(en.group.position).setY(0);
        const d = toCenter.length();
        if (d > 1.4 && d < 7.6 * stats.reachMult) {
          toCenter.normalize();
          moveEntitySafely(en.group.position, toCenter.x * 6.2 * dt, toCenter.z * 6.2 * dt, 0.6);
        }
      }

      if (p < 0.80) {
        player.tickTimer += dt;
        const hitInterval = (totalDur * 0.80) / 5;
        if (rd.hitsDone < 5 && player.tickTimer >= hitInterval) {
          player.tickTimer -= hitInterval;
          rd.hitsDone++;
          SoundFX.playSlash(660 + rd.hitsDone * 45, 0.10);
          spawnShockwave(player.pos, 0x38bdf8, 4.6 * stats.reachMult, 0.28);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.0 : 4.0) * stats.reachMult) {
              damageEnemy(en, 78, null, '#93c5fd', false, 4);
            }
          }
        }
      } else if (!rd.endingDone) {
        // 靈基 1 Ending Pose：擊退敵人 + 藍白色強閃光
        rd.endingDone = true;
        camState.shake = 0.42;
        player.hitStopTimer = 0.05;
        SoundFX.playHit(true);
        const flashPos = player.pos.clone().add(new THREE.Vector3(0, 1.0, 0));
        spawnCrossGlint(flashPos, 0xe0f7ff, 6.2, 0.55);
        spawnShockwave(player.pos, 0x80f4ff, 7.6 * stats.reachMult, 0.45);
        spawnSparks(flashPos, 20, 0xe0f7ff, 7.5, 4.5);

        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.6 : 4.8) * stats.reachMult) {
            const toEn = en.group.position.clone().sub(player.pos).setY(0);
            const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
            damageEnemy(en, 240, dir.multiplyScalar(17.5), '#e0f7ff', true, 12);
          }
        }
      }
    } else {
      // ---------- 靈基 3：向前旋轉捕捉敵人 -> 繞圈 7 段傷害 -> Ending Pose 後跳 ----------
      if (!rd.capturedTarget && p < 0.28) {
        moveEntitySafely(player.pos, Math.sin(player.yaw) * 18.5 * dt, Math.cos(player.yaw) * 18.5 * dt);
        for (const en of enemies) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 4.2 : 3.0)) {
            rd.capturedTarget = en;
            rd.orbitAngle = Math.atan2(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
            break;
          }
        }
      } else if (rd.capturedTarget && p < 0.80 && rd.capturedTarget.hp > 0 && !(rd.capturedTarget.dyingTimer > 0)) {
        // 沿著捕捉到的敵人繞圈旋轉
        const target = rd.capturedTarget;
        const orbitR = target.isBoss ? 2.6 : 1.8;
        rd.orbitAngle += dt * 11.5;
        const tx = target.group.position.x + Math.sin(rd.orbitAngle) * orbitR;
        const tz = target.group.position.z + Math.cos(rd.orbitAngle) * orbitR;
        if (isWorldWalkable(tx, tz)) {
          player.pos.x = tx;
          player.pos.z = tz;
          player.pos.y = getGroundHeightAt(tx, tz);
        }
        player.yaw = Math.atan2(target.group.position.x - player.pos.x, target.group.position.z - player.pos.z);
      }

      if (p < 0.80) {
        player.tickTimer += dt;
        const hitInterval = (totalDur * 0.80) / 7;
        if (rd.hitsDone < 7 && player.tickTimer >= hitInterval) {
          player.tickTimer -= hitInterval;
          rd.hitsDone++;
          SoundFX.playSlash(740 + rd.hitsDone * 35, 0.09);
          spawnShockwave(player.pos, 0x38bdf8, 4.0 * stats.reachMult, 0.24);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 4.8 : 3.8) * stats.reachMult) {
              damageEnemy(en, 68, null, '#80f4ff', false, 3);
            }
          }
        }
      } else {
        if (!rd.endingDone) {
          rd.endingDone = true;
          camState.shake = 0.36;
          player.hitStopTimer = 0.045;
          SoundFX.playHit(true);
          spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0xe0f7ff, 5.4, 0.48);
          spawnShockwave(player.pos, 0x38bdf8, 6.2 * stats.reachMult, 0.42);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.2 : 4.2) * stats.reachMult) {
              damageEnemy(en, 260, null, '#e0f7ff', true, 12);
            }
          }
        }
        // Ending Pose 期間向後跳躍拉開距離
        moveEntitySafely(player.pos, -Math.sin(player.yaw) * 16.0 * dt, -Math.cos(player.yaw) * 16.0 * dt);
      }
    }

    if (player.stateTimer >= totalDur) {
      player.skillR_data = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillF') {
    player.stateTimer += dt;
    if (player.stateTimer >= player.stateDuration) player.state = hasMoveInput ? 'run' : 'idle';

  } else if (player.state === 'npMeltout') {
    const nd = player.npData;
    if (player.npFreezeTimer > 0) {
      player.npFreezeTimer -= dt;
    } else {
      player.stateTimer += dt;
      player.tickTimer += dt;
    }

    const p = Math.min(1, player.stateTimer / player.stateDuration);
    const rightVec = new THREE.Vector3(Math.cos(nd.baseYaw), 0, -Math.sin(nd.baseYaw));

    if (p < 0.14) {
      player.pos.copy(nd.startPos);
      player.yaw = nd.baseYaw;
      nd.rippleTimer += dt;
      if (nd.rippleTimer >= 0.48) {
        nd.rippleTimer = 0;
        spawnShockwave(player.pos, 0x5ce1e6, 3.6, 0.65);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 8, 0x80f4ff, 4, 4);
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 2.55)
        .addScaledVector(rightVec, 1.35)
        .add(new THREE.Vector3(0, 0.95, 0));
      cinematicLookAt = player.pos.clone().add(new THREE.Vector3(0, 0.85, 0));

    } else if (p < 0.30) {
      const subP = (p - 0.14) / 0.16;
      const moveRatio = Math.min(1, subP / 0.42);
      player.pos.lerpVectors(nd.startPos, nd.behindPos1, moveRatio);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

      if (moveRatio < 1) {
        player.yaw = nd.baseYaw;
        nd.rippleTimer += dt;
        if (nd.rippleTimer >= 0.14) {
          nd.rippleTimer = 0;
          spawnShockwave(player.pos, 0x80f4ff, 2.8, 0.45);
          spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.3, 0)), 6, 0x5ce1e6, 5, 4);
        }
      } else {
        player.yaw = nd.baseYaw + Math.PI;
        if (!nd.stage2HitDone) {
          nd.stage2HitDone = true;
          player.npFreezeTimer = 0.42;
          camState.shake = 0.32;
          SoundFX.playSlash(880, 0.18);
          spawnCrossGlint(nd.targetCenter.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x80f4ff, 4.5, 0.75);
          spawnSlashWave(player.pos, player.yaw, 0.08, 0x80f4ff, 1.55);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (nd.targetCenter.distanceTo(en.group.position) < 6.5) {
              damageEnemy(en, 320, null, '#80f4ff', true, 0);
            }
          }
        }
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 2.2)
        .addScaledVector(rightVec, -2.35)
        .add(new THREE.Vector3(0, 1.05, 0));
      cinematicLookAt = nd.targetCenter.clone().lerp(player.pos, 0.45).add(new THREE.Vector3(0, 1.15, 0));

    } else if (p < 0.46) {
      const subP = (p - 0.30) / 0.16;
      const moveRatio = Math.min(1, subP / 0.42);
      player.pos.lerpVectors(nd.behindPos1, nd.behindPos2, moveRatio);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

      if (moveRatio < 1) {
        player.yaw = nd.baseYaw + Math.PI;
        nd.rippleTimer += dt;
        if (nd.rippleTimer >= 0.14) {
          nd.rippleTimer = 0;
          spawnShockwave(player.pos, 0x5ce1e6, 2.8, 0.45);
        }
      } else {
        player.yaw = nd.baseYaw;
        if (!nd.stage3HitDone) {
          nd.stage3HitDone = true;
          player.npFreezeTimer = 0.42;
          camState.shake = 0.36;
          SoundFX.playHit(true);
          const kneeWorld = new THREE.Vector3();
          melt.bones.kneeR.getWorldPosition(kneeWorld);
          spawnCrossGlint(kneeWorld, 0xff66c4, 4.6, 0.75);
          spawnCrossGlint(nd.targetCenter.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffffff, 4.2, 0.75);
          spawnSlashWave(player.pos, player.yaw, -0.35, 0xff66c4, 1.65);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (nd.targetCenter.distanceTo(en.group.position) < 6.5) {
              damageEnemy(en, 360, null, '#ff66c4', true, 0);
            }
          }
        }
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, -2.3)
        .addScaledVector(rightVec, 2.35)
        .add(new THREE.Vector3(0, 1.05, 0));
      cinematicLookAt = nd.targetCenter.clone().lerp(player.pos, 0.45).add(new THREE.Vector3(0, 1.15, 0));

    } else if (p < 0.76) {
      const subP = (p - 0.46) / 0.30;
      if (!nd.stage4Started) {
        nd.stage4Started = true;
        npTornado.setVisible(true);
        npTornado.setPosition(nd.targetCenter);
        spawnWaterFountainVFX(nd.targetCenter);
        SoundFX.playNoblePhantasm();
      }

      const tornadoScale = subP < 0.15
        ? (subP / 0.15) * 1.15
        : (subP > 0.85 ? 1.15 * (1 - (subP - 0.85) / 0.15) + 0.25 : 1.15);
      npTornado.update(dt, tornadoScale);

      const orbitAng = nd.baseYaw + Math.PI + subP * Math.PI * 10;
      const orbitR = 1.85;
      const ox = nd.targetCenter.x + Math.sin(orbitAng) * orbitR;
      const oz = nd.targetCenter.z + Math.cos(orbitAng) * orbitR;
      player.pos.set(ox, getGroundHeightAt(ox, oz), oz);
      player.yaw = orbitAng + Math.PI / 2;

      if (player.tickTimer >= 0.36) {
        player.tickTimer = 0;
        SoundFX.playSlash(740, 0.12);
        spawnSparks(nd.targetCenter.clone().add(new THREE.Vector3(0, 1.5, 0)), 8, 0x80f4ff, 8, 10);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (nd.targetCenter.distanceTo(en.group.position) < 7.5) {
            damageEnemy(en, 110, null, '#80f4ff', false, 0);
          }
        }
      }

      const camOrbit = nd.baseYaw + subP * Math.PI * 1.6;
      cinematicCamPos = nd.targetCenter.clone().add(new THREE.Vector3(
        Math.sin(camOrbit) * 9.2,
        3.4 + Math.sin(subP * Math.PI) * 1.4,
        Math.cos(camOrbit) * 9.2
      ));
      cinematicLookAt = nd.targetCenter.clone().add(new THREE.Vector3(0, 2.8, 0));

    } else if (p < 0.87) {
      const subP = (p - 0.76) / 0.11;
      npTornado.setVisible(false);
      player.pos.copy(nd.exitPos);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.yaw = nd.baseYaw;

      if (!nd.stage5GlintDone) {
        nd.stage5GlintDone = true;
        spawnShockwave(nd.targetCenter, 0x80f4ff, 8.5, 0.55);
        spawnShockwave(player.pos, 0x5ce1e6, 3.8, 0.5);
        const tipPos = new THREE.Vector3();
        melt.tips.bladeTipR.getWorldPosition(tipPos);
        spawnCrossGlint(tipPos, 0xffffff, 3.8, 1.2);
        SoundFX.playChargeUp(1.4);
      }

      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 2.15)
        .addScaledVector(rightVec, 1.25 - subP * 0.4)
        .add(new THREE.Vector3(0, 0.82, 0));
      cinematicLookAt = player.pos.clone().add(new THREE.Vector3(0, 0.88, 0));

    } else {
      const subP = (p - 0.87) / 0.13;
      player.pos.copy(nd.exitPos);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.yaw = nd.baseYaw;

      if (!nd.stage6KickDone && subP >= 0.14) {
        nd.stage6KickDone = true;
        player.npFreezeTimer = 0.50;
        camState.shake = 0.65;
        SoundFX.playHit(true);

        const highKickPos = player.pos.clone()
          .addScaledVector(nd.dirVec, 0.65)
          .addScaledVector(rightVec, -1.55)
          .add(new THREE.Vector3(0, 1.48, 0));

        spawnCrossGlint(highKickPos, 0xffffff, 6.8, 0.9);
        spawnSlashWave(player.pos.clone().add(new THREE.Vector3(0, 0.55, 0)), player.yaw, 0.28, 0x80f4ff, 2.45);
        spawnSlashWave(player.pos.clone().add(new THREE.Vector3(0, 0.72, 0)), player.yaw, 0.12, 0xff66c4, 2.05);
        spawnWaterFountainVFX(nd.targetCenter);

        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          const dist = nd.targetCenter.distanceTo(en.group.position);
          if (dist < 9.5) {
            const push = en.group.position.clone().sub(nd.targetCenter).setY(0).normalize().multiplyScalar(15.0);
            damageEnemy(en, 1080, push, '#ffeb3b', true, 0);
          }
        }
      }

      const heroAnchor = player.pos.clone().add(new THREE.Vector3(0, 1.48, 0));
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 3.45)
        .addScaledVector(rightVec, 2.25)
        .add(new THREE.Vector3(0, 1.45, 0));
      cinematicLookAt = heroAnchor.clone()
        .addScaledVector(nd.dirVec, 0.45)
        .addScaledVector(rightVec, 0.15);
    }

    if (player.stateTimer >= player.stateDuration && player.npFreezeTimer <= 0) {
      npTornado.setVisible(false);
      player.npData = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state.startsWith('attack')) {
    player.stateTimer += dt;
    const progress = Math.min(1, player.stateTimer / player.stateDuration);
    moveEntitySafely(player.pos, Math.sin(player.yaw) * 4.4 * (1 - progress) * dt, Math.cos(player.yaw) * 4.4 * (1 - progress) * dt);

    if (!player.slashSpawnedThisSwing && progress >= 0.22) {
      player.slashSpawnedThisSwing = true;
      const rolls = [0.1, -0.55, 0.35, Math.PI / 2];
      const colors = [0x80f4ff, 0x5ce1e6, 0xa855f7, 0xff66c4];
      const arcScale = (player.comboStep === 4 ? 1.55 : 1.15) * stats.reachMult;
      spawnSlashWave(player.pos, player.yaw, rolls[player.comboStep - 1], colors[player.comboStep - 1], arcScale);

// 靈基 3（白紗晶刃）：每次普攻揮擊附加一道中距離穿透水刃波
      if (player.ascension === 3 && player.comboStep < 4) {
        const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
        const wavePos = player.pos.clone().addScaledVector(fwd, 3.2);
        spawnSlashWave(wavePos, player.yaw, rolls[player.comboStep - 1], 0x38bdf8, 1.35 * stats.reachMult);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0 || player.hitEnemiesThisSwing.has(en)) continue;
          if (wavePos.distanceTo(en.group.position) < 3.4 * stats.reachMult) {
            player.hitEnemiesThisSwing.add(en);
            damageEnemy(en, Math.round(62 + player.comboStep * 14), null, '#38bdf8', false, 5);
          }
        }
      }

      if (player.comboStep === 4) {
        const impactPos = player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 1.4, 0, Math.cos(player.yaw) * 1.4));
        impactPos.y = getGroundHeightAt(impactPos.x, impactPos.z);
        spawnShockwave(impactPos, 0x5ce1e6, 4.2 * stats.reachMult, 0.35);

        const aquaRank = getTalentRank('aqua_echo');
        if (aquaRank > 0) {
          spawnSlashWave(impactPos, player.yaw, 0.05, 0x38bdf8, 1.75 * stats.reachMult);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (impactPos.distanceTo(en.group.position) < 4.5 * stats.reachMult) {
              damageEnemy(en, Math.round(110 * aquaRank), null, '#38bdf8', false, 3);
            }
          }
        }
      }
    }

    if (progress >= 0.2 && progress <= 0.78) {
      const isFinisher = player.state === 'attack4';
      const forward = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
      for (const en of [...enemies]) {
        if (en.dyingTimer > 0 || player.hitEnemiesThisSwing.has(en)) continue;
        const toEnemy = new THREE.Vector3().subVectors(en.group.position, player.pos).setY(0);
        const dist = toEnemy.length();
        const reach = ((en.isBoss || en.isMidBoss) ? 4.4 : 3.1) * stats.reachMult;
        if (dist > reach || Math.abs(en.group.position.y - player.pos.y) > 2.2) continue;
        if (dist > 0.1 && forward.dot(toEnemy.clone().normalize()) < 0.2) continue;

        player.hitEnemiesThisSwing.add(en);
        const dmg = Math.round((isFinisher ? 185 : 85 + player.comboStep * 20) * (0.94 + Math.random() * 0.15));
        const push = (dist > 0.05 ? toEnemy.normalize() : forward).multiplyScalar(isFinisher ? 9.5 : 4.5);
        if (isFinisher) { player.hitStopTimer = 0.036; camState.shake = 0.18; }
        damageEnemy(en, dmg, push, isFinisher ? '#ffeb3b' : '#80f4ff', isFinisher, isFinisher ? 14 : 7);
      }
    }

    if (player.stateTimer >= player.stateDuration) {
      if (player.queuedNextAttack && player.comboStep < 4) startAttackStep(player.comboStep + 1);
      else if (isLeftMouseDown) startAttackStep(1);
      else { player.comboStep = 0; player.state = hasMoveInput ? 'run' : 'idle'; }
    }
  } else {
    if (hasMoveInput) {
      player.state = 'run';
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - player.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      player.yaw += diff * Math.min(1, dt * 15);
      const stanceMoveMult = player.ascension === 3 ? 1.15 : 1.0;
      const spd = CONFIG.MOVE_SPEED * stats.moveSpeedMult * stanceMoveMult * (player.buffTimer > 0 ? 1.22 : 1.0);
      moveEntitySafely(player.pos, moveDir.x * spd * dt, moveDir.z * spd * dt);
    } else {
      player.state = 'idle';
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      if (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0)) {
        const targetYaw = Math.atan2(
          player.lockedTarget.group.position.x - player.pos.x,
          player.lockedTarget.group.position.z - player.pos.z
        );
        let diff = targetYaw - player.yaw;
        while (diff < -Math.PI) diff += Math.PI * 2;
        while (diff > Math.PI) diff -= Math.PI * 2;
        player.yaw += diff * Math.min(1, dt * 8);
      }
    }
  }

  const stepDist = Math.hypot(player.pos.x - prevPlayerPos.x, player.pos.z - prevPlayerPos.z);
  onPlayerExplorationStep(player.pos, stepDist);

  for (const s of sakuraShards) {
    if (s.collected) continue;
    const d2D = Math.hypot(player.pos.x - s.pos.x, player.pos.z - s.pos.z);
    if (d2D < 1.85 && Math.abs(player.pos.y - s.pos.y) < 2.2) {
      s.collected = true;
      scene.remove(s.group);
      onSakuraShardCollected(player.pos, (str) => { camState.shake = str; });
    }
  }

  if (floorState.exitPortalPos) {
    portalRing.rotation.z += dt * 2.5;
    if (player.pos.distanceTo(floorState.exitPortalPos) < 2.4) {
      advanceToNextFloor();
    }
  }

  melt.root.position.copy(player.pos);
  melt.root.rotation.y = player.yaw;
  const animProgress = player.stateDuration > 0 ? Math.min(1, player.stateTimer / player.stateDuration) : 0;
  melt.updateAnimation(player.npFreezeTimer > 0 ? 0 : dt, player.state, animProgress);

  const activeTrail = player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && isBusy();
  trailR.update(melt.tips.bladeTipR, melt.tips.bladeMidR, activeTrail);
  trailL.update(melt.tips.bladeTipL, melt.tips.bladeMidL, activeTrail && player.state !== 'attack1');

  if (activeTrail && Math.random() < 0.55) {
    const pTip = new THREE.Vector3();
    melt.tips.bladeTipR.getWorldPosition(pTip);
    spawnSparks(pTip, 1, 0x80f4ff, 2.5, 2.0);
  }

  if (floorState.stageEnemiesUnlocked && enemies.length < 4 && !floorState.bossDefeated && !floorState.awaitingMidBossDefeat) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 12 + Math.random() * 10;
    const sx = player.pos.x + Math.cos(angle) * dist;
    const sz = player.pos.z + Math.sin(angle) * dist;
    const sgx = Math.floor((sx + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
    const sgz = Math.floor((sz + CONFIG.CELL_SIZE * 0.5) / CONFIG.CELL_SIZE);
    const wx = sgx * CONFIG.CELL_SIZE;
    const wz = sgz * CONFIG.CELL_SIZE;
    if (isWorldWalkable(wx, wz) && !isCorridorRampCell(sgx, sgz) && isPositionClearOfObstacles(wx, wz, 1.4)) {
      spawnEnemy(wx, wz, false, false);
    }
  }

  updateEnemiesAndBoss(worldDt, clock.elapsedTime, player, takePlayerDamage, (s) => { camState.shake = s; }, applyPlayerStun);

  // 放在這裡才會正常即時偵測並切換迷宮 / Boss BGM
  const inBossBattle = floorState.bossSpawned || floorState.awaitingMidBossDefeat;
  if (inBossBattle && LocalBGM.mode !== 'boss') {
    LocalBGM.playMode('boss', true);
  } else if (!inBossBattle && LocalBGM.mode !== 'normal') {
    LocalBGM.playMode('normal', true);
  }
  // 更新靈基 3 水波飛彈（主迴圈正常執行）
  for (let i = waterWaves.length - 1; i >= 0; i--) {
    const w = waterWaves[i];
    w.life -= worldDt;
    w.mesh.position.addScaledVector(w.dir, w.speed * worldDt);
    w.mesh.scale.multiplyScalar(1 + worldDt * 0.55);

    // 淡出透明度
    const alpha = Math.max(0, w.life / w.maxLife);
    w.mats.forEach(m => {
      m.opacity = m.userData.baseOpacity * alpha;
    });

    // 飛行途中大量灑出水滴飛濺（噴泉效果提升 5 倍）
    const dropletCount = 5;
    for (let s = 0; s < dropletCount; s++) {
      const spreadPos = w.mesh.position.clone().add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 2.2,
          (Math.random() - 0.5) * 0.9,
          (Math.random() - 0.5) * 2.2
        )
      );
      const dropColor = s % 3 === 0 ? 0xffffff : (s % 2 === 0 ? 0x7cebff : 0x38bdf8);
      spawnSparks(spreadPos, 1, dropColor, 6.2, 3.2);
    }

    // 命中敵人判定（2D 水平距離，避免斜坡漏判）
    for (const en of [...enemies]) {
      if (en.dyingTimer > 0 || w.hitSet.has(en)) continue;
      const d = Math.hypot(w.mesh.position.x - en.group.position.x, w.mesh.position.z - en.group.position.z);
      if (d < w.hitRadius) {
        w.hitSet.add(en);
        const hitPos = en.group.position.clone().add(new THREE.Vector3(0, en.isBoss ? 1.8 : 1.1, 0));
        damageEnemy(en, w.damage, null, '#80f4ff', true, 6);
        spawnCrossGlint(hitPos, 0xffffff, 4.6, 0.35);
        spawnShockwave(en.group.position, 0x38bdf8, 4.8, 0.32);
        spawnSparks(hitPos, 14, 0x00f0ff, 7.0, 4.0);
      }
    }

    if (w.life <= 0) {
      scene.remove(w.mesh);
      w.mesh.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      waterWaves.splice(i, 1);
    }
  }
  updateVFXAndProjectiles(worldDt, clock.elapsedTime, player.pos, takePlayerDamage, healPlayerFromFountain, onSakuraShardMissed);

  updateWorldChunks(player.pos.x, player.pos.z, spawnEnemiesInChunk);
  starField.position.set(player.pos.x, player.pos.y, player.pos.z);
  dirLight.position.set(player.pos.x + 12, player.pos.y + 28, player.pos.z + 16);
  dirLight.target.position.copy(player.pos);
  dirLight.target.updateMatrixWorld();

  if (cinematicCamPos && cinematicLookAt) {
    if (camState.shake > 0) {
      cinematicCamPos.x += (Math.random() - 0.5) * camState.shake;
      cinematicCamPos.y += (Math.random() - 0.5) * camState.shake;
      camState.shake = Math.max(0, camState.shake - dt * 1.4);
    }
    camera.position.lerp(cinematicCamPos, Math.min(1, dt * 10));
    camera.lookAt(cinematicLookAt);
  } else {
    if (player.lockedTarget && player.lockedTarget.hp > 0 && !camState.inspectMode && !camState.isDragging) {
      const desiredYaw = Math.atan2(
        player.lockedTarget.group.position.x - player.pos.x,
        player.lockedTarget.group.position.z - player.pos.z
      );
      let diff = desiredYaw - camState.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      camState.yaw += diff * Math.min(1, dt * 6.5);
    }

    const targetDist = camState.distance;
    const camOffset = new THREE.Vector3(
      -Math.sin(camState.yaw) * Math.cos(camState.pitch) * targetDist,
      Math.sin(camState.pitch) * targetDist + (camState.inspectMode ? 0.85 : 0.55),
      -Math.cos(camState.yaw) * Math.cos(camState.pitch) * targetDist
    );
    const desiredCamPos = player.pos.clone().add(camOffset);
    if (camState.shake > 0) {
      desiredCamPos.x += (Math.random() - 0.5) * camState.shake;
      desiredCamPos.y += (Math.random() - 0.5) * camState.shake;
      camState.shake = Math.max(0, camState.shake - dt * 1.4);
    }
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 12));

    if (player.lockedTarget && player.lockedTarget.hp > 0 && !camState.inspectMode) {
      const midLook = player.pos.clone().lerp(player.lockedTarget.group.position, 0.25);
      camera.lookAt(midLook.x, player.pos.y + 1.25, midLook.z);
    } else {
      const lookY = targetDist < 2.6 ? 1.32 : 1.15;
      camera.lookAt(player.pos.x, player.pos.y + lookY, player.pos.z);
    }
  }

  updateLockOnReticle();
  updateMinimap();
  updateHUD();
  composer.render();
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
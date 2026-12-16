// =========================================================================
// [MODULE: MAIN v28] 雙圖輪播首頁 + 難度啟動 + 動作取消(Action Cancel) + 打擊頓幀
// =========================================================================
import * as THREE from 'three';
import { CONFIG, SoundFX, showBanner, setBossMusicMode, setDifficulty } from './config_audio.js';
import {
  scene, camera, renderer, composer, dirLight, starField,
  applyFloorTheme, cycleSceneTheme, getCurrentThemeInfo,
  isWorldWalkable, isCorridorRampCell, isPositionClearOfObstacles,
  getGroundHeightAt, getCurrentPlatformSpawnPos, resetDynamicStageWorld,
  moveEntitySafely, updateWorldChunks,
  activeBridgeEntrancePos, sakuraShards, healingFountains, clearSakuraShards,
  DualBladeTrail, npTornado, spawnCrossGlint,
  spawnSlashWave, spawnShockwave, spawnSparks,
  spawnWaterFountainVFX, clearBlackHoles, spawnDamageNumber, updateVFXAndProjectiles,
  spawnDenseMistCloud, spawnAscensionTransformVFX, spawnSkillEFollowVFX,
  spawnSkillEFollowAsc1VFX, spawnIceSkateTrack
} from './world_vfx.js';
import { createMeltryllisModel } from './player_melt.js';
import {
  floorState, enemies, exitPortalGroup, portalRing, clearBossWarnings,
  updateBossHUD, onPlayerExplorationStep, onSakuraShardMissed, onSakuraShardCollected,
  spawnEnemy, spawnEnemiesInChunk, triggerBossDyingSequence, checkFloorEventsOnKill,
  updateEnemiesAndBoss
} from './enemies.js';

const SAVE_STORAGE_KEY = 'meltryllis_ccc_arpg_save_v29';

const TALENT_POOL = [
  // ================= 金色邊框：技能解鎖 ／ 進化卡 =================
  {
    id: 'unlock_skill_e',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL UNLOCK // 技能習得',
    icon: '🔥',
    title: '習得技能：E 灼燒臟腑',
    desc: '解鎖 E 技能「灼燒臟腑」：向前躍起發動高速突進膝刺，衝破敵陣並附帶 60% 減傷霸體。',
    requires: (p) => !p.unlockedSkills.e
  },
  {
    id: 'unlock_skill_r',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL UNLOCK // 技能習得',
    icon: '🌀',
    title: '習得技能：R 黑天鵝迴旋',
    desc: '解鎖 R 技能「黑天鵝迴旋」：靈基 1 牽引旋風多段斬擊／靈基 3 捕捉繞圈高速連舞。',
    requires: (p) => !p.unlockedSkills.r
  },
  {
    id: 'unlock_skill_f',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL UNLOCK // 技能習得',
    icon: '💧',
    title: '習得技能：F 完全流體／嗜虐體質',
    desc: '解鎖 F 技能：靈基 1 展開 55% 減傷護盾與回魔加速；靈基 3 切換為疊層增傷「嗜虐體質」。',
    requires: (p) => !p.unlockedSkills.f
  },
  {
    id: 'skill_e_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // E 技能進化',
    icon: '🌊',
    title: 'E 技能進化：雙重踏舞・連段派生',
    desc: 'E 膝刺後 2.5 秒內再按 E 或左鍵發動專屬二段派生：一破「凌空躍頂・交替重踩」高爆發處決／三破「空中迴旋雙刃斬＋水波衝擊波」！',
    requires: (p) => p.unlockedSkills.e
  },
  {
    id: 'skill_r_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // R 技能進化',
    icon: '🌪️',
    title: 'R 技能進化：深海旋渦牽引',
    desc: '黑天鵝迴旋的牽引範圍與吸力大幅擴大 +55%，且旋轉與終結段傷害提升 +25%。',
    requires: (p) => p.unlockedSkills.r
  },
  {
    id: 'skill_f_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // F 技能進化',
    icon: '💎',
    title: 'F 技能進化：流體共鳴延長',
    desc: '完全流體／嗜虐體質的持續時間由 8 秒延長至 13 秒，發動時額外回復 150 點 HP。',
    requires: (p) => p.unlockedSkills.f
  },

  // ================= 紫色邊框：特殊機制卡 =================
  {
    id: 'dodge_reset_q',
    rarity: 'purple',
    maxRank: 1,
    tag: 'SPECIAL // 特殊機制',
    icon: '⚡',
    title: '極限舞步・魔劍重置',
    desc: '觸發 Shift 完美閃避（子彈時間）時，立即重置 Q「魔劍吉賽爾」冷卻時間並回復 35 點 MP。',
    requires: () => true
  },
  {
    id: 'asc_shockwave',
    rarity: 'purple',
    maxRank: 1,
    tag: 'SPECIAL // 特殊機制',
    icon: '💫',
    title: '靈基轉換・激流爆破',
    desc: '按 [1] / [3] 切換靈基姿態的變身瞬間，向周身 7.2m 釋放激流水波衝擊，造成高額範圍傷害與強擊退。',
    requires: () => true
  },
  {
    id: 'np_overdrive',
    rarity: 'purple',
    maxRank: 1,
    tag: 'SPECIAL // 特殊機制',
    icon: '🎶',
    title: '弁財天共振・寶具昇華',
    desc: '寶具「弁財天五弦琵琶」全段傷害提升 +35%，施放結束後立即回滿 MP 並回復 25% 最大 HP。',
    requires: () => true
  },
  {
    id: 'aqua_echo',
    rarity: 'purple',
    maxRank: 1,
    tag: 'SPECIAL // 特殊機制',
    icon: '🗡️',
    title: '五弦水波追擊',
    desc: '普攻第 4 段終結技額外釋放一道穿透水刃波，對前方範圍敵人追加高額傷害。',
    requires: () => true
  },

  // ================= 藍色邊框：可疊加基礎屬性卡 =================
  {
    id: 'atk_boost',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '⚔️',
    title: '聖杯魔力灌注',
    desc: '所有普攻、技能與寶具造成的攻擊力永久提升 +18%（可無限疊加）。',
    requires: () => true
  },
  {
    id: 'cdr_haste',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '⏱️',
    title: '高速演算迴路',
    desc: '所有主動技能（Q / E / R / F）冷卻時間縮短 15%（可疊加）。',
    requires: () => true
  },
  {
    id: 'mp_flow',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '🔮',
    title: '深海魔力泉湧',
    desc: '每秒 MP 自動回復速度提升 +40%，同時最大 MP 上限 +50 並立即補滿（可疊加）。',
    requires: () => true
  },
  {
    id: 'crit_edge',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '✨',
    title: '加虐體質・致命刃',
    desc: '暴擊機率 +15%，暴擊傷害倍率額外提升 +35%（可疊加）。',
    requires: () => true
  },
  {
    id: 'saint_graph',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '🛡️',
    title: '靈基外殼強化',
    desc: '最大 HP 上限 +300 並立即回復，受到的所有傷害降低 10%（可疊加）。',
    requires: () => true
  },
  {
    id: 'ballet_tempo',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '🩰',
    title: '罪惡芭蕾步法',
    desc: '基礎移動速度 +12%，普攻連段出手速度加快 10%（可疊加）。',
    requires: () => true
  },
  {
    id: 'blade_reach',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '📐',
    title: '利維坦巨刃延伸',
    desc: '普攻與技能判定範圍擴大 18%，刀光斬擊體積同步提升（可疊加）。',
    requires: () => true
  },
  {
    id: 'melt_drain',
    rarity: 'blue',
    maxRank: 99,
    tag: 'STAT UP // 基礎屬性',
    icon: '🩸',
    title: '蜜汁溶解吸收',
    desc: '每次攻擊命中敵人回復 10 點 HP，擊破敵人額外回復 50 點 HP（可疊加）。',
    requires: () => true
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
  invulnTimer: 0,
  hurtFlashTimer: 0,
  hurtKnockDir: new THREE.Vector3(0, 0, -1),
  hurtKnockDist: 1.0,
  pendingAscStage: null,
  ascSwapped: false,
  npCenter: new THREE.Vector3(),
  npData: null,
  lockedTarget: null,
  unlockedSkills: { q: true, e: false, r: false, f: false },
  midBossKills: 0,
  skillEComboTimer: 0,
  skillEFollowFlags: null,
  skillEFollowAsc1Data: null,
  dashAfterimageCount: 0,
  skateTrackTimer: 0,
  talents: {}
};

const shiftState = {
  down: false,
  holdTime: 0,
  isSkating: false,
  earlyDodgeTimer: 0
};

let isTalentModalOpen = false;
let isAudioModalOpen = false;
let isGameStarted = false;
let titleBgIndex = 0;
let pendingTalentPicks = 0;
let forceUnlockEOnNextModal = false;
let currentTalentPicks = [];
let pendingMidBossRewardTimer = 0;
let floorBossRewardGranted = false;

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
    if (pendingTalentPicks > 0) {
      setTimeout(() => {
        if (isGameStarted && !isTalentModalOpen && pendingTalentPicks > 0) {
          openTalentSelectionModal();
        }
      }, 420);
    }
  };
}

function getTalentRank(id) {
  return player.talents[id] || 0;
}

function getTotalTalentCount() {
  return Object.values(player.talents).reduce((sum, v) => sum + v, 0);
}

function getComputedStats() {
  const atkRank = getTalentRank('atk_boost');
  const reachRank = getTalentRank('blade_reach');
  const cdrRank = getTalentRank('cdr_haste');
  const balletRank = getTalentRank('ballet_tempo');
  const drainRank = getTalentRank('melt_drain');
  const critRank = getTalentRank('crit_edge');
  const mpRank = getTalentRank('mp_flow');
  const defRank = getTalentRank('saint_graph');

  return {
    atkBoostMult: 1 + atkRank * 0.18,
    reachMult: 1 + reachRank * 0.18,
    cdrMult: Math.pow(0.85, cdrRank),
    npGainMult: 1.0,
    moveSpeedMult: 1 + balletRank * 0.12,
    atkSpeedMult: Math.pow(0.90, balletRank),
    lifestealHit: drainRank * 10,
    lifestealKill: drainRank * 50,
    critChance: 0.12 + critRank * 0.15,
    critDamageMult: 1.65 + critRank * 0.35,
    mpRegen: 9 * (1 + mpRank * 0.40),
    dmgTakenMult: Math.pow(0.90, defRank),
    skillREvolved: getTalentRank('skill_r_evolve') > 0,
    skillFEvolved: getTalentRank('skill_f_evolve') > 0,
    npOverdrive: getTalentRank('np_overdrive') > 0
  };
}

function updateAcquiredTalentsUI() {
  const body = document.getElementById('talent-list-body');
  if (!body) return;
  const rarityOrder = { gold: 0, purple: 1, blue: 2 };
  const owned = TALENT_POOL
    .filter(t => getTalentRank(t.id) > 0)
    .sort((a, b) => (rarityOrder[a.rarity] ?? 9) - (rarityOrder[b.rarity] ?? 9));

  if (owned.length === 0) {
    body.innerHTML = '<div class="tl-empty">尚未獲得強化（擊敗中級 BOSS 或魔神柱觸發 3 選 1）</div>';
    return;
  }

  body.innerHTML = owned.map(t => {
    const rank = getTalentRank(t.id);
    const rankTxt = t.maxRank === 1 ? '已習得' : `LV.${rank}`;
    const rarityCls = t.rarity === 'gold' ? 'rarity-gold' : (t.rarity === 'purple' ? 'rarity-purple' : '');
    return `
      <div class="tl-item ${rarityCls}">
        <div class="tl-item-top">
          <span>${t.icon} ${t.title}</span>
          <span class="tl-item-rank">${rankTxt}</span>
        </div>
        <div class="tl-item-desc">${t.desc}</div>
      </div>
    `;
  }).join('');
}

(function initTalentPopoverUI() {
  const trigger = document.getElementById('talent-summary-trigger');
  const popover = document.getElementById('talent-list-popover');
  if (!trigger || !popover) return;
  trigger.onclick = (e) => {
    e.stopPropagation();
    updateAcquiredTalentsUI();
    popover.classList.toggle('open');
  };
  window.addEventListener('click', (e) => {
    if (!e.target.closest('#talent-summary-wrap')) {
      popover.classList.remove('open');
    }
  });
})();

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
      midBossKills: player.midBossKills,
      unlockedSkills: player.unlockedSkills,
      talents: player.talents
    };
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

function loadGameProgress() {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) {
      updateAcquiredTalentsUI();
      return false;
    }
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
    player.midBossKills = data.midBossKills || 0;
    player.talents = data.talents || {};
    player.unlockedSkills = {
      q: true,
      e: !!(data.unlockedSkills && data.unlockedSkills.e) || getTalentRank('unlock_skill_e') > 0,
      r: !!(data.unlockedSkills && data.unlockedSkills.r) || getTalentRank('unlock_skill_r') > 0,
      f: !!(data.unlockedSkills && data.unlockedSkills.f) || getTalentRank('unlock_skill_f') > 0
    };

    applyFloorTheme(floorState.floor);
    syncThemeButtonLabel();
    switchAscension(player.ascension, false);
    updateAcquiredTalentsUI();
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

function queueTalentPick(count = 1, forceUnlockE = false) {
  pendingTalentPicks += Math.max(1, count);
  if (forceUnlockE) forceUnlockEOnNextModal = true;
  if (isGameStarted && !isTalentModalOpen) {
    openTalentSelectionModal();
  }
}

function buildTalentChoices(forceUnlockE) {
  const eligible = TALENT_POOL.filter(t => {
    const rank = getTalentRank(t.id);
    if (rank >= (t.maxRank || 99)) return false;
    if (typeof t.requires === 'function' && !t.requires(player)) return false;
    return true;
  });

  const picks = [];
  const usedIds = new Set();
  const tryAdd = (card) => {
    if (!card || usedIds.has(card.id)) return false;
    usedIds.add(card.id);
    picks.push(card);
    return true;
  };
  const pickRandomFrom = (arr) => {
    const pool = arr.filter(c => !usedIds.has(c.id));
    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  };

  // 首次擊敗中級 BOSS 時必出「習得技能：E 灼燒臟腑」
  if (forceUnlockE) {
    const unlockE = eligible.find(t => t.id === 'unlock_skill_e');
    tryAdd(unlockE);
  }

  const golds = eligible.filter(t => t.rarity === 'gold');
  const purples = eligible.filter(t => t.rarity === 'purple');
  const blues = eligible.filter(t => t.rarity === 'blue');

  // 平衡抽選三類卡片：優先保證至少 1 張技能解鎖/進化金卡（若卡池仍有），搭配紫卡與藍卡
  if (picks.length === 0 && golds.length > 0 && Math.random() < 0.82) {
    tryAdd(pickRandomFrom(golds));
  }
  if (picks.length < 3 && purples.length > 0 && Math.random() < 0.65) {
    tryAdd(pickRandomFrom(purples));
  }
  if (picks.length < 3 && blues.length > 0) {
    tryAdd(pickRandomFrom(blues));
  }

  const remaining = eligible.filter(c => !usedIds.has(c.id)).sort(() => Math.random() - 0.5);
  for (const c of remaining) {
    if (picks.length >= 3) break;
    tryAdd(c);
  }

  // 若非強制鎖定第 1 位，微幅打亂顯示順序；若強制包含 E 解鎖卡則保留鮮明位置
  if (!forceUnlockE) {
    picks.sort(() => Math.random() - 0.5);
  }
  return picks.slice(0, 3);
}

function openTalentSelectionModal() {
  if (pendingTalentPicks <= 0) pendingTalentPicks = 1;
  isTalentModalOpen = true;
  isLeftMouseDown = false;
  shiftState.down = false;
  shiftState.holdTime = 0;
  shiftState.isSkating = false;
  shiftState.earlyDodgeTimer = 0;
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }

  const mustIncludeE = forceUnlockEOnNextModal;
  forceUnlockEOnNextModal = false;
  currentTalentPicks = buildTalentChoices(mustIncludeE);

  const badge = document.getElementById('talent-queue-badge');
  if (badge) {
    if (pendingTalentPicks > 1) {
      badge.style.display = 'inline-block';
      badge.textContent = `剩餘靈基強化次數：${pendingTalentPicks}`;
    } else {
      badge.style.display = 'none';
    }
  }

  const row = document.getElementById('talent-cards-row');
  row.innerHTML = '';

  currentTalentPicks.forEach((t, idx) => {
    const curRank = getTalentRank(t.id);
    const rarityClass = t.rarity === 'gold' ? 'rarity-gold' : (t.rarity === 'purple' ? 'rarity-purple' : 'rarity-blue');
    const rankLabel = t.maxRank === 1 ? 'UNIQUE // 立即解鎖' : `LV.${curRank} ➔ LV.${curRank + 1}`;
    const card = document.createElement('div');
    card.className = `talent-card ${rarityClass}`;
    card.innerHTML = `
      <div class="talent-hotkey">[${idx + 1}]</div>
      <div class="talent-tag">${t.tag}</div>
      <div class="talent-icon">${t.icon}</div>
      <div class="talent-title">${t.title}</div>
      <div class="talent-desc">${t.desc}</div>
      <div class="talent-rank">${rankLabel}</div>
    `;
    card.onclick = () => selectTalent(t);
    row.appendChild(card);
  });

  document.getElementById('talent-modal').classList.add('show');
}

function selectTalent(talent) {
  if (!talent || !isTalentModalOpen) return;
  player.talents[talent.id] = (player.talents[talent.id] || 0) + 1;

  if (talent.id === 'unlock_skill_e') {
    player.unlockedSkills.e = true;
  } else if (talent.id === 'unlock_skill_r') {
    player.unlockedSkills.r = true;
  } else if (talent.id === 'unlock_skill_f') {
    player.unlockedSkills.f = true;
  } else if (talent.id === 'mp_flow') {
    player.maxMp += 50;
    player.mp = player.maxMp;
  } else if (talent.id === 'saint_graph') {
    player.maxHp += 300;
    player.hp = Math.min(player.maxHp, player.hp + 300);
  }

  pendingTalentPicks = Math.max(0, pendingTalentPicks - 1);
  currentTalentPicks = [];
  updateAcquiredTalentsUI();

  SoundFX.playSkillChime(660, 1320);
  const waveColor = talent.rarity === 'gold' ? 0xfbbf24 : (talent.rarity === 'purple' ? 0xc084fc : 0x38bdf8);
  spawnShockwave(player.pos, waveColor, 6.5, 0.5);
  const subLabel = talent.maxRank === 1
    ? 'SPECIAL UNLOCK // 進度已自動存檔'
    : `LV.${player.talents[talent.id]} // 進度已自動存檔`;
  showBanner(`獲得強化：${talent.title}`, subLabel, 2200, false);
  saveGameProgress();

  if (pendingTalentPicks > 0) {
    openTalentSelectionModal();
  } else {
    document.getElementById('talent-modal').classList.remove('show');
    isTalentModalOpen = false;
  }
}

const CAM_MIN_POLAR_ANGLE = Math.PI / 4.5; // 約 40° 仰角極限（允許大幅度向上仰望巨型神像與天幕）
const CAM_MAX_UPWARD_PITCH = Math.PI * 0.5 - CAM_MIN_POLAR_ANGLE;
const DEFAULT_CAM_DISTANCE = 11.0;
const DEFAULT_CAM_PITCH = 0.04;

const camState = {
  yaw: 0,
  pitch: DEFAULT_CAM_PITCH,
  distance: DEFAULT_CAM_DISTANCE,
  minPolarAngle: CAM_MIN_POLAR_ANGLE,
  inspectMode: false,
  isDragging: false,
  lastX: 0,
  lastY: 0,
  shake: 0
};
camera.fov = 58;
camera.updateProjectionMatrix();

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
    camState.pitch = 0.12;
    camState.distance = 2.35;
    btn.textContent = '[C] 返回戰鬥視角';
  } else {
    camState.yaw = player.yaw;
    camState.pitch = DEFAULT_CAM_PITCH;
    camState.distance = DEFAULT_CAM_DISTANCE;
    btn.textContent = '[C] 角色特寫';
  }
}
document.getElementById('btn-cam-inspect').onclick = toggleInspectCamera;

function syncThemeButtonLabel() {
  const btn = document.getElementById('btn-cycle-theme');
  if (!btn) return;
  const { index, theme } = getCurrentThemeInfo();
  const shortName = theme.name.split(' // ')[0];
  btn.textContent = `✦ 切換場景主題 (${index + 1}/4 ${shortName})`;
}
const btnCycleTheme = document.getElementById('btn-cycle-theme');
if (btnCycleTheme) {
  btnCycleTheme.onclick = () => {
    const { theme } = cycleSceneTheme();
    syncThemeButtonLabel();
    SoundFX.playSkillChime(580, 960);
    showBanner(theme.name, theme.sub, 2000, false);
  };
}
syncThemeButtonLabel();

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
        提示：套用後自動補發對應樓層數之靈基強化 3 選 1 次數，按 GAME START 立即測試
      </div>
    `;
    document.body.appendChild(devPanelEl);

    document.getElementById('dev-apply-floor').onclick = () => {
      const targetFloor = Math.max(1, parseInt(document.getElementById('dev-floor-input').value, 10) || 1);
      floorState.floor = targetFloor;
      applyFloorTheme(targetFloor);
      syncThemeButtonLabel();
      document.getElementById('floor-title').textContent = `FLOOR - ${String(targetFloor).padStart(2, '0')}`;
      pendingTalentPicks = targetFloor;
      if (!player.unlockedSkills.e) forceUnlockEOnNextModal = true;
      SoundFX.playSkillChime(880, 1760);
      showBanner(
        `DEV: 已切換至 FLOOR - ${String(targetFloor).padStart(2, '0')}`,
        `自動補發 ${targetFloor} 次靈基強化 3 選 1 // 按 GAME START 開始挑選`,
        2400,
        false
      );
      if (isGameStarted && !isTalentModalOpen) {
        openTalentSelectionModal();
      }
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
  if (isTalentModalOpen) {
    if (e.key === '1' || e.key === '2' || e.key === '3') {
      const pickIdx = parseInt(e.key, 10) - 1;
      if (currentTalentPicks[pickIdx]) {
        e.preventDefault();
        selectTalent(currentTalentPicks[pickIdx]);
      }
    }
    return;
  }
  if (!isGameStarted || isAudioModalOpen || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    cycleLockOnTarget();
    return;
  }
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === 'shift') {
    if (!e.repeat && !shiftState.down) {
      shiftState.down = true;
      shiftState.holdTime = 0;
      shiftState.isSkating = false;
      // 按下瞬間即開啟極限閃避反應窗，確保點按閃避零延遲、長按轉滑冰不耗冷卻
      if (player.dashCooldown <= 0 && !isBusy(true)) {
        shiftState.earlyDodgeTimer = 0.20;
      }
    }
  }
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
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  keys[k] = false;
  if (k === 'shift' && shiftState.down) {
    const wasTap = shiftState.holdTime <= 0.18 && !shiftState.isSkating;
    shiftState.down = false;
    shiftState.holdTime = 0;
    shiftState.isSkating = false;
    if (wasTap && isGameStarted && !isTalentModalOpen && !isAudioModalOpen) {
      startDash();
    }
  }
});

window.addEventListener('mousedown', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;
  if (e.target.tagName === 'BUTTON' || e.target.closest('.talent-card') || e.target.closest('#audio-modal') || e.target.closest('#talent-summary-wrap')) return;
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
    camState.pitch = Math.max(-CAM_MAX_UPWARD_PITCH, Math.min(1.12, camState.pitch + e.movementY * 0.0032));
    return;
  }
  if (!camState.isDragging) return;
  camState.yaw -= (e.clientX - camState.lastX) * 0.0065;
  camState.pitch = Math.max(-CAM_MAX_UPWARD_PITCH, Math.min(1.12, camState.pitch + (e.clientY - camState.lastY) * 0.005));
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
  shiftState.down = false;
  shiftState.holdTime = 0;
  shiftState.isSkating = false;
  shiftState.earlyDodgeTimer = 0;
});
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('wheel', e => {
  if (!isGameStarted || isTalentModalOpen || isAudioModalOpen || player.state === 'npMeltout') return;
  camState.distance = Math.max(1.5, Math.min(24.0, camState.distance + e.deltaY * 0.008));
});

// 支援「動作取消（Action Cancel）」：allowCancelAttack = true 時可中斷普攻直接施放技能
function isBusy(allowCancelAttack = false) {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return true;
  if (
    player.state === 'npMeltout' || player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' || player.state === 'hurt' || player.state === 'ascSwitch'
  ) return true;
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
    player.invulnTimer > 0 || player.state === 'ascSwitch' ||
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

function takePlayerDamage(amount, sourcePos = null) {
  // 完美閃避、完美反擊、寶具、技能Q、靈基變身與受擊短暫無敵幀全程無敵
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
    player.invulnTimer > 0 || player.state === 'ascSwitch' ||
    player.state === 'npMeltout' || player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' || player.state === 'skillQ'
  ) return;

  // 在滑步、寬裕判定窗或點按 Shift 瞬間閃避攻擊 -> 觸發【完美閃避】
  if (player.state === 'dash' || player.dodgeWindowTimer > 0 || shiftState.earlyDodgeTimer > 0) {
    if (player.perfectDodgeCooldown <= 0) {
      player.dodgeWindowTimer = 0;
      shiftState.earlyDodgeTimer = 0;
      shiftState.isSkating = false;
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
      if (getTalentRank('dodge_reset_q') > 0) {
        player.cooldowns.q = 0;
        player.mp = Math.min(player.maxMp, player.mp + 35);
        spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 'Q RESET +35MP', '#e879f9', true);
        showBanner('PERFECT DODGE!', '極限舞步發動：Q 冷卻重置 & +35 MP // 左鍵發動完美反擊！', 1800, false);
      } else {
        showBanner('PERFECT DODGE!', '子彈時間啟動 // 按下 [滑鼠左鍵] 發動完美反擊！', 1600, false);
      }
    }
    return;
  }

  if (amount <= 0) return;

  const stats = getComputedStats();
  let buffMult = 1.0;
  if (player.buffTimer > 0) {
    buffMult = player.buffType === 'sadistic' ? 1.25 : 0.45;
  }
  // E 技能「灼燒臟腑」施放期間享有 60% 減傷
  const skillEArmor = player.state.startsWith('skillE') ? 0.40 : 1.0;
  const finalDmg = Math.max(1, Math.round(amount * buffMult * skillEArmor * stats.dmgTakenMult));
  player.hp = Math.max(0, player.hp - finalDmg);
  camState.shake = 0.24;
  spawnDamageNumber(player.pos, `-${finalDmg}`, '#ff4d6d', false);

  if (player.hp > 0) {
    VoiceFX.play('hurt', false);
    // 短暫受擊無敵幀與閃爍回饋
    player.invulnTimer = 0.55;
    player.hurtFlashTimer = 0.55;

    // 非霸體大招期間觸發 0.25s 受擊後退與硬直（Hitstun & Knockback）
    const hasSuperArmor = player.stunTimer > 0 || player.state.startsWith('skillE') || player.state === 'skillR';
    if (!hasSuperArmor) {
      let awayDir = null;
      if (sourcePos) {
        awayDir = new THREE.Vector3(player.pos.x - sourcePos.x, 0, player.pos.z - sourcePos.z);
      } else {
        let nearest = null;
        let minD = 14;
        for (const en of enemies) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          const d = player.pos.distanceTo(en.group.position);
          if (d < minD) { minD = d; nearest = en; }
        }
        if (nearest) {
          awayDir = new THREE.Vector3(player.pos.x - nearest.group.position.x, 0, player.pos.z - nearest.group.position.z);
        }
      }
      if (!awayDir || awayDir.lengthSq() < 0.0001) {
        awayDir = new THREE.Vector3(-Math.sin(player.yaw), 0, -Math.cos(player.yaw));
      } else {
        awayDir.normalize();
      }

      player.hurtKnockDir.copy(awayDir);
      player.hurtKnockDist = 1.0; // 平滑後退約 1.0 單位（0.8 ~ 1.2 範圍內）
      player.state = 'hurt';
      player.stateTimer = 0;
      player.stateDuration = 0.25;
      player.comboStep = 0;
      player.queuedNextAttack = false;
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.05, 0)), 10, 0xff4d6d, 5.5, 3.2);
    }
  }

  // 角色 HP 歸零：啟動 3 秒「英靈退去」金色霧氣與白光靈基解體演出
  if (player.hp <= 0) {
    player.dyingTimer = 3.0;
    player.stunTimer = 0;
    player.invulnTimer = 0;
    player.hurtFlashTimer = 0;
    melt.setHitFlash(0);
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
  const npOverdriveMult = (player.state === 'npMeltout' && stats.npOverdrive) ? 1.35 : 1.0;
  const dmg = Math.round(baseDmg * player.atkMult * stats.atkBoostMult * stanceAtkMult * sadisticMult * npOverdriveMult * critFactor);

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
      if (en.isMidBoss) {
        VoiceFX.play('victory', true);
        player.midBossKills++;
        pendingMidBossRewardTimer = 0.55;
        if (player.midBossKills === 1 && !player.unlockedSkills.e) {
          forceUnlockEOnNextModal = true;
        }
      }
      en.dyingTimer = 0.42;
      if (stats.lifestealKill > 0) {
        player.hp = Math.min(player.maxHp, player.hp + stats.lifestealKill);
      }
    }
  }
}

function triggerSkillEFollow() {
  player.skillEComboTimer = 0;
  autoFaceTarget(12.0);
  VoiceFX.play('skillE');

  if (player.ascension === 1) {
    // [靈基 1 專屬單體高爆發處決技] 凌空躍頂・交替重踩
    let target = null;
    if (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0)) {
      target = player.lockedTarget;
    } else {
      let minD = 13.0;
      for (const en of enemies) {
        if (en.hp <= 0 || en.dyingTimer > 0) continue;
        const d = player.pos.distanceTo(en.group.position);
        if (d < minD) { minD = d; target = en; }
      }
    }
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const fallbackPos = player.pos.clone().addScaledVector(fwd, 3.2);
    fallbackPos.y = getGroundHeightAt(fallbackPos.x, fallbackPos.z);

    player.state = 'skillE_follow_asc1';
    player.stateTimer = 0;
    player.stateDuration = 1.48;
    player.invulnTimer = Math.max(player.invulnTimer, 1.35);
    player.skillEFollowAsc1Data = {
      target,
      startPos: player.pos.clone(),
      targetPos: target ? target.group.position.clone() : fallbackPos,
      stomps: [false, false, false, false],
      finalSlam: false
    };
    SoundFX.playSkillChime(580, 1320);
    showBanner('凌空躍頂・交替重踩！', '一破專屬處決派生 // 4 連刃足重踩 ➔ 雙足下墜衝擊波', 1600, false);
  } else {
    // [靈基 3 專屬範圍控場技] 空中迴旋雙刃斬 ＋ 廣域下劈水波衝擊波
    player.state = 'skillE_follow';
    player.stateTimer = 0;
    player.stateDuration = 0.95;
    player.skillEFollowFlags = { spin1: false, spin2: false, slam: false };
    SoundFX.playSkillChime(680, 1420);
    showBanner('雙重踏舞・連段派生！', '三破範圍派生 // 空中迴旋雙刃斬 ➔ 下劈水波衝擊波', 1400, false);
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

  // E 技能二段派生窗口內按滑鼠左鍵 -> 直接銜接二段派生技
  if (player.skillEComboTimer > 0 && getTalentRank('skill_e_evolve') > 0 && !isBusy(true)) {
    triggerSkillEFollow();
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
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 ||
    player.dashCooldown > 0 || player.state === 'npMeltout' ||
    player.state === 'hurt' || player.state === 'ascSwitch'
  ) return;
  player.state = 'dash';
  player.stateTimer = 0;
  player.stateDuration = CONFIG.DASH_DURATION;
  player.dashCooldown = CONFIG.DASH_COOLDOWN;
  player.dodgeWindowTimer = 0.42;
  player.dashAfterimageCount = 1;
  player.comboStep = 0;
  melt.spawnAfterimage(scene, 0x6366f1, 0.36);
  SoundFX.playSlash(780, 0.12);
  spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 8, 0x5ce1e6, 4, 2);
}

function triggerSkillQ() {
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.q > 0 || player.mp < 35) return;
  VoiceFX.play('skillQ');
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
  if (!player.unlockedSkills.e) {
    showBanner('尚未習得此技能', '擊敗中級 BOSS 或魔神柱取得「習得技能：E 灼燒臟腑」', 1500, false);
    return;
  }
  // 二段派生窗口內再次按下 E（即使 E 冷卻中亦無需額外耗魔）-> 立即發動二段派生！
  if (player.skillEComboTimer > 0 && getTalentRank('skill_e_evolve') > 0 && !isBusy(true)) {
    triggerSkillEFollow();
    return;
  }
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.e > 0 || player.mp < 50) return;
  VoiceFX.play('skillE');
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
  if (!player.unlockedSkills.r) {
    showBanner('尚未習得此技能', '透過靈基強化 3 選 1 取得「習得技能：R 黑天鵝迴旋」', 1500, false);
    return;
  }
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.r > 0 || player.mp < 65) return;
  VoiceFX.play('skillR');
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
  if (!player.unlockedSkills.f) {
    showBanner('尚未習得此技能', '透過靈基強化 3 選 1 取得「習得技能：F 完全流體／嗜虐體質」', 1500, false);
    return;
  }
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.f > 0 || player.mp < 40) return;
  VoiceFX.play('skillF');
  player.mp -= 40;
  player.cooldowns.f = 12.0 * stats.cdrMult;
  player.buffTimer = stats.skillFEvolved ? 13.0 : 8.0;
  if (stats.skillFEvolved) {
    player.hp = Math.min(player.maxHp, player.hp + 150);
    spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.3, 0)), '+150 HP', '#34d399', false);
  }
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
    showBanner('嗜虐體質展開', `每次命中提升攻擊力（最高+40%），持續 ${player.buffTimer.toFixed(0)} 秒`, 2000, false);
  } else {
    player.buffType = 'shield';
    player.sadisticStacks = 0;
    melt.tips.shieldAura.visible = true;
    SoundFX.playSkillChime(587, 1174);
    spawnShockwave(player.pos, 0xffd54f, 4.5, 0.48);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 20, 0xffd54f, 6, 5);
    showBanner('完全流體展開', `獲得 55% 減傷護盾並加速 MP 回復，持續 ${player.buffTimer.toFixed(0)} 秒`, 1800, false);
  }
}

function triggerNoblePhantasm() {
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 ||
    player.state === 'npMeltout' || player.state === 'ascSwitch' || player.state === 'hurt' ||
    player.np < 100
  ) return;
  VoiceFX.play('np', true);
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
  floorBossRewardGranted = false;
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

  const prevThemeIdx = getCurrentThemeInfo().index;
  const newTheme = applyFloorTheme(floorState.floor);
  syncThemeButtonLabel();
  if (getCurrentThemeInfo().index !== prevThemeIdx && newTheme) {
    showBanner(newTheme.name, newTheme.sub, 2600, false);
  }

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
    const slot = document.getElementById(`slot-${k}`);
    const unlocked = !!player.unlockedSkills[k];
    if (slot) slot.classList.toggle('locked', !unlocked);
    const ov = document.getElementById(`cd-${k}`);
    const cd = player.cooldowns[k];
    if (unlocked && cd > 0) { ov.style.opacity = '1'; ov.textContent = cd.toFixed(1); }
    else ov.style.opacity = '0';
  });
  const slotE = document.getElementById('slot-e');
  const badgeE = document.getElementById('badge-e-combo');
  const eComboReady = player.unlockedSkills.e && player.skillEComboTimer > 0 && getTalentRank('skill_e_evolve') > 0;
  if (slotE) slotE.classList.toggle('combo-ready', eComboReady);
  if (badgeE && eComboReady) {
    badgeE.textContent = `派生 ${player.skillEComboTimer.toFixed(1)}s`;
  }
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

function applyAscensionVisuals(stage) {
  player.ascension = stage;
  melt.setAscension(stage);
  document.getElementById('btn-asc1').classList.toggle('active', stage === 1);
  document.getElementById('btn-asc3').classList.toggle('active', stage === 3);
  const portraitEl = document.getElementById('melt-portrait');
  if (portraitEl) {
    portraitEl.src = stage === 3 ? './melt_asc3.png' : './melt_asc1.png';
  }
}

function switchAscension(stage, shouldSave = true) {
  const targetStage = stage === 3 ? 3 : 1;
  if (!shouldSave) {
    applyAscensionVisuals(targetStage);
    return;
  }

  if (targetStage === player.ascension && !player.pendingAscStage) return;
  if (player.ascSwitchCooldown > 0) return;
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 ||
    player.state === 'npMeltout' || player.state === 'ascSwitch'
  ) return;

  // 靈基切換演出：2.5s 防連按冷卻 + 0.65s 芭蕾高速旋轉（720°）無敵演出 + 水波法陣與螺旋水花特效
  player.ascSwitchCooldown = 2.5;
  player.invulnTimer = Math.max(player.invulnTimer, 0.65);
  player.state = 'ascSwitch';
  player.stateTimer = 0;
  player.stateDuration = 0.65;
  player.pendingAscStage = targetStage;
  player.ascSwapped = false;
  player.buffTimer = 0;
  player.sadisticStacks = 0;
  player.comboStep = 0;
  player.queuedNextAttack = false;
  isLeftMouseDown = false;
  melt.tips.shieldAura.visible = false;

  VoiceFX.play('ascSwitch');
  SoundFX.playSkillChime(targetStage === 3 ? 660 : 440, targetStage === 3 ? 1320 : 880);
  spawnAscensionTransformVFX(player.pos, targetStage);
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
  if (player.ascSwitchCooldown > 0) player.ascSwitchCooldown = Math.max(0, player.ascSwitchCooldown - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.skillEComboTimer > 0) player.skillEComboTimer = Math.max(0, player.skillEComboTimer - dt);
  if (shiftState.earlyDodgeTimer > 0) shiftState.earlyDodgeTimer = Math.max(0, shiftState.earlyDodgeTimer - dt);
  if (pendingMidBossRewardTimer > 0) {
    pendingMidBossRewardTimer -= dt;
    if (pendingMidBossRewardTimer <= 0) {
      pendingMidBossRewardTimer = 0;
      queueTalentPick(1, forceUnlockEOnNextModal);
    }
  }
  if (floorState.bossDefeated && !floorBossRewardGranted) {
    floorBossRewardGranted = true;
    queueTalentPick(1, false);
  }
  if (player.hurtFlashTimer > 0) {
    player.hurtFlashTimer = Math.max(0, player.hurtFlashTimer - dt);
    const pulse = player.hurtFlashTimer > 0
      ? (0.35 + 0.65 * Math.abs(Math.sin(clock.elapsedTime * 28))) * Math.min(1, player.hurtFlashTimer / 0.25)
      : 0;
    melt.setHitFlash(pulse);
  } else {
    melt.setHitFlash(0);
  }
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

  // 長按 Shift 超過 0.18 秒不放 + 方向鍵移動 -> 進入花式滑冰高速奔跑模式（不消耗閃避冷卻）
  if (shiftState.down && player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && !isBusy()) {
    shiftState.holdTime += dt;
    if (shiftState.holdTime > 0.18 && hasMoveInput) {
      shiftState.isSkating = true;
    } else if (!hasMoveInput) {
      shiftState.isSkating = false;
    }
  } else if (!shiftState.down) {
    shiftState.isSkating = false;
  }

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

  } else if (player.state === 'hurt') {
    player.stateTimer += dt;
    const p = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
    // 沿攻擊反方向平滑減速擊退（總位移約 1.0 單位，並透過 moveEntitySafely 防止穿牆）
    const knockSpd = (2 * player.hurtKnockDist / Math.max(0.01, player.stateDuration)) * (1 - p);
    moveEntitySafely(
      player.pos,
      player.hurtKnockDir.x * knockSpd * dt,
      player.hurtKnockDir.z * knockSpd * dt
    );
    if (player.stateTimer >= player.stateDuration) {
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'ascSwitch') {
    player.stateTimer += dt;
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

    // 旋轉至 0.32s（光影最盛瞬間）無縫切換靈基模型與頭像，並補上高潮閃光
    if (!player.ascSwapped && player.stateTimer >= 0.32 && player.pendingAscStage !== null) {
      player.ascSwapped = true;
      const newStage = player.pendingAscStage;
      applyAscensionVisuals(newStage);
      SoundFX.playSkillChime(newStage === 3 ? 880 : 580, newStage === 3 ? 1760 : 1160);
      spawnCrossGlint(
        player.pos.clone().add(new THREE.Vector3(0, 1.3, 0)),
        newStage === 3 ? 0xe0f2fe : 0x3b82f6,
        5.4,
        0.42
      );
      spawnShockwave(player.pos, newStage === 3 ? 0x7dd3fc : 0x1d4ed8, 5.8, 0.42);
      if (getTalentRank('asc_shockwave') > 0) {
        camState.shake = 0.34;
        SoundFX.playHit(true);
        spawnShockwave(player.pos, newStage === 3 ? 0xe0f2fe : 0x38bdf8, 10.5 * stats.reachMult, 0.55);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 26, newStage === 3 ? 0xe0f2fe : 0x60a5fa, 10, 7);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < 7.2 * stats.reachMult) {
            const toEn = en.group.position.clone().sub(player.pos).setY(0);
            const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
            damageEnemy(en, 280, pushDir.multiplyScalar(16.0), '#7dd3fc', true, 10);
          }
        }
      }
      showBanner(
        newStage === 3 ? '姿態切換：白紗晶刃（靈巧型）' : '姿態切換：黑藍刃裝（重裝型）',
        newStage === 3 ? '攻速/移速提升・普攻附帶中距離水刃波・F鍵：嗜虐體質' : '普攻傷害提升・強擊退・F鍵：完全流體',
        2000,
        false
      );
      saveGameProgress();
    }

    if (player.stateTimer >= player.stateDuration) {
      player.pendingAscStage = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'dash') {
    player.stateTimer += dt;
    moveEntitySafely(player.pos, Math.sin(player.yaw) * CONFIG.DASH_SPEED * dt, Math.cos(player.yaw) * CONFIG.DASH_SPEED * dt);
    const dashP = Math.min(1, player.stateTimer / Math.max(0.01, player.stateDuration));
    // 閃避路徑上共生成 3 道漸隱藍紫殘影（起點 1 道 + 34% 第 2 道 + 68% 第 3 道）
    if (dashP >= 0.34 && player.dashAfterimageCount === 1) {
      player.dashAfterimageCount = 2;
      melt.root.position.copy(player.pos);
      melt.root.rotation.y = player.yaw;
      melt.spawnAfterimage(scene, 0x7c3aed, 0.36);
    } else if (dashP >= 0.68 && player.dashAfterimageCount === 2) {
      player.dashAfterimageCount = 3;
      melt.root.position.copy(player.pos);
      melt.root.rotation.y = player.yaw;
      melt.spawnAfterimage(scene, 0x38bdf8, 0.36);
    }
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
      if (getTalentRank('skill_e_evolve') > 0) {
        player.skillEComboTimer = 2.5;
        SoundFX.playSkillChime(780, 1180);
      }
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillE_follow') {
    // [灼燒臟腑・二段派生：雙重踏舞・連段派生] 總長 0.95 秒
    // 0.00 ~ 0.56：空中迴旋雙刃斬（雙段範圍水花斬擊）
    // 0.56 ~ 0.80：下劈水波衝擊波（高額範圍傷害＋擊退＋前方水刃波）
    player.stateTimer += dt;
    const pTime = player.stateTimer;
    if (!player.skillEFollowFlags) {
      player.skillEFollowFlags = { spin1: false, spin2: false, slam: false };
    }

    if (pTime < 0.56) {
      moveEntitySafely(player.pos, Math.sin(player.yaw) * 7.2 * dt, Math.cos(player.yaw) * 7.2 * dt);
      if (Math.random() < 0.72) {
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.5, 0)), 2, 0x7dd3fc, 6.5, 4.5);
      }
      if (!player.skillEFollowFlags.spin1 && pTime >= 0.22) {
        player.skillEFollowFlags.spin1 = true;
        camState.shake = 0.22;
        SoundFX.playSlash(760, 0.14);
        spawnSkillEFollowVFX(player.pos, player.yaw, 'spin', stats.reachMult);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z) < (en.isBoss ? 6.0 : 5.0) * stats.reachMult) {
            damageEnemy(en, 165, null, '#7dd3fc', false, 6);
          }
        }
      }
      if (!player.skillEFollowFlags.spin2 && pTime >= 0.45) {
        player.skillEFollowFlags.spin2 = true;
        camState.shake = 0.26;
        SoundFX.playSlash(880, 0.14);
        spawnSkillEFollowVFX(player.pos, player.yaw + Math.PI * 0.5, 'spin', stats.reachMult);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z) < (en.isBoss ? 6.2 : 5.2) * stats.reachMult) {
            damageEnemy(en, 185, null, '#bae6fd', true, 7);
          }
        }
      }
    } else if (pTime < 0.80) {
      moveEntitySafely(player.pos, Math.sin(player.yaw) * 11.5 * dt, Math.cos(player.yaw) * 11.5 * dt);
      if (!player.skillEFollowFlags.slam && pTime >= 0.71) {
        player.skillEFollowFlags.slam = true;
        camState.shake = 0.50;
        player.hitStopTimer = 0.058;
        SoundFX.playHit(true);
        spawnSkillEFollowVFX(player.pos, player.yaw, 'slam', stats.reachMult);
        spawnWaterWaveProjectile(player.pos, player.yaw, false, 220, stats.reachMult * 1.15);

        const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
        const slamCenter = player.pos.clone().addScaledVector(fwd, 1.4);
        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          const d = Math.hypot(slamCenter.x - en.group.position.x, slamCenter.z - en.group.position.z);
          if (d < (en.isBoss ? 7.2 : 6.4) * stats.reachMult) {
            const toEn = en.group.position.clone().sub(player.pos).setY(0);
            const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
            damageEnemy(en, 370, pushDir.multiplyScalar(17.5), '#38bdf8', true, 16);
          }
        }
      }
    }

    if (player.stateTimer >= player.stateDuration) {
      player.skillEFollowFlags = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillE_follow_asc1') {
    // [靈基 1 專屬 E 二段派生：凌空躍頂・交替重踩] 總長 1.48 秒
    // 0.00 ~ 0.24: 前空翻躍上目標頭頂上方
    // 0.24 ~ 0.88: 空中快速 4 次左右交替垂直重踩（0.32 / 0.48 / 0.64 / 0.80）
    // 0.88 ~ 1.08: 微頓蓄力
    // 1.08 ~ 1.28: 雙足垂直下墜重踏衝擊波（1.20 命中）
    player.stateTimer += dt;
    const pTime = player.stateTimer;
    const d1 = player.skillEFollowAsc1Data;
    if (d1) {
      const aliveTarget = d1.target && d1.target.hp > 0 && !(d1.target.dyingTimer > 0) && enemies.includes(d1.target);
      if (aliveTarget) {
        d1.targetPos.copy(d1.target.group.position);
      }

      if (pTime < 0.24) {
        // 平滑躍向目標頭頂位置（略偏向玩家側 0.38m，兼顧視覺對位與安全落地）
        const sub = Math.min(1, pTime / 0.24);
        const ease = 1 - Math.pow(1 - sub, 2);
        const toStart = d1.startPos.clone().sub(d1.targetPos).setY(0);
        if (toStart.lengthSq() > 0.01) toStart.normalize();
        const destX = d1.targetPos.x + toStart.x * 0.38;
        const destZ = d1.targetPos.z + toStart.z * 0.38;
        const nx = d1.startPos.x + (destX - d1.startPos.x) * ease;
        const nz = d1.startPos.z + (destZ - d1.startPos.z) * ease;
        if (isWorldWalkable(nx, nz)) {
          player.pos.x = nx;
          player.pos.z = nz;
          player.pos.y = getGroundHeightAt(nx, nz);
        }
        player.yaw = Math.atan2(d1.targetPos.x - d1.startPos.x, d1.targetPos.z - d1.startPos.z);

      } else if (pTime < 0.88) {
        // 空中跟隨目標位置微調，進行 4 次左右刀刃高跟交替重踩
        if (aliveTarget) {
          const nx = player.pos.x + (d1.targetPos.x - player.pos.x) * Math.min(1, dt * 8);
          const nz = player.pos.z + (d1.targetPos.z - player.pos.z) * Math.min(1, dt * 8);
          if (isWorldWalkable(nx, nz)) {
            player.pos.x = nx;
            player.pos.z = nz;
            player.pos.y = getGroundHeightAt(nx, nz);
          }
        }
        const stompTimes = [0.32, 0.48, 0.64, 0.80];
        for (let i = 0; i < 4; i++) {
          if (!d1.stomps[i] && pTime >= stompTimes[i]) {
            d1.stomps[i] = true;
            camState.shake = 0.24;
            player.hitStopTimer = 0.036;
            SoundFX.playHit(true);
            const strikeSpot = new THREE.Vector3(
              d1.targetPos.x,
              player.pos.y + (aliveTarget && d1.target.isBoss ? 2.1 : 1.25),
              d1.targetPos.z
            );
            spawnSkillEFollowAsc1VFX(strikeSpot, 'stomp', i);

            // 單體處決主目標高額爆發，並對緊鄰敵人造成輕量濺射
            const hitColor = i % 2 === 0 ? '#7dd3fc' : '#e879f9';
            if (aliveTarget) {
              damageEnemy(d1.target, 185, null, hitColor, true, 6);
            }
            for (const en of [...enemies]) {
              if (en.dyingTimer > 0 || en === d1.target) continue;
              const d = Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
              if (d < (en.isBoss ? 3.8 : 2.9) * stats.reachMult) {
                damageEnemy(en, aliveTarget ? 115 : 185, null, hitColor, !aliveTarget, 4);
              }
            }
          }
        }

      } else if (pTime < 1.08) {
        // 高空微頓蓄力：雙刃尖端聚能藍紫電火花
        if (Math.random() < 0.82) {
          spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 2.5, 0)), 2, Math.random() < 0.5 ? 0x818cf8 : 0x38bdf8, 5.2, 3.2);
        }

      } else if (pTime < 1.28) {
        // 雙足垂直下墜重踏衝擊波落地！
        if (!d1.finalSlam && pTime >= 1.20) {
          d1.finalSlam = true;
          camState.shake = 0.54;
          player.hitStopTimer = 0.068;
          SoundFX.playHit(true);
          spawnSkillEFollowAsc1VFX(player.pos, 'slam', 4);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            const d = Math.hypot(player.pos.x - en.group.position.x, player.pos.z - en.group.position.z);
            if (d < (en.isBoss ? 6.0 : 4.9) * stats.reachMult) {
              const toEn = en.group.position.clone().sub(player.pos).setY(0);
              const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
              const isPrimary = (en === d1.target);
              damageEnemy(en, isPrimary ? 460 : 340, pushDir.multiplyScalar(16.5), '#c084fc', true, 18);
            }
          }
        }
      }
    }

    if (player.stateTimer >= player.stateDuration) {
      player.skillEFollowAsc1Data = null;
      player.state = hasMoveInput ? 'run' : 'idle';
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
      const rPullMult = stats.skillREvolved ? 1.55 : 1.0;
      const rDmgMult = stats.skillREvolved ? 1.25 : 1.0;
      for (const en of enemies) {
        if (en.isBoss || en.isMidBoss || en.kind === 'demonScale' || en.dyingTimer > 0) continue;
        const toCenter = player.pos.clone().sub(en.group.position).setY(0);
        const d = toCenter.length();
        if (d > 1.4 && d < 7.6 * stats.reachMult * rPullMult) {
          toCenter.normalize();
          moveEntitySafely(en.group.position, toCenter.x * 6.2 * rPullMult * dt, toCenter.z * 6.2 * rPullMult * dt, 0.6);
        }
      }

      if (p < 0.80) {
        player.tickTimer += dt;
        const hitInterval = (totalDur * 0.80) / 5;
        if (rd.hitsDone < 5 && player.tickTimer >= hitInterval) {
          player.tickTimer -= hitInterval;
          rd.hitsDone++;
          SoundFX.playSlash(660 + rd.hitsDone * 45, 0.10);
          spawnShockwave(player.pos, 0x38bdf8, 4.6 * stats.reachMult * (stats.skillREvolved ? 1.25 : 1.0), 0.28);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.0 : 4.0) * stats.reachMult * (stats.skillREvolved ? 1.22 : 1.0)) {
              damageEnemy(en, Math.round(78 * rDmgMult), null, '#93c5fd', false, 4);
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
        spawnShockwave(player.pos, 0x80f4ff, 7.6 * stats.reachMult * (stats.skillREvolved ? 1.25 : 1.0), 0.45);
        spawnSparks(flashPos, 20, 0xe0f7ff, 7.5, 4.5);

        for (const en of [...enemies]) {
          if (en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.6 : 4.8) * stats.reachMult * (stats.skillREvolved ? 1.22 : 1.0)) {
            const toEn = en.group.position.clone().sub(player.pos).setY(0);
            const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
            damageEnemy(en, Math.round(240 * rDmgMult), dir.multiplyScalar(17.5), '#e0f7ff', true, 12);
          }
        }
      }
    } else {
      // ---------- 靈基 3：向前旋轉捕捉敵人 -> 繞圈 7 段傷害 -> Ending Pose 後跳 ----------
      const rPullMult = stats.skillREvolved ? 1.55 : 1.0;
      const rDmgMult = stats.skillREvolved ? 1.25 : 1.0;
      if (stats.skillREvolved) {
        for (const en of enemies) {
          if (en.isBoss || en.isMidBoss || en.kind === 'demonScale' || en.dyingTimer > 0) continue;
          const toCenter = player.pos.clone().sub(en.group.position).setY(0);
          const d = toCenter.length();
          if (d > 1.6 && d < 8.4 * stats.reachMult) {
            toCenter.normalize();
            moveEntitySafely(en.group.position, toCenter.x * 5.8 * dt, toCenter.z * 5.8 * dt, 0.6);
          }
        }
      }
      if (!rd.capturedTarget && p < 0.28) {
        moveEntitySafely(player.pos, Math.sin(player.yaw) * 18.5 * dt, Math.cos(player.yaw) * 18.5 * dt);
        for (const en of enemies) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 4.2 : 3.0) * (stats.skillREvolved ? 1.25 : 1.0)) {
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
          spawnShockwave(player.pos, 0x38bdf8, 4.0 * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0), 0.24);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 4.8 : 3.8) * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0)) {
              damageEnemy(en, Math.round(68 * rDmgMult), null, '#80f4ff', false, 3);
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
          spawnShockwave(player.pos, 0x38bdf8, 6.2 * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0), 0.42);
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            if (player.pos.distanceTo(en.group.position) < (en.isBoss ? 5.2 : 4.2) * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0)) {
              damageEnemy(en, Math.round(260 * rDmgMult), null, '#e0f7ff', true, 12);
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
      if (stats.npOverdrive) {
        const healAmt = Math.round(player.maxHp * 0.25);
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
        player.mp = player.maxMp;
        spawnShockwave(player.pos, 0xfde047, 7.2, 0.55);
        spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.4, 0)), `MP MAX / +${healAmt} HP`, '#fde047', true);
      }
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
      const targetYaw = Math.atan2(moveDir.x, moveDir.z);
      let diff = targetYaw - player.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      const stanceMoveMult = player.ascension === 3 ? 1.15 : 1.0;

      if (shiftState.isSkating) {
        // [長按 Shift 花式滑冰奔跑] 1.75 倍高速滑行 + 持續冰痕軌跡與冰晶粒子（不消耗閃避冷卻）
        player.state = 'skate';
        player.yaw += diff * Math.min(1, dt * 11);
        const spd = CONFIG.MOVE_SPEED * stats.moveSpeedMult * stanceMoveMult * 1.75 * (player.buffTimer > 0 ? 1.12 : 1.0);
        moveEntitySafely(player.pos, moveDir.x * spd * dt, moveDir.z * spd * dt);
        player.skateTrackTimer -= dt;
        if (player.skateTrackTimer <= 0) {
          player.skateTrackTimer = 0.045;
          const activeFootSide = Math.sin(clock.elapsedTime * 2.9) >= 0 ? 1 : -1;
          spawnIceSkateTrack(player.pos, player.yaw, activeFootSide);
        }
      } else {
        player.state = 'run';
        player.skateTrackTimer = 0;
        player.yaw += diff * Math.min(1, dt * 15);
        const spd = CONFIG.MOVE_SPEED * stats.moveSpeedMult * stanceMoveMult * (player.buffTimer > 0 ? 1.22 : 1.0);
        moveEntitySafely(player.pos, moveDir.x * spd * dt, moveDir.z * spd * dt);
      }
    } else {
      player.state = 'idle';
      player.skateTrackTimer = 0;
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

  const activeTrail = player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && player.state !== 'hurt' && isBusy();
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
    const isLookingUp = camState.pitch < 0;
    const upAngle = isLookingUp ? -camState.pitch : 0;
    const horizDist = isLookingUp
      ? targetDist * Math.cos(upAngle * 0.55)
      : targetDist * Math.cos(camState.pitch);
    const camOffY = isLookingUp
      ? Math.max(0.42, (camState.inspectMode ? 0.85 : 0.72) - upAngle * 0.34)
      : Math.sin(camState.pitch) * targetDist + (camState.inspectMode ? 0.85 : 0.72);

    const camOffset = new THREE.Vector3(
      -Math.sin(camState.yaw) * horizDist,
      camOffY,
      -Math.cos(camState.yaw) * horizDist
    );
    const desiredCamPos = player.pos.clone().add(camOffset);
    desiredCamPos.y = Math.max(player.pos.y + 0.38, desiredCamPos.y);
    if (camState.shake > 0) {
      desiredCamPos.x += (Math.random() - 0.5) * camState.shake;
      desiredCamPos.y += (Math.random() - 0.5) * camState.shake;
      camState.shake = Math.max(0, camState.shake - dt * 1.4);
    }
    camera.position.lerp(desiredCamPos, Math.min(1, dt * 12));

    // 計算注視高度：一般戰鬥略為仰視遠景；玩家向上抬頭時平滑抬高視線至天空神像與天幕
    const baseLookY = camState.inspectMode
      ? 1.28
      : (targetDist > 8.0 ? 2.15 : (targetDist < 2.8 ? 1.32 : 1.45));
    const upwardLookLift = isLookingUp ? Math.tan(upAngle) * horizDist : 0;
    const lookY = baseLookY + upwardLookLift;

    if (player.lockedTarget && player.lockedTarget.hp > 0 && !camState.inspectMode && !isLookingUp) {
      const midLook = player.pos.clone().lerp(player.lockedTarget.group.position, 0.25);
      camera.lookAt(midLook.x, player.pos.y + Math.min(lookY, 1.85), midLook.z);
    } else {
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
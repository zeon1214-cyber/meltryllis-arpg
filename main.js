// =========================================================================
// [MODULE: MAIN v28] 雙圖輪播首頁 + 難度啟動 + 動作取消(Action Cancel) + 打擊頓幀
// =========================================================================
import * as THREE from 'three';
import { CONFIG, SoundFX, showBanner, setBossMusicMode, setDifficulty, getDifficultyConfig, IS_MOBILE_TOUCH } from './config_audio.js';
import {
  scene, camera, renderer, composer, dirLight, starField,
  applyFloorTheme, applySceneThemeByIndex, cycleSceneTheme, getCurrentThemeInfo, getThemeIndexForFloor,
  isWorldWalkable, isCorridorRampCell, isPositionClearOfObstacles,
  getGroundHeightAt, getCurrentPlatformSpawnPos, resetDynamicStageWorld,
  moveEntitySafely, updateWorldChunks,
  activeBridgeEntrancePos, sakuraShards, healingFountains, clearSakuraShards,
  DualBladeTrail, npTornado, spawnCrossGlint,
  spawnNpWaterMirrorRipple, spawnNpHorizontalCrossFlash,
  spawnGroundCrackVFX, spawnDiagonalSlashTrail,
  spawnSlashWave, spawnShockwave, spawnSparks,
  spawnWaterFountainVFX, clearBlackHoles, spawnDamageNumber, updateVFXAndProjectiles,
  spawnDenseMistCloud, spawnAscensionTransformVFX, spawnSkillEFollowVFX,
  spawnSkillEFollowAsc1VFX, spawnIceSkateTrack, isPlayerInDebuffZone,
  dataChests, spawnDataChest, clearDataChests, updateDataChests,
  preloadFemaleHandModel, activateKiaraPalmArena, palmArenaState,
  preloadMasterDefenseModel, setMasterDefenseRigActive, updateMasterDefenseVFX,
  triggerMasterDefenseHitFlash, updateMasterDefenseHpBar
} from './world_vfx.js';
import {
  GALLERY_CGS, initGalleryUI, openGalleryModal, closeGalleryModal, isGalleryOpen,
  isEpilogueOpen, startEpilogueCarousel, stopEpilogueCarousel,
  unlockCG, unlockRandomChestCG, unlockAllCGs, getGalleryProgress,
  showMemoryUnlockToast, refreshGalleryBadges
} from './gallery.js';
import { createMeltryllisModel } from './player_melt.js';
import {
  floorState, enemies, exitPortalGroup, portalRing, updateExitPortalVFX, clearBossWarnings,
  updateBossHUD, onPlayerExplorationStep, onSakuraShardMissed, onSakuraShardCollected,
  spawnEnemy, spawnEnemiesInChunk, spawnKiaraBoss, triggerActiveKiaraPhase2,
  triggerKiaraPhase1NP, preloadKiaraAssets, triggerBossDyingSequence, checkFloorEventsOnKill,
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
    id: 'dodge_swallow_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // 閃避進化',
    icon: '🦅',
    title: '閃避進化：旋空連舞・飛燕蹴',
    desc: '解鎖 Shift 滑步／滑行後、或極限迴避反擊側踢後再按左鍵，發動「3 連後空翻＋空中聚氣飛踢」（冷卻 7.0s）。',
    requires: () => true
  },
  {
    id: 'skill_q_followup_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // Q 技能進化',
    icon: '⚔️',
    title: 'Q 技能進化：魔劍反擊・追擊下劈',
    desc: '解鎖靈基 1 [Q] 魔劍反擊成功後，於 1.5 秒內再按 [Q] 自動鎖定跳躍施放高爆發「追擊重擊下劈」！',
    requires: () => true
  },
  {
    id: 'skill_r_derive_evolve',
    rarity: 'gold',
    maxRank: 1,
    tag: 'SKILL EVOLVE // R 技能進化',
    icon: '🦢',
    title: 'R 技能進化：黑天鵝・四連影踢',
    desc: '解鎖靈基 3 [R] 黑天鵝後跳（或受擊自動後跳）後，於 1.8 秒內按 [R] 或左鍵派生高速 4 連穿梭踢擊！',
    requires: (p) => p.unlockedSkills.r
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

  // 2. 連動現行播放中的角色語音與殺生院語音音量
  if (VoiceFX.currentAudio) {
    VoiceFX.currentAudio.volume = Math.max(0, Math.min(1, effMaster * audioSettings.voice));
  }
  if (typeof KiaraVoice !== 'undefined') {
    KiaraVoice.updateVolume();
  }
  if (typeof BondVoicePlayer !== 'undefined') {
    BondVoicePlayer.updateVolume();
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
  currentPriority: 0,
  lastPlayedMs: {},
  // 單聲道優先權：寶具/BOSS入場(5) > Q追擊下劈(4.5) > 技能(4) > 飛燕蹴/四連影踢(3) > 受擊(2) > 普攻(1)
  priorities: {
    np: 5,
    bossIntro: 5,
    defeat: 5,
    victory: 5,
    battleStart: 5,
    skillQFollow: 4.5,
    skillQ: 4,
    skillE: 4,
    skillR: 4,
    skillF: 4,
    skillF_asc1: 4,
    skillF_asc3: 4,
    ascSwitch: 4,
    swallow: 3,
    skillRDerive: 3,
    hurt: 2,
    atk: 1
  },
  cooldownsMs: {
    hurt: 1400,
    atk: 3500
  },
  bank: {
    battleStart: [
      './assets/voice/battle_start_01.mp3',
      './assets/voice/battle_start_02.mp3',
      './assets/voice/battle_start_03.mp3'
    ],
    bossIntro: [
      './assets/voice/meltryllis/melt_boss_intro_01.mp3',
      './assets/voice/meltryllis/melt_boss_intro_02.mp3'
    ],
    skillQ: ['./assets/voice/skill_q.mp3'],
    skillQFollow: ['./assets/voice/meltryllis/melt_q_followup_01.mp3'],
    skillE: ['./assets/voice/skill_e.mp3'],
    skillR: ['./assets/voice/skill_r.mp3'],
    skillRDerive: ['./assets/voice/meltryllis/melt_r_derive_01.mp3'],
    skillF: ['./assets/voice/skill_f.mp3'],
    skillF_asc1: [
      './assets/voice/skill_f.mp3',
      './assets/voice/meltryllis/melt_f_fluid_01.mp3'
    ],
    skillF_asc3: [
      './assets/voice/skill_f.mp3',
      './assets/voice/meltryllis/melt_f_sadism_01.mp3'
    ],
    swallow: [
      './assets/voice/meltryllis/melt_counter_swallow_01.mp3',
      './assets/voice/meltryllis/melt_counter_swallow_02.mp3'
    ],
    atk: [
      './assets/voice/meltryllis/melt_atk_01.mp3',
      './assets/voice/meltryllis/melt_atk_02.mp3',
      './assets/voice/meltryllis/melt_atk_03.mp3'
    ],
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
  play(key, forceInterrupt = false) {
    try {
      const list = this.bank[key];
      if (!list || list.length === 0) return;

      // 靜音或音量為 0 時不播放
      const effVol = audioSettings.muted ? 0 : audioSettings.master * audioSettings.voice;
      if (effVol <= 0.001) return;

      const now = performance.now();
      const cdMs = this.cooldownsMs[key] || 0;
      if (cdMs > 0 && now - (this.lastPlayedMs[key] || 0) < cdMs) return;

      const prio = this.priorities[key] || 3;
      const isPlaying = !!(this.currentAudio && !this.currentAudio.paused && !this.currentAudio.ended);
      if (isPlaying) {
        // 低優先權（如普攻、受擊）絕不中斷任何正在播放的較高優先權語音
        if (!forceInterrupt && prio < this.currentPriority) return;
        if (prio === 1) return; // 普攻永不中斷任何語音（包含同級）
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      }

      this.lastPlayedMs[key] = now;
      const src = list[Math.floor(Math.random() * list.length)];
      const audio = new Audio(src);
      audio.volume = Math.max(0, Math.min(1, effVol));
      this.currentAudio = audio;
      this.currentPriority = prio;

      // 與 BGM 壓低（Audio Ducking）連動（普攻短氣聲除外，所有招式／派生／寶具／BOSS開場皆平滑壓低 BGM）
      const shouldDuck = prio >= 3 && typeof LocalBGM !== 'undefined';
      if (shouldDuck) LocalBGM.setDucking(true);

      const cleanup = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          this.currentPriority = 0;
          if (shouldDuck && (typeof BondVoicePlayer === 'undefined' || !BondVoicePlayer.audio)) {
            LocalBGM.setDucking(false);
          }
        }
      };
      audio.addEventListener('ended', cleanup, { once: true });
      audio.addEventListener('error', cleanup, { once: true });
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => { cleanup(); });
      }
    } catch (_e) {
      // 音檔尚未放入或瀏覽器阻擋自動播放時靜默忽略
    }
  }
};
window.playMeltBossIntroVoice = () => VoiceFX.play('bossIntro', true);

// =========================================================================
// [KIARA VOICE MANAGER] 殺生院祈荒專屬 8 情境語音系統（單聲道優先權 / 防洗頻冷卻 / 獨立音量）
// =========================================================================
const KiaraVoice = {
  baseVolume: 0.85,
  currentAudio: null,
  currentPriority: 0,
  lastPlayedMs: {},
  audioCache: new Map(),
  priorities: {
    defeat: 4,
    kill_player: 4,
    phase2: 4,
    np: 4,
    intro: 4,
    skill: 3,
    atk: 2,
    hit: 1
  },
  cooldownsMs: {
    hit: 4500,
    atk: 3000
  },
  bank: {
    intro: [
      './assets/voice/kiara/kiara_intro_01.mp3',
      './assets/voice/kiara/kiara_intro_02.mp3',
      './assets/voice/kiara/kiara_intro_03.mp3'
    ],
    hit: [
      './assets/voice/kiara/kiara_hit_01.mp3',
      './assets/voice/kiara/kiara_hit_02.mp3'
    ],
    atk: [
      './assets/voice/kiara/kiara_atk_01.mp3',
      './assets/voice/kiara/kiara_atk_02.mp3',
      './assets/voice/kiara/kiara_atk_03.mp3',
      './assets/voice/kiara/kiara_atk_04.mp3'
    ],
    skill: [
      './assets/voice/kiara/kiara_skill_01.mp3',
      './assets/voice/kiara/kiara_skill_02.mp3',
      './assets/voice/kiara/kiara_skill_03.mp3'
    ],
    np: [
      './assets/voice/kiara/kiara_np_01.mp3',
      './assets/voice/kiara/kiara_np_02.mp3'
    ],
    phase2: [
      './assets/voice/kiara/kiara_phase2_01.mp3'
    ],
    kill_player: [
      './assets/voice/kiara/kiara_kill_player_01.mp3',
      './assets/voice/kiara/kiara_kill_player_02.mp3'
    ],
    defeat: [
      './assets/voice/kiara/kiara_defeat_01.mp3',
      './assets/voice/kiara/kiara_defeat_02.mp3'
    ]
  },
  getEffectiveVolume() {
    if (audioSettings.muted || audioSettings.voice <= 0.001) return 0;
    const voiceFactor = Math.max(0.5, Math.min(1.18, audioSettings.voice / 0.36));
    return Math.max(0, Math.min(1, audioSettings.master * this.baseVolume * voiceFactor));
  },
  updateVolume() {
    if (this.currentAudio) {
      this.currentAudio.volume = this.getEffectiveVolume();
    }
  },
  preloadAll() {
    try {
      Object.values(this.bank).forEach((list) => {
        for (let i = 0; i < list.length; i++) {
          const src = list[i];
          if (!this.audioCache.has(src)) {
            const a = new Audio();
            a.preload = 'metadata';
            a.src = src;
            this.audioCache.set(src, a);
          }
        }
      });
    } catch (e) {}
  },
  play(category, onEnded = null) {
    let endedFired = false;
    const fireOnEnded = () => {
      if (endedFired) return;
      endedFired = true;
      if (typeof onEnded === 'function') {
        try { onEnded(); } catch (e) {}
      }
    };

    const list = this.bank[category];
    if (!list || list.length === 0) { fireOnEnded(); return false; }

    const effVol = this.getEffectiveVolume();
    if (effVol <= 0.001) { fireOnEnded(); return false; }

    const now = performance.now();
    const cd = this.cooldownsMs[category] || 0;
    if (cd > 0 && now - (this.lastPlayedMs[category] || 0) < cd) { fireOnEnded(); return false; }

    const prio = this.priorities[category] || 1;
    const isPlaying = this.currentAudio && !this.currentAudio.paused && !this.currentAudio.ended;
    if (isPlaying) {
      // hit（最低優先權）絕不打斷任何正在播放的語音；其餘僅允許更高或同等高優先權中斷
      if (prio <= 1) { fireOnEnded(); return false; }
      if (prio < this.currentPriority) { fireOnEnded(); return false; }
      if (prio === this.currentPriority && prio < 4) { fireOnEnded(); return false; }
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch (e) {}
    }

    const src = list[Math.floor(Math.random() * list.length)];
    let audio = this.audioCache.get(src);
    if (!audio) {
      audio = new Audio(src);
      this.audioCache.set(src, audio);
    }
    try {
      audio.currentTime = 0;
      audio.volume = effVol;
      this.currentAudio = audio;
      this.currentPriority = prio;
      this.lastPlayedMs[category] = now;

      const clearIfActive = () => {
        if (this.currentAudio === audio) {
          this.currentPriority = 0;
        }
        fireOnEnded();
      };
      audio.onended = clearIfActive;
      audio.onerror = clearIfActive;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => clearIfActive());
      }
      return true;
    } catch (e) {
      this.currentPriority = 0;
      fireOnEnded();
      return false;
    }
  }
};

export function playKiaraVoice(category, onEnded = null) {
  return KiaraVoice.play(category, onEnded);
}
window.playKiaraVoice = playKiaraVoice;

// =========================================================================
// [LOCAL BGM SYSTEM] 3首迷宮探索 + 3首 Boss 戰（自動循環、隨機切換、音量連動）
// =========================================================================
const LocalBGM = {
  audio: new Audio(),
  mode: 'normal', // 'title' | 'normal' | 'boss' | 'kiara' | 'kiaraP2'
  index: 0,
  fadeTimer: null,
  duckMultiplier: 1.0,
  duckTimer: null,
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
    ],
    kiara: [
      { name: '決戰 // 魔性菩薩・殺生院祈荒', src: './assets/bgm/bgm_boss_kiara.mp3' }
    ],
    kiaraP2: [
      { name: '決戰 Phase 2 // 魔性菩薩・金色蓮花天國', src: './assets/bgm/bgm_boss_kiara_p2.mp3' }
    ],
    ending: [
      { name: '終章謝幕 // 金色之海的道別', src: './assets/bgm/bgm_ending_farewell.mp3' }
    ]
  },
  getTargetVolume() {
    const effMaster = audioSettings.muted ? 0 : audioSettings.master;
    return Math.max(0, Math.min(1, effMaster * audioSettings.bgm * this.duckMultiplier));
  },
  // 語音播放期間自動壓低 BGM 至 40%（Audio Ducking），結束後平滑恢復 100%
  setDucking(isDucked) {
    const targetDuck = isDucked ? 0.40 : 1.0;
    if (this.duckTimer) {
      clearInterval(this.duckTimer);
      this.duckTimer = null;
    }
    const startDuck = this.duckMultiplier;
    const steps = 10;
    let step = 0;
    this.duckTimer = setInterval(() => {
      step++;
      this.duckMultiplier = startDuck + (targetDuck - startDuck) * (step / steps);
      if (!this.fadeTimer) {
        this.audio.volume = this.getTargetVolume();
      }
      if (step >= steps) {
        this.duckMultiplier = targetDuck;
        if (!this.fadeTimer) this.audio.volume = this.getTargetVolume();
        clearInterval(this.duckTimer);
        this.duckTimer = null;
      }
    }, 30);
  },
  fadeOut(durationMs = 1500) {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const startVol = this.audio.volume;
    if (startVol <= 0.001 || this.audio.paused) {
      this.audio.pause();
      return;
    }
    const steps = 18;
    let step = 0;
    this.fadeTimer = setInterval(() => {
      step++;
      this.audio.volume = Math.max(0, startVol * (1 - step / steps));
      if (step >= steps) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        this.audio.pause();
        this.audio.volume = this.getTargetVolume();
      }
    }, Math.max(20, Math.round(durationMs / steps)));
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
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    this.audio.volume = this.getTargetVolume();
  },
  playMode(mode, pickRandom = true) {
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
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
    this.audio.loop = true;
    this.audio.volume = this.getTargetVolume();
    this.audio.play().catch(() => {});
    const label = document.getElementById('bgm-track-name');
    if (label) label.textContent = `曲目：${track.name}`;
  },
  // 平滑淡出原曲並切換播放新曲目（用於殺生院專屬 BGM 切換與討伐後恢復關卡音樂）
  fadeToMode(mode, pickRandom = false, fadeMs = 420) {
    const list = this.tracks[mode];
    if (!list || list.length === 0) return;
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    const prevMode = this.mode;
    this.mode = mode;
    if (pickRandom) {
      this.index = Math.floor(Math.random() * list.length);
    } else {
      this.index = 0;
    }
    const track = list[this.index];
    const label = document.getElementById('bgm-track-name');
    if (label) label.textContent = `曲目：${track.name}`;

    // 若原本未在播放或已切同一曲，直接啟動淡入
    const startVol = this.audio.paused ? 0 : this.audio.volume;
    const stepMs = 30;
    const steps = Math.max(1, Math.round(fadeMs / stepMs));
    let step = 0;

    const startNextTrackWithFadeIn = () => {
      if (prevMode !== mode || !this.audio.src.endsWith(track.src.replace('./', ''))) {
        this.audio.src = track.src;
      }
      this.audio.loop = true;
      this.audio.volume = 0;
      this.audio.play().catch(() => {});
      let inStep = 0;
      const inSteps = Math.max(1, Math.round(450 / stepMs));
      this.fadeTimer = setInterval(() => {
        inStep++;
        const target = this.getTargetVolume();
        this.audio.volume = Math.min(target, target * (inStep / inSteps));
        if (inStep >= inSteps) {
          this.audio.volume = target;
          clearInterval(this.fadeTimer);
          this.fadeTimer = null;
        }
      }, stepMs);
    };

    if (startVol <= 0.005) {
      startNextTrackWithFadeIn();
      return;
    }

    this.fadeTimer = setInterval(() => {
      step++;
      this.audio.volume = Math.max(0, startVol * (1 - step / steps));
      if (step >= steps) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
        startNextTrackWithFadeIn();
      }
    }, stepMs);
  },
  next() {
    const list = this.tracks[this.mode];
    if (!list || list.length === 0) return;
    this.index = (this.index + 1) % list.length;
    this.playMode(this.mode, false);
  }
};
LocalBGM.init();

// =========================================================================
// [BOND VOICE PLAYER] 相簿 CG 專屬長台詞語音播放器（cg_09 羈絆 5 ＋ 自動 40% Audio Ducking）
// =========================================================================
const BondVoicePlayer = {
  audio: null,
  onEndCb: null,
  getEffectiveVolume() {
    if (audioSettings.muted || audioSettings.voice <= 0.001) return 0;
    const voiceFactor = Math.max(0.55, Math.min(1.18, audioSettings.voice / 0.36));
    return Math.max(0, Math.min(1, audioSettings.master * 0.88 * voiceFactor));
  },
  updateVolume() {
    if (this.audio) {
      this.audio.volume = this.getEffectiveVolume();
    }
  },
  stop() {
    if (this.audio) {
      try {
        this.audio.onended = null;
        this.audio.onerror = null;
        this.audio.pause();
        this.audio.currentTime = 0;
      } catch (e) {}
      this.audio = null;
    }
    this.onEndCb = null;
    LocalBGM.setDucking(false);
  },
  play(src, onEnded) {
    this.stop();
    if (!src) return false;
    const effVol = this.getEffectiveVolume();
    if (effVol <= 0.001) {
      if (typeof onEnded === 'function') onEnded();
      return false;
    }
    try {
      const a = new Audio(src);
      a.volume = effVol;
      this.audio = a;
      this.onEndCb = onEnded || null;
      LocalBGM.setDucking(true);

      const finish = () => {
        if (this.audio === a) {
          this.audio = null;
          LocalBGM.setDucking(false);
          const cb = this.onEndCb;
          this.onEndCb = null;
          if (typeof cb === 'function') cb();
        }
      };
      a.onended = finish;
      a.onerror = finish;
      const p = a.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => finish());
      }
      return true;
    } catch (e) {
      LocalBGM.setDucking(false);
      if (typeof onEnded === 'function') onEnded();
      return false;
    }
  }
};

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
  mobKills: 0,
  comboCount: 0,
  maxComboCount: 0,
  perfectDodgeCount: 0,
  runElapsedSec: 0,
  npUsedCount: 0,
  eSkillFollowUpHits: 0,
  usedFreeRevive: false,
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
  npCutinFreezeTimer: 0,
  stunTimer: 0,
  kiaraNpLockTimer: 0,
  _npWasInvincible: false,
  dyingTimer: 0,
  respawnHoldTimer: 0,
  revivesRemaining: 1,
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
  skillQFollowTimer: 0,
  skillQFollowMult: 1.0,
  skillQFollowPerfect: false,
  skillQFollowData: null,
  skillRComboTimer: 0,
  skillRFollowData: null,
  dodgeFollowTimer: 0,
  swallowCooldown: 0,
  perfectCounterFollowTimer: 0,
  dodgeBackflipData: null,
  dashAfterimageCount: 0,
  skateTrackTimer: 0,
  talents: {}
};

const shiftState = {
  down: false,
  holdTime: 0,
  isSkating: false,
  autoSlideActive: false,
  earlyDodgeTimer: 0
};
// 桌面鍵盤與行動觸控共用的 [Q] 長按狀態旗標（解決手機觸控與輸入法下未設 keys['q'] 導致 0.08s 提早中斷蓄力）
let isHoldingQ = false;

// 行動裝置多點觸控狀態（桌面版不會啟用，完全不干擾鍵盤滑鼠）
const touchMoveState = {
  touchId: null,
  inX: 0,
  inZ: 0
};
const mobileCamState = {
  touchId: null,
  lastX: 0,
  lastY: 0,
  manualHoldTimer: 0,
  autoLockEnabled: true,
  recenterTimer: 0
};
if (IS_MOBILE_TOUCH && typeof document !== 'undefined' && document.body) {
  document.body.classList.add('mobile-touch', 'is-mobile');
}

let isTalentModalOpen = false;
let isAudioModalOpen = false;
let isPauseModalOpen = false;
let isReviveModalOpen = false;
let isDefeatModalOpen = false;
let isEndingSequenceOpen = false;
let isChapterCardOpen = false;
let isBossRushClearModalOpen = false;
let isCommandSealModalOpen = false;
let isMasterDefenseResultOpen = false;
let returnToTitleAfterEpilogue = false;
let pendingSeraphUnlockNotice = false;
let isGameStarted = false;
let titleBgIndex = 0;
let pendingTalentPicks = 0;
let forceUnlockEOnNextModal = false;
let currentTalentPicks = [];
let pendingMidBossRewardTimer = 0;
let lastMidBossDefeatPos = null;
let floorBossRewardGranted = false;
let wasPointerLockedBeforeModal = false;

function isAnyOverlayModalOpen() {
  return isTalentModalOpen || isAudioModalOpen || isPauseModalOpen || isReviveModalOpen || isDefeatModalOpen || isEndingSequenceOpen || isChapterCardOpen || isBossRushClearModalOpen || isCommandSealModalOpen || isMasterDefenseResultOpen || isGalleryOpen();
}

// =========================================================================
// [CHAPTER TITLE CARD] FGO《Epic of Remnant / EXTRA》章節標題過場卡片系統
// =========================================================================
const CHAPTER_TITLE_CARDS = [
  { themeIndex: 0, subtitle: 'Epic of Remnant / EXTRA', title: '第一幕：自廢棄之踵歸來', isFinal: false },
  { themeIndex: 1, subtitle: 'Epic of Remnant / EXTRA', title: '第二幕：穿越天守物語', isFinal: false },
  { themeIndex: 2, subtitle: 'Epic of Remnant / EXTRA', title: '第三幕：沉沒深海的睡美人', isFinal: false },
  { themeIndex: 3, subtitle: 'Epic of Remnant / EXTRA', title: '終幕：守護時間的帕拉迪昂', isFinal: true }
];
const visitedThemes = new Set();
let chapterCardHoldTimer = null;
let chapterCardFadeTimer = null;
let chapterCardOpenedAt = 0;
let chapterCardClosing = false;
let chapterCardOnComplete = null;
let devChapterPreviewIdx = 0;

function clearChapterCardTimers() {
  if (chapterCardHoldTimer) { clearTimeout(chapterCardHoldTimer); chapterCardHoldTimer = null; }
  if (chapterCardFadeTimer) { clearTimeout(chapterCardFadeTimer); chapterCardFadeTimer = null; }
}

function closeChapterTitleCard(fastSkip = false) {
  const overlay = document.getElementById('chapter-title-card');
  if (!isChapterCardOpen || chapterCardClosing) return;
  chapterCardClosing = true;
  clearChapterCardTimers();

  const fadeMs = fastSkip ? 300 : 600;
  if (overlay) {
    if (fastSkip) overlay.classList.add('fast-skip');
    overlay.classList.add('fading-out');
  }

  chapterCardFadeTimer = setTimeout(() => {
    chapterCardFadeTimer = null;
    if (overlay) {
      overlay.classList.remove('active', 'fading-out', 'fast-skip', 'is-final');
      overlay.setAttribute('aria-hidden', 'true');
    }
    isChapterCardOpen = false;
    chapterCardClosing = false;
    resetHeldInputs(true);
    try { clock.getDelta(); } catch (e) {}
    const cb = chapterCardOnComplete;
    chapterCardOnComplete = null;
    if (typeof cb === 'function') cb();
  }, fadeMs);
}

export function playChapterTitleCard(themeIndex, { force = false, onComplete = null } = {}) {
  const idx = Math.max(0, Math.min(CHAPTER_TITLE_CARDS.length - 1, Number(themeIndex) || 0));
  if (!force && visitedThemes.has(idx)) {
    if (typeof onComplete === 'function') onComplete();
    return false;
  }
  if (!force) visitedThemes.add(idx);

  const overlay = document.getElementById('chapter-title-card');
  if (!overlay) {
    if (typeof onComplete === 'function') onComplete();
    return false;
  }

  const card = CHAPTER_TITLE_CARDS[idx];
  const subEl = document.getElementById('ctc-subtitle');
  const titleEl = document.getElementById('ctc-title');
  if (subEl) subEl.textContent = card.subtitle;
  if (titleEl) titleEl.textContent = card.title;

  clearChapterCardTimers();
  chapterCardClosing = false;
  chapterCardOnComplete = onComplete;
  isChapterCardOpen = true;
  chapterCardOpenedAt = performance.now();
  resetHeldInputs(true);

  overlay.classList.remove('active', 'fading-out', 'fast-skip', 'is-final');
  if (card.isFinal) overlay.classList.add('is-final');
  overlay.setAttribute('aria-hidden', 'false');
  void overlay.offsetWidth; // 強制回流，確保每次過場皆從初始淡入狀態啟動
  overlay.classList.add('active');

  SoundFX.playSkillChime(card.isFinal ? 293.66 : 329.63, card.isFinal ? 587.33 : 659.25);

  // 淡入 0.5s → 停留展示 1.8s → 淡出 0.6s（總計 2.9s，期間點擊畫面可提前略過）
  chapterCardHoldTimer = setTimeout(() => {
    chapterCardHoldTimer = null;
    closeChapterTitleCard(false);
  }, 2300);

  return true;
}
window.playChapterTitleCard = playChapterTitleCard;

const chapterCardOverlayEl = document.getElementById('chapter-title-card');
if (chapterCardOverlayEl) {
  const handleChapterCardSkip = (e) => {
    if (!isChapterCardOpen) return;
    e.preventDefault();
    e.stopPropagation();
    // 260ms 防誤觸保護，避免點下 GAME START 或進門瞬間立刻誤跳過過場
    if (performance.now() - chapterCardOpenedAt < 260) return;
    closeChapterTitleCard(true);
  };
  chapterCardOverlayEl.addEventListener('pointerdown', handleChapterCardSkip);
  chapterCardOverlayEl.addEventListener('touchstart', (e) => {
    if (!isChapterCardOpen) return;
    e.stopPropagation();
  }, { passive: true });
}
window.addEventListener('mousedown', (e) => {
  if (!isChapterCardOpen) return;
  if (performance.now() - chapterCardOpenedAt < 260) return;
  e.stopPropagation();
  closeChapterTitleCard(true);
});

function resetHeldInputs(clearKeyboard = false) {
  isLeftMouseDown = false;
  camState.isDragging = false;
  shiftState.down = false;
  shiftState.holdTime = 0;
  shiftState.isSkating = false;
  shiftState.autoSlideActive = false;
  shiftState.earlyDodgeTimer = 0;
  isHoldingQ = false;
  touchMoveState.touchId = null;
  touchMoveState.inX = 0;
  touchMoveState.inZ = 0;
  mobileCamState.touchId = null;
  const knob = document.getElementById('touch-joystick-knob');
  if (knob) knob.style.transform = 'translate3d(0, 0, 0)';
  document.querySelectorAll('#touch-action-cluster .touch-btn.pressed').forEach(b => b.classList.remove('pressed'));
  if (clearKeyboard) {
    Object.keys(keys).forEach(k => { keys[k] = false; });
  }
}

function syncMobilePauseTools() {
  const bAsc1 = document.getElementById('btn-pause-asc1');
  const bAsc3 = document.getElementById('btn-pause-asc3');
  if (bAsc1) bAsc1.classList.toggle('active', player.ascension === 1);
  if (bAsc3) bAsc3.classList.toggle('active', player.ascension === 3);

  const bTheme = document.getElementById('btn-pause-theme');
  if (bTheme) {
    const info = getCurrentThemeInfo();
    const shortName = info && info.name ? info.name.split(' // ')[0] : '場景主題';
    bTheme.textContent = `✦ 主題(${(info ? info.index : 0) + 1}/4 ${shortName})`;
  }

  const pCount = document.getElementById('pause-talent-count');
  if (pCount) pCount.textContent = `${getTotalTalentCount()} 項`;
  const drawer = document.getElementById('pause-talent-drawer');
  const srcList = document.getElementById('talent-list-body');
  if (drawer && srcList) {
    drawer.innerHTML = srcList.innerHTML;
  }
}

function openPauseModal() {
  if (!isGameStarted || isTalentModalOpen || isGalleryOpen()) return;
  if (!bossRushState.active && !masterDefenseState.active) saveGameProgress();
  isPauseModalOpen = true;
  resetHeldInputs();
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }
  refreshGalleryBadges();
  syncMobilePauseTools();
  const el = document.getElementById('pause-modal');
  if (el) el.classList.add('show');
}

function closePauseModal() {
  isPauseModalOpen = false;
  const el = document.getElementById('pause-modal');
  if (el) el.classList.remove('show');
}

// 初始化記憶相簿 UI、暫停選單入口、CG 語音播放與通關後日談輪播回呼
initGalleryUI({
  onOpen: () => {
    resetHeldInputs();
    if (document.pointerLockElement === renderer.domElement) {
      document.exitPointerLock();
    }
  },
  onClose: () => {
    BondVoicePlayer.stop();
    refreshGalleryBadges();
  },
  onPlaySound: (kind) => {
    if (kind === 'select') SoundFX.playSkillChime(660, 1240);
    else SoundFX.playSlash(620, 0.08);
  },
  onPlayCgVoice: (src, onEnded) => BondVoicePlayer.play(src, onEnded),
  onStopCgVoice: () => BondVoicePlayer.stop(),
  onToastShow: (cg, style) => {
    if (style === 'alter') {
      SoundFX.playSlash(240, 0.24);
      camState.shake = Math.max(camState.shake, 0.26);
    } else if (style === 'epilogue') {
      SoundFX.playSkillChime(784, 1568);
    }
  },
  onEpilogueStart: () => {
    resetHeldInputs();
    isLeftMouseDown = false;
    // 若正延續通關謝幕專屬曲 bgm_ending_farewell.mp3 則保持無縫循環；僅於相簿手動重溫時切回柔和標題曲
    if (LocalBGM.mode !== 'ending') {
      LocalBGM.fadeToMode('title', false, 600);
    }
  },
  onEpilogueEnd: (wasSkipped, returnToGallery) => {
    BondVoicePlayer.stop();
    LocalBGM.setDucking(false);
    if (returnToTitleAfterEpilogue) {
      returnToTitleAfterEpilogue = false;
      // 通關後重置為第 1 層準備下輪冒險（保留已解鎖相簿 CG、角色等級與靈基進度並存檔）
      if (palmArenaState.active) activateKiaraPalmArena(false);
      visitedThemes.clear();
      floorState.floor = 1;
      applyFloorTheme(1);
      syncThemeButtonLabel();
      document.getElementById('floor-title').textContent = 'FLOOR - 01';
      initFloorStageState();
      player.pos.set(0, 0, 0);
      player.hp = player.maxHp;
      player.mp = player.maxMp;
      player.revivesRemaining = 1;
      player.kills = 0;
      player.mobKills = 0;
      player.midBossKills = 0;
      player.perfectDodgeCount = 0;
      player.maxComboCount = 0;
      player.runElapsedSec = 0;
      player.npUsedCount = 0;
      player.eSkillFollowUpHits = 0;
      player.usedFreeRevive = false;
      const killResetEl = document.getElementById('kill-val');
      if (killResetEl) killResetEl.textContent = '0';
      saveGameProgress();
      isGameStarted = false;
      resetHeldInputs(true);
      if (document.pointerLockElement === renderer.domElement) {
        document.exitPointerLock();
      }
      document.getElementById('title-screen').classList.remove('hidden');
      syncSeraphDifficultyLockUI();
      LocalBGM.playMode('title', false);
      refreshGalleryBadges();
      if (pendingSeraphUnlockNotice) {
        pendingSeraphUnlockNotice = false;
        showBanner('最高難度解鎖！', '已永久解鎖 [ SE.RA.PH // 櫻之深淵 ] 難度（關閉相簿即可於標題畫面挑戰）', 3600, true);
      }
      // 謝幕輪播結束後開啟記憶相簿，並同步浮現適合截圖分享的「通關戰績結算卡」
      syncGallerySummaryButton();
      setTimeout(() => {
        openRunSummaryModal(null, true);
      }, 120);
      return;
    }
    if (!returnToGallery && isGameStarted) {
      LocalBGM.fadeToMode('normal', true, 520);
    }
  }
});

const btnTitleGallery = document.getElementById('btn-title-gallery');
if (btnTitleGallery) {
  btnTitleGallery.onclick = () => {
    SoundFX.playSkillChime(580, 1080);
    openGalleryModal();
  };
}
const btnOpenPause = document.getElementById('btn-open-pause');
if (btnOpenPause) {
  btnOpenPause.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    openPauseModal();
  };
}
const btnPauseResume = document.getElementById('btn-pause-resume');
if (btnPauseResume) {
  btnPauseResume.onclick = () => {
    SoundFX.playSlash(680, 0.08);
    closePauseModal();
  };
}
const btnPauseGallery = document.getElementById('btn-pause-gallery');
if (btnPauseGallery) {
  btnPauseGallery.onclick = () => {
    SoundFX.playSkillChime(580, 1080);
    openGalleryModal();
  };
}
const btnPauseAudio = document.getElementById('btn-pause-audio');
if (btnPauseAudio) {
  btnPauseAudio.onclick = () => {
    closePauseModal();
    const btnOpenAud = document.getElementById('btn-open-audio');
    if (btnOpenAud) btnOpenAud.click();
  };
}
const btnPauseGuide = document.getElementById('btn-pause-guide');
if (btnPauseGuide) {
  btnPauseGuide.onclick = () => {
    document.getElementById('guide-modal').classList.add('show');
  };
}
const btnPauseBossRush = document.getElementById('btn-pause-boss-rush');
if (btnPauseBossRush) {
  btnPauseBossRush.onclick = () => {
    closePauseModal();
    SoundFX.playSkillChime(660, 1480);
    startBossRushMode();
  };
}
const btnPauseMasterDefense = document.getElementById('btn-pause-master-defense');
if (btnPauseMasterDefense) {
  btnPauseMasterDefense.onclick = () => {
    closePauseModal();
    SoundFX.playSkillChime(660, 1568);
    startMasterDefenseMode();
  };
}
const btnPauseTitle = document.getElementById('btn-pause-title');
if (btnPauseTitle) {
  btnPauseTitle.onclick = () => {
    closePauseModal();
    if (bossRushState.active) {
      exitBossRushToTitle();
      return;
    }
    if (masterDefenseState.active) {
      exitMasterDefenseToTitle();
      return;
    }
    saveGameProgress();
    isGameStarted = false;
    resetHeldInputs();
    document.getElementById('title-screen').classList.remove('hidden');
    LocalBGM.playMode('title', false);
    refreshGalleryBadges();
  };
}

// 尋找適合生成戰利品數據寶箱的平坦可行走位置（強制與玩家保持 3.4 ~ 4.5 單位安全距離，避免重疊瞬間誤觸）
function findLootChestSpot(preferredPos, minPlayerDist = 3.5) {
  const isSafeSpot = (x, z, minD) => {
    if (!isWorldWalkable(x, z)) return false;
    const distP = Math.hypot(x - player.pos.x, z - player.pos.z);
    if (distP < minD) return false;
    if (floorState.exitPortalPos) {
      const distPortal = Math.hypot(x - floorState.exitPortalPos.x, z - floorState.exitPortalPos.z);
      if (distPortal < 3.0) return false;
    }
    return isPositionClearOfObstacles(x, z, 1.0);
  };

  if (preferredPos && isSafeSpot(preferredPos.x, preferredPos.z, minPlayerDist)) {
    return new THREE.Vector3(preferredPos.x, getGroundHeightAt(preferredPos.x, preferredPos.z), preferredPos.z);
  }

  // 優先在玩家面向前方與周圍 3.8 / 3.4 / 4.5 單位環狀掃描安全落點
  const radii = [3.8, 3.4, 4.5, 2.9];
  for (const r of radii) {
    for (let k = 0; k < 12; k++) {
      const ang = player.yaw + (k / 12) * Math.PI * 2;
      const tx = player.pos.x + Math.sin(ang) * r;
      const tz = player.pos.z + Math.cos(ang) * r;
      if (isSafeSpot(tx, tz, Math.min(minPlayerDist, r - 0.2))) {
        return new THREE.Vector3(tx, getGroundHeightAt(tx, tz), tz);
      }
    }
  }
  const fallbackX = player.pos.x + Math.sin(player.yaw) * 3.6;
  const fallbackZ = player.pos.z + Math.cos(player.yaw) * 3.6;
  if (isWorldWalkable(fallbackX, fallbackZ)) {
    return new THREE.Vector3(fallbackX, getGroundHeightAt(fallbackX, fallbackZ), fallbackZ);
  }
  return player.pos.clone().add(new THREE.Vector3(0, 0, 3.2));
}

// 寶箱開啟回呼：抽出未解鎖故事 CG 並顯示 3 秒非中斷橫幅；同時支援累計寶箱解鎖後日談 CG（cg_10 / cg_11）
const CHEST_COUNT_KEY = 'meltryllis_ccc_chests_opened';
function handleDataChestOpened(chest) {
  try {
    SoundFX.playSkillChime(740, 1580);
    let chestsOpened = 0;
    try {
      chestsOpened = (parseInt(localStorage.getItem(CHEST_COUNT_KEY) || '0', 10) || 0) + 1;
      localStorage.setItem(CHEST_COUNT_KEY, String(chestsOpened));
    } catch (e) {}

    let unlockedCg = unlockRandomChestCG();
    // 累計開啟達 8 個寶箱自動解鎖 cg_10〈純白之翼的休憩〉
    if (!unlockedCg && chestsOpened >= 8) {
      const r10 = unlockCG('cg_10');
      if (r10.newlyUnlocked && r10.cg) unlockedCg = r10.cg;
    }
    // 相簿解鎖達 10 張以上或累計寶箱達 10 個時解鎖 cg_11〈失落之室的圓舞曲〉
    if (!unlockedCg && (getGalleryProgress().unlocked >= 10 || chestsOpened >= 10)) {
      const r11 = unlockCG('cg_11');
      if (r11.newlyUnlocked && r11.cg) unlockedCg = r11.cg;
    }

    if (unlockedCg) {
      showMemoryUnlockToast(unlockedCg);
      spawnDamageNumber(chest.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), 'MEMORY CG!', '#fde047', true);
      checkAndUnlockAchievements();
    } else {
      player.hp = player.maxHp;
      player.mp = player.maxMp;
      player.np = 100;
      player.kills += 5;
      const killEl = document.getElementById('kill-val');
      if (killEl) killEl.textContent = player.kills;
      spawnDamageNumber(chest.pos.clone().add(new THREE.Vector3(0, 1.8, 0)), '+500 PTS // FULL RESTORE', '#fde047', true);
      showBanner('SE.RA.PH 數據寶箱開啟', '全寶箱 CG 已收錄 // 獲得 +500 積分與 HP/MP/NP 全回復！', 2600, false);
    }
    saveGameProgress();
  } catch (err) {
    console.error('[handleDataChestOpened] 處理寶箱獎勵失敗：', err);
  }
}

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

// =========================================================================
// [SE.RA.PH 最高難度鎖定系統] 初始鎖定，需於基本難度通關一次擊敗殺生院祈荒後方永久解鎖
// =========================================================================
const SERAPH_UNLOCK_KEY = 'meltryllis_ccc_seraph_unlocked';

function isSeraphDifficultyUnlocked() {
  try {
    return localStorage.getItem(SERAPH_UNLOCK_KEY) === '1';
  } catch (e) {
    return false;
  }
}

function setSeraphDifficultyUnlocked(unlocked) {
  try {
    if (unlocked) {
      localStorage.setItem(SERAPH_UNLOCK_KEY, '1');
    } else {
      localStorage.removeItem(SERAPH_UNLOCK_KEY);
    }
  } catch (e) {}
  syncSeraphDifficultyLockUI();
}

function syncSeraphDifficultyLockUI() {
  const unlocked = isSeraphDifficultyUnlocked();
  const seraphBtn = document.getElementById('btn-diff-seraph') || document.querySelector('.diff-btn[data-diff="seraph"]');
  const lockBadge = document.getElementById('seraph-lock-badge');
  const descEl = document.getElementById('seraph-diff-desc');
  if (seraphBtn) {
    seraphBtn.classList.toggle('locked', !unlocked);
    if (!unlocked && seraphBtn.classList.contains('active')) {
      seraphBtn.classList.remove('active');
      const stdBtn = document.querySelector('.diff-btn[data-diff="standard"]');
      if (stdBtn) stdBtn.classList.add('active');
      setDifficulty('standard');
    }
  }
  if (lockBadge) lockBadge.style.display = unlocked ? 'none' : 'inline-block';
  if (descEl) {
    descEl.textContent = unlocked
      ? '究極硬核考驗、高血量與緊湊變招'
      : '需通關一次基本難度解鎖';
  }
  const devLockBtn = document.getElementById('dev-toggle-seraph-lock');
  if (devLockBtn) {
    devLockBtn.textContent = unlocked ? '🔒 切換：鎖定 SE.RA.PH 難度' : '🔓 切換：解鎖 SE.RA.PH 難度';
  }
}

document.querySelectorAll('.diff-btn').forEach(btn => {
  btn.onclick = () => {
    if (btn.dataset.diff === 'seraph' && !isSeraphDifficultyUnlocked()) {
      SoundFX.playSlash(210, 0.08);
      btn.classList.remove('lock-shake');
      void btn.offsetWidth;
      btn.classList.add('lock-shake');
      showBanner('難度尚未解鎖', '需於 CASUAL 或 STANDARD 難度通關一次擊敗殺生院祈荒，即可解鎖 SE.RA.PH 難度', 2400, false);
      return;
    }
    document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    setDifficulty(btn.dataset.diff);
    SoundFX.playSkillChime(580, 880);
  };
});
syncSeraphDifficultyLockUI();

// =========================================================================
// [免費復活（令咒靈基修復）與二度戰敗退回前 1 層探索系統]
// =========================================================================
function openReviveModal() {
  isReviveModalOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const titleEl = document.getElementById('revive-modal-title');
  const confirmBtn = document.getElementById('btn-confirm-revive');
  if (masterDefenseState.active && masterDefenseState.seals >= 3) {
    if (titleEl) titleEl.textContent = '3 畫令咒完全再臨 // 滿血＋滿 NP 復活';
    if (confirmBtn) confirmBtn.textContent = '✦ 消耗全部 3 畫令咒・滿血滿 NP 原地復活';
  } else {
    if (titleEl) titleEl.textContent = `靈基修復 // 剩餘 ${player.revivesRemaining} 次`;
    if (confirmBtn) confirmBtn.textContent = '✦ 發動令咒・靈基修復繼續戰鬥';
  }
  const modal = document.getElementById('revive-modal');
  if (modal) modal.classList.add('show');
}

function closeReviveModal() {
  isReviveModalOpen = false;
  const modal = document.getElementById('revive-modal');
  if (modal) modal.classList.remove('show');
}

function executeFreeRevive() {
  // 孤挺花的誓言專屬被動復活：若 3 畫令咒全滿，消耗全部 3 畫令咒以滿血＋滿 NP 原地復活！
  if (masterDefenseState.active && masterDefenseState.seals >= 3) {
    masterDefenseState.seals = 0;
    updateMasterDefenseHudUI();
    closeReviveModal();

    if (!isWorldWalkable(player.pos.x, player.pos.z)) {
      player.pos.set(0, getGroundHeightAt(0, 3.8), 3.8);
    }
    player.hp = player.maxHp;
    player.mp = player.maxMp;
    player.np = 100;
    player.dyingTimer = 0;
    player.respawnHoldTimer = 0;
    player.stunTimer = 0;
    player.kiaraNpLockTimer = 0;
    player.hurtFlashTimer = 0;
    player.invulnTimer = 2.6;
    player.state = 'idle';
    player.stateTimer = 0;
    player.comboStep = 0;
    melt.setDissolveEffect(0);
    melt.setHitFlash(0);
    melt.tips.stunAura.visible = false;
    melt.root.position.copy(player.pos);

    SoundFX.playServantDissolve(true);
    SoundFX.playNoblePhantasm();
    spawnShockwave(player.pos, 0xff1e3c, 10.5, 0.78);
    spawnShockwave(player.pos, 0xfde047, 7.6, 0.58);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 32, 0xff6b8b, 8.2, 5.5);
    showBanner('三畫令咒解放 // 完全靈基再臨！', '已消耗全部 3 畫令咒，Meltryllis 以 100% HP 與 100% NP 原地重返戰場！', 3000, true);
    return;
  }

  if (player.revivesRemaining <= 0) {
    closeReviveModal();
    if (masterDefenseState.active) {
      endMasterDefenseMode('melt_fallen');
    } else {
      openDefeatModal();
    }
    return;
  }
  player.revivesRemaining = Math.max(0, player.revivesRemaining - 1);
  if (!bossRushState.active && !masterDefenseState.active) {
    player.usedFreeRevive = true;
    saveGameProgress();
  }
  closeReviveModal();

  // 若處於掌上平台則維持於掌心安全位置；否則保持原平台安全立足點
  if (!palmArenaState.active && !isWorldWalkable(player.pos.x, player.pos.z)) {
    const safeSpawn = getCurrentPlatformSpawnPos();
    player.pos.copy(safeSpawn);
  }
  player.hp = Math.max(1, Math.round(player.maxHp * 0.60));
  player.mp = Math.max(player.mp, Math.round(player.maxMp * 0.40));
  player.dyingTimer = 0;
  player.respawnHoldTimer = 0;
  player.stunTimer = 0;
  player.kiaraNpLockTimer = 0;
  player.hurtFlashTimer = 0;
  player.invulnTimer = 2.0;
  player.state = 'idle';
  player.stateTimer = 0;
  player.comboStep = 0;
  melt.setDissolveEffect(0);
  melt.setHitFlash(0);
  melt.tips.stunAura.visible = false;
  melt.root.position.copy(player.pos);

  SoundFX.playServantDissolve(true);
  SoundFX.playSkillChime(587, 1174);
  spawnShockwave(player.pos, 0xfbbf24, 8.5, 0.72);
  spawnShockwave(player.pos, 0xf43f5e, 6.2, 0.52);
  spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 26, 0xfde047, 7.2, 5.0);
  showBanner('令咒發動 // 靈基修復完成', '已回復 60% HP 並賦予 2.0 秒無敵防護，繼續戰鬥！', 2600, false);
}

function openDefeatModal() {
  isDefeatModalOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const canRetreat = !bossRushState.active && floorState.floor > 1;
  const retreatBtn = document.getElementById('btn-defeat-retreat');
  const tipBox = document.getElementById('defeat-retreat-tip');
  const titleEl = document.getElementById('defeat-modal-title');
  if (titleEl) {
    if (bossRushState.active) {
      titleEl.textContent = `BOSS RUSH // STAGE ${bossRushState.stage} / 7 挑戰失敗`;
    } else {
      titleEl.textContent = floorState.floor >= 7 ? '魔性菩薩討伐受挫 // 靈基解體' : `FLOOR - ${String(floorState.floor).padStart(2, '0')} 挑戰失敗`;
    }
  }
  if (retreatBtn) {
    retreatBtn.style.display = canRetreat ? 'block' : 'none';
    if (canRetreat) {
      const prevF = String(floorState.floor - 1).padStart(2, '0');
      retreatBtn.textContent = `⟲ 退回前 1 層探索（FLOOR - ${prevF} // 累積強化）`;
    }
  }
  if (tipBox) {
    if (bossRushState.active) {
      tipBox.innerHTML = '⚔ <b>BOSS RUSH 提示：</b>點擊「重新挑戰」可立即重新配置 3 次靈基強化並再次衝刺 7 連戰（不會影響一般模式存檔）。';
    } else {
      tipBox.innerHTML = canRetreat
        ? '💡 <b>作戰建議：</b>建議返回上一層累積靈基強化後再戰（將完整保留目前等級、已習得技能與強化天賦）。'
        : '💡 <b>作戰提示：</b>目前位於第 1 層，點擊「重新挑戰本層」可保留目前等級與靈基強化再次出擊。';
    }
  }
  const modal = document.getElementById('defeat-modal');
  if (modal) modal.classList.add('show');
}

function closeDefeatModal() {
  isDefeatModalOpen = false;
  const modal = document.getElementById('defeat-modal');
  if (modal) modal.classList.remove('show');
}

function cleanupBattlefieldForReset() {
  if (typeof window.__onKiaraPhase1NPEnd === 'function') {
    try { window.__onKiaraPhase1NPEnd(); } catch (e) {}
  }
  if (palmArenaState.active) activateKiaraPalmArena(false);
  clearBossWarnings(true);
  clearBlackHoles();
  setBossMusicMode(false);
  for (const en of enemies) scene.remove(en.group);
  enemies.length = 0;
  updateBossHUD(null);
  player.lockedTarget = null;
  player.dyingTimer = 0;
  player.respawnHoldTimer = 0;
  player.stunTimer = 0;
  player.kiaraNpLockTimer = 0;
  player.hurtFlashTimer = 0;
  player.invulnTimer = 1.6;
  player.state = 'idle';
  player.stateTimer = 0;
  player.comboStep = 0;
  player.hp = player.maxHp;
  player.mp = player.maxMp;
  player.revivesRemaining = 1;
  melt.setDissolveEffect(0);
  melt.setHitFlash(0);
  melt.tips.stunAura.visible = false;
}

function retreatToPreviousFloor() {
  closeDefeatModal();
  cleanupBattlefieldForReset();
  const prevFloor = Math.max(1, floorState.floor - 1);
  floorState.floor = prevFloor;
  applyFloorTheme(prevFloor);
  syncThemeButtonLabel();
  player.pos.set(0, 0, 0);
  melt.root.position.copy(player.pos);
  initFloorStageState();
  document.getElementById('floor-title').textContent = `FLOOR - ${String(prevFloor).padStart(2, '0')}`;
  document.getElementById('lv-text').textContent = `LV.${player.level}`;
  LocalBGM.playMode('normal', true);
  SoundFX.playSkillChime(587, 1174);
  spawnShockwave(player.pos, 0x38bdf8, 8.5, 0.6);
  saveGameProgress();
  showBanner(
    `退回 FLOOR - ${String(prevFloor).padStart(2, '0')} 探索`,
    '已保留所有等級與靈基強化，重新探索寶箱與強化三選一後再戰！',
    3000,
    false
  );
}

function retryCurrentFloor() {
  closeDefeatModal();
  if (bossRushState.active) {
    startBossRushMode();
    return;
  }
  cleanupBattlefieldForReset();
  if (floorState.floor >= 7) {
    startFloor7FinalBattle();
    return;
  }
  applyFloorTheme(floorState.floor);
  syncThemeButtonLabel();
  player.pos.set(0, 0, 0);
  melt.root.position.copy(player.pos);
  initFloorStageState();
  document.getElementById('floor-title').textContent = `FLOOR - ${String(floorState.floor).padStart(2, '0')}`;
  LocalBGM.playMode('normal', true);
  SoundFX.playSkillChime(523, 1046);
  spawnShockwave(player.pos, 0x5ce1e6, 8.0, 0.55);
  showBanner(`重新挑戰 FLOOR - ${String(floorState.floor).padStart(2, '0')}`, '免費復活次數已重置（剩餘 1 次）', 2200, false);
}

const btnConfirmRevive = document.getElementById('btn-confirm-revive');
if (btnConfirmRevive) btnConfirmRevive.onclick = () => executeFreeRevive();

const btnDeclineRevive = document.getElementById('btn-decline-revive');
if (btnDeclineRevive) {
  btnDeclineRevive.onclick = () => {
    SoundFX.playSlash(280, 0.08);
    closeReviveModal();
    if (masterDefenseState.active) {
      endMasterDefenseMode('melt_fallen');
    } else {
      openDefeatModal();
    }
  };
}

const btnDefeatRetreat = document.getElementById('btn-defeat-retreat');
if (btnDefeatRetreat) btnDefeatRetreat.onclick = () => retreatToPreviousFloor();

const btnDefeatRetry = document.getElementById('btn-defeat-retry');
if (btnDefeatRetry) btnDefeatRetry.onclick = () => retryCurrentFloor();

const btnDefeatTitle = document.getElementById('btn-defeat-title');
if (btnDefeatTitle) {
  btnDefeatTitle.onclick = () => {
    closeDefeatModal();
    if (bossRushState.active) {
      exitBossRushToTitle();
      return;
    }
    saveGameProgress();
    cleanupBattlefieldForReset();
    isGameStarted = false;
    resetHeldInputs(true);
    document.getElementById('title-screen').classList.remove('hidden');
    syncSeraphDifficultyLockUI();
    LocalBGM.playMode('title', false);
    refreshGalleryBadges();
  };
}

// =========================================================================
// [STARTUP SPLASH] 一次性啟動標題畫面（同分頁 sessionStorage 僅首次播放，點擊可提前淡出）
// =========================================================================
const STARTUP_SPLASH_SESSION_KEY = 'meltryllis_ccc_splash_shown';
(function initStartupSplashOnce() {
  const splashEl = document.getElementById('startup-splash');
  if (!splashEl) return;
  let alreadyShown = false;
  try {
    alreadyShown = sessionStorage.getItem(STARTUP_SPLASH_SESSION_KEY) === '1';
  } catch (e) {}
  if (alreadyShown) return;

  try {
    sessionStorage.setItem(STARTUP_SPLASH_SESSION_KEY, '1');
  } catch (e) {}

  splashEl.classList.add('active');
  splashEl.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      splashEl.classList.add('revealed');
    });
  });

  let dismissed = false;
  let autoTimer = null;
  const dismissSplash = () => {
    if (dismissed) return;
    dismissed = true;
    // 玩家首次點擊啟動畫面時同步解鎖行動裝置 AudioContext 並補播標題 BGM
    SoundFX.unlock();
    if (LocalBGM.mode === 'title' && LocalBGM.audio.paused) {
      LocalBGM.playMode('title', false);
    }
    if (autoTimer) {
      clearTimeout(autoTimer);
      autoTimer = null;
    }
    window.removeEventListener('keydown', onSplashKey);
    splashEl.classList.add('fade-out');
    setTimeout(() => {
      splashEl.classList.remove('active', 'revealed', 'fade-out');
      splashEl.setAttribute('aria-hidden', 'true');
    }, 860);
  };

  const onSplashKey = (e) => {
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
      dismissSplash();
    }
  };

  splashEl.addEventListener('click', dismissSplash);
  window.addEventListener('keydown', onSplashKey);
  // 淡入並停留展示約 3.0 秒後柔和淡出進入主標題畫面
  autoTimer = setTimeout(dismissSplash, 3050);
})();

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
    SoundFX.playSlash(640, 0.08);
    document.getElementById('guide-modal').classList.add('show');
  };
}

const btnCloseGuide = document.getElementById('btn-close-guide');
if (btnCloseGuide) {
  btnCloseGuide.onclick = () => {
    document.getElementById('guide-modal').classList.remove('show');
  };
}

const guideModalEl = document.getElementById('guide-modal');
if (guideModalEl) {
  guideModalEl.addEventListener('click', (e) => {
    if (e.target === guideModalEl) guideModalEl.classList.remove('show');
  });
}

const patchNotesModalEl = document.getElementById('patch-notes-modal');
const btnOpenPatchNotes = document.getElementById('btn-open-patch-notes');
if (btnOpenPatchNotes && patchNotesModalEl) {
  btnOpenPatchNotes.onclick = () => {
    SoundFX.playSkillChime(620, 1080);
    patchNotesModalEl.classList.add('show');
  };
}
const btnClosePatchNotes = document.getElementById('btn-close-patch-notes');
if (btnClosePatchNotes && patchNotesModalEl) {
  btnClosePatchNotes.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    patchNotesModalEl.classList.remove('show');
  };
}
if (patchNotesModalEl) {
  patchNotesModalEl.addEventListener('click', (e) => {
    if (e.target === patchNotesModalEl) patchNotesModalEl.classList.remove('show');
  });
}

// 8 週年紀念「作者的話 / 謝誌」彈窗互動（2018.12.24 ➔ 2026.12.24）
const authorModalEl = document.getElementById('author-modal');
const btnOpenAuthor = document.getElementById('btn-open-author');
if (btnOpenAuthor && authorModalEl) {
  btnOpenAuthor.onclick = () => {
    SoundFX.playSkillChime(660, 1320);
    authorModalEl.classList.add('show');
  };
}
const btnCloseAuthor = document.getElementById('btn-close-author');
if (btnCloseAuthor && authorModalEl) {
  btnCloseAuthor.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    authorModalEl.classList.remove('show');
  };
}
if (authorModalEl) {
  authorModalEl.addEventListener('click', (e) => {
    if (e.target === authorModalEl) authorModalEl.classList.remove('show');
  });
}

// =========================================================================
// [RUN SUMMARY] 通關戰績結算卡（儲存最新通關紀錄、原生 Canvas 2D PNG 下載、截圖分享）
// =========================================================================
const RUN_SUMMARY_STORAGE_KEY = 'meltryllis_ccc_last_run_summary';
const DIFF_DISPLAY_MAP = {
  casual: 'CASUAL // 輕鬆體驗',
  standard: 'STANDARD // 標準挑戰',
  seraph: 'SE.RA.PH // 櫻之深淵'
};

function getDifficultyDisplayLabel(diffId, fallbackName = null) {
  if (diffId && DIFF_DISPLAY_MAP[diffId]) return DIFF_DISPLAY_MAP[diffId];
  return fallbackName || DIFF_DISPLAY_MAP.standard;
}

let lastRunSummary = null;
try {
  const rawSummary = localStorage.getItem(RUN_SUMMARY_STORAGE_KEY);
  if (rawSummary) {
    lastRunSummary = JSON.parse(rawSummary);
    if (lastRunSummary && lastRunSummary.diffId) {
      lastRunSummary.diffLabel = getDifficultyDisplayLabel(lastRunSummary.diffId, lastRunSummary.diffLabel);
    }
  }
} catch (e) {}

function formatRunDuration(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function captureAndSaveRunSummary() {
  const diff = getDifficultyConfig();
  const diffId = diff ? diff.id : 'standard';
  const synergies = getActiveSynergies();
  const summary = {
    diffId,
    diffLabel: getDifficultyDisplayLabel(diffId, diff && diff.name),
    elapsedSec: Math.round(player.runElapsedSec || 0),
    kills: player.kills || 0,
    mobKills: player.mobKills || 0,
    perfectDodges: player.perfectDodgeCount || 0,
    maxHits: Math.max(player.maxComboCount || 0, player.comboCount || 0),
    npUsedCount: player.npUsedCount || 0,
    eSkillFollowUpHits: player.eSkillFollowUpHits || 0,
    usedFreeRevive: !!player.usedFreeRevive,
    talentsCount: getTotalTalentCount(),
    level: player.level || 1,
    synergies: synergies.map(s => s.title)
  };
  lastRunSummary = summary;
  try {
    localStorage.setItem(RUN_SUMMARY_STORAGE_KEY, JSON.stringify(summary));
  } catch (e) {}
  syncGallerySummaryButton();
  return summary;
}

function syncGallerySummaryButton() {
  const btn = document.getElementById('btn-gallery-summary');
  if (btn) {
    btn.style.display = lastRunSummary ? 'inline-flex' : 'none';
  }
}

function openRunSummaryModal(summaryData = null, fromClearFlow = false) {
  const data = summaryData || lastRunSummary;
  const modal = document.getElementById('run-summary-modal');
  if (!modal || !data) return;

  const badge = document.getElementById('rs-diff-badge');
  if (badge) {
    const resolvedDiffId = data.diffId || 'standard';
    badge.className = `rs-diff-badge ${resolvedDiffId}`;
    badge.textContent = getDifficultyDisplayLabel(resolvedDiffId, data.diffLabel);
  }
  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setText('rs-time-val', formatRunDuration(data.elapsedSec));
  setText('rs-kills-val', String(data.kills ?? 0));
  setText('rs-pdodge-val', String(data.perfectDodges ?? 0));
  setText('rs-maxhits-val', String(data.maxHits ?? 0));
  setText('rs-talents-val', `${data.talentsCount ?? 0} 項`);
  setText('rs-level-val', `LV.${data.level ?? 1}`);

  const synRow = document.getElementById('rs-synergy-row');
  if (synRow) {
    if (data.synergies && data.synergies.length > 0) {
      synRow.innerHTML = data.synergies
        .map(name => `<span class="synergy-pill">SYNERGY ACTIVE // ${name}</span>`)
        .join('');
    } else {
      synRow.innerHTML = '';
    }
  }

  const btnGoGal = document.getElementById('btn-rs-open-gallery');
  if (btnGoGal) {
    btnGoGal.style.display = fromClearFlow ? 'inline-block' : (isGalleryOpen() ? 'none' : 'inline-block');
  }
  modal.classList.add('show');
}

function closeRunSummaryModal() {
  const modal = document.getElementById('run-summary-modal');
  if (modal) modal.classList.remove('show');
}

// 原生 Canvas 2D 繪製高解析度通關戰績卡並下載為 PNG（零外部 CDN 依賴）
function downloadRunSummaryPNG(summaryData = null) {
  const data = summaryData || lastRunSummary;
  if (!data) return;

  const W = 1080;
  const H = 720;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const roundRect = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };

  // 背景漸層與 SE.RA.PH 電子格線
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#07122e');
  bgGrad.addColorStop(0.55, '#121942');
  bgGrad.addColorStop(1, '#240b38');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx < W; gx += 45) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, H); ctx.stroke();
  }
  for (let gy = 0; gy < H; gy += 45) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }

  // 外框金青光暈卡座
  roundRect(36, 32, W - 72, H - 64, 24);
  const cardGrad = ctx.createLinearGradient(36, 32, W - 36, H - 32);
  cardGrad.addColorStop(0, 'rgba(10, 22, 54, 0.94)');
  cardGrad.addColorStop(1, 'rgba(30, 12, 48, 0.94)');
  ctx.fillStyle = cardGrad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.stroke();

  // 頂部標籤與主標題
  ctx.textAlign = 'center';
  ctx.font = '700 18px monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.fillText('SE.RA.PH OPERATION COMPLETE // 戰鬥結算', W / 2, 86);

  ctx.font = '900 40px "Microsoft JhengHei", "Segoe UI", sans-serif';
  ctx.shadowColor = 'rgba(251, 191, 36, 0.7)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#fef08a';
  ctx.fillText('✦ 終章通關戰績紀錄 ✦', W / 2, 142);
  ctx.shadowBlur = 0;

  // 難度徽章（依實際難度顯示對應配色與名稱）
  const diffId = data.diffId || 'standard';
  const diffLabel = getDifficultyDisplayLabel(diffId, data.diffLabel);
  const diffTheme = diffId === 'seraph'
    ? { bg: 'rgba(159, 18, 57, 0.55)', border: '#f43f5e', text: '#ffe4e6' }
    : (diffId === 'casual'
        ? { bg: 'rgba(14, 116, 144, 0.45)', border: '#38bdf8', text: '#bae6fd' }
        : { bg: 'rgba(180, 83, 9, 0.45)', border: '#fbbf24', text: '#fef08a' });
  const pillW = 360, pillH = 44;
  roundRect(W / 2 - pillW / 2, 168, pillW, pillH, 22);
  ctx.fillStyle = diffTheme.bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = diffTheme.border;
  ctx.stroke();
  ctx.font = '900 20px monospace';
  ctx.fillStyle = diffTheme.text;
  ctx.fillText(diffLabel, W / 2, 197);

  // 2×3 核心戰績格子
  const stats = [
    { label: '總耗時 (TIME)', val: formatRunDuration(data.elapsedSec) },
    { label: '總擊破數 (KILLS)', val: String(data.kills ?? 0) },
    { label: '極限迴避 (P.DODGE)', val: String(data.perfectDodges ?? 0) },
    { label: '最高連擊 (MAX HITS)', val: String(data.maxHits ?? 0) },
    { label: '習得靈基強化', val: `${data.talentsCount ?? 0} 項` },
    { label: '通關等級', val: `LV.${data.level ?? 1}` }
  ];
  const cols = 3, boxW = 290, boxH = 122, gapX = 24, gapY = 20;
  const startX = W / 2 - (cols * boxW + (cols - 1) * gapX) / 2;
  const startY = 242;
  stats.forEach((st, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const bx = startX + col * (boxW + gapX);
    const by = startY + row * (boxH + gapY);
    roundRect(bx, by, boxW, boxH, 14);
    ctx.fillStyle = 'rgba(7, 18, 44, 0.85)';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(92, 225, 230, 0.48)';
    ctx.stroke();

    ctx.font = '700 17px "Microsoft JhengHei", "Segoe UI", sans-serif';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(st.label, bx + boxW / 2, by + 40);

    ctx.font = '900 38px monospace';
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(56, 189, 248, 0.65)';
    ctx.shadowBlur = 12;
    ctx.fillText(st.val, bx + boxW / 2, by + 92);
    ctx.shadowBlur = 0;
  });

  // 已觸發 SYNERGY 聯動標籤
  const synList = Array.isArray(data.synergies) ? data.synergies : [];
  if (synList.length > 0) {
    const synPillW = 300, synPillH = 34, synGap = 18;
    const totalSynW = synList.length * synPillW + (synList.length - 1) * synGap;
    let sx = W / 2 - totalSynW / 2;
    const sy = 532;
    synList.forEach(name => {
      roundRect(sx, sy, synPillW, synPillH, 17);
      const sg = ctx.createLinearGradient(sx, sy, sx + synPillW, sy);
      sg.addColorStop(0, '#f59e0b');
      sg.addColorStop(1, '#fde047');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.font = '900 16px "Microsoft JhengHei", monospace';
      ctx.fillStyle = '#1e1508';
      ctx.fillText(`SYNERGY ACTIVE // ${name}`, sx + synPillW / 2, sy + 23);
      sx += synPillW + synGap;
    });
  }

  // 8 週年紀念頁尾
  ctx.font = '700 18px monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('2018.12.24 - 2026.12.24 // 8TH ANNIVERSARY', W / 2, 622);
  ctx.font = '600 15px monospace';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText('FATE/EXTRA CCC FAN ARPG // MELTRYLLIS · SE.RA.PH CLEAR RECORD', W / 2, 654);

  try {
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'meltryllis_clear_record.png';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    SoundFX.playSkillChime(784, 1568);
    showBanner('戰績卡已下載！', '已儲存為 meltryllis_clear_record.png，歡迎分享你的通關紀錄', 2400, false);
  } catch (err) {
    console.error('[downloadRunSummaryPNG] 匯出失敗：', err);
  }
}

// =========================================================================
// [ACHIEVEMENTS] 獨立成就系統（14 項成就，localStorage 持久化追蹤）
// =========================================================================
const ACHIEVEMENT_STORAGE_KEY = 'meltryllis_ccc_achievements_v1';
const ACHIEVEMENT_DEFS = [
  { id: 'clear_any', icon: '🌊', title: '電子之海的旅人', desc: '任意難度通關一次（擊敗殺生院祈荒 Phase 2）' },
  { id: 'clear_standard', icon: '⚔', title: '深淵挑戰者', desc: '以 STANDARD 以上難度通關一次' },
  { id: 'clear_seraph', icon: '👑', title: '櫻之深淵征服者', desc: '以 SE.RA.PH 難度通關一次' },
  { id: 'syn_perfect_fluid', icon: '💧', title: '〈完美流體〉', desc: '單輪同時持有「完全流體／嗜虐體質」與「飛燕蹴派生」' },
  { id: 'syn_azure_dance', icon: '💠', title: '〈蒼藍連舞〉', desc: '單輪同時持有「Q 追擊下劈或 R 四連影踢」與「冷卻縮減」' },
  { id: 'pdodge_10', icon: '⚡', title: '極限舞步', desc: '單輪觸發 PERFECT DODGE 達 10 次以上' },
  { id: 'combo_30', icon: '🔥', title: '連擊大師', desc: '單輪最高連擊（MAX HITS）達 30 Hits 以上' },
  { id: 'gallery_all', icon: '🖼', title: '記憶收藏家', desc: '解鎖全部記憶相簿 CG' },
  { id: 'speedrun_12m', icon: '🩰', title: '罪惡芭蕾舞步', desc: '12 分鐘內（≤ 12:00）通關任意難度' },
  { id: 'riding_b', icon: '👠', title: '騎乘 B', desc: '單輪使用靈基 1 [E] 技能派生追擊成功達 10 次' },
  { id: 'melt_virus_210', icon: '🧬', title: '散播溶解病毒', desc: '單輪擊殺小怪達 210 隻以上' },
  { id: 'good_master_np3', icon: '💎', title: 'FGO 的好御主', desc: '單輪通關內施放寶具次數 ≤ 3 次' },
  { id: 'absolute_time_guardian', icon: '⏳', title: '絕對時間的守護者', desc: '在 SE.RA.PH 難度下，不消耗免費復活通關' },
  { id: 'abyss_dancer_50', icon: '🌪', title: '深淵的舞姬', desc: '單輪最高連擊（MAX HITS）達 50 Hits 以上' }
];

const unlockedAchievements = new Set();
try {
  const savedAch = JSON.parse(localStorage.getItem(ACHIEVEMENT_STORAGE_KEY) || '[]');
  if (Array.isArray(savedAch)) savedAch.forEach(id => unlockedAchievements.add(id));
} catch (e) {}

function saveUnlockedAchievements() {
  try {
    localStorage.setItem(ACHIEVEMENT_STORAGE_KEY, JSON.stringify([...unlockedAchievements]));
  } catch (e) {}
}

function unlockAchievementById(id, silent = false) {
  if (!id || unlockedAchievements.has(id)) return false;
  const def = ACHIEVEMENT_DEFS.find(a => a.id === id);
  if (!def) return false;
  unlockedAchievements.add(id);
  saveUnlockedAchievements();
  if (!silent) {
    SoundFX.playSkillChime(880, 1760);
    showBanner(`🏆 成就解鎖：${def.title}`, def.desc, 2600, false);
  }
  return true;
}

function checkAndUnlockAchievements(opts = {}) {
  const silent = !!opts.silent;
  const isJustCleared = !!opts.clearedDiffId;
  // 1~3. 通關難度相關成就（支援當次通關與既有紀錄追溯同步）
  const clearDiffId = opts.clearedDiffId || (lastRunSummary && lastRunSummary.diffId) || null;
  if (clearDiffId || isSeraphDifficultyUnlocked()) {
    unlockAchievementById('clear_any', silent);
  }
  if (clearDiffId === 'standard' || clearDiffId === 'seraph') {
    unlockAchievementById('clear_standard', silent);
  }
  if (clearDiffId === 'seraph') {
    unlockAchievementById('clear_seraph', silent);
  }

  // 4~5. 兩組技能聯動成就
  const syns = getActiveSynergies();
  if (syns.some(s => s.id === 'perfect_fluid')) unlockAchievementById('syn_perfect_fluid', silent);
  if (syns.some(s => s.id === 'azure_dance')) unlockAchievementById('syn_azure_dance', silent);

  // 6~7 & 14. 單輪極限迴避 >= 10 / 最高連擊 >= 30 / 50
  const pdCount = Math.max(player.perfectDodgeCount || 0, (lastRunSummary && lastRunSummary.perfectDodges) || 0);
  if (pdCount >= 10) unlockAchievementById('pdodge_10', silent);
  const maxHits = Math.max(player.maxComboCount || 0, player.comboCount || 0, (lastRunSummary && lastRunSummary.maxHits) || 0);
  if (maxHits >= 30) unlockAchievementById('combo_30', silent);
  if (maxHits >= 50) unlockAchievementById('abyss_dancer_50', silent);

  // 8. 解鎖全部記憶相簿 CG
  try {
    const prog = getGalleryProgress();
    if (prog && prog.total > 0 && prog.unlocked >= prog.total) {
      unlockAchievementById('gallery_all', silent);
    }
  } catch (e) {}

  // 9. 罪惡芭蕾舞步：12 分鐘內（<= 720s）通關任意難度
  if (
    (isJustCleared && (player.runElapsedSec || 0) <= 720) ||
    (lastRunSummary && typeof lastRunSummary.elapsedSec === 'number' && lastRunSummary.elapsedSec > 0 && lastRunSummary.elapsedSec <= 720)
  ) {
    unlockAchievementById('speedrun_12m', silent);
  }

  // 10. 騎乘 B：單輪靈基 1 [E] 技能派生追擊成功達 10 次
  const eFollowCount = Math.max(player.eSkillFollowUpHits || 0, (lastRunSummary && lastRunSummary.eSkillFollowUpHits) || 0);
  if (eFollowCount >= 10) unlockAchievementById('riding_b', silent);

  // 11. 散播溶解病毒：單輪擊殺小怪達 210 隻以上
  const mobKillCount = Math.max(player.mobKills || 0, (lastRunSummary && lastRunSummary.mobKills) || 0);
  if (mobKillCount >= 210) unlockAchievementById('melt_virus_210', silent);

  // 12. FGO 的好御主：單輪通關內施放寶具次數 <= 3 次
  if (
    (isJustCleared && (player.npUsedCount || 0) <= 3) ||
    (lastRunSummary && typeof lastRunSummary.npUsedCount === 'number' && lastRunSummary.npUsedCount <= 3)
  ) {
    unlockAchievementById('good_master_np3', silent);
  }

  // 13. 絕對時間的守護者：在 SE.RA.PH 難度下不消耗免費復活通關
  if (
    (isJustCleared && opts.clearedDiffId === 'seraph' && !player.usedFreeRevive) ||
    (lastRunSummary && lastRunSummary.diffId === 'seraph' && lastRunSummary.usedFreeRevive === false)
  ) {
    unlockAchievementById('absolute_time_guardian', silent);
  }
}

window.__onPlayerKillMilestone = () => {
  if (masterDefenseState.active) {
    masterDefenseState.kills++;
    return;
  }
  if (!bossRushState.active && (player.mobKills || 0) >= 210) {
    checkAndUnlockAchievements();
  }
};

function renderAchievementsModal() {
  checkAndUnlockAchievements({ silent: true });
  const progEl = document.getElementById('ach-progress-text');
  const grid = document.getElementById('achievements-grid');
  if (progEl) progEl.textContent = `已解鎖 ${unlockedAchievements.size} / ${ACHIEVEMENT_DEFS.length}`;
  if (!grid) return;
  grid.innerHTML = ACHIEVEMENT_DEFS.map(a => {
    const done = unlockedAchievements.has(a.id);
    return `
      <div class="ach-item ${done ? 'unlocked' : ''}">
        <div class="ach-icon">${a.icon}</div>
        <div class="ach-info">
          <div class="ach-top">
            <span class="ach-title">${a.title}</span>
            <span class="ach-status">${done ? '✦ 已解鎖' : '🔒 未解鎖'}</span>
          </div>
          <div class="ach-desc">${a.desc}</div>
        </div>
      </div>
    `;
  }).join('');
}

function renderAchievementsRunRecord() {
  const wrap = document.getElementById('ach-record-body');
  if (!wrap) return;
  const data = lastRunSummary;
  if (!data) {
    wrap.innerHTML = `
      <div class="ach-record-empty">
        <b>✦ 尚未建立終章通關紀錄 ✦</b>
        擊敗 Floor 7 魔性菩薩・殺生院祈荒後，系統將自動保存您的最新通關戰績，<br />
        屆時可在此直接查閱數據、下載紀念戰績卡（PNG）與複製社群分享文案。
      </div>
    `;
    return;
  }

  const diffClass = data.diffId === 'seraph' ? 'seraph' : (data.diffId === 'casual' ? 'casual' : '');
  const diffText = getDifficultyDisplayLabel(data.diffId || 'standard', data.diffLabel);
  const synHtml = (Array.isArray(data.synergies) && data.synergies.length > 0)
    ? data.synergies.map(s => `<span class="rs-syn-chip">✦ SYNERGY: ${s}</span>`).join('')
    : '<span class="rs-syn-chip" style="opacity:0.65;">SYNERGY: 本次未觸發額外聯動</span>';

  wrap.innerHTML = `
    <div class="rs-diff-badge ${diffClass}" style="margin-bottom:12px;">${diffText}</div>
    <div class="rs-grid" style="width:100%; margin-bottom:10px;">
      <div class="rs-stat">
        <div class="rs-stat-label">總耗時 (TIME)</div>
        <div class="rs-stat-val">${formatRunDuration(data.elapsedSec)}</div>
      </div>
      <div class="rs-stat">
        <div class="rs-stat-label">總擊破數 (KILLS)</div>
        <div class="rs-stat-val">${data.kills ?? 0}</div>
      </div>
      <div class="rs-stat">
        <div class="rs-stat-label">極限迴避 (P.DODGE)</div>
        <div class="rs-stat-val">${data.perfectDodges ?? 0}</div>
      </div>
      <div class="rs-stat">
        <div class="rs-stat-label">最高連擊 (MAX HITS)</div>
        <div class="rs-stat-val">${data.maxHits ?? 0}</div>
      </div>
      <div class="rs-stat">
        <div class="rs-stat-label">習得靈基強化</div>
        <div class="rs-stat-val">${data.talentsCount ?? 0} 項</div>
      </div>
      <div class="rs-stat">
        <div class="rs-stat-label">通關等級</div>
        <div class="rs-stat-val">LV.${data.level ?? 1}</div>
      </div>
    </div>
    <div class="rs-synergy-row" style="width:100%; margin-bottom:4px;">${synHtml}</div>
    <div class="ach-record-actions">
      <button id="btn-ach-rs-download" class="rs-btn-download" type="button">⬇ 下載戰績卡 (PNG)</button>
      <button id="btn-ach-rs-copy" class="rs-btn-copy" type="button">📋 複製戰績文案</button>
    </div>
  `;

  const dlBtn = document.getElementById('btn-ach-rs-download');
  if (dlBtn) {
    dlBtn.onclick = () => downloadRunSummaryPNG(lastRunSummary);
  }
  const cpBtn = document.getElementById('btn-ach-rs-copy');
  if (cpBtn) {
    cpBtn.onclick = () => copyRunSummaryShareText(lastRunSummary, cpBtn);
  }
}

// =========================================================================
// [BOSS RUSH] 深海魔神連戰（Floor 1~6 六色魔神柱 -> Floor 7 殺生院 P1->P2）
// =========================================================================
const BOSS_RUSH_BEST_KEY = 'meltryllis_ccc_boss_rush_best_v1';
let bossRushBest = { bestSec: null, bestDiffId: null, bestDiffLabel: '', clears: 0, byDiff: {} };
try {
  const rawBr = localStorage.getItem(BOSS_RUSH_BEST_KEY);
  if (rawBr) {
    const parsedBr = JSON.parse(rawBr);
    if (parsedBr && typeof parsedBr === 'object') {
      bossRushBest = {
        bestSec: typeof parsedBr.bestSec === 'number' ? parsedBr.bestSec : null,
        bestDiffId: parsedBr.bestDiffId || null,
        bestDiffLabel: parsedBr.bestDiffLabel || '',
        clears: Number(parsedBr.clears) || 0,
        byDiff: (parsedBr.byDiff && typeof parsedBr.byDiff === 'object') ? parsedBr.byDiff : {}
      };
    }
  }
} catch (e) {}

const bossRushState = {
  active: false,
  stage: 0,
  elapsedSec: 0,
  timerRunning: false,
  nextStageTimer: 0,
  pendingStage: 0,
  perfectDodges: 0,
  maxHits: 0,
  diffId: 'standard'
};
window.__isBossRushActive = () => bossRushState.active;

function formatBossRushTime(totalSec) {
  if (typeof totalSec !== 'number' || !Number.isFinite(totalSec) || totalSec < 0) return '--:--.-';
  const clamped = Math.max(0, totalSec);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const tenths = Math.floor((clamped * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function saveBossRushBest() {
  try {
    localStorage.setItem(BOSS_RUSH_BEST_KEY, JSON.stringify(bossRushBest));
  } catch (e) {}
}

function updateBossRushHudUI() {
  const hud = document.getElementById('boss-rush-hud');
  if (!hud) return;
  const visible = bossRushState.active && isGameStarted;
  hud.classList.toggle('active', visible);
  if (!visible) return;
  const stEl = document.getElementById('br-hud-stage');
  const tmEl = document.getElementById('br-hud-timer');
  if (stEl) stEl.textContent = bossRushState.stage >= 7 ? 'FINAL // 殺生院祈荒' : `STAGE ${bossRushState.stage} / 7`;
  if (tmEl) tmEl.textContent = formatBossRushTime(bossRushState.elapsedSec);
}

function buildModeDifficultySelectorHtml() {
  const curId = getDifficultyConfig().id;
  const seraphUnlocked = isSeraphDifficultyUnlocked();
  const defs = [
    { id: 'casual', label: 'CASUAL 輕鬆' },
    { id: 'standard', label: 'STANDARD 標準' },
    { id: 'seraph', label: seraphUnlocked ? 'SE.RA.PH 深淵' : '🔒 SE.RA.PH' }
  ];
  return `
    <div class="mode-diff-row">
      ${defs.map(d => {
        const locked = d.id === 'seraph' && !seraphUnlocked;
        const active = d.id === curId;
        return `<button type="button" class="mode-diff-pill ${active ? 'active' : ''} ${locked ? 'locked' : ''}" data-mdiff="${d.id}">${d.label}</button>`;
      }).join('')}
    </div>
  `;
}

function bindModeDifficultySelector(container, onUpdated) {
  if (!container) return;
  container.querySelectorAll('.mode-diff-pill').forEach(btn => {
    btn.onclick = () => {
      const targetId = btn.dataset.mdiff;
      if (targetId === 'seraph' && !isSeraphDifficultyUnlocked()) {
        SoundFX.playSlash(240, 0.08);
        showBanner('難度尚未解鎖', '請先以 CASUAL 或 STANDARD 通關一次主線即可解鎖 [SE.RA.PH]', 2200, false);
        return;
      }
      setDifficulty(targetId);
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.toggle('active', b.dataset.diff === targetId));
      SoundFX.playSkillChime(580, 920);
      if (typeof onUpdated === 'function') onUpdated();
    };
  });
}

function renderBossRushTab() {
  const wrap = document.getElementById('ach-bossrush-body');
  if (!wrap) return;
  const curDiff = getDifficultyConfig();
  const curDiffLabel = getDifficultyDisplayLabel(curDiff.id, curDiff.name);
  const hasBest = typeof bossRushBest.bestSec === 'number';
  const bestDiffText = bossRushBest.bestDiffId
    ? getDifficultyDisplayLabel(bossRushBest.bestDiffId, bossRushBest.bestDiffLabel)
    : '尚無紀錄';

  wrap.innerHTML = `
    <div class="br-panel-card">
      <div class="br-panel-badge">CHALLENGE MODE // 7-BOSS GAUNTLET</div>
      <h4 class="br-panel-title">⚔ BOSS RUSH // 深海魔神連戰</h4>
      <p class="br-panel-desc">
        連續挑戰 <b>Floor 1～6 六種不同色調與招牌技的魔神柱</b>，最終直面 <b>Floor 7 魔性菩薩・殺生院祈荒（Phase 1 → Phase 2）</b>！
        此模式獨立計時與存檔，絕不覆蓋您的主線進度。
      </p>
      <div class="br-rules-grid">
        <div class="br-rule-chip"><b>LV.7 開局</b><span>全主動技已解鎖</span></div>
        <div class="br-rule-chip"><b>開戰前 3 連抽</b><span>靈基強化快速成型</span></div>
        <div class="br-rule-chip"><b>擊破回血 +35%</b><span>無縫切換下位魔神</span></div>
      </div>
      <div class="br-best-box">
        <div>
          <div class="br-best-label">BEST CLEAR RECORD // 最佳速通紀錄（已制霸 ${bossRushBest.clears || 0} 次）</div>
          <div style="font-size:11.5px; color:#cbd5e1; margin-top:2px;">難度：${bestDiffText}</div>
        </div>
        <div class="br-best-time">${hasBest ? formatBossRushTime(bossRushBest.bestSec) : '--:--.-'}</div>
      </div>
      ${buildModeDifficultySelectorHtml()}
      <button id="btn-start-boss-rush-modal" class="br-start-btn" type="button">
        ⚔ 以 [ ${curDiffLabel} ] 啟動 BOSS RUSH
      </button>
    </div>
  `;

  bindModeDifficultySelector(wrap, () => renderBossRushTab());
  const startBtn = document.getElementById('btn-start-boss-rush-modal');
  if (startBtn) {
    startBtn.onclick = () => {
      SoundFX.playNoblePhantasm();
      startBossRushMode();
    };
  }
}

function prepareBossRushStage(stageNum, spawnBossNow = true) {
  const s = Math.max(1, Math.min(7, stageNum));
  bossRushState.stage = s;
  floorState.floor = s;
  clearBossWarnings(true);
  clearBlackHoles();
  clearSakuraShards();
  clearDataChests();
  if (palmArenaState.active) activateKiaraPalmArena(false);

  for (const en of enemies) scene.remove(en.group);
  enemies.length = 0;
  updateBossHUD(null);

  resetDynamicStageWorld();
  updateWorldChunks(0, 0, null);
  applyFloorTheme(s);
  syncThemeButtonLabel();

  floorState.shardsCollected = floorState.targetShards;
  floorState.stageEnemiesUnlocked = false;
  floorState.awaitingMidBossDefeat = false;
  floorState.awaitingBridgeTraversal = false;
  floorState.bossSpawned = true;
  floorState.bossDefeated = false;
  floorState.exitPortalPos = null;
  exitPortalGroup.visible = false;
  floorBossRewardGranted = false;

  const spawnZ = s === 7 ? 4.5 : 6.0;
  const gy = getGroundHeightAt(0, spawnZ);
  player.pos.set(0, gy, spawnZ);
  melt.root.position.copy(player.pos);
  player.yaw = Math.PI;
  camState.yaw = Math.PI;
  player.lockedTarget = null;
  player.invulnTimer = Math.max(player.invulnTimer, 1.5);

  document.getElementById('floor-title').textContent = s === 7 ? 'BOSS RUSH // FINAL' : `BOSS RUSH // ${s}/7`;
  document.getElementById('lv-text').textContent = `LV.${player.level}`;
  updateBossRushHudUI();

  if (spawnBossNow) {
    spawnBossRushCurrentStageBoss();
  }
}

function spawnBossRushCurrentStageBoss() {
  const s = bossRushState.stage;
  if (s >= 7) {
    SoundFX.playNoblePhantasm();
    spawnShockwave(player.pos, 0xfde047, 9.5, 0.65);
    spawnKiaraBoss(0, -4.5, player.pos);
    showBanner('BOSS RUSH // FINAL STAGE 7/7', '魔性菩薩・殺生院祈荒 降臨！擊敗兩階段即刻制霸連戰！', 2800, true);
    return;
  }
  LocalBGM.playMode('boss', true);
  setBossMusicMode(true);
  spawnEnemy(0, -6.5, true, false);
  showBanner(`BOSS RUSH // STAGE ${s} / 7`, `第 ${s} 柱魔神柱降臨！擊破後將回復 35% HP 並直接進入下一戰`, 2200, false);
}

function startBossRushMode() {
  SoundFX.unlock();
  if (isGameStarted && !bossRushState.active) {
    saveGameProgress();
  }
  if (getDifficultyConfig().id === 'seraph' && !isSeraphDifficultyUnlocked()) {
    setDifficulty('standard');
    syncSeraphDifficultyLockUI();
  }

  closeAchievementsModal();
  closePauseModal();
  closeDefeatModal();
  closeReviveModal();
  closeBossRushClearModal();
  clearInterval(titleCarouselTimer);
  document.getElementById('title-screen').classList.add('hidden');

  cleanupBattlefieldForReset();
  masterDefenseState.active = false;
  masterDefenseState.running = false;
  setMasterDefenseRigActive(false);
  updateMasterDefenseHudUI();
  bossRushState.active = true;
  bossRushState.stage = 1;
  bossRushState.elapsedSec = 0;
  bossRushState.timerRunning = false;
  bossRushState.nextStageTimer = 0;
  bossRushState.pendingStage = 0;
  bossRushState.perfectDodges = 0;
  bossRushState.maxHits = 0;
  bossRushState.diffId = getDifficultyConfig().id;

  // 開局配置：LV.7、完整主動技能、滿血滿魔滿 NP，並連續進行 3 次「靈基再臨三選一」快速成型 Build
  player.level = 7;
  player.atkMult = 1.0 + 6 * 0.24;
  player.maxHp = 1200 + 6 * 250;
  player.hp = player.maxHp;
  player.maxMp = 300 + 6 * 40;
  player.mp = player.maxMp;
  player.np = 100;
  player.revivesRemaining = 1;
  player.talents = {};
  player.unlockedSkills = { q: true, e: true, r: true, f: true };
  player.comboCount = 0;
  player.maxComboCount = 0;
  player.perfectDodgeCount = 0;
  updateAcquiredTalentsUI();

  isGameStarted = true;
  prepareBossRushStage(1, false);
  LocalBGM.playMode('boss', true);

  pendingTalentPicks = 3;
  forceUnlockEOnNextModal = false;
  showBanner('BOSS RUSH // 戰前靈基構築', 'LV.7 就緒！請先完成 3 次靈基再臨強化挑選，隨即展開 7 連戰！', 2800, false);
  openTalentSelectionModal();
}

function closeBossRushClearModal() {
  isBossRushClearModalOpen = false;
  const el = document.getElementById('boss-rush-clear-modal');
  if (el) el.classList.remove('show');
}

function handleBossRushClear() {
  bossRushState.timerRunning = false;
  bossRushState.nextStageTimer = 0;
  updateBossRushHudUI();
  if (palmArenaState.active) activateKiaraPalmArena(false);
  updateBossHUD(null);
  LocalBGM.fadeToMode('title', false, 900);
  SoundFX.playNoblePhantasm();

  const clearSec = Number((bossRushState.elapsedSec || 0).toFixed(1));
  const diff = getDifficultyConfig();
  const diffId = diff ? diff.id : (bossRushState.diffId || 'standard');
  const diffLabel = getDifficultyDisplayLabel(diffId, diff && diff.name);

  const prevBest = bossRushBest.bestSec;
  const isNewRecord = (typeof prevBest !== 'number') || (clearSec < prevBest);
  bossRushBest.clears = (bossRushBest.clears || 0) + 1;
  if (isNewRecord) {
    bossRushBest.bestSec = clearSec;
    bossRushBest.bestDiffId = diffId;
    bossRushBest.bestDiffLabel = diffLabel;
  }
  if (!bossRushBest.byDiff || typeof bossRushBest.byDiff !== 'object') bossRushBest.byDiff = {};
  if (typeof bossRushBest.byDiff[diffId] !== 'number' || clearSec < bossRushBest.byDiff[diffId]) {
    bossRushBest.byDiff[diffId] = clearSec;
  }
  saveBossRushBest();

  const modal = document.getElementById('boss-rush-clear-modal');
  const pill = document.getElementById('br-new-record-pill');
  const diffBadge = document.getElementById('br-clear-diff-badge');
  const timeEl = document.getElementById('br-clear-time-val');
  const bestLineEl = document.getElementById('br-clear-best-line');
  const pdEl = document.getElementById('br-clear-pdodge');
  const mhEl = document.getElementById('br-clear-maxhits');

  if (pill) pill.classList.toggle('show', isNewRecord);
  if (diffBadge) {
    diffBadge.className = `rs-diff-badge ${diffId}`;
    diffBadge.textContent = diffLabel;
  }
  if (timeEl) timeEl.textContent = formatBossRushTime(clearSec);
  if (bestLineEl) {
    bestLineEl.textContent = `歷史最佳紀錄：${formatBossRushTime(bossRushBest.bestSec)}（累計制霸 ${bossRushBest.clears} 次）`;
  }
  if (pdEl) pdEl.textContent = String(bossRushState.perfectDodges || 0);
  if (mhEl) mhEl.textContent = String(bossRushState.maxHits || 0);

  isBossRushClearModalOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  if (modal) modal.classList.add('show');
}

function exitBossRushToTitle() {
  closeBossRushClearModal();
  closeDefeatModal();
  closePauseModal();
  bossRushState.active = false;
  bossRushState.timerRunning = false;
  bossRushState.nextStageTimer = 0;
  bossRushState.pendingStage = 0;
  updateBossRushHudUI();

  cleanupBattlefieldForReset();
  // 還原主線進度（Boss Rush 全程未覆寫 SAVE_STORAGE_KEY）
  const restored = loadGameProgress();
  if (!restored) {
    floorState.floor = 1;
    player.level = 1;
    player.atkMult = 1.0;
    player.maxHp = 1200;
    player.hp = 1200;
    player.maxMp = 300;
    player.mp = 300;
    player.np = 100;
    player.kills = 0;
    player.mobKills = 0;
    player.talents = {};
    player.unlockedSkills = { q: true, e: false, r: false, f: false };
    applyFloorTheme(1);
    syncThemeButtonLabel();
    updateAcquiredTalentsUI();
    document.getElementById('floor-title').textContent = 'FLOOR - 01';
    document.getElementById('lv-text').textContent = 'LV.1';
    document.getElementById('kill-val').textContent = '0';
  }
  player.pos.set(0, 0, 0);
  melt.root.position.copy(player.pos);
  initFloorStageState();
  isGameStarted = false;
  resetHeldInputs(true);
  document.getElementById('title-screen').classList.remove('hidden');
  syncSeraphDifficultyLockUI();
  LocalBGM.playMode('title', false);
  refreshGalleryBadges();
}

const btnBrClearRetry = document.getElementById('btn-br-clear-retry');
if (btnBrClearRetry) {
  btnBrClearRetry.onclick = () => {
    SoundFX.playNoblePhantasm();
    startBossRushMode();
  };
}
const btnBrClearTitle = document.getElementById('btn-br-clear-title');
if (btnBrClearTitle) {
  btnBrClearTitle.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    exitBossRushToTitle();
  };
}

// =========================================================================
// [MASTER DEFENSE] 孤挺花的誓言 // 御主守護戰（fujimaru_master.glb ＋ 12m 魔力紅線 ＋ 3 畫令咒）
// =========================================================================
const MASTER_DEFENSE_BEST_KEY = 'meltryllis_ccc_master_defense_best_v1';
let masterDefenseBest = { bestWave: 0, bestSec: 0, bestKills: 0, bestDiffId: null, bestDiffLabel: '', plays: 0 };
try {
  const rawMd = localStorage.getItem(MASTER_DEFENSE_BEST_KEY);
  if (rawMd) {
    const parsedMd = JSON.parse(rawMd);
    if (parsedMd && typeof parsedMd === 'object') {
      masterDefenseBest = {
        bestWave: Number(parsedMd.bestWave) || 0,
        bestSec: Number(parsedMd.bestSec) || 0,
        bestKills: Number(parsedMd.bestKills) || 0,
        bestDiffId: parsedMd.bestDiffId || null,
        bestDiffLabel: parsedMd.bestDiffLabel || '',
        plays: Number(parsedMd.plays) || 0
      };
    }
  }
} catch (e) {}

const masterDefenseState = {
  active: false,
  running: false,
  wave: 0,
  elapsedSec: 0,
  breatherTimer: 0,
  masterPos: new THREE.Vector3(0, 0, 0),
  masterHp: 3000,
  masterMaxHp: 3000,
  masterInvulnTimer: 0,
  seals: 3,
  manaLinkActive: false,
  manaLinkRadius: 12.0,
  isFollowing: false,
  walkYaw: 0,
  lastUnlinkNoticeAt: 0,
  kills: 0,
  pillarCycle: 0,
  startThemeIdx: 0,
  currentThemeIdx: 0,
  diffId: 'standard',
  lastResultData: null
};
window.__isMasterDefenseActive = () => masterDefenseState.active;

let mdThemeSwapTimer = null;
let mdThemeVeilTimer = null;
let mdSubBannerTimer = null;

function clearMasterDefenseTransitionTimers() {
  if (mdThemeSwapTimer) { clearTimeout(mdThemeSwapTimer); mdThemeSwapTimer = null; }
  if (mdThemeVeilTimer) { clearTimeout(mdThemeVeilTimer); mdThemeVeilTimer = null; }
  if (mdSubBannerTimer) { clearTimeout(mdSubBannerTimer); mdSubBannerTimer = null; }
  const veil = document.getElementById('md-theme-transition-veil');
  if (veil) veil.classList.remove('active', 'is-final');
  const sb = document.getElementById('md-theme-subbanner');
  if (sb) sb.classList.remove('show', 'is-final');
}

function showMasterDefenseThemeSubBanner(text, isFinal = false, durationMs = 2100) {
  const sb = document.getElementById('md-theme-subbanner');
  if (!sb) return;
  if (mdSubBannerTimer) { clearTimeout(mdSubBannerTimer); mdSubBannerTimer = null; }
  sb.textContent = text;
  sb.classList.toggle('is-final', !!isFinal);
  sb.classList.add('show');
  mdSubBannerTimer = setTimeout(() => {
    sb.classList.remove('show');
    mdSubBannerTimer = null;
  }, durationMs);
}

// 喘息期間執行 0.6s 柔和閃光無縫換景（絕不重置御主與 Meltryllis 座標、HP、令咒與魔力紅線）
function triggerMasterDefenseThemeTransition(targetThemeIdx, noticeText, isFinal = false) {
  if (!masterDefenseState.active) return;
  if (mdThemeSwapTimer) { clearTimeout(mdThemeSwapTimer); mdThemeSwapTimer = null; }
  if (mdThemeVeilTimer) { clearTimeout(mdThemeVeilTimer); mdThemeVeilTimer = null; }

  const veil = document.getElementById('md-theme-transition-veil');
  if (veil) {
    veil.classList.remove('active', 'is-final');
    if (isFinal) veil.classList.add('is-final');
    void veil.offsetWidth;
    veil.classList.add('active');
    mdThemeVeilTimer = setTimeout(() => {
      veil.classList.remove('active', 'is-final');
      mdThemeVeilTimer = null;
    }, 620);
  }

  SoundFX.playSkillChime(isFinal ? 523.25 : 440, isFinal ? 1046.5 : 880);
  showMasterDefenseThemeSubBanner(noticeText, isFinal, 2200);

  // 於 0.6s 光暈轉場最亮點（0.24s）無縫替換天空盒、霧氣、環境粒子（含柔邊櫻花／金色光粒）與地板色調
  mdThemeSwapTimer = setTimeout(() => {
    mdThemeSwapTimer = null;
    if (!masterDefenseState.active) return;
    applySceneThemeByIndex(targetThemeIdx);
    masterDefenseState.currentThemeIdx = targetThemeIdx;
    syncThemeButtonLabel();
    // 僅貼齊新地形高度，絕不改變 X/Z 座標、血量、令咒與魔力紅線狀態
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
    melt.root.position.y = player.pos.y;
    masterDefenseState.masterPos.y = getGroundHeightAt(masterDefenseState.masterPos.x, masterDefenseState.masterPos.z);
  }, 240);
}

function saveMasterDefenseBest() {
  try {
    localStorage.setItem(MASTER_DEFENSE_BEST_KEY, JSON.stringify(masterDefenseBest));
  } catch (e) {}
}

function updateMasterDefenseHudUI() {
  const waveHud = document.getElementById('master-defense-wave-hud');
  const sideHud = document.getElementById('master-defense-hud');
  const show = masterDefenseState.active && isGameStarted;
  if (waveHud) waveHud.classList.toggle('active', show);
  if (sideHud) sideHud.classList.toggle('active', show);
  if (!show) return;

  const wLbl = document.getElementById('md-wave-label');
  const rLbl = document.getElementById('md-rem-label');
  const tLbl = document.getElementById('md-timer-label');
  if (wLbl) wLbl.textContent = `WAVE ${Math.max(1, masterDefenseState.wave)}`;
  if (rLbl) {
    if (masterDefenseState.breatherTimer > 0) {
      rLbl.textContent = `喘息 ${Math.ceil(masterDefenseState.breatherTimer)}s`;
    } else {
      const aliveCnt = enemies.filter(e => e.hp > 0 && !(e.dyingTimer > 0) && e.kind !== 'demonScale').length;
      rLbl.textContent = `剩餘 ${aliveCnt}`;
    }
  }
  if (tLbl) tLbl.textContent = formatRunDuration(masterDefenseState.elapsedSec);

  const hpPct = Math.max(0, Math.min(100, (masterDefenseState.masterHp / Math.max(1, masterDefenseState.masterMaxHp)) * 100));
  const hpTxt = document.getElementById('md-hp-text');
  const hpBar = document.getElementById('md-hp-bar');
  if (hpTxt) hpTxt.textContent = `${Math.max(0, Math.ceil(masterDefenseState.masterHp))} / ${Math.ceil(masterDefenseState.masterMaxHp)}`;
  if (hpBar) {
    hpBar.style.width = `${hpPct.toFixed(1)}%`;
    hpBar.classList.toggle('warn', hpPct <= 50 && hpPct > 25);
    hpBar.classList.toggle('crit', hpPct <= 25);
  }

  const linkPill = document.getElementById('md-link-pill');
  if (linkPill) {
    linkPill.classList.toggle('linked', masterDefenseState.manaLinkActive);
    if (IS_MOBILE_TOUCH) {
      linkPill.textContent = masterDefenseState.manaLinkActive ? 'LINK +' : 'LINK OFF';
    } else {
      linkPill.textContent = masterDefenseState.manaLinkActive
        ? '魔力紅線 LINK // 攻+25% · CD-30% · 速+'
        : '魔力供給中斷 // 返回 12m 光環';
    }
  }

  const sealBtn = document.getElementById('md-seal-trigger');
  const sealLbl = document.getElementById('md-seal-label');
  if (sealBtn) sealBtn.classList.toggle('empty', masterDefenseState.seals <= 0);
  if (sealLbl) {
    sealLbl.textContent = IS_MOBILE_TOUCH
      ? `${masterDefenseState.seals}/3`
      : `[G] 令咒 ${masterDefenseState.seals} / 3`;
  }
  for (let i = 1; i <= 3; i++) {
    const p = document.getElementById(`md-seal-s${i}`);
    if (p) p.classList.toggle('spent', i > masterDefenseState.seals);
  }
}

function renderMasterDefenseTab() {
  const wrap = document.getElementById('ach-defense-body');
  if (!wrap) return;
  const curDiff = getDifficultyConfig();
  const curDiffLabel = getDifficultyDisplayLabel(curDiff.id, curDiff.name);
  const bestDiffText = masterDefenseBest.bestDiffId
    ? getDifficultyDisplayLabel(masterDefenseBest.bestDiffId, masterDefenseBest.bestDiffLabel)
    : '尚無紀錄';

  wrap.innerHTML = `
    <div class="br-panel-card" style="border-color:rgba(125,249,255,0.52); background:linear-gradient(150deg, rgba(12,32,68,0.82), rgba(50,12,42,0.84));">
      <div class="br-panel-badge" style="background:rgba(14,165,233,0.28); border-color:rgba(125,249,255,0.78); color:#e0f7ff;">MASTER DEFENSE // 孤挺花的誓言</div>
      <h4 class="br-panel-title">🌺 孤挺花的誓言 // 御主守護戰</h4>
      <p class="br-panel-desc">
        御主駐守於場地中央青金魔術陣。在 <b>12m 光環內</b> 觸發「<b>赤紅魔力供給線</b>」（冷卻 -30%、攻擊 +25%、動作加速）；
        善用攻擊拉回仇恨與 <b>3 畫令咒（[G] 鍵或點擊）</b>，擊退湧現的魔物與第 3 / 5 波魔神柱！
      </p>
      <div class="br-rules-grid">
        <div class="br-rule-chip"><b>LV.7 ＋ 3 連抽</b><span>獨立開局不覆蓋主線</span></div>
        <div class="br-rule-chip"><b>12m 魔力紅線</b><span>攻+25% · CD-30% · 速+</span></div>
        <div class="br-rule-chip"><b>3 畫令咒 [G]</b><span>滿NP / 修復 / 3畫滿血復活</span></div>
      </div>
      <div class="br-best-box">
        <div>
          <div class="br-best-label">BEST RECORD // 歷史最高守護紀錄（難度：${bestDiffText}）</div>
          <div style="font-size:11.5px; color:#cbd5e1; margin-top:2px;">
            最長生存：${formatRunDuration(masterDefenseBest.bestSec)} ｜ 最高擊破：${masterDefenseBest.bestKills || 0} 隻
          </div>
        </div>
        <div class="br-best-time" style="color:#7df9ff;">WAVE ${masterDefenseBest.bestWave || 0}</div>
      </div>
      ${buildModeDifficultySelectorHtml()}
      <button id="btn-start-master-defense" class="br-start-btn" type="button" style="background:linear-gradient(90deg,#0284c7 0%,#9333ea 52%,#db2777 100%); border-color:#7df9ff;">
        🌺 以 [ ${curDiffLabel} ] 啟動 孤挺花的誓言
      </button>
    </div>
  `;

  bindModeDifficultySelector(wrap, () => renderMasterDefenseTab());
  const startBtn = document.getElementById('btn-start-master-defense');
  if (startBtn) {
    startBtn.onclick = () => {
      SoundFX.playNoblePhantasm();
      startMasterDefenseMode();
    };
  }
}

function openCommandSealModal() {
  if (!masterDefenseState.active || !masterDefenseState.running) return;
  if (masterDefenseState.seals <= 0) {
    SoundFX.playSlash(260, 0.08);
    showBanner('令咒已耗盡', '本場 3 畫令咒皆已使用完畢！', 1600, false);
    return;
  }
  isCommandSealModalOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const t = document.getElementById('cs-modal-title');
  if (t) t.textContent = `COMMAND SEALS // 剩餘 ${masterDefenseState.seals} / 3 畫`;
  const modal = document.getElementById('command-seal-modal');
  if (modal) modal.classList.add('show');
  SoundFX.playSkillChime(587, 1174);
}

function closeCommandSealModal() {
  isCommandSealModalOpen = false;
  const modal = document.getElementById('command-seal-modal');
  if (modal) modal.classList.remove('show');
}

function useCommandSeal(mode) {
  if (!masterDefenseState.active || masterDefenseState.seals <= 0) {
    closeCommandSealModal();
    return;
  }
  masterDefenseState.seals = Math.max(0, masterDefenseState.seals - 1);
  closeCommandSealModal();
  if (mode === 'np') {
    player.np = 100;
    SoundFX.playNoblePhantasm();
    spawnShockwave(player.pos, 0xff1e3c, 8.0, 0.58);
    spawnShockwave(masterDefenseState.masterPos, 0xfde047, 6.2, 0.48);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 24, 0xff5c8a, 7.2, 4.5);
    showBanner('令咒發動：魔力充填！', `已消耗 1 畫令咒（剩餘 ${masterDefenseState.seals} 畫）// Meltryllis NP 充滿至 100%！`, 2400, true);
  } else if (mode === 'heal') {
    player.hp = player.maxHp;
    player.mp = Math.min(player.maxMp, player.mp + Math.round(player.maxMp * 0.4));
    const masterHeal = Math.round(masterDefenseState.masterMaxHp * 0.20);
    masterDefenseState.masterHp = Math.min(masterDefenseState.masterMaxHp, masterDefenseState.masterHp + masterHeal);
    masterDefenseState.masterInvulnTimer = Math.max(masterDefenseState.masterInvulnTimer, 1.6);
    SoundFX.playSkillChime(660, 1568);
    spawnShockwave(player.pos, 0x34d399, 7.5, 0.55);
    spawnShockwave(masterDefenseState.masterPos, 0x34d399, 9.0, 0.65);
    spawnSparks(masterDefenseState.masterPos.clone().add(new THREE.Vector3(0, 1.1, 0)), 26, 0x6ee7b7, 7.0, 4.6);
    showBanner('令咒發動：緊急修復！', `Meltryllis HP 全滿，御主回復 +${masterHeal} HP（剩餘 ${masterDefenseState.seals} 畫）！`, 2400, false);
  }
  updateMasterDefenseHudUI();
  updateMasterDefenseHpBar(masterDefenseState.masterHp, masterDefenseState.masterMaxHp);
}

const mdSealTriggerBtn = document.getElementById('md-seal-trigger');
if (mdSealTriggerBtn) {
  mdSealTriggerBtn.onclick = (e) => {
    e.stopPropagation();
    if (isCommandSealModalOpen) closeCommandSealModal();
    else openCommandSealModal();
  };
}
const btnCsNp = document.getElementById('btn-cs-np');
if (btnCsNp) btnCsNp.onclick = () => useCommandSeal('np');
const btnCsHeal = document.getElementById('btn-cs-heal');
if (btnCsHeal) btnCsHeal.onclick = () => useCommandSeal('heal');
const btnCsCancel = document.getElementById('btn-cs-cancel');
if (btnCsCancel) btnCsCancel.onclick = () => closeCommandSealModal();

function damageMaster(amount, sourcePos = null) {
  if (!masterDefenseState.active || !masterDefenseState.running) return;
  if (masterDefenseState.masterInvulnTimer > 0 || amount <= 0) return;
  const dmg = Math.max(1, Math.round(amount * 0.72));
  masterDefenseState.masterHp = Math.max(0, masterDefenseState.masterHp - dmg);
  masterDefenseState.masterInvulnTimer = 0.42;
  triggerMasterDefenseHitFlash();
  SoundFX.playHit(false);
  camState.shake = Math.max(camState.shake, 0.22);
  const hitSpot = masterDefenseState.masterPos.clone().add(new THREE.Vector3(0, 1.15, 0));
  spawnSparks(hitSpot, 10, 0xff3d6e, 5.2, 3.6);
  spawnDamageNumber(hitSpot, `-${dmg}`, '#ff4d6d', false);
  updateMasterDefenseHudUI();

  if (masterDefenseState.masterHp <= 0) {
    endMasterDefenseMode('master_fallen');
  }
}

function findMasterDefenseSpawnSpot(angle, radiusMin = 13.0, radiusMax = 16.5) {
  const cx = masterDefenseState.masterPos.x;
  const cz = masterDefenseState.masterPos.z;
  for (let attempt = 0; attempt < 12; attempt++) {
    const a = angle + attempt * 0.34;
    const r = radiusMin + Math.random() * (radiusMax - radiusMin);
    const sx = cx + Math.cos(a) * r;
    const sz = cz + Math.sin(a) * r;
    if (isWorldWalkable(sx, sz) && isPositionClearOfObstacles(sx, sz, 1.15)) {
      return { x: sx, z: sz };
    }
  }
  const fallbackR = 11.2;
  const fx = cx + Math.cos(angle) * fallbackR;
  const fz = cz + Math.sin(angle) * fallbackR;
  if (isWorldWalkable(fx, fz)) return { x: fx, z: fz };
  return { x: Math.cos(angle) * fallbackR, z: Math.sin(angle) * fallbackR };
}

function startMasterDefenseWave(waveNum) {
  masterDefenseState.wave = waveNum;
  masterDefenseState.breatherTimer = 0;
  floorState.bossSpawned = false;
  floorState.bossDefeated = false;
  floorBossRewardGranted = false;

  // 依據波次組合外圍進攻魔物（優先進逼中央御主，受玩家攻擊可拉回仇恨）
  const waveKinds = [];
  if (waveNum === 1) {
    waveKinds.push('eater', 'eater', 'eater', 'eater', 'shapeshifter', 'shapeshifter');
  } else if (waveNum === 2) {
    waveKinds.push('eater', 'eater', 'eater', 'shapeshifter', 'shapeshifter', 'shapeshifter', 'sakuraWorm', 'sakuraWorm');
  } else if (waveNum === 3) {
    waveKinds.push('shapeshifter', 'shapeshifter', 'shapeshifter', 'sakuraWorm', 'sakuraWorm', 'sakuraBot');
  } else if (waveNum === 4) {
    waveKinds.push('eater', 'eater', 'sakuraWorm', 'sakuraWorm', 'sakuraBot', 'sakuraBot', 'sakuraHand');
  } else if (waveNum === 5) {
    waveKinds.push('sakuraWorm', 'sakuraWorm', 'sakuraBot', 'sakuraBot', 'sakuraHand', 'sakuraHand');
  } else {
    const pool = ['eater', 'shapeshifter', 'sakuraWorm', 'sakuraBot', 'sakuraHand'];
    const totalMobs = Math.min(11, 6 + Math.floor(waveNum * 0.7));
    for (let i = 0; i < totalMobs; i++) {
      waveKinds.push(pool[(i + waveNum) % pool.length]);
    }
  }

  const baseAngle = Math.random() * Math.PI * 2;
  for (let i = 0; i < waveKinds.length; i++) {
    const ang = baseAngle + (i / waveKinds.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
    const spot = findMasterDefenseSpawnSpot(ang, 12.8, 16.5);
    spawnEnemy(spot.x, spot.z, false, false, waveKinds[i]);
  }

  // 每第 3 波與第 5 波（含後續 3 / 5 的倍數波次）額外升起 1 根差異化魔神柱！
  const hasPillar = (waveNum % 3 === 0) || (waveNum % 5 === 0);
  if (hasPillar) {
    masterDefenseState.pillarCycle = (masterDefenseState.pillarCycle % 6) + 1;
    const pillarFloorVariant = masterDefenseState.pillarCycle;
    const prevFloor = floorState.floor;
    floorState.floor = pillarFloorVariant;
    const pAng = baseAngle + Math.PI * 0.5;
    const pSpot = findMasterDefenseSpawnSpot(pAng, 13.5, 15.8);
    floorState.bossSpawned = true;
    spawnEnemy(pSpot.x, pSpot.z, true, false);
    floorState.floor = prevFloor;
    LocalBGM.playMode('boss', true);
    showBanner(
      `WAVE ${waveNum} // 魔神柱來襲！`,
      `第 ${pillarFloorVariant} 柱魔神柱與魔物群同時進逼！優先攔截保護中央御主！`,
      2800,
      true
    );
  } else {
    LocalBGM.playMode('normal', true);
    showBanner(
      `WAVE ${waveNum} // 迎擊開始`,
      `魔物群正朝中央御主推進！待在 12m 光環內可獲得魔力供給紅線強化！`,
      2200,
      false
    );
  }

  document.getElementById('floor-title').textContent = `DEFENSE // WAVE ${waveNum}`;
  updateMasterDefenseHudUI();
}

function closeMasterDefenseResultModal() {
  isMasterDefenseResultOpen = false;
  const el = document.getElementById('master-defense-result-modal');
  if (el) el.classList.remove('show');
}

function endMasterDefenseMode(reason = 'master_fallen') {
  if (!masterDefenseState.active || isMasterDefenseResultOpen) return;
  masterDefenseState.running = false;
  closeCommandSealModal();
  closeReviveModal();
  closeDefeatModal();
  updateBossHUD(null);
  LocalBGM.fadeToMode('title', false, 900);
  SoundFX.playSlash(220, 0.35);

  const reachedWave = Math.max(1, masterDefenseState.wave);
  const survivedSec = Math.round(masterDefenseState.elapsedSec || 0);
  const totalKills = masterDefenseState.kills || 0;
  const sealsLeft = masterDefenseState.seals || 0;
  const diff = getDifficultyConfig();
  const diffId = diff ? diff.id : (masterDefenseState.diffId || 'standard');
  const diffLabel = getDifficultyDisplayLabel(diffId, diff && diff.name);

  const isNewBest =
    reachedWave > (masterDefenseBest.bestWave || 0) ||
    (reachedWave === (masterDefenseBest.bestWave || 0) && totalKills > (masterDefenseBest.bestKills || 0));
  masterDefenseBest.plays = (masterDefenseBest.plays || 0) + 1;
  if (reachedWave > (masterDefenseBest.bestWave || 0)) {
    masterDefenseBest.bestWave = reachedWave;
    masterDefenseBest.bestDiffId = diffId;
    masterDefenseBest.bestDiffLabel = diffLabel;
  }
  if (survivedSec > (masterDefenseBest.bestSec || 0)) masterDefenseBest.bestSec = survivedSec;
  if (totalKills > (masterDefenseBest.bestKills || 0)) masterDefenseBest.bestKills = totalKills;
  saveMasterDefenseBest();

  const pill = document.getElementById('md-new-record-pill');
  const badge = document.getElementById('md-res-diff-badge');
  const wEl = document.getElementById('md-res-wave');
  const tEl = document.getElementById('md-res-time');
  const kEl = document.getElementById('md-res-kills');
  const sEl = document.getElementById('md-res-seals');
  const bestEl = document.getElementById('md-res-best-line');

  if (pill) pill.classList.toggle('show', isNewBest);
  if (badge) {
    badge.className = `rs-diff-badge ${diffId}`;
    badge.textContent = diffLabel;
  }
  if (wEl) wEl.textContent = `WAVE ${reachedWave}`;
  if (tEl) tEl.textContent = formatRunDuration(survivedSec);
  if (kEl) kEl.textContent = String(totalKills);
  if (sEl) sEl.textContent = `${sealsLeft} / 3`;
  if (bestEl) {
    const reasonTag = reason === 'master_fallen' ? '御主防線失守' : 'Meltryllis 靈基力竭';
    bestEl.textContent = `${reasonTag} ｜ 歷史最高：WAVE ${masterDefenseBest.bestWave} ・ 最高擊破 ${masterDefenseBest.bestKills} 隻`;
  }

  masterDefenseState.lastResultData = {
    wave: reachedWave,
    elapsedSec: survivedSec,
    kills: totalKills,
    sealsLeft,
    diffId,
    diffLabel,
    reason,
    bestWave: masterDefenseBest.bestWave,
    bestKills: masterDefenseBest.bestKills
  };

  isMasterDefenseResultOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
  }
  const modal = document.getElementById('master-defense-result-modal');
  if (modal) modal.classList.add('show');
}

function startMasterDefenseMode() {
  SoundFX.unlock();
  if (isGameStarted && !bossRushState.active && !masterDefenseState.active) {
    saveGameProgress();
  }
  if (getDifficultyConfig().id === 'seraph' && !isSeraphDifficultyUnlocked()) {
    setDifficulty('standard');
    syncSeraphDifficultyLockUI();
  }

  closeAchievementsModal();
  closePauseModal();
  closeDefeatModal();
  closeReviveModal();
  closeBossRushClearModal();
  closeCommandSealModal();
  closeMasterDefenseResultModal();
  clearInterval(titleCarouselTimer);
  document.getElementById('title-screen').classList.add('hidden');

  // 確保關閉 Boss Rush 狀態避免雙模式衝突
  bossRushState.active = false;
  bossRushState.timerRunning = false;
  updateBossRushHudUI();

  cleanupBattlefieldForReset();
  clearMasterDefenseTransitionTimers();
  clearSakuraShards();
  clearDataChests();
  resetDynamicStageWorld();
  updateWorldChunks(0, 0, null);

  // 開場（WAVE 1）僅由場景 1（廢棄之踵）與場景 2（和風電腦都市）隨機抽選 1 張，排除場景 4 金色蓮花天國
  const startThemeIdx = Math.random() < 0.5 ? 0 : 1;
  applySceneThemeByIndex(startThemeIdx);
  syncThemeButtonLabel();

  floorState.floor = startThemeIdx === 0 ? 1 : 3;
  floorState.shardsCollected = floorState.targetShards;
  floorState.stageEnemiesUnlocked = false;
  floorState.awaitingMidBossDefeat = false;
  floorState.awaitingBridgeTraversal = false;
  floorState.bossSpawned = false;
  floorState.bossDefeated = false;
  floorState.exitPortalPos = null;
  exitPortalGroup.visible = false;
  floorBossRewardGranted = false;

  const centerGy = getGroundHeightAt(0, 0);
  masterDefenseState.active = true;
  masterDefenseState.running = false;
  masterDefenseState.wave = 1;
  masterDefenseState.elapsedSec = 0;
  masterDefenseState.breatherTimer = 0;
  masterDefenseState.masterPos.set(0, centerGy, 0);
  masterDefenseState.masterMaxHp = 3000;
  masterDefenseState.masterHp = 3000;
  masterDefenseState.masterInvulnTimer = 0;
  masterDefenseState.seals = 3;
  masterDefenseState.manaLinkActive = true;
  masterDefenseState.isFollowing = false;
  masterDefenseState.walkYaw = 0;
  masterDefenseState.lastUnlinkNoticeAt = 0;
  masterDefenseState.kills = 0;
  masterDefenseState.pillarCycle = 0;
  masterDefenseState.startThemeIdx = startThemeIdx;
  masterDefenseState.currentThemeIdx = startThemeIdx;
  masterDefenseState.diffId = getDifficultyConfig().id;

  setMasterDefenseRigActive(true, masterDefenseState.masterPos);
  updateMasterDefenseHpBar(masterDefenseState.masterHp, masterDefenseState.masterMaxHp);

  // 獨立開局：LV.7、全主動技能解鎖、開戰前連續 3 次靈基再臨三選一
  player.level = 7;
  player.atkMult = 1.0 + 6 * 0.24;
  player.maxHp = 1200 + 6 * 250;
  player.hp = player.maxHp;
  player.maxMp = 300 + 6 * 40;
  player.mp = player.maxMp;
  player.np = 100;
  player.revivesRemaining = 0; // 被動復活改由 3 畫令咒完全再臨接管
  player.talents = {};
  player.unlockedSkills = { q: true, e: true, r: true, f: true };
  player.comboCount = 0;
  player.maxComboCount = 0;
  player.perfectDodgeCount = 0;
  updateAcquiredTalentsUI();

  const pGy = getGroundHeightAt(0, 4.2);
  player.pos.set(0, pGy, 4.2);
  melt.root.position.copy(player.pos);
  player.yaw = Math.PI;
  camState.yaw = Math.PI;
  document.getElementById('floor-title').textContent = 'DEFENSE // PREPARE';
  document.getElementById('lv-text').textContent = `LV.${player.level}`;

  isGameStarted = true;
  updateMasterDefenseHudUI();
  LocalBGM.playMode('normal', true);

  pendingTalentPicks = 3;
  forceUnlockEOnNextModal = false;
  showBanner('孤挺花的誓言 // 戰前靈基構築', 'LV.7 就緒！完成 3 次靈基強化三選一後，將立即展開御主守護戰！', 2800, false);
  openTalentSelectionModal();
}

function exitMasterDefenseToTitle() {
  closeMasterDefenseResultModal();
  closeCommandSealModal();
  closeDefeatModal();
  closeReviveModal();
  closePauseModal();
  clearMasterDefenseTransitionTimers();
  masterDefenseState.active = false;
  masterDefenseState.running = false;
  setMasterDefenseRigActive(false);
  updateMasterDefenseHudUI();

  cleanupBattlefieldForReset();
  const restored = loadGameProgress();
  if (!restored) {
    floorState.floor = 1;
    player.level = 1;
    player.atkMult = 1.0;
    player.maxHp = 1200;
    player.hp = 1200;
    player.maxMp = 300;
    player.mp = 300;
    player.np = 100;
    player.kills = 0;
    player.mobKills = 0;
    player.talents = {};
    player.unlockedSkills = { q: true, e: false, r: false, f: false };
    applyFloorTheme(1);
    syncThemeButtonLabel();
    updateAcquiredTalentsUI();
    document.getElementById('floor-title').textContent = 'FLOOR - 01';
    document.getElementById('lv-text').textContent = 'LV.1';
    document.getElementById('kill-val').textContent = '0';
  }
  player.pos.set(0, 0, 0);
  melt.root.position.copy(player.pos);
  initFloorStageState();
  isGameStarted = false;
  resetHeldInputs(true);
  document.getElementById('title-screen').classList.remove('hidden');
  syncSeraphDifficultyLockUI();
  LocalBGM.playMode('title', false);
  refreshGalleryBadges();
}

// 原生 Canvas 2D 繪製「孤挺花的誓言 // 御主守護戰」專屬紀念戰績卡（PNG 下載）
function downloadMasterDefensePNG(resultData = null) {
  const data = resultData || masterDefenseState.lastResultData;
  if (!data) return;
  try {
    const W = 960, H = 560;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#07152e');
    bg.addColorStop(0.55, '#190c2b');
    bg.addColorStop(1, '#2a081d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 柔和青藍與赤紅光暈點綴
    const g1 = ctx.createRadialGradient(160, 120, 10, 160, 120, 340);
    g1.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    g1.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
    const g2 = ctx.createRadialGradient(800, 440, 10, 800, 440, 340);
    g2.addColorStop(0, 'rgba(244, 63, 94, 0.24)');
    g2.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // 外框雙線裝飾
    ctx.strokeStyle = 'rgba(125, 249, 255, 0.72)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(20, 20, W - 40, H - 40);
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.42)';
    ctx.lineWidth = 1;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7df9ff';
    ctx.font = '700 15px monospace';
    ctx.fillText('SE.RA.PH // MASTER DEFENSE RECORD', W * 0.5, 64);

    ctx.fillStyle = '#fef08a';
    ctx.font = '900 34px "Noto Serif TC", "Microsoft JhengHei", serif';
    ctx.fillText('🌺 孤挺花的誓言 // 御主守護戰 🌺', W * 0.5, 112);

    // 難度徽章
    const diffId = data.diffId || 'standard';
    const diffText = getDifficultyDisplayLabel(diffId, data.diffLabel);
    const diffColors = diffId === 'seraph'
      ? { bg: 'rgba(159, 18, 57, 0.85)', bd: '#fb7185', tx: '#ffe4e6' }
      : (diffId === 'casual'
        ? { bg: 'rgba(14, 116, 144, 0.85)', bd: '#38bdf8', tx: '#e0f7ff' }
        : { bg: 'rgba(180, 83, 9, 0.85)', bd: '#fbbf24', tx: '#fef3c7' });
    ctx.fillStyle = diffColors.bg;
    ctx.strokeStyle = diffColors.bd;
    ctx.lineWidth = 1.8;
    const pillW = 320, pillH = 34, pillX = (W - pillW) * 0.5, pillY = 132;
    ctx.fillRect(pillX, pillY, pillW, pillH);
    ctx.strokeRect(pillX, pillY, pillW, pillH);
    ctx.fillStyle = diffColors.tx;
    ctx.font = '800 16px "Microsoft JhengHei", sans-serif';
    ctx.fillText(diffText, W * 0.5, pillY + 23);

    // 四格核心數據（守護波次 / 生存時間 / 總擊破數 / 剩餘令咒）
    const statsList = [
      { label: '守護波次 (WAVE)', val: `WAVE ${data.wave ?? 1}`, col: '#7df9ff' },
      { label: '生存時間 (TIME)', val: formatRunDuration(data.elapsedSec), col: '#fef08a' },
      { label: '總擊破數 (KILLS)', val: `${data.kills ?? 0} 隻`, col: '#fda4af' },
      { label: '剩餘令咒 (SEALS)', val: `${data.sealsLeft ?? 0} / 3 畫`, col: '#ff6b8b' }
    ];
    const cardW = 410, cardH = 112, gapX = 24, gapY = 18;
    const startX = (W - (cardW * 2 + gapX)) * 0.5;
    const startY = 192;
    statsList.forEach((st, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = startX + col * (cardW + gapX);
      const y = startY + row * (cardH + gapY);
      ctx.fillStyle = 'rgba(8, 18, 44, 0.78)';
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(x, y, cardW, cardH);
      ctx.strokeRect(x, y, cardW, cardH);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '700 14px "Microsoft JhengHei", sans-serif';
      ctx.fillText(st.label, x + cardW * 0.5, y + 36);
      ctx.fillStyle = st.col;
      ctx.font = '900 34px monospace, "Microsoft JhengHei", sans-serif';
      ctx.fillText(st.val, x + cardW * 0.5, y + 84);
    });

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px "Microsoft JhengHei", sans-serif';
    ctx.fillText(
      `歷史最高守護紀錄：WAVE ${data.bestWave ?? data.wave ?? 1} ｜ 最高擊破：${data.bestKills ?? data.kills ?? 0} 隻`,
      W * 0.5,
      476
    );
    ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
    ctx.font = '700 13px monospace';
    ctx.fillText('2018.12.24 - 2026.12.24 // 8TH ANNIVERSARY — MELTRYLLIS CCC ARPG · by zeon1214', W * 0.5, 514);

    const a = document.createElement('a');
    a.download = 'meltryllis_master_defense_record.png';
    a.href = canvas.toDataURL('image/png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    SoundFX.playSkillChime(784, 1568);
  } catch (err) {
    console.error('[downloadMasterDefensePNG] 匯出失敗：', err);
  }
}

let copyMdResetTimer = null;
function copyMasterDefenseShareText(resultData = null, targetBtn = null) {
  const data = resultData || masterDefenseState.lastResultData;
  if (!data) return;
  const diffLabel = getDifficultyDisplayLabel(data.diffId || 'standard', data.diffLabel);
  const curHref = (typeof window !== 'undefined' && window.location && window.location.href) ? window.location.href : '';
  const shareUrl = /^https?:\/\//i.test(curHref) && !/localhost|127\.0\.0\.1/i.test(curHref)
    ? curHref.split('#')[0]
    : 'https://zeon1214-cyber.github.io/';

  const text = [
    '🌺【Meltryllis CCC // 孤挺花的誓言・御主守護戰】戰報！',
    `挑戰難度：${diffLabel}`,
    `守護波次：WAVE ${data.wave ?? 1} ｜ 生存時間：${formatRunDuration(data.elapsedSec)}`,
    `總擊破數：${data.kills ?? 0} 隻 ｜ 剩餘令咒：${data.sealsLeft ?? 0} / 3 畫`,
    `立即遊玩：${shareUrl}`,
    '#Meltryllis #FGO #SERAPH #孤挺花的誓言 #8週年紀念'
  ].join('\n');

  const onCopied = () => {
    SoundFX.playSkillChime(784, 1568);
    const btn = targetBtn || document.getElementById('btn-md-res-copy');
    if (btn) {
      btn.textContent = '✓ 已複製！';
      btn.classList.add('copied');
      if (copyMdResetTimer) clearTimeout(copyMdResetTimer);
      copyMdResetTimer = setTimeout(() => {
        btn.textContent = '📋 複製戰績文案';
        btn.classList.remove('copied');
        copyMdResetTimer = null;
      }, 2000);
    }
  };
  const fallback = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      document.execCommand('copy');
      document.body.removeChild(ta);
      onCopied();
    } catch (e) {}
  };
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).then(onCopied).catch(fallback);
  } else {
    fallback();
  }
}

const btnMdResDownload = document.getElementById('btn-md-res-download');
if (btnMdResDownload) {
  btnMdResDownload.onclick = () => downloadMasterDefensePNG(masterDefenseState.lastResultData);
}
const btnMdResCopy = document.getElementById('btn-md-res-copy');
if (btnMdResCopy) {
  btnMdResCopy.onclick = () => copyMasterDefenseShareText(masterDefenseState.lastResultData, btnMdResCopy);
}
const btnMdResRetry = document.getElementById('btn-md-res-retry');
if (btnMdResRetry) {
  btnMdResRetry.onclick = () => {
    SoundFX.playNoblePhantasm();
    startMasterDefenseMode();
  };
}
const btnMdResTitle = document.getElementById('btn-md-res-title');
if (btnMdResTitle) {
  btnMdResTitle.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    exitMasterDefenseToTitle();
  };
}

// 首頁獨立特殊模式按鈕（直接沿用首頁已選難度啟動 BOSS RUSH / 孤挺花的誓言）
const btnTitleBossRush = document.getElementById('btn-title-boss-rush');
if (btnTitleBossRush) {
  btnTitleBossRush.onclick = () => {
    SoundFX.playNoblePhantasm();
    startBossRushMode();
  };
}
const btnTitleMasterDefense = document.getElementById('btn-title-master-defense');
if (btnTitleMasterDefense) {
  btnTitleMasterDefense.onclick = () => {
    SoundFX.playNoblePhantasm();
    startMasterDefenseMode();
  };
}

function switchAchievementsTab(tabName = 'list') {
  const isRecord = tabName === 'record';
  const isBossRush = tabName === 'bossrush';
  const isDefense = tabName === 'defense';
  const isList = !isRecord && !isBossRush && !isDefense;
  const tabList = document.getElementById('ach-tab-list');
  const tabRecord = document.getElementById('ach-tab-record');
  const tabBr = document.getElementById('ach-tab-bossrush');
  const tabDef = document.getElementById('ach-tab-defense');
  const panelList = document.getElementById('ach-panel-list');
  const panelRecord = document.getElementById('ach-panel-record');
  const panelBr = document.getElementById('ach-panel-bossrush');
  const panelDef = document.getElementById('ach-panel-defense');
  const heading = document.getElementById('ach-modal-heading');

  if (tabList) { tabList.classList.toggle('active', isList); tabList.setAttribute('aria-selected', String(isList)); }
  if (tabRecord) { tabRecord.classList.toggle('active', isRecord); tabRecord.setAttribute('aria-selected', String(isRecord)); }
  if (tabBr) { tabBr.classList.toggle('active', isBossRush); tabBr.setAttribute('aria-selected', String(isBossRush)); }
  if (tabDef) { tabDef.classList.toggle('active', isDefense); tabDef.setAttribute('aria-selected', String(isDefense)); }

  if (panelList) panelList.classList.toggle('active', isList);
  if (panelRecord) panelRecord.classList.toggle('active', isRecord);
  if (panelBr) panelBr.classList.toggle('active', isBossRush);
  if (panelDef) panelDef.classList.toggle('active', isDefense);

  if (heading) {
    heading.textContent = isDefense
      ? 'MASTER DEFENSE // 孤挺花的誓言'
      : (isBossRush ? 'BOSS RUSH // 深海魔神連戰' : (isRecord ? 'CLEAR RECORD // 通關戰績紀錄' : 'ACHIEVEMENTS // 成就系統'));
  }
  if (isRecord) renderAchievementsRunRecord();
  if (isBossRush) renderBossRushTab();
  if (isDefense) renderMasterDefenseTab();
}

const achievementsModalEl = document.getElementById('achievements-modal');
function openAchievementsModal(initialTab = 'list') {
  renderAchievementsModal();
  renderAchievementsRunRecord();
  renderBossRushTab();
  renderMasterDefenseTab();
  switchAchievementsTab(initialTab);
  if (achievementsModalEl) achievementsModalEl.classList.add('show');
}
function closeAchievementsModal() {
  if (achievementsModalEl) achievementsModalEl.classList.remove('show');
}

const achTabListBtn = document.getElementById('ach-tab-list');
if (achTabListBtn) {
  achTabListBtn.onclick = () => {
    SoundFX.playSlash(620, 0.06);
    switchAchievementsTab('list');
  };
}
const achTabRecordBtn = document.getElementById('ach-tab-record');
if (achTabRecordBtn) {
  achTabRecordBtn.onclick = () => {
    SoundFX.playSlash(700, 0.06);
    switchAchievementsTab('record');
  };
}
const achTabBossRushBtn = document.getElementById('ach-tab-bossrush');
if (achTabBossRushBtn) {
  achTabBossRushBtn.onclick = () => {
    SoundFX.playSlash(780, 0.06);
    switchAchievementsTab('bossrush');
  };
}
const achTabDefenseBtn = document.getElementById('ach-tab-defense');
if (achTabDefenseBtn) {
  achTabDefenseBtn.onclick = () => {
    SoundFX.playSlash(820, 0.06);
    switchAchievementsTab('defense');
  };
}

const btnOpenAchievements = document.getElementById('btn-open-achievements');
if (btnOpenAchievements) {
  btnOpenAchievements.onclick = () => {
    SoundFX.playSkillChime(660, 1280);
    openAchievementsModal();
  };
}
const btnCloseAchievements = document.getElementById('btn-close-achievements');
if (btnCloseAchievements) {
  btnCloseAchievements.onclick = () => {
    SoundFX.playSlash(580, 0.08);
    closeAchievementsModal();
  };
}
if (achievementsModalEl) {
  achievementsModalEl.addEventListener('click', (e) => {
    if (e.target === achievementsModalEl) closeAchievementsModal();
  });
}

const btnGallerySummary = document.getElementById('btn-gallery-summary');
if (btnGallerySummary) {
  btnGallerySummary.onclick = () => {
    SoundFX.playSkillChime(660, 1280);
    openRunSummaryModal(lastRunSummary, false);
  };
}
const btnRsDownload = document.getElementById('btn-rs-download');
if (btnRsDownload) {
  btnRsDownload.onclick = () => {
    downloadRunSummaryPNG(lastRunSummary);
  };
}

// 一鍵複製通關分享戰績文案（優先 Clipboard API，自動降級為 textarea fallback）
let copySummaryResetTimer = null;
function copyRunSummaryShareText(summaryData = null, targetBtnEl = null) {
  const data = summaryData || lastRunSummary;
  if (!data) return;
  checkAndUnlockAchievements({ silent: true });

  const diffLabel = getDifficultyDisplayLabel(data.diffId || 'standard', data.diffLabel);
  const timeStr = formatRunDuration(data.elapsedSec);
  const synText = (Array.isArray(data.synergies) && data.synergies.length > 0)
    ? data.synergies.join('、')
    : '無';
  const curHref = (typeof window !== 'undefined' && window.location && window.location.href) ? window.location.href : '';
  const shareUrl = /^https?:\/\//i.test(curHref) && !/localhost|127\.0\.0\.1/i.test(curHref)
    ? curHref.split('#')[0]
    : 'https://zeon1214-cyber.github.io/';
  const achText = `${unlockedAchievements.size} / ${ACHIEVEMENT_DEFS.length}`;

  const shareText = [
    '✨【Meltryllis CCC // SE.RA.PH 3D 網頁 ARPG】通關戰報！',
    `挑戰難度：${diffLabel}`,
    `總耗時：${timeStr} ｜ 總擊破：${data.kills ?? 0} ｜ 極限迴避：${data.perfectDodges ?? 0}`,
    `最高連擊：${data.maxHits ?? 0} Hits ｜ 靈基強化：${data.talentsCount ?? 0} 項 ｜ 通關等級：LV.${data.level ?? 1}`,
    `成就進度：${achText} ｜ 觸發聯動：${synText}`,
    `立即遊玩：${shareUrl}`,
    '#Meltryllis #FGO #SERAPH #8週年紀念'
  ].join('\n');

  const onCopySuccess = () => {
    SoundFX.playSkillChime(784, 1568);
    const btn = targetBtnEl || document.getElementById('btn-rs-copy');
    if (btn) {
      btn.textContent = '✓ 已複製！';
      btn.classList.add('copied');
      if (copySummaryResetTimer) clearTimeout(copySummaryResetTimer);
      copySummaryResetTimer = setTimeout(() => {
        btn.textContent = '📋 複製戰績文案';
        btn.classList.remove('copied');
        copySummaryResetTimer = null;
      }, 2000);
    }
  };

  const fallbackCopy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = shareText;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, shareText.length);
      document.execCommand('copy');
      document.body.removeChild(ta);
      onCopySuccess();
    } catch (e) {
      console.error('[copyRunSummaryShareText] fallback 複製失敗：', e);
    }
  };

  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(shareText).then(onCopySuccess).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
}

const btnRsCopy = document.getElementById('btn-rs-copy');
if (btnRsCopy) {
  btnRsCopy.onclick = () => {
    copyRunSummaryShareText(lastRunSummary);
  };
}
const btnRsAchievements = document.getElementById('btn-rs-achievements');
if (btnRsAchievements) {
  btnRsAchievements.onclick = () => {
    SoundFX.playSkillChime(660, 1280);
    openAchievementsModal();
  };
}
const btnRsOpenGallery = document.getElementById('btn-rs-open-gallery');
if (btnRsOpenGallery) {
  btnRsOpenGallery.onclick = () => {
    SoundFX.playSkillChime(580, 1080);
    closeRunSummaryModal();
    if (!isGalleryOpen()) openGalleryModal();
  };
}
const btnRsClose = document.getElementById('btn-rs-close');
if (btnRsClose) {
  btnRsClose.onclick = () => {
    SoundFX.playSlash(560, 0.08);
    closeRunSummaryModal();
  };
}
const runSummaryModalEl = document.getElementById('run-summary-modal');
if (runSummaryModalEl) {
  runSummaryModalEl.addEventListener('click', (e) => {
    if (e.target === runSummaryModalEl) closeRunSummaryModal();
  });
}
syncGallerySummaryButton();

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (achievementsModalEl && achievementsModalEl.classList.contains('show')) {
      closeAchievementsModal();
    } else if (runSummaryModalEl && runSummaryModalEl.classList.contains('show')) {
      closeRunSummaryModal();
    } else if (authorModalEl && authorModalEl.classList.contains('show')) {
      authorModalEl.classList.remove('show');
    } else if (patchNotesModalEl && patchNotesModalEl.classList.contains('show')) {
      patchNotesModalEl.classList.remove('show');
    } else if (guideModalEl && guideModalEl.classList.contains('show')) {
      guideModalEl.classList.remove('show');
    }
  }
});

const btnGameStart = document.getElementById('btn-game-start');
if (btnGameStart) {
  btnGameStart.onclick = () => {
    // 確保行動裝置按下開始遊戲當下立即解鎖 WebAudio AudioContext
    SoundFX.unlock();
    // 確保在 SE.RA.PH 尚未解鎖時不會誤用鎖定難度開局
    if (getDifficultyConfig().id === 'seraph' && !isSeraphDifficultyUnlocked()) {
      setDifficulty('standard');
      syncSeraphDifficultyLockUI();
    }
    player.revivesRemaining = 1;
    isGameStarted = true;
    clearInterval(titleCarouselTimer);
    document.getElementById('title-screen').classList.add('hidden');
    SoundFX.playNoblePhantasm();
    if (floorState.floor >= 7) {
      startFloor7FinalBattle(() => {
        if (isGameStarted && !isTalentModalOpen && pendingTalentPicks > 0) {
          openTalentSelectionModal();
        }
      });
    } else {
      LocalBGM.playMode('normal', true);
      const startThemeIdx = getThemeIndexForFloor(floorState.floor);
      const afterStartIntro = () => {
        VoiceFX.play('battleStart');
        showBanner('SE.RA.PH // 迷宮探索開始', '往平台深處探索前進，善用 Shift 完美閃避反擊！', 2400, false);
        if (pendingTalentPicks > 0) {
          setTimeout(() => {
            if (isGameStarted && !isTalentModalOpen && pendingTalentPicks > 0) {
              openTalentSelectionModal();
            }
          }, 320);
        }
      };
      playChapterTitleCard(startThemeIdx, { onComplete: afterStartIntro });
    }
  };
}

function getTalentRank(id) {
  return player.talents[id] || 0;
}

function getTotalTalentCount() {
  return Object.values(player.talents).reduce((sum, v) => sum + v, 0);
}

// =========================================================================
// [SYNERGY] 輕量技能聯動加成（〈蒼藍連舞〉＆〈完美流體〉）
// =========================================================================
function getActiveSynergies() {
  const list = [];
  const hasAzureDance = (getTalentRank('skill_q_followup_evolve') > 0 || getTalentRank('skill_r_derive_evolve') > 0) && getTalentRank('cdr_haste') > 0;
  if (hasAzureDance) {
    list.push({
      id: 'azure_dance',
      icon: '💠',
      title: '〈蒼藍連舞〉',
      desc: '持有 Q追擊 / R四連影踢 ＋ 冷卻縮減：所有派生技傷害額外 +15%。'
    });
  }
  const hasPerfectFluid = !!player.unlockedSkills.f && getTalentRank('dodge_swallow_evolve') > 0;
  if (hasPerfectFluid) {
    list.push({
      id: 'perfect_fluid',
      icon: '💧',
      title: '〈完美流體〉',
      desc: '持有 F技能 ＋ 飛燕蹴派生：觸發 PERFECT DODGE 額外回復 15 MP 與 8% NP。'
    });
  }
  return list;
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
  const hasAzureDance = (getTalentRank('skill_q_followup_evolve') > 0 || getTalentRank('skill_r_derive_evolve') > 0) && cdrRank > 0;
  const hasPerfectFluid = !!player.unlockedSkills.f && getTalentRank('dodge_swallow_evolve') > 0;

  const manaLinkOn = !!(masterDefenseState.active && masterDefenseState.manaLinkActive);
  return {
    atkBoostMult: (1 + atkRank * 0.18) * (manaLinkOn ? 1.25 : 1.0),
    reachMult: 1 + reachRank * 0.18,
    cdrMult: Math.pow(0.85, cdrRank) * (manaLinkOn ? 0.70 : 1.0),
    npGainMult: 1.0,
    moveSpeedMult: (1 + balletRank * 0.12) * (manaLinkOn ? 1.14 : 1.0),
    atkSpeedMult: Math.pow(0.90, balletRank) * (manaLinkOn ? 0.82 : 1.0),
    lifestealHit: drainRank * 10,
    lifestealKill: drainRank * 50,
    critChance: 0.12 + critRank * 0.15,
    critDamageMult: 1.65 + critRank * 0.35,
    mpRegen: 9 * (1 + mpRank * 0.40),
    dmgTakenMult: Math.pow(0.90, defRank),
    skillREvolved: getTalentRank('skill_r_evolve') > 0,
    skillFEvolved: getTalentRank('skill_f_evolve') > 0,
    npOverdrive: getTalentRank('np_overdrive') > 0,
    deriveDmgMult: hasAzureDance ? 1.15 : 1.0,
    perfectFluidSynergy: hasPerfectFluid
  };
}

function updateAcquiredTalentsUI() {
  const body = document.getElementById('talent-list-body');
  if (!body) return;
  const rarityOrder = { gold: 0, purple: 1, blue: 2 };
  const owned = TALENT_POOL
    .filter(t => getTalentRank(t.id) > 0)
    .sort((a, b) => (rarityOrder[a.rarity] ?? 9) - (rarityOrder[b.rarity] ?? 9));
  const activeSynergies = getActiveSynergies();

  if (owned.length === 0 && activeSynergies.length === 0) {
    body.innerHTML = '<div class="tl-empty">尚未獲得強化（擊敗中級 BOSS 或魔神柱觸發 3 選 1）</div>';
    return;
  }

  const synergyHtml = activeSynergies.map(s => `
    <div class="tl-item synergy-card">
      <div class="tl-item-top">
        <span>${s.icon} ${s.title}</span>
        <span class="synergy-pill">SYNERGY ACTIVE</span>
      </div>
      <div class="tl-item-desc">${s.desc}</div>
    </div>
  `).join('');

  const ownedHtml = owned.map(t => {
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

  body.innerHTML = synergyHtml + ownedHtml;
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
  if ((bossRushState && bossRushState.active) || (masterDefenseState && masterDefenseState.active)) return;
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
      totalKills: player.kills,
      mobKills: player.mobKills || 0,
      midBossKills: player.midBossKills,
      runElapsedSeconds: Number((player.runElapsedSec || 0).toFixed(2)),
      perfectDodges: player.perfectDodgeCount || 0,
      maxHits: Math.max(player.maxComboCount || 0, player.comboCount || 0),
      npUsedCount: player.npUsedCount || 0,
      eSkillFollowUpHits: player.eSkillFollowUpHits || 0,
      usedFreeRevive: !!player.usedFreeRevive,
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
    player.kills = data.totalKills !== undefined ? (Number(data.totalKills) || 0) : (Number(data.kills) || 0);
    player.mobKills = data.mobKills !== undefined
      ? (Number(data.mobKills) || 0)
      : Math.max(0, player.kills - Math.max(0, floorState.floor - 1));
    player.midBossKills = data.midBossKills || 0;
    player.runElapsedSec = Number(data.runElapsedSeconds ?? data.runElapsedSec ?? 0) || 0;
    player.perfectDodgeCount = Number(data.perfectDodges ?? data.perfectDodgeCount ?? 0) || 0;
    player.maxComboCount = Number(data.maxHits ?? data.maxComboCount ?? 0) || 0;
    player.npUsedCount = Number(data.npUsedCount ?? 0) || 0;
    player.eSkillFollowUpHits = Number(data.eSkillFollowUpHits ?? 0) || 0;
    player.usedFreeRevive = !!data.usedFreeRevive;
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

window.addEventListener('beforeunload', () => {
  if (isGameStarted && !bossRushState.active && !masterDefenseState.active) saveGameProgress();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && isGameStarted && !bossRushState.active && !masterDefenseState.active) saveGameProgress();
});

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

// 金色技能 3 層優先序權重：Tier 1 解鎖新主動技能 (100) > Tier 2 解鎖派生連招 (40) > Tier 3 純數值/效果強化 (10)
const GOLD_TIER1_SKILL_IDS = new Set(['unlock_skill_e', 'unlock_skill_r', 'unlock_skill_f']);
const GOLD_TIER2_DERIVE_IDS = new Set([
  'skill_e_evolve',
  'dodge_swallow_evolve',
  'skill_q_followup_evolve',
  'skill_r_derive_evolve'
]);

function getGoldCardWeight(card) {
  if (!card) return 1;
  if (GOLD_TIER1_SKILL_IDS.has(card.id)) return 100;
  if (GOLD_TIER2_DERIVE_IDS.has(card.id)) return 40;
  return 10;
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
  // 依 3 層優先序加權抽選金卡（Tier 1 主動技 100 : Tier 2 派生技 40 : Tier 3 純效果 10）
  const pickWeightedGold = (arr) => {
    const pool = arr.filter(c => !usedIds.has(c.id));
    if (pool.length === 0) return null;
    let totalW = 0;
    for (let i = 0; i < pool.length; i++) totalW += getGoldCardWeight(pool[i]);
    let roll = Math.random() * totalW;
    for (let i = 0; i < pool.length; i++) {
      roll -= getGoldCardWeight(pool[i]);
      if (roll <= 0) return pool[i];
    }
    return pool[pool.length - 1];
  };

  // 首次擊敗中級 BOSS 時必出「習得技能：E 灼燒臟腑」
  if (forceUnlockE) {
    const unlockE = eligible.find(t => t.id === 'unlock_skill_e');
    tryAdd(unlockE);
  }

  const golds = eligible.filter(t => t.rarity === 'gold');
  const purples = eligible.filter(t => t.rarity === 'purple');
  const blues = eligible.filter(t => t.rarity === 'blue');
  const hasHighTierGold = golds.some(c => !usedIds.has(c.id) && (GOLD_TIER1_SKILL_IDS.has(c.id) || GOLD_TIER2_DERIVE_IDS.has(c.id)));

  // 只要仍有未習得的 Tier 1 主動技能或 Tier 2 派生技，必定優先釋出 1 張加權金卡，確保中前期穩健組建完整操作套組
  if (picks.length === 0 && golds.length > 0 && (hasHighTierGold || Math.random() < 0.82)) {
    tryAdd(pickWeightedGold(golds));
  }
  if (picks.length < 3 && purples.length > 0 && Math.random() < 0.65) {
    tryAdd(pickRandomFrom(purples));
  }
  if (picks.length < 3 && blues.length > 0) {
    tryAdd(pickRandomFrom(blues));
  }

  // 剩餘欄位：若仍有高優先序金卡優先以權重補足，再混合其餘卡片
  while (picks.length < 3) {
    const unusedGolds = golds.filter(c => !usedIds.has(c.id));
    if (unusedGolds.length > 0 && Math.random() < 0.55) {
      tryAdd(pickWeightedGold(unusedGolds));
      continue;
    }
    const remaining = eligible.filter(c => !usedIds.has(c.id));
    if (remaining.length === 0) break;
    tryAdd(remaining[Math.floor(Math.random() * remaining.length)]);
  }

  // 若非強制鎖定第 1 位，微幅打亂顯示順序；若強制包含 E 解鎖卡則保留鮮明位置
  if (!forceUnlockE) {
    picks.sort(() => Math.random() - 0.5);
  }
  return picks.slice(0, 3);
}

function openTalentSelectionModal() {
  if (pendingTalentPicks <= 0) pendingTalentPicks = 1;
  if (!isTalentModalOpen) {
    wasPointerLockedBeforeModal = (document.pointerLockElement === renderer.domElement);
  }
  isTalentModalOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    try { document.exitPointerLock(); } catch (e) {}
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
    card.onclick = (e) => {
      e.stopPropagation();
      selectTalent(t);
    };
    row.appendChild(card);
  });

  document.getElementById('talent-modal').classList.add('show');
}

function selectTalent(talent) {
  if (!talent || !isTalentModalOpen) return;

  try {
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
    checkAndUnlockAchievements();

    SoundFX.playSkillChime(660, 1320);
    const waveColor = talent.rarity === 'gold' ? 0xfbbf24 : (talent.rarity === 'purple' ? 0xc084fc : 0x38bdf8);
    spawnShockwave(player.pos, waveColor, 6.5, 0.5);
    const subLabel = talent.maxRank === 1
      ? 'SPECIAL UNLOCK // 進度已自動存檔'
      : `LV.${player.talents[talent.id]} // 進度已自動存檔`;
    showBanner(`獲得強化：${talent.title}`, subLabel, 2200, false);
    saveGameProgress();
  } catch (err) {
    console.error('[selectTalent] 強化套用異常：', err);
    pendingTalentPicks = Math.max(0, pendingTalentPicks - 1);
  }

  if (pendingTalentPicks > 0) {
    openTalentSelectionModal();
  } else {
    // 確保關閉選單並完整恢復遊戲主迴圈、鍵鼠輸入與自由視角狀態
    const modal = document.getElementById('talent-modal');
    if (modal) modal.classList.remove('show');
    isTalentModalOpen = false;
    isPauseModalOpen = false;
    player.hitStopTimer = 0;
    player.npFreezeTimer = 0;
    if (player.state === 'hurt') player.state = 'idle';
    resetHeldInputs(true);
    try { clock.getDelta(); } catch (e) {}
    if (wasPointerLockedBeforeModal) {
      wasPointerLockedBeforeModal = false;
      try {
        const req = renderer.domElement.requestPointerLock();
        if (req && typeof req.catch === 'function') req.catch(() => {});
      } catch (e) {}
    }
    // Boss Rush 開戰前 3 連抽完成後，立刻啟動計時並召喚 STAGE 1 魔神柱！
    if (bossRushState.active && !bossRushState.timerRunning && bossRushState.stage === 1) {
      bossRushState.timerRunning = true;
      updateBossRushHudUI();
      spawnBossRushCurrentStageBoss();
    }
    // 孤挺花的誓言開戰前 3 連抽完成後，立即啟動御主守護戰 WAVE 1！
    if (masterDefenseState.active && !masterDefenseState.running && masterDefenseState.wave === 1) {
      masterDefenseState.running = true;
      startMasterDefenseWave(1);
      const initName = masterDefenseState.startThemeIdx === 0 ? '廢棄之踵' : '和風電腦都市';
      showMasterDefenseThemeSubBanner(`初始戰場 // ${initName}`, false, 2000);
    }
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

const _enemyHitPosTmp = new THREE.Vector3();
function getEnemyHitPos(en, refPos = player.pos, out = _enemyHitPosTmp) {
  if (en && typeof en.getHitPoint === 'function') {
    return en.getHitPoint(refPos, out);
  }
  return out.copy(en.group.position);
}
function getEnemyDist(en, refPos = player.pos) {
  return refPos.distanceTo(getEnemyHitPos(en, refPos));
}
function getEnemyDist2D(en, refPos = player.pos) {
  const hp = getEnemyHitPos(en, refPos);
  return Math.hypot(refPos.x - hp.x, refPos.z - hp.z);
}

function cycleLockOnTarget() {
  const candidates = enemies
    .filter(en => en.hp > 0 && !(en.dyingTimer > 0) && getEnemyDist(en, player.pos) <= 28)
    .sort((a, b) => getEnemyDist(a, player.pos) - getEnemyDist(b, player.pos));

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
  const focusPos = getEnemyHitPos(target, player.pos, new THREE.Vector3()).add(
    new THREE.Vector3(0, target.kind === 'kiaraBoss' && target.phase === 'PHASE_2_GIANT' ? 2.4 : (target.isBoss ? 2.8 : (target.isMidBoss ? 2.0 : 1.15)), 0)
  );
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
    updateWorldChunks(player.pos.x, player.pos.z, null);
    player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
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
      position: fixed; bottom: 165px; right: 48px; z-index: 150;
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
      <div style="display:flex; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <button id="dev-spawn-chest"
          style="flex:1; min-width:110px; padding:4px 8px; border-radius:4px; border:1px solid #7df9ff; background:#0e3a6e; color:#e0f7ff; font-weight:700; cursor:pointer; font-size:12px;">
          📦 生成數據寶箱
        </button>
        <button id="dev-spawn-sakurabot"
          style="flex:1; min-width:115px; padding:4px 8px; border-radius:4px; border:1px solid #f4a6c5; background:#6b184f; color:#fff0f7; font-weight:700; cursor:pointer; font-size:12px;">
          🤖 生成 Sakura Bot
        </button>
        <button id="dev-spawn-sakurahand"
          style="flex:1; min-width:120px; padding:4px 8px; border-radius:4px; border:1px solid #ffd1e3; background:#7a1c54; color:#ffe6f2; font-weight:700; cursor:pointer; font-size:12px;">
          ✋ 生成 Sakura Hand
        </button>
      </div>
      <div style="display:flex; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <button id="dev-spawn-kiara-p1"
          style="flex:1; min-width:140px; padding:4px 8px; border-radius:4px; border:1px solid #fde047; background:linear-gradient(90deg,#6b1046,#a21caf); color:#fef08a; font-weight:800; cursor:pointer; font-size:12px;">
          🪷 生成殺生院（Phase 1 人型）
        </button>
        <button id="dev-kiara-p2"
          style="flex:1; min-width:155px; padding:4px 8px; border-radius:4px; border:1px solid #fbbf24; background:linear-gradient(90deg,#92400e,#d97706); color:#fffbeb; font-weight:800; cursor:pointer; font-size:12px;">
          ✨ 切換殺生院 Phase 2 巨型演出
        </button>
        <button id="dev-kiara-p1-np"
          style="flex:1; min-width:155px; padding:4px 8px; border-radius:4px; border:1px solid #f472b6; background:linear-gradient(90deg,#4c0519,#9d174d); color:#ffe4f5; font-weight:800; cursor:pointer; font-size:12px;">
          🌸 播放殺生院寶具演出
        </button>
        <button id="dev-unlock-all-cg"
          style="flex:1; min-width:140px; padding:4px 8px; border-radius:4px; border:1px solid #7df9ff; background:linear-gradient(90deg,#0c4a6e,#1d4ed8); color:#e0f7ff; font-weight:800; cursor:pointer; font-size:12px;">
          🖼 一鍵解鎖全部 CG
        </button>
      </div>
      <div style="display:flex; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <button id="dev-preview-epilogue"
          style="flex:1; min-width:165px; padding:4px 8px; border-radius:4px; border:1px solid #f9a8d4; background:linear-gradient(90deg,#831843,#be185d); color:#fff1f2; font-weight:800; cursor:pointer; font-size:12px;">
          🎬 預覽通關後日談輪播
        </button>
        <button id="dev-test-cg14-toast"
          style="flex:1; min-width:165px; padding:4px 8px; border-radius:4px; border:1px solid #ff1e56; background:linear-gradient(90deg,#18020c,#7f1d1d); color:#ffe4e6; font-weight:800; cursor:pointer; font-size:12px;">
          ⚡ 測試 CG14 故障解鎖彈窗
        </button>
      </div>
      <div style="display:flex; gap:6px; margin-bottom:6px; flex-wrap:wrap;">
        <button id="dev-spawn-floor-pillar"
          style="flex:1; min-width:155px; padding:4px 8px; border-radius:4px; border:1px solid #ffd15c; background:linear-gradient(90deg,#451a03,#991b1b); color:#fef3c7; font-weight:800; cursor:pointer; font-size:12px;">
          👁 召喚當層魔神柱（F1~F6）
        </button>
        <button id="dev-toggle-seraph-lock"
          style="flex:1; min-width:165px; padding:4px 8px; border-radius:4px; border:1px solid #f43f5e; background:linear-gradient(90deg,#3b0764,#881337); color:#ffe4e6; font-weight:800; cursor:pointer; font-size:12px;">
          🔓 切換：解鎖 SE.RA.PH 難度
        </button>
        <button id="dev-preview-chapter-card"
          style="flex:1; min-width:170px; padding:4px 8px; border-radius:4px; border:1px solid #38bdf8; background:linear-gradient(90deg,#08152e,#7f1d1d); color:#e0f7ff; font-weight:800; cursor:pointer; font-size:12px;">
          📜 預覽章節標題過場（第1~終幕）
        </button>
      </div>
      <div style="font-size:11px; color:#94a3b8;">
        提示：套用後自動補發對應樓層數之靈基強化 3 選 1 次數，按 GAME START 立即測試
      </div>
    `;
    document.body.appendChild(devPanelEl);

    document.getElementById('dev-spawn-chest').onclick = () => {
      const spot = findLootChestSpot(player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 4.0, 0, Math.cos(player.yaw) * 4.0)));
      spawnDataChest(spot);
      SoundFX.playSkillChime(660, 1320);
      showBanner('DEV: SE.RA.PH 數據寶箱已投放', '靠近發光寶箱即可開啟並抽取記憶碎片', 2000, false);
    };

    document.getElementById('dev-spawn-sakurabot').onclick = () => {
      const fwdX = Math.sin(player.yaw);
      const fwdZ = Math.cos(player.yaw);
      let sx = player.pos.x + fwdX * 7.5;
      let sz = player.pos.z + fwdZ * 7.5;
      if (!isWorldWalkable(sx, sz) || !isPositionClearOfObstacles(sx, sz, 1.3)) {
        for (let a = 0; a < 12; a++) {
          const ang = player.yaw + (a * Math.PI) / 6;
          const tx = player.pos.x + Math.sin(ang) * 6.5;
          const tz = player.pos.z + Math.cos(ang) * 6.5;
          if (isWorldWalkable(tx, tz) && isPositionClearOfObstacles(tx, tz, 1.2)) {
            sx = tx;
            sz = tz;
            break;
          }
        }
      }
      spawnEnemy(sx, sz, false, false, 'sakuraBot');
      SoundFX.playSkillChime(523, 987);
      showBanner('DEV: Sakura Bot (ID: 9939190) 已生成', '可實機測試重裝櫻水壺建模與 7 種動作狀態（IDLE/MOVE/BUFF/HIT/連射/重砲/跳砸）', 2400, false);
    };

    document.getElementById('dev-spawn-sakurahand').onclick = () => {
      // 略向側前方偏移生成，方便與 Sakura Bot 同場測試補血連線與花瓣緩速結界
      const spawnYaw = player.yaw + 0.34;
      let sx = player.pos.x + Math.sin(spawnYaw) * 7.2;
      let sz = player.pos.z + Math.cos(spawnYaw) * 7.2;
      if (!isWorldWalkable(sx, sz) || !isPositionClearOfObstacles(sx, sz, 1.2)) {
        for (let a = 0; a < 12; a++) {
          const ang = player.yaw + (a * Math.PI) / 6;
          const tx = player.pos.x + Math.sin(ang) * 6.2;
          const tz = player.pos.z + Math.cos(ang) * 6.2;
          if (isWorldWalkable(tx, tz) && isPositionClearOfObstacles(tx, tz, 1.1)) {
            sx = tx;
            sz = tz;
            break;
          }
        }
      }
      spawnEnemy(sx, sz, false, false, 'sakuraHand');
      SoundFX.playSkillChime(587, 1174);
      showBanner('DEV: Sakura Hand (ID: 9939200) 已生成', '固定支援控場單位：可測試櫻脈補血連線、花瓣緩速結界、近身震波與近戰打斷', 2500, false);
    };

    document.getElementById('dev-spawn-kiara-p1').onclick = () => {
      let sx = player.pos.x + Math.sin(player.yaw) * 9.0;
      let sz = player.pos.z + Math.cos(player.yaw) * 9.0;
      if (!isWorldWalkable(sx, sz)) {
        sx = player.pos.x + Math.sin(player.yaw) * 5.5;
        sz = player.pos.z + Math.cos(player.yaw) * 5.5;
      }
      spawnKiaraBoss(sx, sz, player.pos);
    };

    document.getElementById('dev-kiara-p2').onclick = () => {
      triggerActiveKiaraPhase2(player.pos, (s) => { camState.shake = s; });
    };

    document.getElementById('dev-kiara-p1-np').onclick = () => {
      if (player.pos.y > 25) {
        const safePos = getCurrentPlatformSpawnPos();
        player.pos.copy(safePos);
        melt.root.position.copy(safePos);
      }
      triggerKiaraPhase1NP(player.pos, (s) => { camState.shake = s; });
    };

    document.getElementById('dev-unlock-all-cg').onclick = () => {
      unlockAllCGs();
      const prog = getGalleryProgress();
      SoundFX.playSkillChime(660, 1568);
      showBanner('DEV: 記憶相簿全解鎖完成', `已解鎖全部 ${prog.unlocked} / ${prog.total} 張記憶 CG（按 [G] 或開啟相簿即可鑑賞）`, 2600, false);
    };

    document.getElementById('dev-preview-epilogue').onclick = () => {
      startEpilogueCarousel({ previewAll: true, returnToGallery: false });
    };

    document.getElementById('dev-test-cg14-toast').onclick = () => {
      const cg09 = GALLERY_CGS.find(c => c.id === 'cg_09');
      const cg14 = GALLERY_CGS.find(c => c.id === 'cg_14');
      if (cg09) showMemoryUnlockToast(cg09, 'EPILOGUE 01 // 櫻粉金掃光解鎖彈窗預覽');
      if (cg14) showMemoryUnlockToast(cg14, 'SECRET // ALTER 反轉故障與斜切速度線特效預覽');
    };

    document.getElementById('dev-spawn-floor-pillar').onclick = () => {
      const targetF = Math.min(6, Math.max(1, parseInt(document.getElementById('dev-floor-input').value, 10) || floorState.floor));
      floorState.floor = targetF;
      applyFloorTheme(targetF);
      syncThemeButtonLabel();
      document.getElementById('floor-title').textContent = `FLOOR - ${String(targetF).padStart(2, '0')}`;
      clearBlackHoles();
      clearBossWarnings(true);
      for (let k = enemies.length - 1; k >= 0; k--) {
        if (enemies[k].isBoss || enemies[k].kind === 'demonScale') {
          scene.remove(enemies[k].group);
          enemies.splice(k, 1);
        }
      }
      let sx = player.pos.x + Math.sin(player.yaw) * 10.5;
      let sz = player.pos.z + Math.cos(player.yaw) * 10.5;
      if (!isWorldWalkable(sx, sz)) {
        sx = player.pos.x + Math.sin(player.yaw) * 6.0;
        sz = player.pos.z + Math.cos(player.yaw) * 6.0;
      }
      floorState.bossSpawned = true;
      floorState.bossDefeated = false;
      spawnEnemy(sx, sz, true, false);
    };

    document.getElementById('dev-toggle-seraph-lock').onclick = () => {
      const nextState = !isSeraphDifficultyUnlocked();
      setSeraphDifficultyUnlocked(nextState);
      SoundFX.playSkillChime(nextState ? 784 : 330, nextState ? 1568 : 220);
      showBanner(
        nextState ? 'DEV: 已解鎖 SE.RA.PH 難度' : 'DEV: 已重設鎖定 SE.RA.PH 難度',
        nextState ? '現在可於標題畫面選擇 [SE.RA.PH // 櫻之深淵]' : '標題畫面已恢復為「需通關一次基本難度解鎖」鎖定狀態',
        2200,
        false
      );
    };
    document.getElementById('dev-preview-chapter-card').onclick = () => {
      const idx = devChapterPreviewIdx;
      devChapterPreviewIdx = (devChapterPreviewIdx + 1) % CHAPTER_TITLE_CARDS.length;
      playChapterTitleCard(idx, { force: true });
    };
    syncSeraphDifficultyLockUI();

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
      if (isGameStarted) {
        if (targetFloor === 7) {
          startFloor7FinalBattle(() => {
            if (!isTalentModalOpen && pendingTalentPicks > 0) openTalentSelectionModal();
          });
        } else if (!isTalentModalOpen) {
          openTalentSelectionModal();
        }
      }
    };
  }
  // 開啟 DEV MODE 時才顯示 FPS 計數器（桌機與手機通用規則）
  document.body.classList.add('dev-mode-open');
  if (IS_MOBILE_TOUCH) {
    // 行動裝置預設以頂部精簡按鈕收合 DEV MODE 面板，避免遮擋右側虛擬按鍵群
    devPanelEl.style.display = 'none';
    const mobDevToggle = document.getElementById('mobile-dev-toggle');
    if (mobDevToggle) {
      mobDevToggle.style.display = 'inline-flex';
      mobDevToggle.onclick = () => {
        const isVis = devPanelEl.style.display === 'block';
        devPanelEl.style.display = isVis ? 'none' : 'block';
        mobDevToggle.textContent = isVis ? '⚙ DEV' : '✕ 收合 DEV';
        SoundFX.playSlash(620, 0.06);
      };
    }
  } else {
    devPanelEl.style.display = 'block';
  }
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

function pressShiftControl() {
  if (!shiftState.down) {
    shiftState.down = true;
    shiftState.holdTime = 0;
    if (!IS_MOBILE_TOUCH || !shiftState.autoSlideActive) {
      shiftState.isSkating = false;
    }
    // 按下瞬間即開啟極限閃避反應窗，確保點按閃避零延遲、長按轉滑冰不耗冷卻
    if (player.dashCooldown <= 0 && !isBusy(true)) {
      shiftState.earlyDodgeTimer = 0.20;
    }
  }
}

function releaseShiftControl() {
  if (!shiftState.down) return;
  const wasTap = shiftState.holdTime <= 0.18 && !shiftState.isSkating;
  const joyMag = IS_MOBILE_TOUCH ? Math.hypot(touchMoveState.inX, touchMoveState.inZ) : 0;
  shiftState.down = false;
  shiftState.holdTime = 0;
  if (IS_MOBILE_TOUCH && joyMag > 0.15) {
    // 行動版「自動維持滑行（Auto-Slide）」：放開 Shift 後只要左搖桿仍在推動（> 0.15），即自動維持滑行解放右手
    shiftState.autoSlideActive = true;
    if (!wasTap) {
      shiftState.isSkating = true;
    }
  } else {
    shiftState.isSkating = false;
    shiftState.autoSlideActive = false;
  }
  if (wasTap && isGameStarted && !isAnyOverlayModalOpen()) {
    startDash();
  }
}

function applySkillQCooldownOnce(qd) {
  if (qd && qd.cdApplied) return;
  if (qd) qd.cdApplied = true;
  const stats = getComputedStats();
  player.cooldowns.q = 5.0 * stats.cdrMult;
}

function releaseSkillQStance() {
  isHoldingQ = false;
  // 靈基 1 長按 [Q] 蓄力：放開 Q 立即收勢釋放「側踢 → 前翻下劈」兩段基礎斬擊，並於此時才開始計算冷卻 CD
  if (
    player.state === 'skillQ' && player.ascension === 1 &&
    player.skillQ_data && player.skillQ_data.phase === 'stance'
  ) {
    const qd = player.skillQ_data;
    applySkillQCooldownOnce(qd);
    qd.phase = 'attack';
    qd.attackTimer = 0;
    qd.attackDur = 1.50;
    melt.tips.shieldAura.visible = (player.buffTimer > 0 && player.buffType === 'shield');
  }
}

window.addEventListener('keydown', e => {
  if (isGalleryOpen()) return;
  if (e.key === 'Escape') {
    if (isCommandSealModalOpen) {
      closeCommandSealModal();
      return;
    }
    if (isChapterCardOpen) {
      if (performance.now() - chapterCardOpenedAt >= 260) closeChapterTitleCard(true);
      return;
    }
    if (document.pointerLockElement === renderer.domElement) return;
    if (isAudioModalOpen) {
      isAudioModalOpen = false;
      document.getElementById('audio-modal').classList.remove('show');
      return;
    }
    if (isPauseModalOpen) {
      closePauseModal();
      return;
    }
    if (isGameStarted && !isTalentModalOpen && !isReviveModalOpen && !isDefeatModalOpen && !isEndingSequenceOpen) {
      openPauseModal();
      return;
    }
  }
  if (isCommandSealModalOpen) {
    const ck = e.key.toLowerCase();
    if (ck === '1') { e.preventDefault(); useCommandSeal('np'); }
    else if (ck === '2') { e.preventDefault(); useCommandSeal('heal'); }
    else if (ck === 'g') { e.preventDefault(); closeCommandSealModal(); }
    return;
  }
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
  if (!isGameStarted || isAnyOverlayModalOpen() || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 || player.kiaraNpLockTimer > 0) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    cycleLockOnTarget();
    return;
  }
  const k = e.key.toLowerCase();
  const isQKey = k === 'q' || e.code === 'KeyQ';
  keys[k] = true;
  if (isQKey) keys['q'] = true;
  if (k === 'shift' && !e.repeat) {
    pressShiftControl();
  }
  if (isQKey && !e.repeat) {
    isHoldingQ = true;
    triggerSkillQ();
  }
  if (k === 'e') triggerSkillE();
  if (k === 'r') triggerSkillR();
  if (k === 'f') triggerSkillF();
  if (k === 'c') toggleInspectCamera();
  if (k === 'v') toggleFreeMouseLook();
  if (k === 'g') {
    if (masterDefenseState.active) {
      openCommandSealModal();
    } else {
      SoundFX.playSkillChime(580, 1080);
      openGalleryModal();
    }
  }
  if (e.code === 'Space') { e.preventDefault(); triggerNoblePhantasm(); }
  if (k === '1') switchAscension(1, true);
  if (k === '3') switchAscension(3, true);
  if (k === 'm') SoundFX.toggleMute();
});
window.addEventListener('keyup', e => {
  const k = e.key.toLowerCase();
  const isQKey = k === 'q' || e.code === 'KeyQ';
  keys[k] = false;
  if (isQKey) {
    keys['q'] = false;
    releaseSkillQStance();
  }
  if (k === 'shift') releaseShiftControl();
});

// =========================================================================
// [MOBILE TOUCH ADAPTER] 手機橫向多點觸控（左搖桿＋右扇形技能鍵＋空白滑動轉視角＋全螢幕＋音訊解鎖）
// =========================================================================
(function initMobileTouchAdapter() {
  // 首次任意觸控／點擊即解鎖 WebAudio AudioContext，確保手機端音效與語音正常發聲
  const onFirstUserUnlock = () => {
    SoundFX.unlock();
    if (LocalBGM.mode === 'title' && LocalBGM.audio.paused) {
      LocalBGM.playMode('title', false);
    }
  };
  window.addEventListener('touchstart', onFirstUserUnlock, { passive: true, once: true });
  window.addEventListener('pointerdown', onFirstUserUnlock, { passive: true, once: true });

  // 行動版全螢幕按鈕（首頁＋左上角 HUD）
  const toggleFullscreen = () => {
    SoundFX.unlock();
    const docEl = document.documentElement;
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    try {
      if (!isFs) {
        if (docEl.requestFullscreen) docEl.requestFullscreen().catch(() => {});
        else if (docEl.webkitRequestFullscreen) docEl.webkitRequestFullscreen();
      } else {
        if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
    } catch (e) {}
  };
  const syncFsLabels = () => {
    const isFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const label = isFs ? '⛶ 退出全螢幕' : '⛶ 全螢幕';
    const b1 = document.getElementById('btn-title-fullscreen');
    const b2 = document.getElementById('btn-hud-fullscreen');
    const b3 = document.getElementById('btn-pause-fullscreen');
    if (b1) b1.textContent = label;
    if (b2) b2.textContent = label;
    if (b3) b3.textContent = label;
  };
  const btnTitleFs = document.getElementById('btn-title-fullscreen');
  const btnHudFs = document.getElementById('btn-hud-fullscreen');
  const btnPauseFs = document.getElementById('btn-pause-fullscreen');
  if (btnTitleFs) btnTitleFs.onclick = toggleFullscreen;
  if (btnHudFs) btnHudFs.onclick = toggleFullscreen;
  if (btnPauseFs) btnPauseFs.onclick = toggleFullscreen;
  document.addEventListener('fullscreenchange', syncFsLabels);
  document.addEventListener('webkitfullscreenchange', syncFsLabels);

  // 行動版精簡左上角 ☰ 選單按鈕 ＋ 左上角「靈基 1 ⇄ 3」快捷膠囊切換鍵 ＋ 暫停選單收合工具列綁定
  const btnMobAscToggle = document.getElementById('btn-mobile-asc-toggle');
  if (btnMobAscToggle) {
    btnMobAscToggle.onclick = (e) => {
      e.stopPropagation();
      SoundFX.unlock();
      if (!isGameStarted || isAnyOverlayModalOpen()) return;
      switchAscension(player.ascension === 1 ? 3 : 1, true);
    };
  }
  const btnMobMenu = document.getElementById('btn-mobile-menu');
  if (btnMobMenu) {
    btnMobMenu.onclick = (e) => {
      e.stopPropagation();
      SoundFX.playSlash(580, 0.08);
      openPauseModal();
    };
  }
  const btnPauseAsc1 = document.getElementById('btn-pause-asc1');
  if (btnPauseAsc1) {
    btnPauseAsc1.onclick = () => {
      closePauseModal();
      switchAscension(1, true);
    };
  }
  const btnPauseAsc3 = document.getElementById('btn-pause-asc3');
  if (btnPauseAsc3) {
    btnPauseAsc3.onclick = () => {
      closePauseModal();
      switchAscension(3, true);
    };
  }
  const btnPauseTheme = document.getElementById('btn-pause-theme');
  if (btnPauseTheme) {
    btnPauseTheme.onclick = () => {
      const origThemeBtn = document.getElementById('btn-cycle-theme');
      if (origThemeBtn) origThemeBtn.click();
      syncMobilePauseTools();
    };
  }
  const btnPauseBgmNext = document.getElementById('btn-pause-bgm-next');
  if (btnPauseBgmNext) {
    btnPauseBgmNext.onclick = () => {
      LocalBGM.next();
      SoundFX.playSlash(640, 0.06);
    };
  }
  const btnPauseTalents = document.getElementById('btn-pause-talents');
  const pauseTalentDrawer = document.getElementById('pause-talent-drawer');
  if (btnPauseTalents && pauseTalentDrawer) {
    btnPauseTalents.onclick = () => {
      syncMobilePauseTools();
      pauseTalentDrawer.classList.toggle('open');
      SoundFX.playSlash(600, 0.06);
    };
  }
  const btnPauseReset = document.getElementById('btn-pause-reset');
  if (btnPauseReset) {
    btnPauseReset.onclick = () => {
      closePauseModal();
      const origReset = document.getElementById('btn-reset-save');
      if (origReset) origReset.click();
    };
  }

  if (!IS_MOBILE_TOUCH) return;

  const canAcceptCombatTouch = () => (
    isGameStarted && !isAnyOverlayModalOpen() &&
    player.dyingTimer <= 0 && player.respawnHoldTimer <= 0 &&
    player.stunTimer <= 0 && player.kiaraNpLockTimer <= 0
  );

  // 1. 左側 360° 虛擬搖桿（支援單指鎖定 touch.identifier，不干擾右側按鍵）
  const joyZone = document.getElementById('touch-joystick-zone');
  const joyBase = document.getElementById('touch-joystick-base');
  const joyKnob = document.getElementById('touch-joystick-knob');
  if (joyZone && joyBase && joyKnob) {
    let joyCenterX = 0;
    let joyCenterY = 0;
    const maxRadius = 46;

    const updateJoyFromPoint = (clientX, clientY) => {
      const dx = clientX - joyCenterX;
      const dy = clientY - joyCenterY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(maxRadius, dist);
      const nx = dist > 0.001 ? (dx / dist) * (clamped / maxRadius) : 0;
      const ny = dist > 0.001 ? (dy / dist) * (clamped / maxRadius) : 0;
      const px = nx * maxRadius;
      const py = ny * maxRadius;
      joyKnob.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
      // 對應主迴圈向量定義：W(前) 為 inZ=+1、A(左) 為 inX=+1、D(右) 為 inX=-1
      if (Math.hypot(nx, ny) < 0.12) {
        touchMoveState.inX = 0;
        touchMoveState.inZ = 0;
      } else {
        touchMoveState.inX = -nx;
        touchMoveState.inZ = -ny;
      }
    };

    joyZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      SoundFX.unlock();
      if (touchMoveState.touchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      const rect = joyBase.getBoundingClientRect();
      joyCenterX = rect.left + rect.width * 0.5;
      joyCenterY = rect.top + rect.height * 0.5;
      touchMoveState.touchId = t.identifier;
      updateJoyFromPoint(t.clientX, t.clientY);
    }, { passive: false });

    joyZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      if (touchMoveState.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === touchMoveState.touchId) {
          updateJoyFromPoint(t.clientX, t.clientY);
          break;
        }
      }
    }, { passive: false });

    const endJoy = (e) => {
      if (touchMoveState.touchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === touchMoveState.touchId) {
          touchMoveState.touchId = null;
          touchMoveState.inX = 0;
          touchMoveState.inZ = 0;
          joyKnob.style.transform = 'translate3d(0, 0, 0)';
          break;
        }
      }
    };
    joyZone.addEventListener('touchend', endJoy, { passive: false });
    joyZone.addEventListener('touchcancel', endJoy, { passive: false });
  }

  // 2. 右側扇形觸控按鈕綁定工具（獨立追蹤每顆按鍵的 touch.identifier，原生多點觸控）
  const bindTouchButton = (id, onDown, onUp = null) => {
    const el = document.getElementById(id);
    if (!el) return;
    let activeTouchId = null;
    el.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      SoundFX.unlock();
      const t = e.changedTouches[0];
      if (!t || activeTouchId !== null) return;
      activeTouchId = t.identifier;
      el.classList.add('pressed');
      if (canAcceptCombatTouch() && onDown) onDown();
    }, { passive: false });

    const handleEnd = (e) => {
      if (activeTouchId === null) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (e.changedTouches[i].identifier === activeTouchId) {
          e.preventDefault();
          e.stopPropagation();
          activeTouchId = null;
          el.classList.remove('pressed');
          if (onUp) onUp();
          break;
        }
      }
    };
    el.addEventListener('touchend', handleEnd, { passive: false });
    el.addEventListener('touchcancel', handleEnd, { passive: false });
  };

  // 主攻大鍵 ATK（長按連續 4 段連擊，對應滑鼠左鍵）
  bindTouchButton('touch-btn-atk', () => {
    isLeftMouseDown = true;
    triggerNormalAttack();
  }, () => {
    isLeftMouseDown = false;
  });

  // Q 技能：支援長按蓄力（touchstart 設定共用 isHoldingQ 開始靈基 1 蓄力架勢、touchend/touchcancel 放開釋放斬擊並結算 CD）
  bindTouchButton('touch-btn-q', () => {
    isHoldingQ = true;
    triggerSkillQ();
  }, () => {
    releaseSkillQStance();
  });

  bindTouchButton('touch-btn-e', () => triggerSkillE());
  bindTouchButton('touch-btn-r', () => triggerSkillR());
  bindTouchButton('touch-btn-f', () => triggerSkillF());
  bindTouchButton('touch-btn-np', () => triggerNoblePhantasm());

  // Shift 閃避／長按花式滑行
  bindTouchButton('touch-btn-shift', () => {
    pressShiftControl();
  }, () => {
    releaseShiftControl();
  });

  // 2.5 右側精簡鏡頭輔助鍵：自動鎖定／自由視角切換 ＋ ↻ 視角回正
  const btnAutoLock = document.getElementById('touch-btn-autolock');
  const lblAutoLock = document.getElementById('touch-lbl-autolock');
  if (btnAutoLock) {
    btnAutoLock.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      SoundFX.unlock();
      btnAutoLock.classList.add('pressed');
      mobileCamState.autoLockEnabled = !mobileCamState.autoLockEnabled;
      btnAutoLock.classList.toggle('active', mobileCamState.autoLockEnabled);
      if (lblAutoLock) lblAutoLock.textContent = mobileCamState.autoLockEnabled ? '鎖定' : '自由';
      if (!mobileCamState.autoLockEnabled) {
        player.lockedTarget = null;
        SoundFX.playSlash(440, 0.06);
        showBanner('自由視角模式', '已解除自動鎖定，方便跑圖探索與尋找樓梯', 1400, false);
      } else {
        mobileCamState.manualHoldTimer = 0;
        SoundFX.playSkillChime(620, 1040);
        showBanner('自動鎖定已開啟', '鏡頭將自動追蹤最近敵人或 BOSS', 1400, false);
      }
    }, { passive: false });
    const endLockBtn = () => btnAutoLock.classList.remove('pressed');
    btnAutoLock.addEventListener('touchend', endLockBtn, { passive: true });
    btnAutoLock.addEventListener('touchcancel', endLockBtn, { passive: true });
  }

  const btnRecenter = document.getElementById('touch-btn-recenter');
  if (btnRecenter) {
    btnRecenter.addEventListener('touchstart', (e) => {
      e.preventDefault();
      e.stopPropagation();
      SoundFX.unlock();
      btnRecenter.classList.add('pressed');
      mobileCamState.recenterTimer = 0.36;
      mobileCamState.manualHoldTimer = 0.45;
      SoundFX.playSlash(720, 0.06);
    }, { passive: false });
    const endRecenterBtn = () => btnRecenter.classList.remove('pressed');
    btnRecenter.addEventListener('touchend', endRecenterBtn, { passive: true });
    btnRecenter.addEventListener('touchcancel', endRecenterBtn, { passive: true });
  }

  // 3. 螢幕空白處單指滑動微調視角（僅監聽畫布本身，不干擾搖桿與按鍵）
  renderer.domElement.addEventListener('touchstart', (e) => {
    if (!isGameStarted || isAnyOverlayModalOpen() || player.state === 'npMeltout') return;
    if (mobileCamState.touchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    e.preventDefault();
    mobileCamState.touchId = t.identifier;
    mobileCamState.lastX = t.clientX;
    mobileCamState.lastY = t.clientY;
    mobileCamState.manualHoldTimer = 1.25;
  }, { passive: false });

  renderer.domElement.addEventListener('touchmove', (e) => {
    if (mobileCamState.touchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === mobileCamState.touchId) {
        e.preventDefault();
        const dx = t.clientX - mobileCamState.lastX;
        const dy = t.clientY - mobileCamState.lastY;
        camState.yaw -= dx * 0.0068;
        camState.pitch = Math.max(-CAM_MAX_UPWARD_PITCH, Math.min(1.12, camState.pitch + dy * 0.0052));
        mobileCamState.lastX = t.clientX;
        mobileCamState.lastY = t.clientY;
        mobileCamState.manualHoldTimer = 1.25;
        break;
      }
    }
  }, { passive: false });

  const endCamTouch = (e) => {
    if (mobileCamState.touchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === mobileCamState.touchId) {
        mobileCamState.touchId = null;
        break;
      }
    }
  };
  renderer.domElement.addEventListener('touchend', endCamTouch, { passive: true });
  renderer.domElement.addEventListener('touchcancel', endCamTouch, { passive: true });
})();

window.addEventListener('mousedown', e => {
  if (!isGameStarted || isAnyOverlayModalOpen() || player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 || player.kiaraNpLockTimer > 0) return;
  if (e.target.tagName === 'BUTTON' || e.target.closest('#mobile-touch-controls') || e.target.closest('#mobile-dev-toggle') || e.target.closest('.talent-card') || e.target.closest('#audio-modal') || e.target.closest('#talent-summary-wrap') || e.target.closest('#pause-modal') || e.target.closest('#gallery-modal') || e.target.closest('#cg-lightbox')) return;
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
  if (!isGameStarted || isAnyOverlayModalOpen() || player.state === 'npMeltout') return;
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
  resetHeldInputs();
});
window.addEventListener('contextmenu', e => e.preventDefault());
window.addEventListener('wheel', e => {
  if (!isGameStarted || isAnyOverlayModalOpen() || player.state === 'npMeltout') return;
  camState.distance = Math.max(1.5, Math.min(24.0, camState.distance + e.deltaY * 0.008));
});

// 支援「動作取消（Action Cancel）」：allowCancelAttack = true 時可中斷普攻直接施放技能
function isBusy(allowCancelAttack = false) {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 || player.kiaraNpLockTimer > 0) return true;
  if (
    player.state === 'npMeltout' || player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' || player.state === 'hurt' || player.state === 'ascSwitch' ||
    player.state === 'dodgeBackflip'
  ) return true;
  if (player.state.startsWith('skill') || player.state === 'dash') return true;
  if (!allowCancelAttack && player.state.startsWith('attack')) return true;
  return false;
}

function findNearestAliveEnemy(fromPos, maxRange = 18.0) {
  let nearest = null;
  let minDist = maxRange;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (en.hp <= 0 || en.dyingTimer > 0) continue;
    const d = getEnemyDist(en, fromPos);
    if (d < minDist) { minDist = d; nearest = en; }
  }
  return nearest;
}

function autoFaceTarget(maxRange = 7.0) {
  if (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0)) {
    const hp = getEnemyHitPos(player.lockedTarget, player.pos);
    player.yaw = Math.atan2(hp.x - player.pos.x, hp.z - player.pos.z);
    return;
  }

  const nearest = findNearestAliveEnemy(player.pos, maxRange);
  if (nearest) {
    const hp = getEnemyHitPos(nearest, player.pos);
    player.yaw = Math.atan2(hp.x - player.pos.x, hp.z - player.pos.z);
  }
}

function applyPlayerStun(duration = 1.35) {
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 ||
    player.invulnTimer > 0 || player.state === 'ascSwitch' ||
    player.state === 'npMeltout' || player.state === 'dash' ||
    player.state === 'perfectDodge' || player.state === 'perfectCounter' ||
    player.state === 'skillQ' || player.state === 'skillQ_follow' ||
    player.state === 'skillR_follow' || player.state === 'dodgeBackflip'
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

function takePlayerDamage(amount, sourcePos = null, options = null) {
  const isDot = !!(options && options.isDot);
  // [靈基 1 魔劍吉賽爾] 長按 Q 蓄力反擊架勢期間受擊 -> 立即格擋免傷、依蓄力倍率 (1.0x~1.8x) 施放「側踢 → 前翻下劈」，結束後開放 [Q] 追擊重劈派生！
  if (
    !isDot && player.state === 'skillQ' && player.ascension === 1 &&
    player.skillQ_data && player.skillQ_data.phase === 'stance'
  ) {
    const qd = player.skillQ_data;
    const ratio = Math.max(0, Math.min(1, qd.chargeRatio));
    applySkillQCooldownOnce(qd);
    qd.phase = 'attack';
    qd.countered = true;
    qd.counterMult = 1.0 + 0.8 * ratio;
    qd.perfectCounter = ratio >= 0.80;
    qd.attackTimer = 0;
    qd.attackDur = 1.50;
    qd.sweepDone = false;
    qd.slamDone = false;
    melt.tips.shieldAura.visible = (player.buffTimer > 0 && player.buffType === 'shield');

    if (sourcePos) {
      const dx = sourcePos.x - player.pos.x;
      const dz = sourcePos.z - player.pos.z;
      if (dx * dx + dz * dz > 0.04) player.yaw = Math.atan2(dx, dz);
    } else {
      autoFaceTarget(12.0);
    }

    if (qd.perfectCounter) {
      player.hitStopTimer = 0.08;
      camState.shake = 0.44;
      SoundFX.playSkillChime(1046, 2093);
      spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.25, 0)), 0xfde047, 6.4, 0.55);
      spawnShockwave(player.pos, 0xfde047, 7.2, 0.42);
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 22, 0xfef08a, 8, 6);
      spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.65, 0)), 'PERFECT COUNTER!', '#fde047', true);
      const qSub = getTalentRank('skill_q_followup_evolve') > 0
        ? `極限蓄力反擊（${qd.counterMult.toFixed(2)}x）// 結束後可按 [Q] 發動追擊下劈！`
        : `極限蓄力反擊（${qd.counterMult.toFixed(2)}x）// 魔劍吉賽爾雙段重斬！`;
      showBanner('PERFECT COUNTER!', qSub, 1750, false);
    } else {
      camState.shake = 0.30;
      SoundFX.playSkillChime(880, 1760);
      spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0x7df9ff, 5.0, 0.46);
      spawnShockwave(player.pos, 0x7df9ff, 5.8, 0.36);
      spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.50, 0)), `COUNTER ${qd.counterMult.toFixed(2)}x`, '#7df9ff', true);
      const qSub = getTalentRank('skill_q_followup_evolve') > 0
        ? `防禦成功（${qd.counterMult.toFixed(2)}x）// 結束後可按 [Q] 發動追擊下劈！`
        : `防禦成功（${qd.counterMult.toFixed(2)}x）// 魔劍吉賽爾反擊！`;
      showBanner('魔劍反擊！', qSub, 1500, false);
    }
    return;
  }

  // [靈基 3 黑天鵝旋轉] 貼敵旋轉期間受擊 -> 免疫傷害並自動取消中斷至後跳、賦予 0.6s 無敵幀（若已習得四連影踢強化則立即開放 1.8s 派生！）
  if (
    !isDot && player.state === 'skillR' && player.ascension === 3 &&
    player.skillR_data && !player.skillR_data.autoEvaded &&
    player.stateTimer < player.stateDuration * 0.80
  ) {
    const rd = player.skillR_data;
    rd.autoEvaded = true;
    rd.endingDone = true;
    player.stateTimer = player.stateDuration * 0.80;
    player.invulnTimer = Math.max(player.invulnTimer, 0.60);
    if (getTalentRank('skill_r_derive_evolve') > 0) {
      player.skillRComboTimer = 1.80;
    }
    camState.shake = 0.22;
    SoundFX.playSkillChime(920, 1680);
    melt.root.position.copy(player.pos);
    melt.root.rotation.y = player.yaw;
    melt.spawnAfterimage(scene, 0x7df9ff, 0.36);
    spawnShockwave(player.pos, 0x7df9ff, 5.4, 0.35);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 14, 0xe0f7ff, 7, 5);
    spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.50, 0)), 'AUTO EVADE', '#7df9ff', true);
    return;
  }

  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 ||
    (!isDot && player.invulnTimer > 0) || player.state === 'ascSwitch' ||
    player.state === 'npMeltout' || player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' || (!isDot && player.state === 'skillQ') ||
    (!isDot && player.state === 'skillQ_follow') ||
    (!isDot && player.state === 'skillR_follow') ||
    (!isDot && player.state === 'dodgeBackflip' && player.stateTimer < 1.46)
  ) return;

  // 在滑步、寬裕判定窗或點按 Shift 瞬間閃避攻擊 -> 觸發【完美閃避】（持續地面侵蝕 DoT 不觸發）
  if (player.state === 'dash' || (!isDot && (player.dodgeWindowTimer > 0 || shiftState.earlyDodgeTimer > 0))) {
    if (isDot) return;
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
      player.perfectDodgeCount = (player.perfectDodgeCount || 0) + 1;
      if (bossRushState.active) {
        bossRushState.perfectDodges++;
      } else if (player.perfectDodgeCount >= 10) {
        checkAndUnlockAchievements();
      }
      player.np = Math.min(100, player.np + 18);
      SoundFX.playSkillChime(880, 1760);
      spawnShockwave(player.pos, 0x80f4ff, 7.5, 0.5);
      spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, 0x80f4ff, 8, 5);
      // 技能聯動〈完美流體〉：同時持有 F 技能 ＋ 飛燕蹴派生時，PERFECT DODGE 額外回復 15 MP 與 8% NP
      const pdStats = getComputedStats();
      if (pdStats.perfectFluidSynergy) {
        player.mp = Math.min(player.maxMp, player.mp + 15);
        player.np = Math.min(100, player.np + 8);
        spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.9, 0)), 'SYNERGY +15MP +8%NP', '#fde047', true);
      }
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
  if (!isDot) camState.shake = 0.24;
  spawnDamageNumber(player.pos, `-${finalDmg}`, isDot ? '#f472b6' : '#ff4d6d', false);

  if (player.hp > 0 && !isDot) {
    VoiceFX.play('hurt', false);
    // 短暫受擊無敵幀與閃爍回饋
    player.invulnTimer = 0.55;
    player.hurtFlashTimer = 0.55;

    // 附帶暈眩效果之攻擊（如「獸的權能」未以 Shift 閃避時附加 1.5 秒暈眩與紫金星環提示）
    if (options && options.stunDuration > 0) {
      player.stunTimer = Math.max(player.stunTimer, options.stunDuration);
      player.state = 'stunned';
      player.stateTimer = 0;
      isLeftMouseDown = false;
      melt.tips.stunAura.visible = true;
      spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 0.65, 0)), 'STUNNED!', '#e879f9', true);
    }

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
    if (enemies.some(e => e.kind === 'kiaraBoss' && e.hp > 0)) {
      playKiaraVoice('kill_player');
    }
    showBanner('英靈退去', 'SAINT GRAPH COLLAPSE // 靈基解體中...', 2800, true);
  }
}

function damageEnemy(en, baseDmg, pushVec, color = '#80f4ff', forceCrit = false, npGain = 5, isMelee = true) {
  if (en.hp <= 0 || en.dyingTimer > 0) return;

  // 殺生院 70% 鎖血詠唱無敵 或 多血條 BOSS（殺生院／Floor 6 強化魔神柱）Break 轉場瞬間無敵防護
  if ((en.kind === 'kiaraBoss' && en.npHpLocked) || en.breakInvulnTimer > 0) {
    const now = performance.now();
    if (!en._lastInvulnToastMs || now - en._lastInvulnToastMs > 550) {
      en._lastInvulnToastMs = now;
      const pPos = getEnemyHitPos(en, player.pos, new THREE.Vector3()).add(new THREE.Vector3(0, 2.0, 0));
      spawnDamageNumber(pPos, en.npHpLocked ? '鎖血詠唱中!' : 'INVULNERABLE', '#7df9ff', true);
    }
    return;
  }

  const stats = getComputedStats();
  const isCrit = forceCrit || Math.random() < stats.critChance;
  const critFactor = isCrit && !forceCrit ? stats.critDamageMult : (forceCrit ? 1 + (stats.critDamageMult - 1.65) : 1.0);
  const stanceAtkMult = player.ascension === 1 ? 1.18 : 1.0;
  const sadisticMult = (player.buffTimer > 0 && player.buffType === 'sadistic')
    ? (1 + player.sadisticStacks * 0.04)
    : 1.0;
  const npOverdriveMult = (player.state === 'npMeltout' && stats.npOverdrive) ? 1.35 : 1.0;
  // 技能聯動〈蒼藍連舞〉：持有 Q 追擊 / R 四連影踢 ＋ 冷卻縮減時，所有派生技傷害額外 +15%
  const isDeriveAttackState = (
    player.state === 'skillQ_follow' ||
    player.state === 'skillE_follow' ||
    player.state === 'skillE_follow_asc1' ||
    player.state === 'skillR_follow' ||
    player.state === 'dodgeBackflip'
  );
  const deriveSynergyMult = isDeriveAttackState ? (stats.deriveDmgMult || 1.0) : 1.0;
  const sakuraDefMult = (en.kind === 'sakuraBot' && en.buffTimer > 0) ? 0.70 : 1.0;
  const supportShieldMult = (en.supportBuffTimer > 0) ? 0.75 : 1.0;
  const kiaraBreakMult = (en.kind === 'kiaraBoss' && en.staggerTimer > 0) ? 1.50 : 1.0;
  const kiaraDefMult = (en.kind === 'kiaraBoss' && en.defBuffTimer > 0) ? 0.70 : 1.0;
  const dmg = Math.max(1, Math.round(baseDmg * player.atkMult * stats.atkBoostMult * stanceAtkMult * sadisticMult * npOverdriveMult * deriveSynergyMult * critFactor * sakuraDefMult * supportShieldMult * kiaraBreakMult * kiaraDefMult));

  // 靈基 3 開啟「嗜虐體質」時，每次攻擊命中疊加攻擊力（上限 10 層 = +40%）
  if (player.buffTimer > 0 && player.buffType === 'sadistic' && player.sadisticStacks < 10) {
    player.sadisticStacks++;
  }

  // 殺生院 Phase 1 70% 鎖血強制開寶具（防高火力瞬間秒殺跳過寶具演出）
  if (
    en.kind === 'kiaraBoss' && en.phase === 'PHASE_1_HUMAN' &&
    !en.npUsedOnce && (en.hp - dmg) <= en.np70ThresholdHp
  ) {
    en.hp = en.np70ThresholdHp;
    en.npHpLocked = true;
    en.pendingForcedNp = true;
    const lockPos = getEnemyHitPos(en, player.pos, new THREE.Vector3()).add(new THREE.Vector3(0, 2.2, 0));
    spawnDamageNumber(lockPos, '70% 鎖血・寶具啟動!', '#fde047', true);
  } else {
    en.hp = Math.max(0, en.hp - dmg);
  }
  if (typeof en.onHit === 'function') {
    en.onHit(pushVec, isMelee);
  } else {
    en.hitFlash = 0.14;
    if (pushVec && !en.isBoss && !en.isMidBoss) en.knockback.copy(pushVec);
  }
  // 孤挺花的誓言：Meltryllis 攻擊命中敵人時立刻吸引仇恨 5.5 秒，將攻勢由中央御主拉回自己身上！
  if (masterDefenseState.active) {
    en.aggroPlayerTimer = 5.5;
  }

  player.comboCount++;
  if (bossRushState.active && player.comboCount > bossRushState.maxHits) {
    bossRushState.maxHits = player.comboCount;
  }
  if (player.comboCount > (player.maxComboCount || 0)) {
    player.maxComboCount = player.comboCount;
    if (!bossRushState.active && (player.maxComboCount >= 30 || player.maxComboCount >= 50)) {
      checkAndUnlockAchievements();
    }
  }
  player.comboResetTimer = 2.8;
  player.np = Math.min(100, player.np + npGain * stats.npGainMult);

  if (stats.lifestealHit > 0) {
    player.hp = Math.min(player.maxHp, player.hp + stats.lifestealHit);
  }

  // 輕微打擊頓幀（Hit-stop），強化斬擊重量感
  if (isCrit) player.hitStopTimer = Math.max(player.hitStopTimer, 0.032);
  else player.hitStopTimer = Math.max(player.hitStopTimer, 0.018);

  const hitPos = getEnemyHitPos(en, player.pos, new THREE.Vector3()).add(new THREE.Vector3(0, en.isBoss ? 1.8 : 1.0, 0));
  spawnSparks(hitPos, isCrit ? 12 : 6, isCrit ? 0xff66c4 : 0x5ce1e6);
  spawnDamageNumber(hitPos, isCrit ? `${dmg}!` : dmg, isCrit ? '#ffeb3b' : color, isCrit);
  SoundFX.playHit(isCrit);

  if (en.isBoss || en.isMidBoss) updateBossHUD(en);

  if (en.hp <= 0) {
    // 多血條 BOSS（SE.RA.PH 殺生院 ／ Floor 6 強化魔神柱）Break 檢查：打空前段血條時觸發 BREAK! 補血而非直接死亡
    if ((en.kind === 'kiaraBoss' || en.isBoss) && typeof en.handleZeroHp === 'function') {
      const survivedByBreak = en.handleZeroHp(player.pos, (s) => { camState.shake = s; });
      if (survivedByBreak) return;
    }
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
        lastMidBossDefeatPos = en.group.position.clone();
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
        const d = getEnemyDist(en, player.pos);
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
      targetPos: target ? getEnemyHitPos(target, player.pos, new THREE.Vector3()) : fallbackPos,
      stomps: [false, false, false, false],
      finalSlam: false,
      countedFollowUp: false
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

function triggerSkillRFollow() {
  player.skillRComboTimer = 0;
  player.skillR_data = null;
  player.state = 'skillR_follow';
  player.stateTimer = 0;
  player.stateDuration = 1.44; // 4 × 0.30s 高速穿梭踢 + 0.24s 優雅站定收勢
  player.comboStep = 0;
  autoFaceTarget(16.0);
  VoiceFX.play('skillRDerive');
  SoundFX.playSkillChime(820, 1520);

  const initTarget = (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0))
    ? player.lockedTarget
    : findNearestAliveEnemy(player.pos, 18.0);

  player.skillRFollowData = {
    currentStep: -1,
    stepStartPos: player.pos.clone(),
    stepStopPos: player.pos.clone(),
    stepTargetPos: player.pos.clone(),
    stepTargetEnemy: initTarget,
    stepHitDone: false,
    stepAfterimageDone: false,
    baseYaw: player.yaw
  };
  showBanner('黑天鵝・四連流影踢', '靈基 3 派生 // 前低 → 後高 → 左橫 → 右斜劈！', 1450, false);
}

function triggerSkillQFollow() {
  const mult = player.skillQFollowMult || 1.3;
  const perfect = !!player.skillQFollowPerfect;
  player.skillQFollowTimer = 0;
  player.state = 'skillQ_follow';
  player.stateTimer = 0;
  player.stateDuration = 1.15;
  player.comboStep = 0;
  VoiceFX.play('skillQFollow');
  SoundFX.playSlash(960, 0.16);

  const lockEn = (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0))
    ? player.lockedTarget
    : findNearestAliveEnemy(player.pos, 20.0);

  const startPos = player.pos.clone();
  let tx, tz;
  if (lockEn) {
    const thp = getEnemyHitPos(lockEn, startPos);
    const dx = thp.x - startPos.x;
    const dz = thp.z - startPos.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) player.yaw = Math.atan2(dx, dz);
    const dirX = d > 0.01 ? dx / d : Math.sin(player.yaw);
    const dirZ = d > 0.01 ? dz / d : Math.cos(player.yaw);
    const jumpDist = Math.min(13.5, Math.max(1.2, d - 1.35));
    tx = startPos.x + dirX * jumpDist;
    tz = startPos.z + dirZ * jumpDist;
  } else {
    tx = startPos.x + Math.sin(player.yaw) * 7.5;
    tz = startPos.z + Math.cos(player.yaw) * 7.5;
  }

  let safeX = startPos.x, safeZ = startPos.z;
  for (let step = 1.0; step >= 0.0; step -= 0.12) {
    const cx = THREE.MathUtils.lerp(startPos.x, tx, step);
    const cz = THREE.MathUtils.lerp(startPos.z, tz, step);
    if (isWorldWalkable(cx, cz)) { safeX = cx; safeZ = cz; break; }
  }
  const targetPos = new THREE.Vector3(safeX, getGroundHeightAt(safeX, safeZ), safeZ);

  player.skillQFollowData = {
    startPos,
    targetPos,
    targetEnemy: lockEn,
    mult,
    perfect,
    afterimages: 0,
    slamDone: false
  };

  melt.root.position.copy(player.pos);
  melt.root.rotation.y = player.yaw;
  melt.spawnAfterimage(scene, perfect ? 0xfde047 : 0x7df9ff, 0.36);
  spawnShockwave(startPos, perfect ? 0xfde047 : 0x38bdf8, 4.4, 0.35);
  showBanner('魔劍追擊・天裂重劈', `靈基 1 反擊追擊（${mult.toFixed(2)}x）// 高速跳躍垂直下劈！`, 1500, false);
}

function triggerDodgeBackflipCombo(isPerfectDodge = false) {
  if (getTalentRank('dodge_swallow_evolve') <= 0 || player.swallowCooldown > 0) return;
  player.swallowCooldown = 7.0;
  player.dodgeFollowTimer = 0;
  player.perfectCounterFollowTimer = 0;
  shiftState.isSkating = false;
  player.state = 'dodgeBackflip';
  player.stateTimer = 0;
  player.stateDuration = 1.80; // 0~0.96 3連後空翻 | 0.96~1.21 0.25s空中聚氣 | 1.21~1.46 飛踢突進 | 1.46~1.80 緩衝落地
  player.comboStep = 0;
  autoFaceTarget(16.0);
  VoiceFX.play('swallow');
  if (isPerfectDodge) {
    SoundFX.playSkillChime(880, 1760);
    spawnShockwave(player.pos, 0xfde047, 5.5, 0.38);
  } else {
    SoundFX.playSlash(840, 0.14);
  }
  player.dodgeBackflipData = {
    isPerfectDodge,
    dmgMult: isPerfectDodge ? 1.25 : 1.0,
    flipsHitDone: [false, false, false],
    chargeFxDone: false,
    diveInit: false,
    diveStartPos: player.pos.clone(),
    diveTargetPos: player.pos.clone(),
    diveTargetEnemy: null,
    diveAfterimages: 0,
    diveHitDone: false
  };
  showBanner(
    isPerfectDodge ? '反擊派生 // 旋空連舞・飛燕蹴' : '旋空連舞・飛燕蹴',
    isPerfectDodge ? '反擊側踢銜接派生（1.25x）// 3 連後空翻 → 空中聚氣飛踢！' : '閃避派生 // 3 連後空翻踢擊 → 空中聚氣飛踢！',
    1450,
    false
  );
}

function triggerNormalAttack() {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0) return;

  // 1. PERFECT DODGE! 極限迴避成功後按下滑鼠左鍵 -> 恢復原本帥氣的「反擊側踢（perfectCounter）」！
  if (player.canCounter && (player.state === 'perfectDodge' || player.bulletTimeTimer > 0)) {
    player.canCounter = false;
    player.bulletTimeTimer = 0;
    player.perfectCounterFollowTimer = 0;
    player.state = 'perfectCounter';
    player.stateTimer = 0;
    player.stateDuration = 1.65;
    player.skillImpactDone = false;
    autoFaceTarget(10.0);
    SoundFX.playSkillChime(740, 1480);
    showBanner('JUST COUNTER!', '完美反擊・刃足貫穿刺擊！', 1400, false);
    return;
  }

  // 1.5 靈基 1 [Q] 魔劍反擊成功後的追擊派生窗口內按下滑鼠左鍵（須習得「Q 技能進化：魔劍反擊・追擊下劈」）-> 銜接高速跳躍重擊下劈！
  if (
    player.ascension === 1 && player.skillQFollowTimer > 0 &&
    getTalentRank('skill_q_followup_evolve') > 0 && !isBusy(true)
  ) {
    isHoldingQ = false;
    triggerSkillQFollow();
    return;
  }

  // 2. 靈基 3 [R] 黑天鵝派生窗口內按下左鍵（須於強化池習得「R 技能進化：黑天鵝・四連影踢」）-> 銜接高速 4 連穿梭踢擊！
  if (
    player.ascension === 3 && player.skillRComboTimer > 0 &&
    getTalentRank('skill_r_derive_evolve') > 0 &&
    (player.state === 'skillR' || !isBusy(true))
  ) {
    triggerSkillRFollow();
    return;
  }

  // 3. E 技能二段派生窗口內按滑鼠左鍵 -> 直接銜接二段派生技
  if (player.skillEComboTimer > 0 && getTalentRank('skill_e_evolve') > 0 && !isBusy(true)) {
    triggerSkillEFollow();
    return;
  }

  // 4. 旋空連舞・飛燕蹴（須習得「閃避進化：旋空連舞・飛燕蹴」且 7.0s CD 就緒）：
  //    A) 反擊側踢命中／結束後 1.2s 窗口內再按左鍵追擊
  //    B) 長按 Shift 滑行移動的任何時刻按左鍵
  //    C) 短按 Shift 滑步後 0.6s 內按左鍵
  if (getTalentRank('dodge_swallow_evolve') > 0 && player.swallowCooldown <= 0) {
    const inPerfectCounterFollow =
      (player.perfectCounterFollowTimer > 0 && (player.state === 'idle' || player.state === 'run' || player.state === 'skate')) ||
      (player.state === 'perfectCounter' && player.stateTimer >= player.stateDuration * 0.42);
    if (inPerfectCounterFollow) {
      triggerDodgeBackflipCombo(true);
      return;
    }
    const inSkateTrigger = (shiftState.isSkating || player.state === 'skate') && !isBusy(true);
    const inDashFollowTrigger = player.dodgeFollowTimer > 0 && (
      player.state === 'idle' || player.state === 'run' || player.state === 'skate' ||
      (player.state === 'dash' && player.stateTimer >= player.stateDuration * 0.42)
    );
    if (inSkateTrigger || inDashFollowTrigger) {
      shiftState.autoSlideActive = false;
      shiftState.isSkating = false;
      triggerDodgeBackflipCombo(false);
      return;
    }
  }

  if (player.state.startsWith('attack')) {
    if (player.comboStep < 4) player.queuedNextAttack = true;
    return;
  }
  if (isBusy()) return;
  shiftState.autoSlideActive = false;
  shiftState.isSkating = false;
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
  VoiceFX.play('atk');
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
  player.dodgeFollowTimer = CONFIG.DASH_DURATION + 0.60;
  player.dashAfterimageCount = 1;
  player.comboStep = 0;
  melt.spawnAfterimage(scene, 0x6366f1, 0.36);
  SoundFX.playSlash(780, 0.12);
  spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 8, 0x5ce1e6, 4, 2);
}

function triggerSkillQ() {
  // 優先序 1：靈基 1 反擊成功後的 1.5s 追擊派生窗口內再次按下 [Q]（須習得「Q 技能進化：魔劍反擊・追擊下劈」）-> 高速跳躍追擊重擊下劈！
  if (player.ascension === 1 && player.skillQFollowTimer > 0 && getTalentRank('skill_q_followup_evolve') > 0 && !isBusy(true)) {
    isHoldingQ = false;
    triggerSkillQFollow();
    return;
  }
  // 優先序 2：未在派生窗口內且不在冷卻中 -> 無論是否持有追擊派生強化，靈基 1 一律先進入「長按蓄力反擊架勢」，於放開或反擊時才開始計算 CD
  const stats = getComputedStats();
  if (isBusy(true) || player.cooldowns.q > 0 || player.mp < 35) return;
  VoiceFX.play('skillQ');
  player.mp -= 35;
  player.state = 'skillQ';
  player.stateTimer = 0;
  if (player.ascension === 1) {
    player.stateDuration = 2.50;
    player.skillQ_data = {
      phase: 'stance',
      stanceTime: 0,
      maxStance: 2.50,
      chargeRatio: 0,
      cdApplied: false,
      countered: false,
      perfectCounter: false,
      counterMult: 1.0,
      attackTimer: 0,
      attackDur: 1.50,
      auraTimer: 0,
      sweepDone: false,
      slamDone: false
    };
    melt.tips.shieldAura.visible = true;
    spawnShockwave(player.pos, 0x38bdf8, 4.2, 0.35);
  } else {
    player.cooldowns.q = 5.0 * stats.cdrMult;
    player.stateDuration = 1.70;
    player.skillQ_data = {
      phase: 'asc3',
      cdApplied: true,
      countered: false,
      sweepDone: false,
      slamDone: false
    };
  }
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
  // 靈基 3 派生窗口內再次按下 R（須習得「R 技能進化：黑天鵝・四連影踢」）-> 高速 4 連穿梭踢擊！
  if (
    player.ascension === 3 && player.skillRComboTimer > 0 &&
    getTalentRank('skill_r_derive_evolve') > 0 &&
    (player.state === 'skillR' || !isBusy(true))
  ) {
    triggerSkillRFollow();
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
  player.skillRComboTimer = 0;
  player.skillR_data = {
    hitsDone: 0,
    endingDone: false,
    followWindowOpened: false,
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
  VoiceFX.play(player.ascension === 3 ? 'skillF_asc3' : 'skillF_asc1');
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

// 預載入 Meltryllis 靈基 1 / 3 專屬寶具全畫面 Cut-in 插圖（確保按下 SPACE 瞬間零延遲零卡頓）
const NP_CUTIN_SRCS = {
  1: './assets/cg/np_cutin_asc1.jpg',
  3: './assets/cg/np_cutin_asc3.jpg'
};
const _npCutinPreloadCache = [...Object.values(NP_CUTIN_SRCS), './assets/cg/cg_ending_farewell.jpg'].map((src) => {
  const img = new Image();
  img.src = src;
  return img;
});
let meltNpCutinTimer = null;

function playMeltNpCutin(ascension = 1, onComplete = null) {
  const overlay = document.getElementById('melt-np-cutin');
  const imgEl = document.getElementById('melt-np-cutin-img');
  if (!overlay || !imgEl) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }
  const isAsc3 = ascension === 3;
  imgEl.src = isAsc3 ? NP_CUTIN_SRCS[3] : NP_CUTIN_SRCS[1];
  overlay.classList.remove('active', 'asc1', 'asc3');
  overlay.classList.add(isAsc3 ? 'asc3' : 'asc1');
  void overlay.offsetWidth; // 強制回流，讓 1.50s 高速衝入 → 緩慢推進 → 白閃劃出完整重播
  overlay.classList.add('active');
  if (meltNpCutinTimer) clearTimeout(meltNpCutinTimer);
  meltNpCutinTimer = setTimeout(() => {
    overlay.classList.remove('active');
    meltNpCutinTimer = null;
    if (typeof onComplete === 'function') onComplete();
  }, 1500);
}

// 寶具瞬步穿背動態索敵工具：每次衝刺前即時搜尋距離最近且仍存活的敵人，並計算落點於目標背後 1.85 單位處
const _npTmpTarget = new THREE.Vector3();
function resolveNpDashTarget(fromPos, fallbackYaw) {
  let chosen = null;
  let minD = 24.0;
  for (let i = 0; i < enemies.length; i++) {
    const en = enemies[i];
    if (en.hp <= 0 || en.dyingTimer > 0) continue;
    const d = getEnemyDist(en, fromPos);
    if (d < minD) { minD = d; chosen = en; }
  }

  let targetPos;
  const dir = new THREE.Vector3();
  if (chosen) {
    targetPos = getEnemyHitPos(chosen, fromPos, new THREE.Vector3());
    dir.copy(targetPos).sub(fromPos).setY(0);
    if (dir.lengthSq() < 0.04) {
      dir.set(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw));
    } else {
      dir.normalize();
    }
    // 穿越目標並停在敵人背後約 1.85 單位處急停煞車（若邊界不可通行則逐步內縮）
    const behindSteps = [1.85, 1.50, 1.05, 0.55, 0.0];
    let stopPos = targetPos.clone();
    for (let s = 0; s < behindSteps.length; s++) {
      const cx = targetPos.x + dir.x * behindSteps[s];
      const cz = targetPos.z + dir.z * behindSteps[s];
      if (isWorldWalkable(cx, cz)) {
        stopPos.set(cx, getGroundHeightAt(cx, cz), cz);
        break;
      }
    }
    const yaw = Math.atan2(dir.x, dir.z);
    return { enemy: chosen, targetPos, stopPos, dir, yaw };
  }

  // 場上已無其他活著的敵人：改為朝當前正前方高速瞬步突進
  dir.set(Math.sin(fallbackYaw), 0, Math.cos(fallbackYaw)).normalize();
  const fwdSteps = [6.2, 4.8, 3.4, 2.0, 0.0];
  let stopPos = fromPos.clone();
  for (let s = 0; s < fwdSteps.length; s++) {
    const cx = fromPos.x + dir.x * fwdSteps[s];
    const cz = fromPos.z + dir.z * fwdSteps[s];
    if (isWorldWalkable(cx, cz)) {
      stopPos.set(cx, getGroundHeightAt(cx, cz), cz);
      break;
    }
  }
  const tx = fromPos.x + dir.x * 4.2;
  const tz = fromPos.z + dir.z * 4.2;
  targetPos = new THREE.Vector3(tx, getGroundHeightAt(tx, tz), tz);
  return { enemy: null, targetPos, stopPos, dir, yaw: fallbackYaw };
}

function triggerNoblePhantasm() {
  if (
    player.dyingTimer > 0 || player.respawnHoldTimer > 0 || player.stunTimer > 0 ||
    player.state === 'npMeltout' || player.state === 'ascSwitch' || player.state === 'hurt' ||
    player.np < 100
  ) return;
  player.np = 0;
  if (!bossRushState.active) {
    player.npUsedCount = (player.npUsedCount || 0) + 1;
    saveGameProgress();
  }
  player.state = 'npMeltout';
  player.stateTimer = 0;
  player.stateDuration = 18.5;
  // 1.50 秒專屬全畫面 Cut-in Hitstop：待白閃切回 3D 畫面回呼時才正式觸發寶具語音，與 3D 演出節奏完美同步
  player.npCutinFreezeTimer = 1.50;
  player.npFreezeTimer = 1.50;
  player.tickTimer = 0;
  autoFaceTarget(14.0);

  const startPos = player.pos.clone();
  const initialLock = resolveNpDashTarget(startPos, player.yaw);
  const targetCenter = initialLock.targetPos.clone();
  const dirVec = initialLock.dir.clone();
  const baseYaw = initialLock.yaw;

  const exitPos = startPos.clone();

  player.npCenter.copy(targetCenter);
  player.npData = {
    startPos,
    targetCenter,
    dirVec,
    baseYaw,
    exitPos,
    voicePlayed: false,
    rippleTimer: 0,
    afterimageTimer: 0,
    dash1Init: false,
    dash1Start: startPos.clone(),
    dash1Stop: initialLock.stopPos.clone(),
    dash1Target: targetCenter.clone(),
    dash1Dir: dirVec.clone(),
    dash1Yaw: baseYaw,
    dash1Enemy: initialLock.enemy,
    dash2Init: false,
    dash2Start: initialLock.stopPos.clone(),
    dash2Stop: startPos.clone(),
    dash2Target: targetCenter.clone(),
    dash2Dir: dirVec.clone().negate(),
    dash2Yaw: baseYaw + Math.PI,
    dash2Enemy: null,
    stage1RippleInit: false,
    stage2HitDone: false,
    stage3HitDone: false,
    stage4Started: false,
    vortexErupted: false,
    apexJumpInit: false,
    apexStartPos: new THREE.Vector3(),
    stage4Landed: false,
    stage5GlintDone: false,
    stage5RippleTimer: 0,
    stage6SpinFxDone: false,
    stage6SpinAfterimageCount: 0,
    stage6KickDone: false
  };

  playMeltNpCutin(player.ascension, () => {
    if (player.state === 'npMeltout' && player.npData && !player.npData.voicePlayed) {
      player.npData.voicePlayed = true;
      VoiceFX.play('np', true);
    }
  });

  npTornado.setVisible(false);
  showBanner('弁財天五弦琵琶', 'SARASWATI MELTOUT // NOBLE PHANTASM', 3200, false);
  SoundFX.playNoblePhantasm();
  spawnNpWaterMirrorRipple(startPos, 5.2, 1.05);
  spawnSparks(startPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 22, 0x80f4ff, 6, 6);
}

function initFloorStageState() {
  player.revivesRemaining = 1;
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
  clearDataChests();
  resetDynamicStageWorld();
  updateWorldChunks(0, 0, spawnEnemiesInChunk);
}

// 第 7 層（最終決戰層）：直接切換「金色之海」主題、不刷一般小怪，先播放終幕章節標題（首次進入），再召喚殺生院祈荒（Phase 1 人類惡變生 -> Phase 2 巨型手掌決戰）
function startFloor7FinalBattle(onAfterChapterCard = null) {
  floorState.floor = 7;
  clearBossWarnings(true);
  clearBlackHoles();
  clearSakuraShards();
  clearDataChests();
  resetDynamicStageWorld();
  updateWorldChunks(0, 0, null);

  for (const en of enemies) scene.remove(en.group);
  enemies.length = 0;
  updateBossHUD(null);

  applyFloorTheme(7);
  syncThemeButtonLabel();

  floorState.shardsCollected = floorState.targetShards;
  floorState.stageEnemiesUnlocked = false;
  floorState.awaitingMidBossDefeat = false;
  floorState.awaitingBridgeTraversal = false;
  floorState.bossSpawned = true;
  floorState.bossDefeated = false;
  floorState.exitPortalPos = null;
  exitPortalGroup.visible = false;
  floorBossRewardGranted = false;

  const startGy = getGroundHeightAt(0, 4.5);
  player.pos.set(0, startGy, 4.5);
  melt.root.position.copy(player.pos);
  player.yaw = Math.PI;
  camState.yaw = Math.PI;
  player.lockedTarget = null;
  player.hp = player.maxHp;
  player.mp = player.maxMp;
  player.np = Math.max(player.np, 50);
  player.revivesRemaining = 1;

  document.getElementById('floor-title').textContent = 'FLOOR - 07 // FINAL';
  document.getElementById('lv-text').textContent = `LV.${player.level}`;

  SoundFX.playNoblePhantasm();
  spawnShockwave(player.pos, 0xfde047, 9.5, 0.65);
  saveGameProgress();

  const launchKiaraFinal = () => {
    // 直接觸發殺生院祈荒 Phase 1（自動播放「人類惡 變生」過場與專屬 BGM，血量 50% 自動轉入 Phase 2 巨型手掌決戰）
    spawnKiaraBoss(0, -4.5, player.pos);
    showBanner('FINAL FLOOR // 金色蓮花天國', '魔性菩薩・殺生院祈荒 降臨！決戰 SE.RA.PH 最深處！', 2800, true);
    if (typeof onAfterChapterCard === 'function') onAfterChapterCard();
  };

  // 首次進入主題 4（Floor 7 最終決戰層）時先播放「終幕：守護時間的帕拉迪昂」過場卡片
  playChapterTitleCard(3, { onComplete: launchKiaraFinal });
}

function advanceToNextFloor() {
  clearBossWarnings(true);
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

  // 正式關卡共 7 層：擊敗第 6 層強化魔神柱進入第 7 層直接開啟「金色之海・殺生院祈荒最終戰」
  floorState.floor = Math.min(7, floorState.floor + 1);
  if (floorState.floor >= 7) {
    startFloor7FinalBattle();
    return;
  }

  LocalBGM.playMode('normal', true);
  const prevThemeIdx = getCurrentThemeInfo().index;
  const newTheme = applyFloorTheme(floorState.floor);
  const newThemeIdx = getThemeIndexForFloor(floorState.floor);
  syncThemeButtonLabel();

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

  // 首次通過傳送門進入新主題地圖時，播放對應章節標題過場卡片；已看過的主題不重複打斷
  playChapterTitleCard(newThemeIdx, {
    onComplete: () => {
      if (newThemeIdx !== prevThemeIdx && newTheme) {
        showBanner(newTheme.name, newTheme.sub, 2600, false);
      }
      VoiceFX.play('battleStart');
    }
  });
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
    mCtx.fillStyle = (en.isBoss || en.isMidBoss)
      ? '#ff2a6d'
      : (en.kind === 'demonScale'
          ? '#fbbf24'
          : (en.kind === 'sakuraHand'
              ? '#ff66b2'
              : (en.kind === 'sakuraBot' ? '#f4a6c5' : (en.kind === 'eater' ? '#ff9e00' : '#c084fc'))));
    mCtx.beginPath();
    mCtx.arc(sx, sy, (en.isBoss || en.isMidBoss) ? 6.2 : ((en.kind === 'sakuraBot' || en.kind === 'sakuraHand') ? 4.4 : 3.4), 0, Math.PI * 2);
    mCtx.fill();
  }

  for (const ch of dataChests) {
    if (ch.opened) continue;
    const sx = Math.max(7, Math.min(w - 7, cx + (ch.pos.x - player.pos.x) * scale));
    const sy = Math.max(7, Math.min(h - 7, cy + (ch.pos.z - player.pos.z) * scale));
    mCtx.save();
    mCtx.translate(sx, sy);
    mCtx.rotate(Math.PI / 4);
    mCtx.fillStyle = '#7df9ff';
    mCtx.strokeStyle = '#fde047';
    mCtx.lineWidth = 1.5;
    mCtx.fillRect(-4, -4, 8, 8);
    mCtx.strokeRect(-4, -4, 8, 8);
    mCtx.restore();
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
  const killMobEl = document.getElementById('kill-val-mob');
  if (killMobEl) killMobEl.textContent = player.kills;
  // 動態切換 F 技能名稱（靈基 1：完全流體 / 靈基 3：嗜虐體質）
  const nameF = document.getElementById('name-f');
  if (nameF) {
    nameF.textContent = player.ascension === 3 ? '嗜虐體質' : '完全流體';
  }

  // 更新飛燕蹴（[Shift] 正左側）習得鎖定、7.0s 冷卻與就緒／派生亮框顯示
  const slotSwallow = document.getElementById('slot-swallow');
  const cdSwallow = document.getElementById('cd-swallow');
  const badgeSwallow = document.getElementById('badge-swallow-combo');
  const swallowUnlocked = getTalentRank('dodge_swallow_evolve') > 0;
  if (cdSwallow) {
    if (swallowUnlocked && player.swallowCooldown > 0) {
      cdSwallow.style.opacity = '1';
      cdSwallow.textContent = player.swallowCooldown.toFixed(1);
    } else {
      cdSwallow.style.opacity = '0';
    }
  }
  if (slotSwallow) {
    slotSwallow.classList.toggle('locked', !swallowUnlocked);
    const swReady = swallowUnlocked && player.swallowCooldown <= 0;
    const swWindowTime = Math.max(player.perfectCounterFollowTimer, player.dodgeFollowTimer);
    const swActiveWindow = swReady && (
      swWindowTime > 0 || shiftState.isSkating || player.state === 'skate' ||
      (player.state === 'perfectCounter' && player.stateTimer >= player.stateDuration * 0.42)
    );
    slotSwallow.classList.toggle('swallow-ready', swReady && !swActiveWindow);
    slotSwallow.classList.toggle('combo-ready-cyan', swActiveWindow);
    if (badgeSwallow && swActiveWindow) {
      badgeSwallow.textContent = swWindowTime > 0 ? `派生 ${swWindowTime.toFixed(1)}s` : '派生!';
    }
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
  } else if (floorState.floor >= 7) {
    objEl.textContent = '最終決戰：討伐魔性菩薩・殺生院祈荒！';
    objEl.style.color = '#fde047';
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
  // 靈基 1 [Q] 反擊成功後 1.5s 追擊派生提示（須習得 Q 進化卡）
  const slotQ = document.getElementById('slot-q');
  const badgeQ = document.getElementById('badge-q-combo');
  const qFollowReady = player.ascension === 1 && player.skillQFollowTimer > 0 && getTalentRank('skill_q_followup_evolve') > 0;
  if (slotQ) slotQ.classList.toggle('combo-ready', qFollowReady);
  if (badgeQ && qFollowReady) {
    badgeQ.textContent = `追擊 ${player.skillQFollowTimer.toFixed(1)}s`;
  }
  // 靈基 3 [R] 派生青藍呼吸邊框提示（須習得 R 四連影踢進化卡）
  const slotR = document.getElementById('slot-r');
  const badgeR = document.getElementById('badge-r-combo');
  const rComboReady = player.unlockedSkills.r && player.ascension === 3 && player.skillRComboTimer > 0 && getTalentRank('skill_r_derive_evolve') > 0;
  if (slotR) slotR.classList.toggle('combo-ready-cyan', rComboReady);
  if (badgeR && rComboReady) {
    badgeR.textContent = `4連 ${player.skillRComboTimer.toFixed(1)}s`;
  }
  // 靈基 1 [Q] 魔劍反擊蓄力計時條（長按 Q 維持架勢期間顯示）
  const qBarWrap = document.getElementById('q-counter-bar-wrap');
  const qBarFill = document.getElementById('q-counter-bar-fill');
  const qBarMult = document.getElementById('q-counter-bar-mult');
  const qBarLabel = document.getElementById('q-counter-bar-label');
  const showQBar = player.state === 'skillQ' && player.ascension === 1 && player.skillQ_data && player.skillQ_data.phase === 'stance';
  if (qBarWrap) {
    qBarWrap.classList.toggle('active', !!showQBar);
    if (showQBar) {
      const ratio = Math.max(0, Math.min(1, player.skillQ_data.chargeRatio || 0));
      const mult = 1.0 + 0.8 * ratio;
      const inPerfect = ratio >= 0.80;
      qBarWrap.classList.toggle('perfect-zone', inPerfect);
      if (qBarFill) qBarFill.style.width = `${(ratio * 100).toFixed(1)}%`;
      if (qBarMult) qBarMult.textContent = `${mult.toFixed(2)}x`;
      if (qBarLabel) qBarLabel.textContent = inPerfect ? 'PERFECT COUNTER READY!' : 'HOLD [Q] // 魔劍反擊蓄力';
    }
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

  // 同步更新行動版右側扇形觸控按鍵（鎖定、冷卻倒數、派生亮框、NP 100% 呼吸與飛燕蹴 CD）
  if (IS_MOBILE_TOUCH) {
    ['q', 'e', 'r', 'f'].forEach(k => {
      const btn = document.getElementById(`touch-btn-${k}`);
      const cdEl = document.getElementById(`touch-cd-${k}`);
      const unlocked = !!player.unlockedSkills[k];
      if (btn) btn.classList.toggle('locked', !unlocked);
      if (cdEl) {
        const cd = player.cooldowns[k];
        if (unlocked && cd > 0) {
          cdEl.style.opacity = '1';
          cdEl.textContent = cd.toFixed(1);
        } else {
          cdEl.style.opacity = '0';
        }
      }
    });

    const tSubQ = document.getElementById('touch-sub-q');
    if (tSubQ) tSubQ.textContent = qFollowReady ? '追擊!' : (player.ascension === 1 ? '蓄力' : '斬擊');
    const tSubF = document.getElementById('touch-sub-f');
    if (tSubF) tSubF.textContent = player.ascension === 3 ? '嗜虐' : '流體';

    // 行動版派生提示：按鈕本體切換為耀眼金色發光呼吸 ＋ 環狀遞減金色進度邊框（零重疊小字）
    const applyDeriveGlow = (btnEl, active, ratio = 1) => {
      if (!btnEl) return;
      btnEl.classList.toggle('derive-glow', !!active);
      if (active) {
        const pct = Math.max(0, Math.min(100, ratio * 100));
        btnEl.style.setProperty('--derive-pct', `${pct.toFixed(1)}%`);
      } else {
        btnEl.style.setProperty('--derive-pct', '0%');
      }
    };

    const tBtnQ = document.getElementById('touch-btn-q');
    applyDeriveGlow(tBtnQ, qFollowReady, player.skillQFollowTimer / 1.5);

    const tBtnE = document.getElementById('touch-btn-e');
    applyDeriveGlow(tBtnE, eComboReady, player.skillEComboTimer / 2.5);

    const tBtnR = document.getElementById('touch-btn-r');
    applyDeriveGlow(tBtnR, rComboReady, player.skillRComboTimer / 1.8);

    const tBtnShift = document.getElementById('touch-btn-shift');
    if (tBtnShift) {
      const isAutoSliding = shiftState.autoSlideActive && (shiftState.isSkating || player.state === 'skate');
      tBtnShift.classList.toggle('auto-sliding', isAutoSliding);
      const shiftKeyLbl = tBtnShift.querySelector('.t-key');
      if (shiftKeyLbl) shiftKeyLbl.textContent = isAutoSliding ? '滑行中' : '閃避';
    }

    const tCdShift = document.getElementById('touch-cd-shift');
    if (tCdShift) {
      if (player.dashCooldown > 0) {
        tCdShift.style.opacity = '1';
        tCdShift.textContent = player.dashCooldown.toFixed(1);
      } else {
        tCdShift.style.opacity = '0';
      }
    }

    const tSwPill = document.getElementById('touch-swallow-pill');
    const tSwCd = document.getElementById('touch-swallow-cd');
    const tSwLabel = document.getElementById('touch-swallow-label');
    const swReady = swallowUnlocked && player.swallowCooldown <= 0;
    const swWin = Math.max(player.perfectCounterFollowTimer, player.dodgeFollowTimer);
    const swActive = swReady && (swWin > 0 || shiftState.isSkating || player.state === 'skate');
    if (tSwPill) {
      tSwPill.classList.toggle('unlocked', swallowUnlocked);
      tSwPill.classList.toggle('sw-ready', swReady && !swActive);
      tSwPill.classList.toggle('sw-window', swActive);
      if (tSwLabel) tSwLabel.textContent = swActive ? '派生!' : '飛燕蹴';
    }
    if (tSwCd) {
      if (swallowUnlocked && player.swallowCooldown > 0) {
        tSwCd.style.opacity = '1';
        tSwCd.textContent = player.swallowCooldown.toFixed(1);
      } else {
        tSwCd.style.opacity = '0';
      }
    }
    // 滑行或閃避後可接「旋空連舞・飛燕蹴」時，同步點亮主攻 ATK 鍵金色發光，右手一按即可觸發
    const tBtnAtk = document.getElementById('touch-btn-atk');
    const swPct = (shiftState.isSkating || player.state === 'skate') ? 1.0 : Math.min(1, swWin / 1.2);
    applyDeriveGlow(tBtnAtk, swActive, swPct);

    const tBtnNp = document.getElementById('touch-btn-np');
    const tSubNp = document.getElementById('touch-sub-np');
    if (tBtnNp) tBtnNp.classList.toggle('np-ready', npReady);
    if (tSubNp) tSubNp.textContent = npReady ? '寶具!' : `${Math.floor(player.np)}%`;
  }
}

function applyAscensionVisuals(stage) {
  player.ascension = stage;
  melt.setAscension(stage);
  document.getElementById('btn-asc1').classList.toggle('active', stage === 1);
  document.getElementById('btn-asc3').classList.toggle('active', stage === 3);
  const bPauseAsc1 = document.getElementById('btn-pause-asc1');
  const bPauseAsc3 = document.getElementById('btn-pause-asc3');
  if (bPauseAsc1) bPauseAsc1.classList.toggle('active', stage === 1);
  if (bPauseAsc3) bPauseAsc3.classList.toggle('active', stage === 3);
  const mobAscBtn = document.getElementById('btn-mobile-asc-toggle');
  if (mobAscBtn) {
    mobAscBtn.classList.toggle('asc3', stage === 3);
    mobAscBtn.textContent = stage === 3 ? '✦ 靈基3 (白紗) ⇄ 靈基1' : '✦ 靈基1 (黑藍) ⇄ 靈基3';
  }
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

// 各樓層魔神柱 BOSS 登場過場動畫共用函式（2.2 秒空間裂隙＋紅光文字衝擊＋快門右拉揭幕）
let demonPillarIntroTimer = null;
export function playDemonPillarIntro(pillarName = '魔神柱', floorSubTitle = '') {
  const overlay = document.getElementById('demon-pillar-intro');
  if (!overlay) return;
  const titleEl = document.getElementById('dp-intro-title');
  const subEl = document.getElementById('dp-intro-sub');
  const cleanName = String(pillarName || '魔神柱').trim();
  if (titleEl) {
    titleEl.textContent = /(出現|攻略)$/.test(cleanName) ? cleanName : `${cleanName} 出現`;
  }
  if (subEl) {
    subEl.textContent = floorSubTitle || `DEMON GOD PILLAR // FLOOR ${String(floorState.floor).padStart(2, '0')}`;
  }
  overlay.classList.remove('active');
  void overlay.offsetWidth; // 強制回流，確保跨樓層重複觸發時完整重播
  overlay.classList.add('active');
  if (demonPillarIntroTimer) clearTimeout(demonPillarIntroTimer);
  demonPillarIntroTimer = setTimeout(() => {
    overlay.classList.remove('active');
    demonPillarIntroTimer = null;
  }, 2250);

  SoundFX.playBeamLaser();
  VoiceFX.play('bossIntro', true);
  camState.shake = Math.max(camState.shake, 0.38);
  player.invulnTimer = Math.max(player.invulnTimer, 2.3);
}
window.playDemonPillarIntro = playDemonPillarIntro;

// 殺生院祈荒 Phase 1 寶具「快楽天・胎蔵曼荼羅（Heaven's Hole）」：先 2.8s 黑洞引力逃生 -> 再 3.8s 完整宇宙過場
let kiaraNpOverlayTimer = null;
window.__onKiaraPhase1NPPullStart = (kiaraBoss, riftPos, radius, pullDur) => {
  // Stage 1.5 引力掙扎階段：不鎖定玩家操作！讓玩家自由跑動並以 [Shift] 衝刺逃離黑洞裂縫
  player.kiaraNpLockTimer = 0;
  player._npWasInvincible = false;
  player._npEvaded = false;

  const overlay = document.getElementById('kiara-np-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    overlay.classList.add('pull-phase');
  }
  if (kiaraNpOverlayTimer) {
    clearTimeout(kiaraNpOverlayTimer);
    kiaraNpOverlayTimer = null;
  }
  SoundFX.playChargeUp(1.35);
  showBanner('「快楽天・胎蔵曼荼羅」引力展開！', '黑洞裂縫吸力啟動！2.8 秒內以跑動與 [Shift] 衝刺逃出紫紅警示圈！', 2600, true);
};

window.__onKiaraPhase1NPRiftResolve = (kiaraBoss, escapedRift) => {
  // 判定當下是否成功逃離黑洞裂縫，或已處於寶具／完美閃避無敵狀態
  const invulnNow =
    player.state === 'npMeltout' ||
    player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' ||
    player.state === 'ascSwitch';
  player._npEvaded = !!escapedRift;
  player._npWasInvincible = !!escapedRift || invulnNow;

  if (escapedRift) {
    SoundFX.playSkillChime(880, 1760);
    spawnShockwave(player.pos, 0x38bdf8, 8.2, 0.55);
    spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.1, 0)), 18, 0x7df9ff, 8.5, 6.0);
    spawnDamageNumber(player.pos.clone().add(new THREE.Vector3(0, 1.35, 0)), 'EVADE // 迴避成功!', '#38bdf8', true);
    showBanner('EVADE // 迴避成功！', '成功逃出黑洞裂縫 — 獲得寶具免疫（INVINCIBLE），安心欣賞宇宙過場', 1800, false);
  } else {
    SoundFX.playBeamLaser();
    spawnShockwave(player.pos, 0xff1e56, 7.5, 0.50);
    showBanner('黑洞裂縫吞噬！', '未能逃離引力範圍 — 承受「快楽天・胎蔵曼荼羅」多段穿刺！', 1600, true);
  }

  // 無論是否成功迴避，皆鎖定操作並無縫接續播放完整 Stage 2 → Stage 3 → Stage 4（3.8 秒）過場！
  player.kiaraNpLockTimer = 3.85;
  isLeftMouseDown = false;
  shiftState.down = false;
  shiftState.isSkating = false;

  const overlay = document.getElementById('kiara-np-overlay');
  if (overlay) {
    overlay.classList.remove('pull-phase');
    overlay.classList.remove('active');
    void overlay.offsetWidth;
    overlay.classList.add('active');
    if (kiaraNpOverlayTimer) clearTimeout(kiaraNpOverlayTimer);
    kiaraNpOverlayTimer = setTimeout(() => {
      overlay.classList.remove('active');
      overlay.classList.remove('pull-phase');
      kiaraNpOverlayTimer = null;
    }, 3900);
  }
};

window.__onKiaraNpPierceHit = (hitIdx, hitDmg) => {
  if (player.dyingTimer > 0 || player.respawnHoldTimer > 0) return;
  const isImmune =
    player._npEvaded ||
    player._npWasInvincible ||
    player.state === 'npMeltout' ||
    player.state === 'perfectDodge' ||
    player.state === 'perfectCounter' ||
    player.state === 'ascSwitch';
  if (isImmune) {
    SoundFX.playSkillChime(880, 1320);
    const label = player._npEvaded ? 'EVADE / IMMUNE' : 'INVINCIBLE';
    spawnDamageNumber(
      player.pos.clone().add(new THREE.Vector3((hitIdx - 2) * 0.25, 1.1 + hitIdx * 0.14, 0)),
      label,
      '#38bdf8',
      true
    );
    return;
  }
  const stats = getComputedStats();
  let buffMult = 1.0;
  if (player.buffTimer > 0) {
    buffMult = player.buffType === 'sadistic' ? 1.25 : 0.45;
  }
  const finalDmg = Math.max(1, Math.round(hitDmg * buffMult * stats.dmgTakenMult));
  player.hp = Math.max(0, player.hp - finalDmg);
  player.hurtFlashTimer = 0.28;
  spawnDamageNumber(
    player.pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.9 + hitIdx * 0.12, 0)),
    `-${finalDmg}`,
    '#ff4fa3',
    hitIdx === 4
  );
  if (player.hp <= 0) {
    player.dyingTimer = 3.0;
    player.stunTimer = 0;
    player.kiaraNpLockTimer = 0;
    player.invulnTimer = 0;
    player.hurtFlashTimer = 0;
    melt.setHitFlash(0);
    melt.tips.stunAura.visible = false;
    isLeftMouseDown = false;
    SoundFX.playServantDissolve(false);
    VoiceFX.play('defeat', true);
    playKiaraVoice('kill_player');
    showBanner('英靈退去', 'SAINT GRAPH COLLAPSE // 靈基解體中...', 2800, true);
  }
};

window.__onKiaraPhase1NPEnd = () => {
  player.kiaraNpLockTimer = 0;
  player._npWasInvincible = false;
  player._npEvaded = false;
  player.invulnTimer = Math.max(player.invulnTimer, 0.85);
  const overlay = document.getElementById('kiara-np-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    overlay.classList.remove('pull-phase');
  }
  if (kiaraNpOverlayTimer) {
    clearTimeout(kiaraNpOverlayTimer);
    kiaraNpOverlayTimer = null;
  }
};

// 殺生院祈荒「人類惡 變生」2.5 秒登場過場演出 ＋ 專屬戰鬥 BGM 平滑切換回呼
let kiaraCutsceneTimer = null;
window.__onKiaraEntranceCutscene = (kiaraBoss, skipCutscene = false) => {
  // 平滑淡出原 BGM 並循環播放殺生院專屬曲目 assets/bgm/bgm_boss_kiara.mp3
  if (LocalBGM.mode !== 'kiara') {
    LocalBGM.fadeToMode('kiara', false, 380);
  }
  if (skipCutscene) return;

  const overlay = document.getElementById('kiara-cutscene-overlay');
  if (overlay) {
    overlay.classList.remove('active');
    void overlay.offsetWidth; // 強制回流，確保重複召喚時動畫從頭完整重播
    overlay.classList.add('active');
    if (kiaraCutsceneTimer) clearTimeout(kiaraCutsceneTimer);
    kiaraCutsceneTimer = setTimeout(() => {
      overlay.classList.remove('active');
      kiaraCutsceneTimer = null;
    }, 4350);
  }
  // 配合 4.3 秒莊嚴登場過場與無敵保護，並隨機播放殺生院入場語音
  playKiaraVoice('intro');
  SoundFX.playBeamLaser();
  camState.shake = Math.max(camState.shake, 0.45);
  player.invulnTimer = Math.max(player.invulnTimer, 4.4);
};

// 殺生院 Phase 2 真實女性手掌平台傳送回呼：對齊抬升後的掌心平面、仰視 38 倍巨型菩薩並切換 Phase 2 專屬 BGM
window.__onEnterKiaraPalmArena = (arena) => {
  player.pos.set(arena.centerX, arena.floorY, arena.centerZ + 3.0);
  melt.root.position.copy(player.pos);
  player.yaw = Math.PI; // 面朝 -Z 正對巨型殺生院
  camState.yaw = Math.PI;
  camState.pitch = -0.24; // 仰視黃金比例：完整呈現浮於金色海面之手掌，正上方映出 38 倍殺生院胸部以上、頭紗、微笑與巨角
  camState.distance = 13.6;
  player.state = 'idle';
  player.stateTimer = 0;
  player.invulnTimer = Math.max(player.invulnTimer, 1.8);
  // 平滑淡出 Phase 1 曲目並自動循環播放 Phase 2 專屬曲目 assets/bgm/bgm_boss_kiara_p2.mp3
  if (LocalBGM.mode !== 'kiaraP2') {
    LocalBGM.fadeToMode('kiaraP2', false, 440);
  }
};

// =========================================================================
// [SE.RA.PH 終章三段式謝幕流程]
// Stage 1: 金色之海光點道別 (4.5s) -> Stage 2: 靈子轉移返回迦勒底 (2.5s) -> Stage 3: 後日談輪播 -> 返回主畫面
// =========================================================================
let endingStageTimers = [];
function clearEndingStageTimers() {
  for (let i = 0; i < endingStageTimers.length; i++) {
    clearTimeout(endingStageTimers[i]);
  }
  endingStageTimers.length = 0;
}

function playSeraphEndingSequence(onComplete) {
  const overlay = document.getElementById('seraph-ending-overlay');
  const stageFarewell = document.getElementById('ending-stage-farewell');
  const stageRayshift = document.getElementById('ending-stage-rayshift');
  const sub1 = document.getElementById('ending-sub-1');
  const sub2 = document.getElementById('ending-sub-2');
  const rayEn = document.getElementById('rayshift-status-en');
  const rayZh = document.getElementById('rayshift-status-zh');
  const btnSkip = document.getElementById('btn-ending-skip');

  if (!overlay || !stageFarewell || !stageRayshift) {
    if (typeof onComplete === 'function') onComplete();
    return;
  }

  clearEndingStageTimers();
  isEndingSequenceOpen = true;
  resetHeldInputs(true);
  if (document.pointerLockElement === renderer.domElement) {
    document.exitPointerLock();
  }

  // 重置所有演出節點狀態
  stageFarewell.classList.remove('show');
  stageRayshift.classList.remove('show');
  if (sub1) sub1.classList.remove('visible');
  if (sub2) sub2.classList.remove('visible');
  if (rayEn) rayEn.textContent = 'RAYSHIFT IN PROGRESS...';
  if (rayZh) {
    rayZh.classList.remove('done');
    rayZh.textContent = '靈子轉移進行中 // 脫離深海電腦樂土 SE.RA.PH';
  }

  overlay.classList.add('active');
  void overlay.offsetWidth;

  let finished = false;
  const finishEnding = () => {
    if (finished) return;
    finished = true;
    clearEndingStageTimers();
    overlay.classList.remove('active');
    stageFarewell.classList.remove('show');
    stageRayshift.classList.remove('show');
    isEndingSequenceOpen = false;
    if (typeof onComplete === 'function') onComplete();
  };

  if (btnSkip) {
    btnSkip.onclick = () => {
      SoundFX.playSlash(680, 0.08);
      finishEnding();
    };
  }

  // Stage 1（0.0s ~ 10.0s）：金色之海光點道別（cg_ending_farewell.jpg + 緩慢 Ken Burns + 溫柔逐句淡入）
  stageFarewell.classList.add('show');
  endingStageTimers.push(setTimeout(() => {
    if (sub1) sub1.classList.add('visible');
  }, 1500));
  endingStageTimers.push(setTimeout(() => {
    if (sub2) sub2.classList.add('visible');
  }, 4800));

  // Stage 2（10.0s ~ 14.8s，共 4.8s）：靈子轉移返回迦勒底（青白色垂直光柱 + 掃描線）
  endingStageTimers.push(setTimeout(() => {
    stageFarewell.classList.remove('show');
    stageRayshift.classList.add('show');
    SoundFX.playSkillChime(660, 1320);
  }, 10000));

  endingStageTimers.push(setTimeout(() => {
    if (rayEn) rayEn.textContent = 'RAYSHIFT COMPLETE // CHALDEA';
    if (rayZh) {
      rayZh.textContent = '靈子轉移完成：歡迎回到迦勒底';
      rayZh.classList.add('done');
    }
    SoundFX.playSkillChime(880, 1760);
  }, 12400));

  // Stage 3（14.8s）：淡出轉場並無縫銜接後日談輪播
  endingStageTimers.push(setTimeout(() => {
    finishEnding();
  }, 14800));
}

// 殺生院祈荒擊敗回呼：先淡出戰鬥 BGM 並等待擊敗語音完全播畢 -> 切入謝幕曲 bgm_ending_farewell.mp3 ＋ 金色之海道別 -> 靈子轉移 -> 後日談輪播 -> 直達記憶相簿
window.__onKiaraBossDefeated = () => {
  try {
    if (bossRushState.active) {
      handleBossRushClear();
      return;
    }
    if (player.pos.y > 25) {
      const safePos = getCurrentPlatformSpawnPos();
      player.pos.copy(safePos);
      melt.root.position.copy(safePos);
    }

    // 首次通關永久解鎖 SE.RA.PH 最高難度
    const wasSeraphLocked = !isSeraphDifficultyUnlocked();
    if (wasSeraphLocked) {
      setSeraphDifficultyUnlocked(true);
      pendingSeraphUnlockNotice = true;
    }

    // 紀錄本次終章通關戰績（總耗時、擊破、極限迴避、最高連擊、靈基強化與聯動）並檢查通關成就
    const clearSummary = captureAndSaveRunSummary();
    checkAndUnlockAchievements({ clearedDiffId: clearSummary.diffId, silent: true });

    // 先柔和淡出戰鬥 BGM，靜待殺生院 defeat 語音完整播畢後才啟動謝幕 BGM 與金色之海道別 CG
    LocalBGM.fadeOut(1500);
    updateBossHUD(null);
    showBanner('魔性菩薩・殺生院祈荒 討伐完成！', 'SE.RA.PH 終章通關 // 金色之海即將化作光點消散...', 3200, false);

    const finalizeUnlockAndEpilogue = () => {
      try {
        const diffId = (getDifficultyConfig && getDifficultyConfig().id) || 'standard';
        const newlyUnlockedList = [];
        const tryUnlock = (id) => {
          const r = unlockCG(id);
          if (r && r.newlyUnlocked && r.cg) newlyUnlockedList.push(r.cg);
          return r;
        };

        // 任意難度通關：金色之海道別 cg_ending_farewell ＋ 終章主視覺 cg_title_2 ＋ 後日談 cg_09
        tryUnlock('cg_ending_farewell');
        const finaleRes = tryUnlock('cg_title_2');
        tryUnlock('cg_09');

        // STANDARD 以上難度通關：後日談 cg_10〈純白之翼的休憩〉＋ cg_12〈月光下的永恆誓約〉
        if (diffId === 'standard' || diffId === 'seraph') {
          tryUnlock('cg_10');
          tryUnlock('cg_12');
        }

        // SE.RA.PH 最高難度通關：後日談 cg_13〈晴空庭園的捧花〉＋ 隱藏彩蛋 cg_14〈深紅裂隙：Alter 反轉〉
        if (diffId === 'seraph') {
          tryUnlock('cg_13');
          tryUnlock('cg_14');
        }

        // 通關一次且相簿已解鎖達 10 張：自動解鎖 cg_11〈失落之室的圓舞曲〉
        if (getGalleryProgress().unlocked >= 10) {
          tryUnlock('cg_11');
        }

        refreshGalleryBadges();
        checkAndUnlockAchievements({ clearedDiffId: diffId, silent: true });
        saveGameProgress();

        if (newlyUnlockedList.length > 0) {
          newlyUnlockedList.forEach(cg => showMemoryUnlockToast(cg));
        } else if (finaleRes && finaleRes.cg) {
          showMemoryUnlockToast(finaleRes.cg, '魔性菩薩討伐達成 // 終章與後日談 CG 已典藏於相簿');
        }

        // 無縫呼叫後日談輪播，播放完畢後直接開啟記憶相簿（關閉相簿即返回主畫面並保留通關與難度解鎖進度）
        returnToTitleAfterEpilogue = true;
        if (!isEpilogueOpen()) {
          startEpilogueCarousel({ returnToGallery: true });
        }
      } catch (err) {
        console.error('[KiaraDefeat] 解鎖相簿 CG 發生異常：', err);
      }
    };

    // 單次觸發防護 ＋ 6 秒逾時防呆（確保即使靜音或語音檔遺失也不會卡關）
    let farewellStarted = false;
    let voiceFallbackTimer = null;
    const beginFarewellAndEndingBgm = () => {
      if (farewellStarted) return;
      farewellStarted = true;
      if (voiceFallbackTimer) {
        clearTimeout(voiceFallbackTimer);
        voiceFallbackTimer = null;
      }
      LocalBGM.fadeToMode('ending', false, 1200);
      playSeraphEndingSequence(finalizeUnlockAndEpilogue);
    };

    voiceFallbackTimer = setTimeout(beginFarewellAndEndingBgm, 6000);
    const voicePlayed = playKiaraVoice('defeat', () => {
      // 語音自然播畢後留 0.45 秒餘韻空白，再溫柔切入謝幕曲與道別 CG
      setTimeout(beginFarewellAndEndingBgm, 450);
    });
    if (!voicePlayed) {
      // 若玩家靜音或無法播放語音，停留 1.4 秒崩壞光效後直接切入謝幕演出
      if (voiceFallbackTimer) {
        clearTimeout(voiceFallbackTimer);
        voiceFallbackTimer = null;
      }
      setTimeout(beginFarewellAndEndingBgm, 1400);
    }
  } catch (err) {
    console.error('[KiaraDefeat] 啟動終章謝幕演出異常：', err);
  }
};

loadGameProgress();
initFloorStageState();

const clock = new THREE.Clock();

// 模組級暫存向量與輕量級 1Hz FPS 計數器（避免 animateFrame 每幀 GC 與頻繁寫入 DOM）
const _prevPlayerPos = new THREE.Vector3();
const _pTip = new THREE.Vector3();
const _camOffset = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _midLook = new THREE.Vector3();
const _goldPos = new THREE.Vector3();
const _spreadPos = new THREE.Vector3();
const _waveHitPos = new THREE.Vector3();
const _respawnSparkPos = new THREE.Vector3();

let dyingVfxAccum = 0;
let fpsFrameCount = 0;
let fpsLastUpdateMs = performance.now();
const fpsCounterEl = document.getElementById('fps-counter');

function updateFpsCounter() {
  fpsFrameCount++;
  const now = performance.now();
  const elapsed = now - fpsLastUpdateMs;
  if (elapsed >= 1000) {
    const fps = Math.round((fpsFrameCount * 1000) / elapsed);
    fpsFrameCount = 0;
    fpsLastUpdateMs = now;
    if (fpsCounterEl) {
      fpsCounterEl.textContent = `FPS: ${fps}`;
      fpsCounterEl.style.color = fps >= 50 ? '#4ade80' : (fps >= 30 ? '#fbbf24' : '#f87171');
    }
  }
}

function animate() {
  requestAnimationFrame(animate);
  updateFpsCounter();
  try {
    animateFrame();
  } catch (err) {
    console.error('[animate] 主迴圈防呆捕獲異常：', err);
    try { composer.render(); } catch (e) {}
  }
}

function animateFrame() {
  const rawDt = Math.min(clock.getDelta(), 0.05);

  if (IS_MOBILE_TOUCH) {
    const showTouchBattle = isGameStarted && !isAnyOverlayModalOpen();
    document.body.classList.toggle('in-battle', showTouchBattle);
    const fsTitleBtn = document.getElementById('btn-title-fullscreen');
    if (fsTitleBtn) fsTitleBtn.style.visibility = isGameStarted ? 'hidden' : 'visible';
  }

  if (!isGameStarted) {
    composer.render();
    return;
  }

  if (isAnyOverlayModalOpen()) {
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
  if (player.dyingTimer <= 0 && player.respawnHoldTimer <= 0) {
    if (bossRushState.active) {
      if (bossRushState.timerRunning) {
        bossRushState.elapsedSec += dt;
      }
      updateBossRushHudUI();
    } else if (masterDefenseState.active) {
      if (masterDefenseState.running) {
        masterDefenseState.elapsedSec += dt;
        if (masterDefenseState.masterInvulnTimer > 0) {
          masterDefenseState.masterInvulnTimer = Math.max(0, masterDefenseState.masterInvulnTimer - dt);
        }
        // 緩慢跟隨邏輯：當 Meltryllis 距離御主超過 14m 時，御主緩慢朝玩家方向移動並保持於約 9.5m 停止
        const dxM = player.pos.x - masterDefenseState.masterPos.x;
        const dzM = player.pos.z - masterDefenseState.masterPos.z;
        let distToMaster = Math.hypot(dxM, dzM);
        if (distToMaster > 14.0) {
          masterDefenseState.isFollowing = true;
        } else if (distToMaster <= 9.5) {
          masterDefenseState.isFollowing = false;
        }
        if (masterDefenseState.isFollowing && distToMaster > 0.25) {
          const followSpd = 3.45;
          const stepX = (dxM / distToMaster) * followSpd * dt;
          const stepZ = (dzM / distToMaster) * followSpd * dt;
          moveEntitySafely(masterDefenseState.masterPos, stepX, stepZ, 0.72);
          masterDefenseState.masterPos.y = getGroundHeightAt(masterDefenseState.masterPos.x, masterDefenseState.masterPos.z);
          masterDefenseState.walkYaw = Math.atan2(dxM, dzM);
          distToMaster = Math.hypot(
            player.pos.x - masterDefenseState.masterPos.x,
            player.pos.z - masterDefenseState.masterPos.z
          );
        }

        // 偵測周圍是否有魔物逼近御主（8.5m 內觸發警戒站姿與認真表情）
        let enemyNearMaster = false;
        for (let ei = 0; ei < enemies.length; ei++) {
          const en = enemies[ei];
          if (!en || en.hp <= 0 || en.dyingTimer > 0) continue;
          const ed = Math.hypot(en.group.position.x - masterDefenseState.masterPos.x, en.group.position.z - masterDefenseState.masterPos.z);
          if (ed < 8.5) { enemyNearMaster = true; break; }
        }

        // 判定 Meltryllis 是否處於御主 12m 魔力供給光環內
        const nowLinked = distToMaster <= masterDefenseState.manaLinkRadius;
        if (masterDefenseState.manaLinkActive && !nowLinked) {
          const nowMs = performance.now();
          if (nowMs - masterDefenseState.lastUnlinkNoticeAt > 6000) {
            masterDefenseState.lastUnlinkNoticeAt = nowMs;
            showBanner('魔力供給中斷', '已離開御主 12m 光環，紅線斷開！請返回協防恢復 Buff！', 2000, false);
          }
        }
        masterDefenseState.manaLinkActive = nowLinked;
        updateMasterDefenseVFX(
          dt,
          clock.elapsedTime,
          player.pos,
          nowLinked,
          masterDefenseState.masterHp,
          masterDefenseState.masterMaxHp,
          {
            masterPos: masterDefenseState.masterPos,
            isWalking: masterDefenseState.isFollowing,
            walkYaw: masterDefenseState.walkYaw,
            enemyNear: enemyNearMaster
          }
        );

        // 波次清除檢測與 3 秒喘息回復
        if (masterDefenseState.breatherTimer > 0) {
          masterDefenseState.breatherTimer = Math.max(0, masterDefenseState.breatherTimer - dt);
          if (masterDefenseState.breatherTimer <= 0) {
            startMasterDefenseWave(masterDefenseState.wave + 1);
          }
        } else {
          const remaining = enemies.filter(e => e.hp > 0 && !(e.dyingTimer > 0) && e.kind !== 'demonScale').length;
          if (remaining === 0) {
            masterDefenseState.breatherTimer = 3.0;
            const meltHeal = Math.round(player.maxHp * 0.18);
            const masterHeal = Math.round(masterDefenseState.masterMaxHp * 0.08);
            player.hp = Math.min(player.maxHp, player.hp + meltHeal);
            player.mp = Math.min(player.maxMp, player.mp + Math.round(player.maxMp * 0.25));
            masterDefenseState.masterHp = Math.min(masterDefenseState.masterMaxHp, masterDefenseState.masterHp + masterHeal);
            SoundFX.playSkillChime(660, 1320);
            spawnShockwave(masterDefenseState.masterPos, 0x34d399, 7.2, 0.55);
            showBanner(
              `WAVE ${masterDefenseState.wave} 防守成功！`,
              `喘息 3 秒並小幅回復（Melt +${meltHeal} HP / 御主 +${masterHeal} HP）`,
              2600,
              false
            );

            // 波次推進自動換景（於 3 秒喘息期間平滑轉場：WAVE 4 切另一前段場景 -> WAVE 7 深海核心 -> WAVE 11 金色蓮花天國）
            const upcomingWave = masterDefenseState.wave + 1;
            if (upcomingWave === 4) {
              const otherEarlyIdx = masterDefenseState.startThemeIdx === 0 ? 1 : 0;
              const otherName = otherEarlyIdx === 1 ? '和風電腦都市' : '廢棄之踵';
              triggerMasterDefenseThemeTransition(otherEarlyIdx, `領域潛行 // 進入深層：${otherName}`, false);
            } else if (upcomingWave === 7) {
              triggerMasterDefenseThemeTransition(2, '領域潛行 // 進入深層：深海核心', false);
            } else if (upcomingWave === 11) {
              triggerMasterDefenseThemeTransition(3, '終局領域 // 魔性菩薩・金色蓮花天國', true);
            }
          }
        }
      } else {
        updateMasterDefenseVFX(dt, clock.elapsedTime, player.pos, true, masterDefenseState.masterHp, masterDefenseState.masterMaxHp);
      }
      updateMasterDefenseHudUI();
    } else {
      player.runElapsedSec = (player.runElapsedSec || 0) + dt;
    }
  }
  if (bossRushState.active && bossRushState.nextStageTimer > 0) {
    bossRushState.nextStageTimer = Math.max(0, bossRushState.nextStageTimer - dt);
    if (bossRushState.nextStageTimer <= 0 && bossRushState.pendingStage > 0) {
      const nextSt = bossRushState.pendingStage;
      bossRushState.pendingStage = 0;
      prepareBossRushStage(nextSt, true);
    }
  }
  const stats = getComputedStats();
  _prevPlayerPos.copy(player.pos);

  if (player.perfectDodgeCooldown > 0) player.perfectDodgeCooldown -= dt;
  if (player.dodgeWindowTimer > 0) player.dodgeWindowTimer -= dt;
  if (player.bulletTimeTimer > 0) {
    player.bulletTimeTimer -= dt;
    if (player.bulletTimeTimer <= 0) {
      player.bulletTimeTimer = 0;
      player.canCounter = false;
    }
  }
  if (player.npCutinFreezeTimer > 0) {
    player.npCutinFreezeTimer = Math.max(0, player.npCutinFreezeTimer - dt);
  }
  const worldDt = player.npCutinFreezeTimer > 0 ? 0 : (player.bulletTimeTimer > 0 ? dt * 0.22 : dt);

  // --- 1. 角色 3 秒「英靈退去」金色霧氣與白光靈基解體演出（節流防 Overdraw 卡頓） ---
  if (player.dyingTimer > 0) {
    player.dyingTimer -= dt;
    const dissolveRatio = Math.min(1, 1 - Math.max(0, player.dyingTimer / 3.0));
    melt.setDissolveEffect(dissolveRatio);

    dyingVfxAccum += dt;
    if (dyingVfxAccum >= 0.12) {
      dyingVfxAccum = 0;
      spawnDenseMistCloud(player.pos, Math.random() < 0.5 ? 0xfbbf24 : 0xfef08a, 2, 0.95, 2.0, 0.62);
      const ang = Math.random() * Math.PI * 2;
      const rad = 0.3 + Math.random() * 1.4;
      _goldPos.set(
        player.pos.x + Math.cos(ang) * rad,
        player.pos.y + 0.3 + Math.random() * 1.6,
        player.pos.z + Math.sin(ang) * rad
      );
      spawnSparks(_goldPos, 2, 0xfbbf24, 4.2, 4.5);
    }

    if (player.dyingTimer <= 0) {
      player.dyingTimer = 0;
      player.state = 'idle';
      melt.setDissolveEffect(1.0);
      if (masterDefenseState.active) {
        if (masterDefenseState.seals >= 3) {
          openReviveModal();
        } else {
          endMasterDefenseMode('melt_fallen');
        }
      } else if (player.revivesRemaining > 0) {
        openReviveModal();
      } else {
        openDefeatModal();
      }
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

    if (Math.random() < 0.28) {
      _respawnSparkPos.set(player.pos.x, player.pos.y + 1.0, player.pos.z);
      spawnSparks(_respawnSparkPos, 1, 0x80f4ff, 3.5, 3.5);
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
  if (player.skillQFollowTimer > 0) player.skillQFollowTimer = Math.max(0, player.skillQFollowTimer - dt);
  if (player.skillRComboTimer > 0) player.skillRComboTimer = Math.max(0, player.skillRComboTimer - dt);
  if (player.dodgeFollowTimer > 0) player.dodgeFollowTimer = Math.max(0, player.dodgeFollowTimer - dt);
  if (player.swallowCooldown > 0) player.swallowCooldown = Math.max(0, player.swallowCooldown - dt);
  if (player.perfectCounterFollowTimer > 0) player.perfectCounterFollowTimer = Math.max(0, player.perfectCounterFollowTimer - dt);
  if (shiftState.earlyDodgeTimer > 0) shiftState.earlyDodgeTimer = Math.max(0, shiftState.earlyDodgeTimer - dt);
  if (pendingMidBossRewardTimer > 0) {
    pendingMidBossRewardTimer -= dt;
    if (pendingMidBossRewardTimer <= 0) {
      pendingMidBossRewardTimer = 0;
      // 擊敗中級 BOSS 時於距玩家 3.5~4.5 單位安全位置生成 SE.RA.PH 數據寶箱（防重疊瞬觸）
      try {
        const midChestSpot = findLootChestSpot(lastMidBossDefeatPos, 3.6);
        spawnDataChest(midChestSpot);
      } catch (err) {
        console.error('[midBossChest] 生成失敗：', err);
      }
      lastMidBossDefeatPos = null;
      queueTalentPick(1, forceUnlockEOnNextModal);
      if (isCommandSealModalOpen) {
    const ck = e.key.toLowerCase();
    if (ck === '1') { e.preventDefault(); useCommandSeal('np'); }
    else if (ck === '2') { e.preventDefault(); useCommandSeal('heal'); }
    else if (ck === 'g') { e.preventDefault(); closeCommandSealModal(); }
    return;
  }
  if (isTalentModalOpen) {
        updateHUD();
        composer.render();
        return;
      }
    }
  }
  if (floorState.bossDefeated && !floorBossRewardGranted) {
    floorBossRewardGranted = true;
    if (masterDefenseState.active) {
      // 孤挺花的誓言：擊破第 3 / 5 波魔神柱時自動回復少量 HP 並交由波次迴圈判定清波
      const pillarHeal = Math.round(player.maxHp * 0.20);
      player.hp = Math.min(player.maxHp, player.hp + pillarHeal);
      SoundFX.playSkillChime(784, 1568);
      spawnShockwave(player.pos, 0x38bdf8, 7.5, 0.52);
      showBanner('魔神柱擊破！', `成功排除威脅！回復 +${pillarHeal} HP，清除剩餘敵人即可完成本波！`, 2200, false);
    } else if (bossRushState.active) {
      if (bossRushState.stage < 7) {
        const healAmt = Math.round(player.maxHp * 0.35);
        const mpAmt = Math.round(player.maxMp * 0.35);
        player.hp = Math.min(player.maxHp, player.hp + healAmt);
        player.mp = Math.min(player.maxMp, player.mp + mpAmt);
        player.np = Math.min(100, player.np + 30);
        // 清理該柱殘留召喚小怪，準備無縫進入下一位魔神柱或最終殺生院
        for (let i = enemies.length - 1; i >= 0; i--) {
          scene.remove(enemies[i].group);
          enemies.splice(i, 1);
        }
        SoundFX.playSkillChime(660, 1320);
        spawnShockwave(player.pos, 0x34d399, 8.0, 0.58);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 22, 0x6ee7b7, 6.5, 4.5);
        const nextSt = bossRushState.stage + 1;
        bossRushState.pendingStage = nextSt;
        bossRushState.nextStageTimer = 1.85;
        showBanner(
          `BOSS RUSH // STAGE ${bossRushState.stage} 擊破！`,
          `靈基回復 +35% HP（+${healAmt}）！1.8 秒後切入 ${nextSt >= 7 ? 'FINAL：殺生院祈荒' : `STAGE ${nextSt} / 7 魔神柱`}...`,
          1850,
          false
        );
      }
    } else {
      // 擊敗關卡 BOSS 時於場地戰利品處生成 SE.RA.PH 數據寶箱（避開玩家與傳送門）
      try {
        let bossChestPreferred = player.pos.clone().add(new THREE.Vector3(Math.sin(player.yaw) * 4.0, 0, Math.cos(player.yaw) * 4.0));
        if (floorState.exitPortalPos && bossChestPreferred.distanceTo(floorState.exitPortalPos) < 3.6) {
          bossChestPreferred = player.pos.clone().add(new THREE.Vector3(-Math.sin(player.yaw) * 3.8, 0, -Math.cos(player.yaw) * 3.8));
        }
        spawnDataChest(findLootChestSpot(bossChestPreferred, 3.6));

        // 通關最終章（Floor 7+ 魔性菩薩・金色蓮花天國）自動解鎖紀念主視覺〈純白誓約的謝幕〉
        if (floorState.floor >= 7) {
          const finaleRes = unlockCG('cg_title_2');
          if (finaleRes.newlyUnlocked && finaleRes.cg) {
            showMemoryUnlockToast(finaleRes.cg, '終章魔性菩薩討伐紀念 // 已收錄至記憶相簿');
          }
        }
      } catch (err) {
        console.error('[bossChest] 生成或解鎖異常：', err);
      }
      queueTalentPick(1, false);
      if (isCommandSealModalOpen) {
    const ck = e.key.toLowerCase();
    if (ck === '1') { e.preventDefault(); useCommandSeal('np'); }
    else if (ck === '2') { e.preventDefault(); useCommandSeal('heal'); }
    else if (ck === 'g') { e.preventDefault(); closeCommandSealModal(); }
    return;
  }
  if (isTalentModalOpen) {
        updateHUD();
        composer.render();
        return;
      }
    }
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

  if (player.kiaraNpLockTimer > 0) {
    player.kiaraNpLockTimer = Math.max(0, player.kiaraNpLockTimer - dt);
  }
  let inX = 0, inZ = 0;
  if (player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && player.kiaraNpLockTimer <= 0) {
    if (keys['w']) inZ += 1;
    if (keys['s']) inZ -= 1;
    if (keys['a']) inX += 1;
    if (keys['d']) inX -= 1;
    if (IS_MOBILE_TOUCH && (touchMoveState.inX !== 0 || touchMoveState.inZ !== 0)) {
      inX += touchMoveState.inX;
      inZ += touchMoveState.inZ;
    }
  }
  const hasMoveInput = (inX * inX + inZ * inZ) > 0.0004;

  // 長按 Shift 超過 0.18 秒不放 + 方向鍵移動 -> 進入花式滑冰高速奔跑模式（不消耗閃避冷卻）
  // 行動版支援「自動維持滑行（Auto-Slide）」：只要左搖桿位移 > 0.15 即持續滑行，放開搖桿自動結束
  const mobileJoyMag = IS_MOBILE_TOUCH ? Math.hypot(touchMoveState.inX, touchMoveState.inZ) : 0;
  if (IS_MOBILE_TOUCH && shiftState.autoSlideActive && mobileJoyMag <= 0.15) {
    shiftState.autoSlideActive = false;
    shiftState.isSkating = false;
  }
  if (shiftState.down && player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && !isBusy()) {
    shiftState.holdTime += dt;
    if (shiftState.holdTime > 0.18 && hasMoveInput) {
      shiftState.isSkating = true;
      if (IS_MOBILE_TOUCH && mobileJoyMag > 0.15) {
        shiftState.autoSlideActive = true;
      }
    } else if (!hasMoveInput) {
      shiftState.isSkating = false;
    }
  } else if (IS_MOBILE_TOUCH && shiftState.autoSlideActive && mobileJoyMag > 0.15 && player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && !isBusy()) {
    shiftState.isSkating = true;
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
          if (getEnemyDist(en, player.pos) < 7.2 * stats.reachMult) {
            const hp = getEnemyHitPos(en, player.pos);
            const toEn = hp.clone().sub(player.pos).setY(0);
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

  } else if (player.state === 'dodgeBackflip') {
    // [通用閃避派生：3 連後空翻踢擊 (0~0.96s) -> 空中蓄力 0.25s (0.96~1.21s) -> 高速斜向飛踢突進 (1.21~1.46s) -> 安全落地 (1.46~1.80s)]
    player.stateTimer += dt;
    const t = player.stateTimer;
    const db = player.dodgeBackflipData;
    const fwdX = Math.sin(player.yaw);
    const fwdZ = Math.cos(player.yaw);

    if (t < 0.96) {
      // 連續 3 次後空翻踢擊（每次 0.32s）：前兩下縮減後退距離約減半，第 3 下改為原地高仰後空翻並放大前向水刃判定確保穩定命中！
      const flipIdx = Math.min(2, Math.floor(t / 0.32));
      const flipT = (t - flipIdx * 0.32) / 0.32;
      const backSpd = flipIdx === 0 ? 3.1 : (flipIdx === 1 ? 2.8 : 0.55);
      moveEntitySafely(player.pos, -fwdX * backSpd * dt, -fwdZ * backSpd * dt);
      const gy = getGroundHeightAt(player.pos.x, player.pos.z);
      const peakH = flipIdx === 0 ? 1.45 : (flipIdx === 1 ? 1.75 : 2.20);
      // 第 3 次後空翻後半段停留在空中最高點銜接滯空蓄力
      const hArc = (flipIdx === 2 && flipT > 0.5)
        ? (peakH * (0.92 + 0.08 * Math.sin(flipT * Math.PI)))
        : Math.sin(flipT * Math.PI) * peakH;
      player.pos.y = gy + hArc;

      if (!db.flipsHitDone[flipIdx] && flipT >= 0.40) {
        db.flipsHitDone[flipIdx] = true;
        const isThird = flipIdx === 2;
        const dmgMult = db.dmgMult || 1.0;
        SoundFX.playSlash(760 + flipIdx * 115, isThird ? 0.15 : 0.12);
        melt.root.position.copy(player.pos);
        melt.root.rotation.y = player.yaw;
        melt.spawnAfterimage(scene, db.isPerfectDodge ? 0xfde047 : (flipIdx % 2 === 0 ? 0x7df9ff : 0x818cf8), 0.32);
        const arcPos = player.pos.clone().add(new THREE.Vector3(fwdX * (isThird ? 1.95 : 1.25), 0.85, fwdZ * (isThird ? 1.95 : 1.25)));
        spawnDiagonalSlashTrail(arcPos, player.yaw, flipIdx % 2 === 0 ? 0.55 : -0.55, flipIdx % 2 === 0 ? 1.15 : -1.15, isThird ? 0x7df9ff : 0xbae6fd, isThird ? 1.42 : 1.10);
        if (isThird) {
          // 第 3 下附帶向前延伸的青藍水刃扇形斬擊波，徹底杜絕空揮
          spawnSlashWave(player.pos.clone().add(new THREE.Vector3(0, 0.5, 0)), player.yaw, 0.04, 0x7df9ff, 2.30 * stats.reachMult);
        }
        spawnSparks(arcPos, isThird ? 16 : 10, 0x7df9ff, 7, 5);
        const hitCenter = isThird ? arcPos : player.pos;
        const hitRad = (isThird ? 6.0 : 4.8) * stats.reachMult;
        for (const en of [...enemies]) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          const dCenter = getEnemyDist(en, hitCenter);
          const dSelf = getEnemyDist(en, player.pos);
          if (dCenter < (en.isBoss ? hitRad + 0.8 : hitRad) || dSelf < 4.6 * stats.reachMult) {
            const hp = getEnemyHitPos(en, player.pos);
            const push = hp.clone().sub(player.pos).setY(0).normalize().multiplyScalar(isThird ? 5.5 : 4.5);
            damageEnemy(en, Math.round((isThird ? 150 : 125) * dmgMult), push, db.isPerfectDodge ? '#fde047' : '#7df9ff', isThird, 6);
          }
        }
      }
    } else if (t < 1.21) {
      // 空中短暫 0.25s 蓄力停頓（自動鎖定目標並聚氣發光）
      const gy = getGroundHeightAt(player.pos.x, player.pos.z);
      player.pos.y = gy + 2.18;
      if (!db.chargeFxDone) {
        db.chargeFxDone = true;
        autoFaceTarget(18.0);
        const lockEn = (player.lockedTarget && player.lockedTarget.hp > 0 && !(player.lockedTarget.dyingTimer > 0))
          ? player.lockedTarget
          : findNearestAliveEnemy(player.pos, 18.0);
        db.diveTargetEnemy = lockEn;
        SoundFX.playChargeUp(0.32);
        spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x7df9ff, 4.4, 0.34);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 16, 0xbae6fd, 5, 5);
      }
    } else if (t < 1.46) {
      // 高速斜向下飛踢突進（Ease-Out Expo）
      if (!db.diveInit) {
        db.diveInit = true;
        db.diveStartPos.copy(player.pos);
        const targetEn = (db.diveTargetEnemy && db.diveTargetEnemy.hp > 0 && !(db.diveTargetEnemy.dyingTimer > 0))
          ? db.diveTargetEnemy
          : findNearestAliveEnemy(player.pos, 18.0);
        let tx, tz;
        if (targetEn) {
          const thp = getEnemyHitPos(targetEn, player.pos);
          const dx = thp.x - player.pos.x;
          const dz = thp.z - player.pos.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.1) player.yaw = Math.atan2(dx, dz);
          const stopDist = Math.max(0.8, d - 1.15);
          const dirX = d > 0.01 ? dx / d : Math.sin(player.yaw);
          const dirZ = d > 0.01 ? dz / d : Math.cos(player.yaw);
          tx = player.pos.x + dirX * Math.min(11.5, stopDist);
          tz = player.pos.z + dirZ * Math.min(11.5, stopDist);
        } else {
          tx = player.pos.x + Math.sin(player.yaw) * 6.8;
          tz = player.pos.z + Math.cos(player.yaw) * 6.8;
        }
        // 尋找可通行安全落點
        let safeX = db.diveStartPos.x, safeZ = db.diveStartPos.z;
        for (let step = 1.0; step >= 0.0; step -= 0.15) {
          const cx = THREE.MathUtils.lerp(db.diveStartPos.x, tx, step);
          const cz = THREE.MathUtils.lerp(db.diveStartPos.z, tz, step);
          if (isWorldWalkable(cx, cz)) { safeX = cx; safeZ = cz; break; }
        }
        db.diveTargetPos.set(safeX, getGroundHeightAt(safeX, safeZ), safeZ);
        SoundFX.playSlash(1080, 0.16);
      }

      const diveP = Math.min(1, (t - 1.21) / 0.25);
      const expo = diveP >= 1 ? 1 : (1 - Math.pow(2, -9 * diveP));
      player.pos.lerpVectors(db.diveStartPos, db.diveTargetPos, expo);

      if (db.diveAfterimages < 2 && diveP >= (db.diveAfterimages === 0 ? 0.15 : 0.45)) {
        db.diveAfterimages++;
        melt.root.position.copy(player.pos);
        melt.root.rotation.y = player.yaw;
        melt.spawnAfterimage(scene, 0x38bdf8, 0.34);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 8, 0x7df9ff, 6, 4);
      }

      if (!db.diveHitDone && diveP >= 0.86) {
        db.diveHitDone = true;
        player.hitStopTimer = 0.06;
        camState.shake = 0.44;
        SoundFX.playHit(true);
        spawnGroundCrackVFX(db.diveTargetPos, 0x38bdf8, 0x7c3aed, 0.95);
        spawnShockwave(db.diveTargetPos, 0x7df9ff, 6.8 * stats.reachMult, 0.44);
        spawnCrossGlint(db.diveTargetPos.clone().add(new THREE.Vector3(0, 0.9, 0)), 0xe0f7ff, 5.4, 0.50);
        spawnSparks(db.diveTargetPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 22, 0xbae6fd, 9, 7);
        for (const en of [...enemies]) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          if (getEnemyDist(en, db.diveTargetPos) < (en.isBoss ? 5.8 : 5.2) * stats.reachMult) {
            const hp = getEnemyHitPos(en, db.diveTargetPos);
            const toEn = hp.clone().sub(db.diveTargetPos).setY(0);
            const push = (toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw))).multiplyScalar(15.5);
            damageEnemy(en, Math.round(310 * (db.dmgMult || 1.0)), push, db.isPerfectDodge ? '#fde047' : '#7df9ff', true, 16);
          }
        }
      }
    } else {
      // 緩衝安全著地
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
    }

    if (player.stateTimer >= player.stateDuration) {
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.dodgeBackflipData = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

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
        const hp = getEnemyHitPos(en, strikePos);
        const distFromStrike = hp.distanceTo(strikePos);
        const distFromPlayer = getEnemyDist(en, player.pos);
        const hitRange = (en.isBoss ? 8.2 : 7.6) * stats.reachMult;
        if (distFromStrike < hitRange || distFromPlayer < 4.5 * stats.reachMult) {
          const toEn = hp.clone().sub(player.pos).setY(0);
          const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
          const pushForce = pushDir.clone().multiplyScalar(18.0);
          if (en.isMidBoss) {
            moveEntitySafely(en.group.position, pushDir.x * 4.8, pushDir.z * 4.8, 0.85);
          }
          damageEnemy(en, 360, pushForce, '#ffeb3b', true, 22);
        }
      }
      if (getTalentRank('dodge_swallow_evolve') > 0 && player.swallowCooldown <= 0) {
        player.perfectCounterFollowTimer = 1.20;
      }
    }
    if (player.stateTimer >= player.stateDuration) {
      // 反擊側踢結束後（若已習得飛燕蹴進化且未冷卻）開放完整 1.2 秒派生窗口
      if (getTalentRank('dodge_swallow_evolve') > 0 && player.swallowCooldown <= 0) {
        player.perfectCounterFollowTimer = 1.20;
        SoundFX.playSkillChime(880, 1320);
      }
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillQ') {
    const qd = player.skillQ_data || { phase: 'asc3', countered: false, sweepDone: false, slamDone: false };
    const isAsc3 = player.ascension === 3;

    if (!isAsc3 && qd.phase === 'stance') {
      // [靈基 1 Q 長按蓄力反擊架勢（最長 2.5s）] 放開 Q 或期滿即進入「側踢 → 前翻下劈」；期間受擊立即免傷反擊！
      qd.stanceTime += dt;
      player.stateTimer = qd.stanceTime;
      qd.chargeRatio = Math.min(1, qd.stanceTime / qd.maxStance);
      melt.tips.shieldAura.visible = true;
      autoFaceTarget(10.0);

      qd.auraTimer += dt;
      if (qd.auraTimer >= 0.52) {
        qd.auraTimer = 0;
        const ringColor = qd.chargeRatio >= 0.80 ? 0xfde047 : 0x38bdf8;
        spawnShockwave(player.pos, ringColor, 3.6 + qd.chargeRatio * 1.4, 0.36);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 6, ringColor, 4, 4);
      }

      // 同時支援桌面鍵盤（keys['q'] / isHoldingQ）與行動觸控（isHoldingQ）長按蓄力；期滿 2.5s 或放開時才進入斬擊並結算 CD
      if (qd.stanceTime >= qd.maxStance || (!isHoldingQ && !keys['q'] && qd.stanceTime >= 0.08)) {
        isHoldingQ = false;
        applySkillQCooldownOnce(qd);
        qd.phase = 'attack';
        qd.attackTimer = 0;
        qd.attackDur = 1.50;
        melt.tips.shieldAura.visible = (player.buffTimer > 0 && player.buffType === 'shield');
      }

    } else {
      // [統一基礎連段：側踢 → 前翻下劈]（靈基 3 1.70s / 靈基 1 放開或反擊皆執行此俐落 2 段；反擊成功結束後點亮 [Q] 1.5s 追擊派生！）
      if (!isAsc3) {
        qd.attackTimer += dt;
      } else {
        player.stateTimer += dt;
      }
      const pTime = isAsc3 ? player.stateTimer : (0.55 + qd.attackTimer);
      const t1 = isAsc3 ? 0.20 : 0.55;
      const t2 = t1 + 0.23;
      const t3 = t2 + 0.27;
      const t4 = t3 + 0.60;
      const mult = (!isAsc3 && qd.countered) ? (qd.counterMult || 1.3) : 1.0;
      const fxColHex = (!isAsc3 && qd.countered) ? (qd.perfectCounter ? 0xfde047 : 0x7df9ff) : 0x60a5fa;
      const fxTextCol = (!isAsc3 && qd.countered) ? (qd.perfectCounter ? '#fde047' : '#7df9ff') : '#93c5fd';

      if (pTime >= t1 + 0.08 && !qd.sweepDone) {
        qd.sweepDone = true;
        SoundFX.playSlash(qd.countered ? 820 : 700, 0.14);
        if (isAsc3) {
          spawnWaterWaveProjectile(player.pos, player.yaw, false, 185, stats.reachMult);
          spawnShockwave(player.pos, 0x00f0ff, 4.2 * stats.reachMult, 0.30);
        } else {
          spawnSlashWave(player.pos, player.yaw, 0.05, fxColHex, (qd.countered ? 2.05 : 1.8) * stats.reachMult);
          for (const en of [...enemies]) {
            if (en.hp <= 0 || en.dyingTimer > 0) continue;
            const d = getEnemyDist2D(en, player.pos);
            if (d < (en.isBoss ? 5.4 : 4.7) * stats.reachMult) {
              damageEnemy(en, Math.round(145 * mult), null, fxTextCol, !!qd.countered, 8);
            }
          }
        }
      }

      if (pTime >= t4 - 0.14 && !qd.slamDone) {
        qd.slamDone = true;
        camState.shake = qd.countered ? (qd.perfectCounter ? 0.54 : 0.44) : 0.34;
        player.hitStopTimer = qd.perfectCounter ? 0.07 : 0.05;
        SoundFX.playHit(true);
        const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
        if (isAsc3) {
          spawnWaterWaveProjectile(player.pos, player.yaw, true, 245, stats.reachMult);
          spawnCrossGlint(player.pos.clone().add(new THREE.Vector3(0, 1.15, 0)), 0x38bdf8, 4.8, 0.42);
        } else {
          const slamPos = player.pos.clone().addScaledVector(fwd, 2.4);
          spawnCrossGlint(slamPos.clone().add(new THREE.Vector3(0, 1.0, 0)), qd.countered ? fxColHex : 0xe0f7ff, qd.countered ? 6.4 : 6.0, 0.52);
          spawnShockwave(slamPos, fxColHex, (qd.countered ? 7.8 : 7.2) * stats.reachMult, 0.45);
          if (qd.countered) {
            spawnGroundCrackVFX(slamPos, fxColHex, 0x7c3aed, 1.0);
          }
          for (const en of [...enemies]) {
            if (en.hp <= 0 || en.dyingTimer > 0) continue;
            const hp = getEnemyHitPos(en, slamPos);
            const d = Math.hypot(slamPos.x - hp.x, slamPos.z - hp.z);
            if (d < (en.isBoss ? 6.0 : 5.0) * stats.reachMult) {
              const toEn = hp.clone().sub(player.pos).setY(0);
              const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
              damageEnemy(en, Math.round(310 * mult), dir.multiplyScalar(qd.countered ? 19.0 : 17.5), qd.countered ? fxTextCol : '#e0f7ff', true, 14);
            }
          }
        }
      }

      const done = isAsc3 ? (player.stateTimer >= player.stateDuration) : (qd.attackTimer >= qd.attackDur);
      if (done) {
        melt.tips.shieldAura.visible = (player.buffTimer > 0 && player.buffType === 'shield');
        // 靈基 1 反擊成功結束後（若已習得「Q 技能進化：魔劍反擊・追擊下劈」）-> 點亮 [Q] 1.5s 追擊派生提示！
        if (!isAsc3 && qd.countered && getTalentRank('skill_q_followup_evolve') > 0) {
          player.skillQFollowTimer = 1.50;
          player.skillQFollowMult = qd.counterMult || 1.3;
          player.skillQFollowPerfect = !!qd.perfectCounter;
          SoundFX.playSkillChime(880, 1480);
        }
        player.skillQ_data = null;
        player.state = hasMoveInput ? 'run' : 'idle';
      }
    }

  } else if (player.state === 'skillQ_follow') {
    // [靈基 1 Q 反擊追擊派生：鎖定目標高速跳躍 360° 前空翻 ＋ 高爆發垂直追擊重擊下劈（1.15s）]
    player.stateTimer += dt;
    const t = player.stateTimer;
    const qf = player.skillQFollowData;
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));

    if (t < 0.58) {
      const leapT = Math.min(1, t / 0.58);
      const horizEase = 1 - Math.pow(1 - leapT, 2.2);
      const lx = THREE.MathUtils.lerp(qf.startPos.x, qf.targetPos.x, horizEase);
      const lz = THREE.MathUtils.lerp(qf.startPos.z, qf.targetPos.z, horizEase);
      const baseY = THREE.MathUtils.lerp(qf.startPos.y, qf.targetPos.y, leapT);
      const arcY = Math.sin(leapT * Math.PI) * 3.15;
      player.pos.set(lx, baseY + arcY, lz);

      if (qf.afterimages < 2 && leapT >= (qf.afterimages === 0 ? 0.25 : 0.62)) {
        qf.afterimages++;
        melt.root.position.copy(player.pos);
        melt.root.rotation.y = player.yaw;
        melt.spawnAfterimage(scene, qf.perfect ? 0xfde047 : 0x818cf8, 0.34);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 8, qf.perfect ? 0xfef08a : 0x7df9ff, 6, 5);
      }
    } else {
      player.pos.copy(qf.targetPos);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

      if (!qf.slamDone) {
        qf.slamDone = true;
        const mult = qf.mult || 1.3;
        const primaryHex = qf.perfect ? 0xfde047 : 0x38bdf8;
        const textCol = qf.perfect ? '#fde047' : '#7df9ff';
        camState.shake = qf.perfect ? 0.66 : 0.52;
        player.hitStopTimer = qf.perfect ? 0.08 : 0.06;
        SoundFX.playHit(true);

        const slamPos = player.pos.clone().addScaledVector(fwd, 1.8);
        spawnGroundCrackVFX(slamPos, primaryHex, 0x7c3aed, 1.35);
        spawnShockwave(slamPos, primaryHex, 8.8 * stats.reachMult, 0.50);
        spawnShockwave(slamPos, 0x7c3aed, 6.6 * stats.reachMult, 0.40);
        spawnCrossGlint(slamPos.clone().add(new THREE.Vector3(0, 1.15, 0)), primaryHex, 7.2, 0.58);
        spawnSparks(slamPos.clone().add(new THREE.Vector3(0, 0.5, 0)), 32, qf.perfect ? 0xfef08a : 0x80f4ff, 11, 9);

        for (const en of [...enemies]) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          const hp = getEnemyHitPos(en, slamPos);
          const d = Math.hypot(slamPos.x - hp.x, slamPos.z - hp.z);
          if (en === qf.targetEnemy || d < (en.isBoss ? 6.8 : 6.0) * stats.reachMult) {
            const toEn = hp.clone().sub(player.pos).setY(0);
            const dir = toEn.lengthSq() > 0.01 ? toEn.normalize() : fwd;
            damageEnemy(en, Math.round(420 * mult), dir.multiplyScalar(22.0), textCol, true, 20);
          }
        }
      }
    }

    if (player.stateTimer >= player.stateDuration) {
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.skillQFollowData = null;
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
          const dist = getEnemyDist(en, player.pos);
          if (dist < (en.isBoss ? 4.8 : 3.2) * stats.reachMult) {
            player.skillImpactDone = true;
            camState.shake = 0.34;
            player.hitStopTimer = 0.048;
            SoundFX.playHit(true);
            const hp = getEnemyHitPos(en, player.pos);
            const hitSpot = hp.clone().add(new THREE.Vector3(0, 1.15, 0));
            spawnCrossGlint(hitSpot, 0xff4d4d, 4.8, 0.55);
            spawnShockwave(hp, 0xff2a2a, 6.2 * stats.reachMult, 0.42);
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
          if (getEnemyDist2D(en, player.pos) < (en.isBoss ? 6.2 : 5.0) * stats.reachMult) {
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
          if (getEnemyDist2D(en, player.pos) < (en.isBoss ? 6.4 : 5.2) * stats.reachMult) {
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
          const hp = getEnemyHitPos(en, slamCenter);
          const d = Math.hypot(slamCenter.x - hp.x, slamCenter.z - hp.z);
          if (d < (en.isBoss ? 7.4 : 6.4) * stats.reachMult) {
            const toEn = hp.clone().sub(player.pos).setY(0);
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
        getEnemyHitPos(d1.target, player.pos, d1.targetPos);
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
            let landedAsc1EFollow = false;
            if (aliveTarget) {
              damageEnemy(d1.target, 185, null, hitColor, true, 6);
              landedAsc1EFollow = true;
            }
            for (const en of [...enemies]) {
              if (en.dyingTimer > 0 || en === d1.target) continue;
              const d = getEnemyDist2D(en, player.pos);
              if (d < (en.isBoss ? 4.2 : 2.9) * stats.reachMult) {
                damageEnemy(en, aliveTarget ? 115 : 185, null, hitColor, !aliveTarget, 4);
                landedAsc1EFollow = true;
              }
            }
            if (landedAsc1EFollow && !d1.countedFollowUp && !bossRushState.active) {
              d1.countedFollowUp = true;
              player.eSkillFollowUpHits = (player.eSkillFollowUpHits || 0) + 1;
              if (player.eSkillFollowUpHits >= 10) checkAndUnlockAchievements();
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
          let landedSlamAsc1E = false;
          for (const en of [...enemies]) {
            if (en.dyingTimer > 0) continue;
            const hp = getEnemyHitPos(en, player.pos);
            const d = Math.hypot(player.pos.x - hp.x, player.pos.z - hp.z);
            if (d < (en.isBoss ? 6.2 : 4.9) * stats.reachMult) {
              const toEn = hp.clone().sub(player.pos).setY(0);
              const pushDir = toEn.lengthSq() > 0.01 ? toEn.normalize() : new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
              const isPrimary = (en === d1.target);
              damageEnemy(en, isPrimary ? 460 : 340, pushDir.multiplyScalar(16.5), '#c084fc', true, 18);
              landedSlamAsc1E = true;
            }
          }
          if (landedSlamAsc1E && !d1.countedFollowUp && !bossRushState.active) {
            d1.countedFollowUp = true;
            player.eSkillFollowUpHits = (player.eSkillFollowUpHits || 0) + 1;
            if (player.eSkillFollowUpHits >= 10) checkAndUnlockAchievements();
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
          if (getEnemyDist(en, player.pos) < (en.isBoss ? 5.5 : 4.2) * stats.reachMult) {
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
        if (getEnemyDist(en, player.pos) < (en.isBoss ? 5.8 : 4.8) * stats.reachMult) {
          const hp = getEnemyHitPos(en, player.pos);
          const toEn = hp.clone().sub(player.pos).setY(0);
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
        if (getEnemyDist2D(en, player.pos) < (en.isBoss ? 5.6 : 4.5) * stats.reachMult) {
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
        if (getEnemyDist2D(en, player.pos) < (en.isBoss ? 5.6 : 4.5) * stats.reachMult) {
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
        if (getEnemyDist2D(en, player.pos) < (en.isBoss ? 5.8 : 4.6) * stats.reachMult) {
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
        const dPlayer = getEnemyDist2D(en, player.pos);
        const dStrike = getEnemyDist2D(en, strikeCenter);
        if (Math.min(dPlayer, dStrike) < (en.isBoss ? 6.0 : 4.8) * stats.reachMult) {
          player.skillE_hitFlags.kickHitSet.add(en);
          hitAnyThisFrame = true;
          const hp = getEnemyHitPos(en, player.pos);
          const toEn = hp.clone().sub(player.pos).setY(0);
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
            if (getEnemyDist(en, player.pos) < (en.isBoss ? 5.4 : 4.0) * stats.reachMult * (stats.skillREvolved ? 1.22 : 1.0)) {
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
          if (getEnemyDist(en, player.pos) < (en.isBoss ? 6.0 : 4.8) * stats.reachMult * (stats.skillREvolved ? 1.22 : 1.0)) {
            const hp = getEnemyHitPos(en, player.pos);
            const toEn = hp.clone().sub(player.pos).setY(0);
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
          if (getEnemyDist(en, player.pos) < (en.isBoss ? 4.8 : 3.0) * (stats.skillREvolved ? 1.25 : 1.0)) {
            rd.capturedTarget = en;
            const hp = getEnemyHitPos(en, player.pos);
            rd.orbitAngle = Math.atan2(player.pos.x - hp.x, player.pos.z - hp.z);
            break;
          }
        }
      } else if (rd.capturedTarget && p < 0.80 && rd.capturedTarget.hp > 0 && !(rd.capturedTarget.dyingTimer > 0)) {
        // 沿著捕捉到的敵人繞圈旋轉
        const target = rd.capturedTarget;
        const thp = getEnemyHitPos(target, player.pos);
        const orbitR = target.isBoss ? 2.6 : 1.8;
        rd.orbitAngle += dt * 11.5;
        const tx = thp.x + Math.sin(rd.orbitAngle) * orbitR;
        const tz = thp.z + Math.cos(rd.orbitAngle) * orbitR;
        if (isWorldWalkable(tx, tz)) {
          player.pos.x = tx;
          player.pos.z = tz;
          player.pos.y = getGroundHeightAt(tx, tz);
        }
        player.yaw = Math.atan2(thp.x - player.pos.x, thp.z - player.pos.z);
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
            if (getEnemyDist(en, player.pos) < (en.isBoss ? 5.2 : 3.8) * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0)) {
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
            if (getEnemyDist(en, player.pos) < (en.isBoss ? 5.6 : 4.2) * stats.reachMult * (stats.skillREvolved ? 1.2 : 1.0)) {
              damageEnemy(en, Math.round(260 * rDmgMult), null, '#e0f7ff', true, 12);
            }
          }
        }
        // Ending Pose 期間向後跳躍拉開距離
        moveEntitySafely(player.pos, -Math.sin(player.yaw) * 16.0 * dt, -Math.cos(player.yaw) * 16.0 * dt);
      }
    }

    if (player.stateTimer >= totalDur) {
      // 靈基 3 黑天鵝後跳完成瞬間（若已習得「R 技能進化：黑天鵝・四連影踢」）-> 正式開始倒數 1.8 秒派生窗口！
      if (player.ascension === 3 && getTalentRank('skill_r_derive_evolve') > 0) {
        const wasAlreadyOpen = player.skillRComboTimer > 0;
        player.skillRComboTimer = 1.80;
        if (!wasAlreadyOpen) SoundFX.playSkillChime(880, 1320);
      }
      player.skillR_data = null;
      player.state = hasMoveInput ? 'run' : 'idle';
    }

  } else if (player.state === 'skillR_follow') {
    // [靈基 3 R 派生：敵人前後側快速 4 連穿梭踢擊] 4 × 0.30s（前低 → 後高 → 左側橫 → 右斜劈）＋ 0.24s 站定收勢
    player.stateTimer += dt;
    const t = player.stateTimer;
    const rfd = player.skillRFollowData;
    const stepDur = 0.30;

    if (t < 1.20) {
      const stepIdx = Math.min(3, Math.floor(t / stepDur));
      const stepT = (t - stepIdx * stepDur) / stepDur;

      if (rfd.currentStep !== stepIdx) {
        rfd.currentStep = stepIdx;
        rfd.stepHitDone = false;
        rfd.stepAfterimageDone = false;
        rfd.stepStartPos.copy(player.pos);

        // 每擊前即時檢查目標是否存活；若死亡自動切換鎖定場上最近且存活的敵人
        if (!rfd.stepTargetEnemy || rfd.stepTargetEnemy.hp <= 0 || rfd.stepTargetEnemy.dyingTimer > 0) {
          rfd.stepTargetEnemy = findNearestAliveEnemy(player.pos, 18.0);
        }

        const dirOffsets = [
          { ang: Math.PI, dist: 1.85, yOff: 0.00 },  // 0: 前低
          { ang: 0.0,     dist: 1.85, yOff: 1.45 },  // 1: 後高
          { ang: -Math.PI * 0.5, dist: 1.95, yOff: 0.72 }, // 2: 左側橫
          { ang: Math.PI * 0.5,  dist: 1.95, yOff: 0.95 }  // 3: 右斜劈
        ];
        const cfg = dirOffsets[stepIdx];

        if (rfd.stepTargetEnemy) {
          const thp = getEnemyHitPos(rfd.stepTargetEnemy, player.pos);
          rfd.stepTargetPos.copy(thp);
          const ang = rfd.baseYaw + cfg.ang;
          let sx = thp.x + Math.sin(ang) * cfg.dist;
          let sz = thp.z + Math.cos(ang) * cfg.dist;
          if (!isWorldWalkable(sx, sz)) {
            sx = thp.x;
            sz = thp.z;
          }
          rfd.stepStopPos.set(sx, getGroundHeightAt(sx, sz) + cfg.yOff, sz);
        } else {
          // 場上無存活敵人：朝正前方高速穿梭四連擊
          const fx = Math.sin(rfd.baseYaw);
          const fz = Math.cos(rfd.baseYaw);
          const sx = player.pos.x + fx * 2.8;
          const sz = player.pos.z + fz * 2.8;
          const safeX = isWorldWalkable(sx, sz) ? sx : player.pos.x;
          const safeZ = isWorldWalkable(sx, sz) ? sz : player.pos.z;
          rfd.stepStopPos.set(safeX, getGroundHeightAt(safeX, safeZ) + cfg.yOff, safeZ);
          rfd.stepTargetPos.set(safeX + fx * 1.4, getGroundHeightAt(safeX, safeZ) + 0.9, safeZ + fz * 1.4);
        }

        melt.root.position.copy(player.pos);
        melt.root.rotation.y = player.yaw;
        melt.spawnAfterimage(scene, stepIdx % 2 === 0 ? 0xe0f2fe : 0x7df9ff, 0.30);
        SoundFX.playSlash(820 + stepIdx * 130, 0.11);
      }

      // 沿用寶具前段的高爆發 Ease-Out Expo 瞬步曲線（前 0.10s 完成 85%+ 穿梭）
      const moveRatio = Math.min(1, stepT / 0.38);
      const expo = moveRatio >= 1 ? 1 : (1 - Math.pow(2, -10 * moveRatio));
      player.pos.lerpVectors(rfd.stepStartPos, rfd.stepStopPos, expo);
      // 第 4 擊後半段優雅落回地面
      if (stepIdx === 3 && stepT > 0.55) {
        const dropT = (stepT - 0.55) / 0.45;
        const gy = getGroundHeightAt(player.pos.x, player.pos.z);
        player.pos.y = THREE.MathUtils.lerp(rfd.stepStopPos.y, gy, dropT * dropT);
      }
      // 面向鎖定目標
      const dx = rfd.stepTargetPos.x - player.pos.x;
      const dz = rfd.stepTargetPos.z - player.pos.z;
      if (dx * dx + dz * dz > 0.04) player.yaw = Math.atan2(dx, dz);

      if (!rfd.stepAfterimageDone && stepT >= 0.14) {
        rfd.stepAfterimageDone = true;
        melt.root.position.copy(player.pos);
        melt.root.rotation.y = player.yaw;
        melt.spawnAfterimage(scene, 0xbae6fd, 0.28);
      }

      if (!rfd.stepHitDone && stepT >= 0.42) {
        rfd.stepHitDone = true;
        const dmgs = [145, 160, 175, 265];
        const rolls = [0.35, -0.52, 0.06, -0.82];
        const pitches = [-0.25, 0.38, 0.0, 0.48];
        const isLast = stepIdx === 3;
        if (isLast) {
          camState.shake = 0.42;
          player.hitStopTimer = 0.055;
          SoundFX.playHit(true);
        } else {
          camState.shake = 0.20;
          SoundFX.playHit(false);
        }

        const slashPos = rfd.stepTargetPos.clone().add(new THREE.Vector3(0, stepIdx === 1 ? 1.45 : (stepIdx === 0 ? 0.45 : 1.0), 0));
        spawnDiagonalSlashTrail(slashPos, player.yaw, pitches[stepIdx], rolls[stepIdx], isLast ? 0xffffff : 0xbae6fd, isLast ? 1.45 : 1.15);
        spawnCrossGlint(slashPos, isLast ? 0xffffff : 0x7df9ff, isLast ? 5.6 : 3.6, 0.40);
        spawnSparks(slashPos, isLast ? 20 : 10, 0xe0f7ff, 8, 6);
        if (isLast) {
          spawnShockwave(rfd.stepTargetPos, 0x7df9ff, 6.4 * stats.reachMult, 0.42);
        }

        const rDmgMult = stats.skillREvolved ? 1.25 : 1.0;
        for (const en of [...enemies]) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          if (en === rfd.stepTargetEnemy || getEnemyDist(en, rfd.stepTargetPos) < (en.isBoss ? 5.6 : 4.6) * stats.reachMult) {
            const push = isLast
              ? getEnemyHitPos(en, player.pos).sub(player.pos).setY(0).normalize().multiplyScalar(14.5)
              : null;
            damageEnemy(en, Math.round(dmgs[stepIdx] * rDmgMult), push, isLast ? '#ffffff' : '#bae6fd', isLast, isLast ? 12 : 5);
          }
        }
      }
    } else {
      // 最後 0.24s 優雅落地站定收勢
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
    }

    if (player.stateTimer >= player.stateDuration) {
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.skillRFollowData = null;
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
      // Stage 1：準備起手階段 — 腳下持續擴散同心圓發光青藍水波紋（Cut-in 結束後同步觸發寶具語音防漏保底）
      if (player.npCutinFreezeTimer <= 0 && !nd.voicePlayed) {
        nd.voicePlayed = true;
        VoiceFX.play('np', true);
      }
      player.pos.copy(nd.startPos);
      player.yaw = nd.baseYaw;
      if (!nd.stage1RippleInit) {
        nd.stage1RippleInit = true;
        spawnNpWaterMirrorRipple(player.pos, 4.8, 1.0);
      }
      nd.rippleTimer += dt;
      if (nd.rippleTimer >= 0.44) {
        nd.rippleTimer = 0;
        spawnNpWaterMirrorRipple(player.pos, 4.6, 0.95);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.25, 0)), 8, 0x80f4ff, 3.5, 5.5);
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 2.55)
        .addScaledVector(rightVec, 1.35)
        .add(new THREE.Vector3(0, 0.95, 0));
      cinematicLookAt = player.pos.clone().add(new THREE.Vector3(0, 0.85, 0));

    } else if (p < 0.30) {
      // Stage 2：第一下瞬步穿背踢擊（動態即時鎖定存活敵人 ＋ Ease-Out Expo 瞬間爆發位移 ＋ 背後 1.85 急停延遲爆閃）
      const subP = (p - 0.14) / 0.16;
      if (!nd.dash1Init) {
        nd.dash1Init = true;
        const lock1 = resolveNpDashTarget(player.pos, nd.baseYaw);
        nd.dash1Start.copy(player.pos);
        nd.dash1Stop.copy(lock1.stopPos);
        nd.dash1Target.copy(lock1.targetPos);
        nd.dash1Dir.copy(lock1.dir);
        nd.dash1Yaw = lock1.yaw;
        nd.dash1Enemy = lock1.enemy;
        nd.dirVec.copy(lock1.dir);
        nd.baseYaw = lock1.yaw;
        nd.targetCenter.copy(lock1.targetPos);
        nd.afterimageTimer = 0;
        melt.spawnAfterimage(scene, player.ascension === 3 ? 0x7df9ff : 0x6366f1, 0.36);
        spawnShockwave(player.pos, 0x7df9ff, 3.4, 0.40);
      }

      const d1Right = new THREE.Vector3(Math.cos(nd.dash1Yaw), 0, -Math.sin(nd.dash1Yaw));
      const moveRatio = Math.min(1, subP / 0.14);
      // Ease-Out Expo：前 ~0.08 秒即完成 80% 以上位移，呈現瞬步穿背而非等速滑行
      const expo = moveRatio >= 1 ? 1 : (1 - Math.pow(2, -11 * moveRatio));
      player.pos.lerpVectors(nd.dash1Start, nd.dash1Stop, expo);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

      if (moveRatio < 1) {
        player.yaw = nd.dash1Yaw;
        nd.afterimageTimer += dt;
        if (nd.afterimageTimer >= 0.032) {
          nd.afterimageTimer = 0;
          melt.spawnAfterimage(scene, player.ascension === 3 ? 0xbae6fd : 0x818cf8, 0.34);
          spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.85, 0)), 5, 0x7df9ff, 6, 4);
        }
      } else {
        player.yaw = nd.dash1Yaw + Math.PI;
        if (!nd.stage2HitDone) {
          nd.stage2HitDone = true;
          player.npFreezeTimer = 0.28;
          camState.shake = 0.34;
          SoundFX.playSlash(920, 0.18);
          spawnShockwave(player.pos, 0x7df9ff, 3.2, 0.42);
          spawnCrossGlint(nd.dash1Target.clone().add(new THREE.Vector3(0, 1.2, 0)), 0x80f4ff, 4.8, 0.72);
          spawnSlashWave(nd.dash1Target.clone().add(new THREE.Vector3(0, 0.4, 0)), nd.dash1Yaw, 0.08, 0x80f4ff, 1.75);
          spawnSparks(nd.dash1Target.clone().add(new THREE.Vector3(0, 1.0, 0)), 18, 0xbae6fd, 8, 6);
          for (const en of [...enemies]) {
            if (en.hp <= 0 || en.dyingTimer > 0) continue;
            if (en === nd.dash1Enemy || getEnemyDist(en, nd.dash1Target) < 6.8) {
              damageEnemy(en, 340, null, '#80f4ff', true, 0);
            }
          }
        }
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dash1Dir, 2.2)
        .addScaledVector(d1Right, -2.35)
        .add(new THREE.Vector3(0, 1.05, 0));
      cinematicLookAt = nd.dash1Target.clone().lerp(player.pos, 0.45).add(new THREE.Vector3(0, 1.15, 0));

    } else if (p < 0.46) {
      // Stage 3：第二下瞬步穿背踢擊（重新搜尋最近存活目標！若第一下已擊殺原目標則自動轉火下一個目標）
      const subP = (p - 0.30) / 0.16;
      if (!nd.dash2Init) {
        nd.dash2Init = true;
        const lock2 = resolveNpDashTarget(player.pos, nd.dash1Yaw + Math.PI);
        nd.dash2Start.copy(player.pos);
        nd.dash2Stop.copy(lock2.stopPos);
        nd.dash2Target.copy(lock2.targetPos);
        nd.dash2Dir.copy(lock2.dir);
        nd.dash2Yaw = lock2.yaw;
        nd.dash2Enemy = lock2.enemy;
        nd.dirVec.copy(lock2.dir);
        nd.baseYaw = lock2.yaw;
        nd.targetCenter.copy(lock2.targetPos);
        nd.afterimageTimer = 0;
        melt.spawnAfterimage(scene, player.ascension === 3 ? 0xe0f2fe : 0xa855f7, 0.36);
        spawnShockwave(player.pos, 0x5ce1e6, 3.4, 0.40);
      }

      const d2Right = new THREE.Vector3(Math.cos(nd.dash2Yaw), 0, -Math.sin(nd.dash2Yaw));
      const moveRatio = Math.min(1, subP / 0.14);
      const expo = moveRatio >= 1 ? 1 : (1 - Math.pow(2, -11 * moveRatio));
      player.pos.lerpVectors(nd.dash2Start, nd.dash2Stop, expo);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);

      if (moveRatio < 1) {
        player.yaw = nd.dash2Yaw;
        nd.afterimageTimer += dt;
        if (nd.afterimageTimer >= 0.032) {
          nd.afterimageTimer = 0;
          melt.spawnAfterimage(scene, player.ascension === 3 ? 0x7df9ff : 0xc084fc, 0.34);
          spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 5, 0xff66c4, 6, 4);
        }
      } else {
        player.yaw = nd.dash2Yaw + Math.PI;
        if (!nd.stage3HitDone) {
          nd.stage3HitDone = true;
          player.npFreezeTimer = 0.28;
          camState.shake = 0.38;
          SoundFX.playHit(true);
          const kneeWorld = new THREE.Vector3();
          melt.bones.kneeR.getWorldPosition(kneeWorld);
          spawnShockwave(player.pos, 0xff66c4, 3.4, 0.42);
          spawnCrossGlint(kneeWorld, 0xff66c4, 4.8, 0.72);
          spawnCrossGlint(nd.dash2Target.clone().add(new THREE.Vector3(0, 1.2, 0)), 0xffffff, 4.5, 0.72);
          spawnSlashWave(nd.dash2Target.clone().add(new THREE.Vector3(0, 0.45, 0)), nd.dash2Yaw, -0.35, 0xff66c4, 1.75);
          spawnSparks(nd.dash2Target.clone().add(new THREE.Vector3(0, 1.0, 0)), 20, 0xff99dd, 8, 6);
          for (const en of [...enemies]) {
            if (en.hp <= 0 || en.dyingTimer > 0) continue;
            if (en === nd.dash2Enemy || getEnemyDist(en, nd.dash2Target) < 6.8) {
              damageEnemy(en, 380, null, '#ff66c4', true, 0);
            }
          }
        }
      }
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dash2Dir, 2.3)
        .addScaledVector(d2Right, 2.35)
        .add(new THREE.Vector3(0, 1.05, 0));
      cinematicLookAt = nd.dash2Target.clone().lerp(player.pos, 0.45).add(new THREE.Vector3(0, 1.15, 0));

    } else if (p < 0.76) {
      // Stage 4：兩階段漩渦（貼地迴旋踢 → 沿水龍捲螺旋上升至頂端 → 頂端躍出空中收勢旋轉 → 順暢下落著地激起水波）＋ 黑洞聚怪引力
      const subP = (p - 0.46) / 0.30;
      if (!nd.stage4Started) {
        nd.stage4Started = true;
        // 若第二下目標已陣亡，自動把漩渦中心對齊至場上最近的活著敵人
        if (!nd.dash2Enemy || nd.dash2Enemy.hp <= 0 || nd.dash2Enemy.dyingTimer > 0) {
          const vortexLock = resolveNpDashTarget(nd.dash2Target, nd.baseYaw);
          if (vortexLock.enemy) {
            nd.targetCenter.copy(vortexLock.targetPos);
            nd.dirVec.copy(vortexLock.dir);
            nd.baseYaw = vortexLock.yaw;
          }
        } else {
          getEnemyHitPos(nd.dash2Enemy, player.pos, nd.targetCenter);
        }
        // 預先計算終結技的優雅落地站位（退至漩渦前緣約 3.0 單位處）
        const exitCandidates = [3.1, 2.4, 1.8, 1.2];
        nd.exitPos.copy(nd.targetCenter);
        for (let c = 0; c < exitCandidates.length; c++) {
          const ex = nd.targetCenter.x - nd.dirVec.x * exitCandidates[c];
          const ez = nd.targetCenter.z - nd.dirVec.z * exitCandidates[c];
          if (isWorldWalkable(ex, ez)) {
            nd.exitPos.set(ex, getGroundHeightAt(ex, ez), ez);
            break;
          }
        }
        npTornado.setVisible(true);
        npTornado.setPosition(nd.targetCenter);
        spawnNpWaterMirrorRipple(nd.targetCenter, 6.2, 1.15);
        SoundFX.playSlash(820, 0.16);
      }

      const gyCenter = getGroundHeightAt(nd.targetCenter.x, nd.targetCenter.z);

      // 0.00~0.15：貼地水面波紋＋迴旋踢展示；0.15~0.78：半透明水柱螺旋爆發＋沿柱身盤旋上升；0.78~1.00：水柱消散並從頂端躍出落地
      let columnRiseRatio = 0;
      if (subP >= 0.15) {
        if (!nd.vortexErupted) {
          nd.vortexErupted = true;
          spawnWaterFountainVFX(nd.targetCenter);
          SoundFX.playNoblePhantasm();
        }
        if (subP < 0.37) {
          columnRiseRatio = (subP - 0.15) / 0.22;
        } else if (subP < 0.78) {
          columnRiseRatio = 1.0;
        } else {
          columnRiseRatio = Math.max(0, 1 - (subP - 0.78) / 0.15);
        }
      }
      const baseScale = subP < 0.15
        ? (0.48 + (subP / 0.15) * 0.62)
        : (subP > 0.78 ? Math.max(0.18, 1.12 * (1 - (subP - 0.78) / 0.22)) : 1.12);
      npTornado.update(dt, baseScale, columnRiseRatio);

      // 黑洞級聚怪引力：漩渦持續期間（subP < 0.88）持續將半徑 7.8 內的小怪與菁英怪捲向漩渦中心
      if (player.npFreezeTimer <= 0 && subP < 0.88) {
        const pullRadius = 7.8;
        const pullSpeed = 7.8;
        for (let i = 0; i < enemies.length; i++) {
          const en = enemies[i];
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          if (en.isBoss || en.kind === 'sakuraHand' || en.kind === 'kiaraPillar' || en.kind === 'kiaraBoss' || en.kind === 'demonScale') continue;
          const dx = nd.targetCenter.x - en.group.position.x;
          const dz = nd.targetCenter.z - en.group.position.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.85 && dist < pullRadius) {
            const strength = 0.65 + 0.55 * (1 - dist / pullRadius);
            const step = Math.min(dist - 0.6, pullSpeed * strength * dt);
            moveEntitySafely(en.group.position, (dx / dist) * step, (dz / dist) * step, 0.55);
          }
        }
      }

      if (subP < 0.78) {
        // 貼地高速迴旋踢（subP < 0.15）→ 順著水龍捲螺旋盤旋上升至頂端（yOffset: 0 -> 8.6，約漩渦高度 90%）
        const ascT = subP < 0.15 ? 0 : (subP - 0.15) / 0.63;
        const smoothAsc = ascT * ascT * (3 - 2 * ascT);
        const yOffset = (0.30 * ascT + 0.70 * smoothAsc) * 8.6;
        const orbitAng = subP < 0.15
          ? (nd.baseYaw + Math.PI - (subP / 0.15) * Math.PI * 5.0)
          : (nd.baseYaw + Math.PI - Math.PI * 5.0 - ascT * Math.PI * 9.0);
        const orbitR = subP < 0.15 ? 2.15 : (1.95 + smoothAsc * 1.15);
        const ox = nd.targetCenter.x + Math.sin(orbitAng) * orbitR;
        const oz = nd.targetCenter.z + Math.cos(orbitAng) * orbitR;
        player.pos.set(ox, gyCenter + yOffset, oz);
        player.yaw = orbitAng - Math.PI / 2;

        if (player.tickTimer >= 0.34) {
          player.tickTimer = 0;
          SoundFX.playSlash(760 + smoothAsc * 180, 0.12);
          spawnSparks(nd.targetCenter.clone().add(new THREE.Vector3(0, 1.4 + yOffset * 0.65, 0)), 8, 0x80f4ff, 8, 10);
          if (subP < 0.15) {
            spawnNpWaterMirrorRipple(nd.targetCenter, 5.4, 0.85);
          }
          for (const en of [...enemies]) {
            if (en.hp <= 0 || en.dyingTimer > 0) continue;
            if (getEnemyDist(en, nd.targetCenter) < 8.0) {
              damageEnemy(en, 115, null, '#80f4ff', false, 0);
            }
          }
        }

        const camOrbit = nd.baseYaw + subP * Math.PI * 1.5;
        const camDist = subP < 0.15 ? 7.8 : (9.2 + smoothAsc * 2.2);
        cinematicCamPos = new THREE.Vector3(
          nd.targetCenter.x + Math.sin(camOrbit) * camDist,
          gyCenter + 2.6 + yOffset * 0.82,
          nd.targetCenter.z + Math.cos(camOrbit) * camDist
        );
        cinematicLookAt = new THREE.Vector3(
          nd.targetCenter.x,
          gyCenter + 1.45 + yOffset * 0.88,
          nd.targetCenter.z
        );
      } else {
        // 漩渦頂端微躍跳出 → 空中收勢旋轉 → 順暢下落回到地面（y = exitGy）並激起小型水波紋
        const landT = Math.min(1, (subP - 0.78) / 0.22);
        if (!nd.apexJumpInit) {
          nd.apexJumpInit = true;
          nd.apexStartPos.copy(player.pos);
          melt.root.position.copy(player.pos);
          melt.root.rotation.y = player.yaw;
          melt.spawnAfterimage(scene, player.ascension === 3 ? 0xe0f2fe : 0x7df9ff, 0.38);
          spawnShockwave(player.pos, 0x7df9ff, 4.2, 0.48);
          spawnSparks(player.pos, 14, 0xbae6fd, 7, 6);
          SoundFX.playSlash(980, 0.14);
        }

        const exitGy = getGroundHeightAt(nd.exitPos.x, nd.exitPos.z);
        const horizEase = 1 - Math.pow(1 - landT, 1.75);
        const lx = THREE.MathUtils.lerp(nd.apexStartPos.x, nd.exitPos.x, horizEase);
        const lz = THREE.MathUtils.lerp(nd.apexStartPos.z, nd.exitPos.z, horizEase);

        let ly;
        const hopPeakY = nd.apexStartPos.y + 1.45;
        if (landT < 0.34) {
          const hopT = landT / 0.34;
          ly = nd.apexStartPos.y + Math.sin(hopT * Math.PI * 0.5) * 1.45;
        } else {
          const fallT = (landT - 0.34) / 0.66;
          ly = exitGy + (hopPeakY - exitGy) * (1 - fallT * fallT);
        }
        player.pos.set(lx, ly, lz);
        player.yaw = nd.baseYaw;

        if (!nd.stage4Landed && landT >= 0.94) {
          nd.stage4Landed = true;
          spawnNpWaterMirrorRipple(nd.exitPos, 3.8, 0.80);
          spawnSparks(new THREE.Vector3(nd.exitPos.x, exitGy + 0.18, nd.exitPos.z), 12, 0x80f4ff, 4.5, 5.0);
          SoundFX.playSkillChime(660, 990);
        }

        const stage5Cam = nd.exitPos.clone()
          .addScaledVector(nd.dirVec, 2.15)
          .addScaledVector(rightVec, 1.25)
          .add(new THREE.Vector3(0, 0.82, 0));
        const apexCam = nd.targetCenter.clone().add(new THREE.Vector3(
          Math.sin(nd.baseYaw + 0.78 * Math.PI * 1.5) * 11.2,
          9.6,
          Math.cos(nd.baseYaw + 0.78 * Math.PI * 1.5) * 11.2
        ));
        const camEase = landT * landT * (3 - 2 * landT);
        cinematicCamPos = apexCam.lerp(stage5Cam, camEase);
        cinematicLookAt = player.pos.clone().add(new THREE.Vector3(0, 1.05, 0));
      }

    } else if (p < 0.87) {
      // Stage 5：終結蓄力階段 — 著地激起水波後無縫銜接腳下發光青藍水面波紋 ＋ 向上匯聚的發光水珠粒子
      const subP = (p - 0.76) / 0.11;
      npTornado.setVisible(false);
      player.pos.copy(nd.exitPos);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.yaw = nd.baseYaw;

      if (!nd.stage4Landed) {
        nd.stage4Landed = true;
        spawnNpWaterMirrorRipple(player.pos, 3.8, 0.80);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 12, 0x80f4ff, 4.5, 5.0);
      }

      if (!nd.stage5GlintDone) {
        nd.stage5GlintDone = true;
        nd.stage5RippleTimer = 0;
        spawnNpWaterMirrorRipple(nd.targetCenter, 7.6, 1.10);
        spawnNpWaterMirrorRipple(player.pos, 5.2, 1.05);
        const tipPos = new THREE.Vector3();
        melt.tips.bladeTipR.getWorldPosition(tipPos);
        spawnCrossGlint(tipPos, 0xffffff, 3.8, 1.15);
        SoundFX.playChargeUp(1.4);
      }
      nd.stage5RippleTimer += dt;
      if (nd.stage5RippleTimer >= 0.42) {
        nd.stage5RippleTimer = 0;
        spawnNpWaterMirrorRipple(player.pos, 4.8, 0.92);
        spawnSparks(player.pos.clone().add(new THREE.Vector3(0, 0.2, 0)), 10, 0xbae6fd, 3.2, 7.5);
      }

      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, 2.15)
        .addScaledVector(rightVec, 1.25 - subP * 0.4)
        .add(new THREE.Vector3(0, 0.82, 0));
      cinematicLookAt = player.pos.clone().add(new THREE.Vector3(0, 0.88, 0));

    } else {
      // Stage 6：終結技 — 順時針 360° 迴旋蓄勢（殘影順時針甩出）→ 左腳筆直高抬面向攝影機特寫定格 ＋ 橫向一文字光閃 ＋ 0.14s 頓幀
      const subP = (p - 0.87) / 0.13;
      player.pos.copy(nd.exitPos);
      player.pos.y = getGroundHeightAt(player.pos.x, player.pos.z);
      player.yaw = nd.baseYaw;

      if (!nd.stage6SpinFxDone && subP >= 0.04) {
        nd.stage6SpinFxDone = true;
        SoundFX.playSlash(980, 0.14);
        spawnNpWaterMirrorRipple(player.pos, 4.8, 0.80);
      }

      // 配合順時針 360° 旋轉連續甩出 3 道順時針殘影
      if (subP < 0.28) {
        const thresholds = [0.05, 0.13, 0.21];
        if (nd.stage6SpinAfterimageCount < thresholds.length && subP >= thresholds[nd.stage6SpinAfterimageCount]) {
          nd.stage6SpinAfterimageCount++;
          melt.root.position.copy(player.pos);
          melt.root.rotation.y = player.yaw;
          melt.spawnAfterimage(scene, player.ascension === 3 ? 0xe0f2fe : 0x7df9ff, 0.34);
        }
      }

      if (!nd.stage6KickDone && subP >= 0.28) {
        nd.stage6KickDone = true;
        // 瞬間 0.14 秒俐落頓幀（Hitstop）定格左腳高踢特寫與橫向一文字斬擊光閃
        player.npFreezeTimer = 0.14;
        camState.shake = 0.72;
        SoundFX.playHit(true);

        // 精準取得左腳刀尖（melt.tips.bladeTipR -> GLB foot_l 刀刃尖端）世界座標
        const leftKickTipPos = new THREE.Vector3();
        melt.tips.bladeTipR.getWorldPosition(leftKickTipPos);
        if (leftKickTipPos.distanceToSquared(player.pos) < 0.04) {
          leftKickTipPos.copy(player.pos)
            .addScaledVector(nd.dirVec, 0.65)
            .addScaledVector(rightVec, 1.15)
            .add(new THREE.Vector3(0, 1.58, 0));
        }

        // 橫向一文字斬擊光閃對齊攝影機視線垂直面，從畫面左到右俐落橫劈
        const camLookYaw = Math.atan2(
          nd.dirVec.x * 1.95 + rightVec.x * 3.10,
          nd.dirVec.z * 1.95 + rightVec.z * 3.10
        );
        const crossFlashPos = leftKickTipPos.clone().lerp(nd.targetCenter, 0.28);
        crossFlashPos.y = Math.max(player.pos.y + 1.48, leftKickTipPos.y);
        spawnNpHorizontalCrossFlash(crossFlashPos, camLookYaw);

        spawnCrossGlint(leftKickTipPos, 0xffffff, 7.2, 0.88);
        spawnSlashWave(player.pos.clone().add(new THREE.Vector3(0, 0.62, 0)), player.yaw, 0.28, 0x80f4ff, 2.45);
        spawnSlashWave(player.pos.clone().add(new THREE.Vector3(0, 0.78, 0)), player.yaw, 0.12, 0xff66c4, 2.05);
        spawnWaterFountainVFX(nd.targetCenter);

        for (const en of [...enemies]) {
          if (en.hp <= 0 || en.dyingTimer > 0) continue;
          const hp = getEnemyHitPos(en, nd.targetCenter);
          const dist = nd.targetCenter.distanceTo(hp);
          if (dist < 10.5) {
            const push = hp.clone().sub(nd.targetCenter).setY(0).normalize().multiplyScalar(15.0);
            damageEnemy(en, 1120, push, '#ffeb3b', true, 0);
          }
        }
      }

      // 攝影機特寫鏡頭：順滑推進至 Meltryllis 高抬左腳（+X / +Z 方向）正前方，左腳刀刃與清楚臉龐眼神同框定格！
      const camPush = subP < 0.28 ? (subP / 0.28) : 1.0;
      const camPushEase = 1 - Math.pow(1 - camPush, 2.2);
      const heroAnchor = player.pos.clone().add(new THREE.Vector3(0, 1.38, 0));
      cinematicCamPos = player.pos.clone()
        .addScaledVector(nd.dirVec, THREE.MathUtils.lerp(2.45, 2.10, camPushEase))
        .addScaledVector(rightVec, THREE.MathUtils.lerp(1.65, 3.05, camPushEase))
        .add(new THREE.Vector3(0, THREE.MathUtils.lerp(1.12, 1.48, camPushEase), 0));
      cinematicLookAt = heroAnchor.clone()
        .addScaledVector(nd.dirVec, 0.14)
        .addScaledVector(rightVec, 0.24);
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
          if (getEnemyDist(en, wavePos) < (en.isBoss ? 4.4 : 3.4) * stats.reachMult) {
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
            if (getEnemyDist(en, impactPos) < 5.0 * stats.reachMult) {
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
        const hp = getEnemyHitPos(en, player.pos);
        const toEnemy = new THREE.Vector3().subVectors(hp, player.pos).setY(0);
        const dist = toEnemy.length();
        const reach = ((en.isBoss || en.isMidBoss) ? 4.8 : 3.1) * stats.reachMult;
        if (dist > reach || Math.abs(hp.y - player.pos.y) > 2.5) continue;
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
      const debuffSlowMult = isPlayerInDebuffZone() ? 0.60 : 1.0;

      if (shiftState.isSkating) {
        // [長按 Shift 花式滑冰奔跑] 1.75 倍高速滑行 + 持續冰痕軌跡與冰晶粒子（不消耗閃避冷卻）
        player.state = 'skate';
        player.yaw += diff * Math.min(1, dt * 11);
        const spd = CONFIG.MOVE_SPEED * stats.moveSpeedMult * stanceMoveMult * debuffSlowMult * 1.75 * (player.buffTimer > 0 ? 1.12 : 1.0);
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
        const spd = CONFIG.MOVE_SPEED * stats.moveSpeedMult * stanceMoveMult * debuffSlowMult * (player.buffTimer > 0 ? 1.22 : 1.0);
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

  const stepDist = Math.hypot(player.pos.x - _prevPlayerPos.x, player.pos.z - _prevPlayerPos.z);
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
    updateExitPortalVFX(dt);
    if (player.pos.distanceTo(floorState.exitPortalPos) < 2.4) {
      advanceToNextFloor();
    }
  }

  melt.root.position.x = player.pos.x;
  melt.root.position.z = player.pos.z;
  // 爬上／躍落階梯式數據方塊山丘時平滑補間腳底高度，避免生硬瞬移
  if (Math.abs(player.pos.y - melt.root.position.y) > 3.5) {
    melt.root.position.y = player.pos.y;
  } else {
    melt.root.position.y += (player.pos.y - melt.root.position.y) * Math.min(1, dt * 18);
  }
  melt.root.rotation.y = player.yaw;
  let animState = player.state;
  let animProgress = player.stateDuration > 0 ? Math.min(1, player.stateTimer / player.stateDuration) : 0;
  if (player.state === 'skillQ' && player.ascension === 1 && player.skillQ_data) {
    if (player.skillQ_data.phase === 'stance') {
      animState = 'skillQ_stance';
      animProgress = player.skillQ_data.chargeRatio;
    } else {
      animState = 'skillQ';
      animProgress = Math.min(1, (0.55 + player.skillQ_data.attackTimer) / 2.05);
    }
  }
  const actionSpeedBoost = (masterDefenseState.active && masterDefenseState.manaLinkActive) ? 1.18 : 1.0;
  melt.updateAnimation(player.npFreezeTimer > 0 ? 0 : dt * actionSpeedBoost, animState, animProgress);

  const activeTrail = player.respawnHoldTimer <= 0 && player.stunTimer <= 0 && player.state !== 'hurt' && isBusy();
  trailR.update(melt.tips.bladeTipR, melt.tips.bladeMidR, activeTrail);
  trailL.update(melt.tips.bladeTipL, melt.tips.bladeMidL, activeTrail && player.state !== 'attack1');

  if (activeTrail && Math.random() < 0.42) {
    melt.tips.bladeTipR.getWorldPosition(_pTip);
    spawnSparks(_pTip, 1, 0x80f4ff, 2.5, 2.0);
  }

  if (!bossRushState.active && !masterDefenseState.active && floorState.floor < 7 && floorState.stageEnemiesUnlocked && enemies.length < 4 && !floorState.bossDefeated && !floorState.awaitingMidBossDefeat) {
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

  const masterDefenseCtx = masterDefenseState.active && masterDefenseState.running
    ? { active: true, masterPos: masterDefenseState.masterPos, onMasterHit: damageMaster }
    : null;
  updateEnemiesAndBoss(worldDt, clock.elapsedTime, player, takePlayerDamage, (s) => { camState.shake = s; }, applyPlayerStun, masterDefenseCtx);

  // 放在這裡才會正常即時偵測並切換迷宮 / 一般 Boss / 殺生院 Phase 1 & Phase 2 專屬 BGM（後日談與終章謝幕期間絕不干擾 bgm_ending_farewell）
  if (!isEpilogueOpen() && !isEndingSequenceOpen && LocalBGM.mode !== 'ending') {
    let activeKiara = null;
    for (let i = 0; i < enemies.length; i++) {
      if (enemies[i].kind === 'kiaraBoss' && enemies[i].hp > 0) {
        activeKiara = enemies[i];
        break;
      }
    }
    const inBossBattle = floorState.bossSpawned || floorState.awaitingMidBossDefeat;
    if (activeKiara) {
      const targetKiaraMode = activeKiara.phase === 'PHASE_2_GIANT' ? 'kiaraP2' : 'kiara';
      if (LocalBGM.mode !== targetKiaraMode) {
        LocalBGM.fadeToMode(targetKiaraMode, false, 420);
      }
    } else if (inBossBattle && LocalBGM.mode !== 'boss') {
      LocalBGM.playMode('boss', true);
    } else if (!inBossBattle && LocalBGM.mode !== 'normal') {
      if (LocalBGM.mode === 'kiara' || LocalBGM.mode === 'kiaraP2') {
        LocalBGM.fadeToMode('normal', true, 520);
      } else {
        LocalBGM.playMode('normal', true);
      }
    }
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

    // 飛行途中適度灑出水滴飛濺（復用暫存向量，降低每幀粒子負擔）
    const dropletCount = 2;
    for (let s = 0; s < dropletCount; s++) {
      _spreadPos.set(
        w.mesh.position.x + (Math.random() - 0.5) * 2.2,
        w.mesh.position.y + (Math.random() - 0.5) * 0.9,
        w.mesh.position.z + (Math.random() - 0.5) * 2.2
      );
      const dropColor = s % 2 === 0 ? 0x7cebff : 0x38bdf8;
      spawnSparks(_spreadPos, 1, dropColor, 6.2, 3.2);
    }

    // 命中敵人判定（倒序遍歷免建臨時陣列，支援 Phase 2 殺生院寬幅受擊區）
    for (let ei = enemies.length - 1; ei >= 0; ei--) {
      const en = enemies[ei];
      if (!en || en.dyingTimer > 0 || w.hitSet.has(en)) continue;
      const hp = getEnemyHitPos(en, w.mesh.position);
      const d = Math.hypot(w.mesh.position.x - hp.x, w.mesh.position.z - hp.z);
      if (d < w.hitRadius + (en.isBoss ? 1.2 : 0)) {
        w.hitSet.add(en);
        _waveHitPos.set(hp.x, hp.y + (en.isBoss ? 1.8 : 1.1), hp.z);
        damageEnemy(en, w.damage, null, '#80f4ff', true, 6, false);
        spawnCrossGlint(_waveHitPos, 0xffffff, 4.6, 0.35);
        spawnShockwave(hp, 0x38bdf8, 4.8, 0.32);
        spawnSparks(_waveHitPos, 8, 0x00f0ff, 7.0, 4.0);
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
  updateVFXAndProjectiles(worldDt, clock.elapsedTime, player.pos, takePlayerDamage, healPlayerFromFountain, onSakuraShardMissed, masterDefenseCtx);
  try {
    updateDataChests(worldDt, clock.elapsedTime, player.pos, handleDataChestOpened);
  } catch (err) {
    console.error('[animate:updateDataChests]', err);
  }

  updateWorldChunks(player.pos.x, player.pos.z, (bossRushState.active || masterDefenseState.active) ? null : spawnEnemiesInChunk);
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
    if (mobileCamState.manualHoldTimer > 0) {
      mobileCamState.manualHoldTimer = Math.max(0, mobileCamState.manualHoldTimer - dt);
    }
    if (mobileCamState.recenterTimer > 0) {
      mobileCamState.recenterTimer = Math.max(0, mobileCamState.recenterTimer - dt);
      let dYaw = player.yaw - camState.yaw;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      camState.yaw += dYaw * Math.min(1, dt * 13.5);
      camState.pitch += (DEFAULT_CAM_PITCH - camState.pitch) * Math.min(1, dt * 11.0);
    }
    // 行動裝置自動鎖定（僅在開啟「鎖定」模式時生效；切換為「自由」時解除鎖定方便跑圖找樓梯）
    if (IS_MOBILE_TOUCH && !camState.inspectMode && player.state !== 'npMeltout') {
      if (mobileCamState.autoLockEnabled) {
        const curLockInvalid = !player.lockedTarget || player.lockedTarget.hp <= 0 || player.lockedTarget.dyingTimer > 0 || !enemies.includes(player.lockedTarget);
        if (curLockInvalid) {
          let bestTarget = null;
          let bestScore = Infinity;
          for (let i = 0; i < enemies.length; i++) {
            const en = enemies[i];
            if (!en || en.hp <= 0 || en.dyingTimer > 0) continue;
            const d = getEnemyDist(en, player.pos);
            if (d > 26.0) continue;
            const priorityBias = (en.isBoss || en.kind === 'kiaraBoss') ? 0.55 : (en.isMidBoss ? 0.72 : 1.0);
            const score = d * priorityBias;
            if (score < bestScore) {
              bestScore = score;
              bestTarget = en;
            }
          }
          player.lockedTarget = bestTarget;
        }
      } else {
        if (player.lockedTarget) player.lockedTarget = null;
        // 自由視角跑圖期間：未手動滑動且正在奔跑時，鏡頭極柔和地跟隨角色前方方向
        if (mobileCamState.touchId === null && mobileCamState.manualHoldTimer <= 0 && mobileCamState.recenterTimer <= 0 && hasMoveInput) {
          let freeDiff = player.yaw - camState.yaw;
          while (freeDiff < -Math.PI) freeDiff += Math.PI * 2;
          while (freeDiff > Math.PI) freeDiff -= Math.PI * 2;
          camState.yaw += freeDiff * Math.min(1, dt * 1.45);
        }
      }
    }

    if (player.lockedTarget && player.lockedTarget.hp > 0 && !camState.inspectMode && !camState.isDragging && mobileCamState.touchId === null && mobileCamState.manualHoldTimer <= 0 && mobileCamState.recenterTimer <= 0) {
      const desiredYaw = Math.atan2(
        player.lockedTarget.group.position.x - player.pos.x,
        player.lockedTarget.group.position.z - player.pos.z
      );
      let diff = desiredYaw - camState.yaw;
      while (diff < -Math.PI) diff += Math.PI * 2;
      while (diff > Math.PI) diff -= Math.PI * 2;
      camState.yaw += diff * Math.min(1, dt * (IS_MOBILE_TOUCH ? 5.2 : 6.5));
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

    _camOffset.set(
      -Math.sin(camState.yaw) * horizDist,
      camOffY,
      -Math.cos(camState.yaw) * horizDist
    );
    _desiredCamPos.copy(player.pos).add(_camOffset);
    _desiredCamPos.y = Math.max(player.pos.y + 0.38, _desiredCamPos.y);
    if (camState.shake > 0) {
      _desiredCamPos.x += (Math.random() - 0.5) * camState.shake;
      _desiredCamPos.y += (Math.random() - 0.5) * camState.shake;
      camState.shake = Math.max(0, camState.shake - dt * 1.4);
    }
    camera.position.lerp(_desiredCamPos, Math.min(1, dt * 12));

    // 計算注視高度：一般戰鬥略為仰視遠景；玩家向上抬頭時平滑抬高視線至天空神像與天幕
    const baseLookY = camState.inspectMode
      ? 1.28
      : (targetDist > 8.0 ? 2.15 : (targetDist < 2.8 ? 1.32 : 1.45));
    const upwardLookLift = isLookingUp ? Math.tan(upAngle) * horizDist : 0;
    const lookY = baseLookY + upwardLookLift;

    if (player.lockedTarget && player.lockedTarget.hp > 0 && !camState.inspectMode && !isLookingUp) {
      _midLook.copy(player.pos).lerp(player.lockedTarget.group.position, 0.25);
      camera.lookAt(_midLook.x, player.pos.y + Math.min(lookY, 1.85), _midLook.z);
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

// 開局背景非同步預載殺生院 PMX 與 Phase 2 真實手掌 GLB（含隱藏著色器預編譯），避免召喚／轉階段時掉幀至 3 FPS
setTimeout(() => {
  preloadFemaleHandModel();
  preloadKiaraAssets();
  KiaraVoice.preloadAll();
}, 900);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, IS_MOBILE_TOUCH ? 1.35 : 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});
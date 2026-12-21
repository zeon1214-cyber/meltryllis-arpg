// =========================================================================
// [MODULE: GALLERY] SE.RA.PH 記憶相簿系統 + CG 清單設定 + 全螢幕鑑賞檢視器
// =========================================================================

export const GALLERY_STORAGE_KEY = 'meltryllis_ccc_gallery_unlocked';
const EPILOGUE_ORDER = ['cg_09', 'cg_10', 'cg_11', 'cg_12', 'cg_13', 'cg_14'];

// 所有 17 張高畫質美術資產（動態計算總數，含金色之海道別終章 CG）
export const GALLERY_CGS = [
  {
    id: 'cg_01',
    index: '01',
    filename: 'cg_01.jpg',
    src: './assets/gallery/cg_01.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 01 // BOTTOM HEEL',
    title: '深海電腦樂土的覺醒',
    unlockHint: '開啟戰利品數據寶箱獲得（擊敗中級 BOSS 或關卡 BOSS 掉落）',
    story: '在沉沒於深海海溝的電腦空間「SE.RA.PH」底層，失去力量的少女以殘存的意志重新站起。哪怕雙足僅剩冰冷利刃，她仍決定為記憶中那道背影起舞。'
  },
  {
    id: 'cg_02',
    index: '02',
    filename: 'cg_02.jpg',
    src: './assets/gallery/cg_02.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 02 // BALLET OF BLADES',
    title: '水鏡上的罪惡芭蕾',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '迴旋、跳躍、撕裂——於深藍數據水鏡之上綻放的致命圓舞曲。對她而言，每一次優雅的迴轉既是對敵人的處決，亦是證明自身存在的唯一語言。'
  },
  {
    id: 'cg_03',
    index: '03',
    filename: 'cg_03.jpg',
    src: './assets/gallery/cg_03.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 03 // BOTTOM HEEL',
    title: '廢棄之踵的回憶',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '在深海電腦樂土的最底層，冰冷的數據碎片與微光水泡環繞四周。獨自倒在廢棄之踵的少女拭去臉頰的淚痕，在無人知曉的寂靜中等待著重啟的契機。'
  },
  {
    id: 'cg_04',
    index: '04',
    filename: 'cg_04.jpg',
    src: './assets/gallery/cg_04.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 04 // VIRGIN LASER PALLADION',
    title: '撕裂時間的帕拉迪昂',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '初次面對魔性菩薩而慘敗的絕境中，Meltryllis 與 Passionlip 賭上一切靈基，發動合體技「帕拉迪昂」撕裂因果與時間，逆轉回到最初的起點。'
  },
  {
    id: 'cg_05',
    index: '05',
    filename: 'cg_05.jpg',
    src: './assets/gallery/cg_05.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 05 // SOLITARY CHURCH',
    title: '孤獨教堂的最終守望',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '空蕩斑駁的禮拜堂裡只剩下微弱的彩繪玻璃光影。雙足崩解的少女獨自坐在長椅上，靜靜地承受著消滅的倒數，沒有怨恨，只有化不開的孤獨與落寞。'
  },
  {
    id: 'cg_06',
    index: '06',
    filename: 'cg_06.jpg',
    src: './assets/gallery/cg_06.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 06 // CORE TORSO',
    title: '巨神體內的共鳴脈動',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '踏入中樞軀幹領域，水晶柱與脈動神經光管交織出宛如心臟般的電子聖堂。越是接近深層核心，時間迴圈的真相便越是殘酷地逼近。'
  },
  {
    id: 'cg_07',
    index: '07',
    filename: 'cg_07.jpg',
    src: './assets/gallery/cg_07.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 07 // SARASWATI MELTOUT',
    title: '弁財天五弦琵琶・絕響',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '沖天而起的蔚藍激流龍捲席捲全場，伴隨五弦共鳴撕裂萬物。這是將愛與毀滅融為一體的究極之舞，即使燃盡靈基也絕不退縮。'
  },
  {
    id: 'cg_08',
    index: '08',
    filename: 'cg_08.jpg',
    src: './assets/gallery/cg_08.jpg',
    category: 'story',
    chestDrop: true,
    chapter: 'ACT 08 // GOLDEN LOTUS',
    title: '魔性菩薩前的孤高決意',
    unlockHint: '開啟戰利品數據寶箱獲得',
    story: '萬丈金光與粉紅蓮海在天國盡頭展開，面對足以吞噬一切慾望的魔性菩薩，她仍以雙刃指向天穹——「這一次，絕不會再讓你被奪走。」'
  },
  {
    id: 'cg_09',
    index: '09',
    filename: 'cg_09.jpg',
    src: './assets/gallery/cg_09.jpg',
    voiceSrc: './assets/voice/meltryllis/melt_cg09_bond5.mp3',
    category: 'epilogue',
    chestDrop: false,
    chapter: 'EPILOGUE 01 // 迦勒底的個人房間',
    title: '膝上的短暫勝利',
    unlockHint: '任意難度通關擊敗殺生院祈荒即可解鎖',
    story: '「哈啊——真是敗給你了。是我輸了，你贏了。除了那個人之外，我還是第一次見到這麼有耐心的人。來吧，坐下，笨蛋御主。現在就稍微，讓我坐在你的膝蓋上吧。」'
  },
  {
    id: 'cg_10',
    index: '10',
    filename: 'cg_10.jpg',
    src: './assets/gallery/cg_10.jpg',
    category: 'epilogue',
    chestDrop: false,
    chapter: 'EPILOGUE 02 // 靈基再臨・最終階段',
    title: '純白之翼的休憩',
    unlockHint: '在 STANDARD 以上難度通關（或累計收集達 8 個寶箱）解鎖',
    story: '卸下戰鬥的鋒芒，擁著蓬鬆的芙芙在房內小憩。這是只對御主展露的柔軟神情。'
  },
  {
    id: 'cg_11',
    index: '11',
    filename: 'cg_11.jpg',
    src: './assets/gallery/cg_11.jpg',
    category: 'epilogue',
    chestDrop: false,
    chapter: 'EPILOGUE 03 // MOONLIGHT / LOST ROOM',
    title: '失落之室的圓舞曲',
    unlockHint: '通關一次且相簿已解鎖達 10 張（或累計開啟寶箱）解鎖',
    story: '位於迦勒底最深處、象徵夢與現實交界的失落之室。在暖金色拱窗映照下，與她共舞一曲。'
  },
  {
    id: 'cg_12',
    index: '12',
    filename: 'cg_12.jpg',
    src: './assets/gallery/cg_12.jpg',
    category: 'epilogue',
    chestDrop: false,
    chapter: 'EPILOGUE 04 // 純白教堂的指環',
    title: '月光下的永恆誓約',
    unlockHint: '以 STANDARD 以上難度擊敗殺生院祈荒解鎖',
    story: '在彩繪玻璃與微弱燭光之間，將誓約之戒輕輕戴上她的無名指。'
  },
  {
    id: 'cg_13',
    index: '13',
    filename: 'cg_13.jpg',
    src: './assets/gallery/cg_13.jpg',
    category: 'epilogue',
    chestDrop: false,
    chapter: 'EPILOGUE 05 // 嶄新序幕的祝福',
    title: '晴空庭園的捧花',
    unlockHint: '以 SE.RA.PH 難度擊敗殺生院祈荒解鎖',
    story: '在玫瑰與陽光包圍的庭園中回眸微笑，將象徵幸福的藍白捧花拋向晴空。'
  },
  {
    id: 'cg_14',
    index: '14',
    filename: 'cg_14.jpg',
    src: './assets/gallery/cg_14.jpg',
    category: 'secret',
    chestDrop: false,
    chapter: 'SECRET // 隱藏的另一種可能性',
    title: '深紅裂隙：Alter 反轉',
    unlockHint: '以 SE.RA.PH 難度擊敗殺生院祈荒解鎖（隱藏彩蛋）',
    story: '被壓抑的攻擊性與嗜虐本能徹底解放。若她踏上另一條道路，等待著對手的將是撕裂一切的漆黑刀刃。'
  },
  {
    id: 'cg_title_1',
    index: '15',
    filename: 'cg_title_1.jpg',
    src: './assets/gallery/cg_title_1.jpg',
    category: 'title',
    chestDrop: false,
    defaultUnlocked: true,
    chapter: 'KEY VISUAL 01 // PROLOGUE',
    title: '深海電腦樂土的舞姬',
    unlockHint: '初始預設解鎖',
    story: '《MELTRYLLIS CCC》主視覺紀念美術。佇立於深海電腦樂土 SE.RA.PH 數據潮汐中的 Alter Ego，以修長刃足譜寫屬於她的悲劇與奇蹟。'
  },
  {
    id: 'cg_title_2',
    index: '16',
    filename: 'cg_title_2.jpg',
    src: './assets/gallery/cg_title_2.jpg',
    category: 'title',
    chestDrop: false,
    defaultUnlocked: false,
    chapter: 'KEY VISUAL 02 // FINALE',
    title: '純白誓約的謝幕',
    unlockHint: '通關最終章／擊敗魔性菩薩領域（Floor 7）Boss 後解鎖',
    story: '《MELTRYLLIS CCC》終章紀念美術。跨越無數次輪迴與傷痕，在純白光輝之中綻放的最後微笑——願這份記憶永存於御主心中。'
  },
  {
    id: 'cg_ending_farewell',
    index: '17',
    filename: 'cg_ending_farewell.jpg',
    src: './assets/cg/cg_ending_farewell.jpg',
    category: 'epilogue',
    chestDrop: false,
    defaultUnlocked: false,
    chapter: 'FINALE // 金色之海的道別',
    title: '金色之海的道別',
    unlockHint: '任意難度通關擊敗殺生院祈荒即可解鎖',
    story: '「……真是的，直到最後都這麼令人擔心啊。再見了，御主。能在這片深海的盡頭遇見你，真是太好了——」在金色之海中化作無數光點消散前的最後一刻，她微笑落淚留下了最溫柔的道別。'
  }
];

const unlockedSet = new Set();

function loadUnlockedCGs() {
  unlockedSet.clear();
  try {
    const raw = localStorage.getItem(GALLERY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(id => {
          if (GALLERY_CGS.some(cg => cg.id === id)) unlockedSet.add(id);
        });
      }
    }
  } catch (e) {}
  // 確保初始預設解鎖的主視覺永遠為已解鎖狀態
  GALLERY_CGS.forEach(cg => {
    if (cg.defaultUnlocked) unlockedSet.add(cg.id);
  });
}

function saveUnlockedCGs() {
  try {
    localStorage.setItem(GALLERY_STORAGE_KEY, JSON.stringify([...unlockedSet]));
  } catch (e) {}
}

loadUnlockedCGs();
saveUnlockedCGs();

export function isCGUnlocked(id) {
  return unlockedSet.has(id);
}

export function getGalleryProgress() {
  return { unlocked: unlockedSet.size, total: GALLERY_CGS.length };
}

export function unlockCG(id) {
  const cg = GALLERY_CGS.find(c => c.id === id);
  if (!cg) return { newlyUnlocked: false, cg: null };
  const newlyUnlocked = !unlockedSet.has(id);
  if (newlyUnlocked) {
    unlockedSet.add(id);
    saveUnlockedCGs();
    refreshGalleryBadges();
    if (galleryUI.isOpen) renderGalleryGrid();
  }
  return { newlyUnlocked, cg };
}

export function unlockRandomChestCG() {
  const lockedStory = GALLERY_CGS.filter(cg => cg.chestDrop && !unlockedSet.has(cg.id));
  if (lockedStory.length === 0) return null;
  const picked = lockedStory[Math.floor(Math.random() * lockedStory.length)];
  unlockCG(picked.id);
  return picked;
}

export function unlockAllCGs() {
  GALLERY_CGS.forEach(cg => unlockedSet.add(cg.id));
  saveUnlockedCGs();
  refreshGalleryBadges();
  if (galleryUI.isOpen) renderGalleryGrid();
}

export function resetGalleryProgress() {
  unlockedSet.clear();
  GALLERY_CGS.forEach(cg => {
    if (cg.defaultUnlocked) unlockedSet.add(cg.id);
  });
  saveUnlockedCGs();
  refreshGalleryBadges();
  if (galleryUI.isOpen) renderGalleryGrid();
}

// 非中斷式「CG 解鎖彈窗」排隊系統（每張 3.2 秒，支援後日談櫻粉金掃光與 cg_14 Alter 故障特效）
const memoryToastQueue = [];
let memoryToastActive = false;
let memoryToastTimer = null;

function flushNextMemoryToast() {
  if (memoryToastActive || memoryToastQueue.length === 0) return;
  const item = memoryToastQueue.shift();
  const { cg, customSub } = item;
  try {
    const toast = document.getElementById('memory-toast');
    if (!toast || !cg) {
      flushNextMemoryToast();
      return;
    }
    memoryToastActive = true;
    const img = document.getElementById('memory-toast-thumb');
    const tagEl = document.getElementById('memory-toast-tag');
    const titleEl = document.getElementById('memory-toast-title');
    const subEl = document.getElementById('memory-toast-sub');

    const isAlter = cg.id === 'cg_14' || cg.category === 'secret';
    const isEpilogue = !isAlter && (cg.category === 'epilogue' || ['cg_09', 'cg_10', 'cg_11', 'cg_12', 'cg_13'].includes(cg.id));

    toast.classList.remove('show', 'toast-epilogue', 'toast-alter');
    if (isAlter) toast.classList.add('toast-alter');
    else if (isEpilogue) toast.classList.add('toast-epilogue');

    if (img) img.src = cg.src;
    if (tagEl) {
      tagEl.textContent = isAlter
        ? '⚠ SECRET MEMORY // ALTER POSSIBILITY DETECTED'
        : (isEpilogue ? '✦ NEW MEMORY UNLOCKED // 後日談記憶收錄' : '✦ NEW MEMORY UNLOCKED // 記憶碎片收錄');
    }
    if (titleEl) titleEl.textContent = `〈${cg.title}〉`;
    if (subEl) subEl.textContent = customSub || `${cg.chapter} (${unlockedSet.size}/${GALLERY_CGS.length})`;

    void toast.offsetWidth; // 強制回流，讓掃光／Glitch 動畫完整重播
    toast.classList.add('show');

    if (galleryUI.callbacks.onToastShow) {
      galleryUI.callbacks.onToastShow(cg, isAlter ? 'alter' : (isEpilogue ? 'epilogue' : 'normal'));
    }

    if (memoryToastTimer) clearTimeout(memoryToastTimer);
    memoryToastTimer = setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => {
        memoryToastActive = false;
        flushNextMemoryToast();
      }, 360);
    }, 3200);
  } catch (err) {
    console.error('[showMemoryUnlockToast] 橫幅顯示異常：', err);
    memoryToastActive = false;
    flushNextMemoryToast();
  }
}

export function showMemoryUnlockToast(cg, customSub = null) {
  if (!cg) return;
  memoryToastQueue.push({ cg, customSub });
  flushNextMemoryToast();
}

// =========================================================================
// [GALLERY UI & LIGHTBOX CONTROLLER]
// =========================================================================
const galleryUI = {
  isOpen: false,
  lightboxOpen: false,
  epilogueOpen: false,
  pureMode: false,
  currentCgId: null,
  zoom: 1.0,
  panX: 0,
  panY: 0,
  isDragging: false,
  dragMoved: false,
  dragStartX: 0,
  dragStartY: 0,
  panStartX: 0,
  panStartY: 0,
  callbacks: {}
};

export function isGalleryOpen() {
  return galleryUI.isOpen || galleryUI.lightboxOpen || galleryUI.epilogueOpen;
}

export function isEpilogueOpen() {
  return galleryUI.epilogueOpen;
}

export function refreshGalleryBadges() {
  const { unlocked, total } = getGalleryProgress();
  const txt = `${unlocked} / ${total}`;
  ['gallery-progress-title', 'gallery-progress-pause', 'gallery-progress-modal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = txt;
  });
  const devBtn = document.getElementById('btn-gallery-dev-toggle');
  if (devBtn) {
    const allDone = unlocked >= total;
    devBtn.textContent = allDone ? '↺ 重置相簿進度' : '🛠 測試：一鍵全解鎖';
  }
  // 動態更新記憶相簿右上角「▶ 播放後日談輪播」常駐按鈕（解鎖至少 1 張後日談 CG 即可點擊）
  const epiBtn = document.getElementById('btn-gallery-epilogue');
  if (epiBtn) {
    const unlockedEpiCount = EPILOGUE_ORDER.filter(id => unlockedSet.has(id)).length;
    epiBtn.disabled = unlockedEpiCount === 0;
    epiBtn.textContent = unlockedEpiCount > 0
      ? `▶ 播放後日談輪播 (${unlockedEpiCount})`
      : '▶ 播放後日談輪播 (未解鎖)';
    epiBtn.title = unlockedEpiCount > 0
      ? `重溫已解鎖的 ${unlockedEpiCount} 張通關後日談輪播（含羈絆 5 語音與隱藏彩蛋）`
      : '擊敗殺生院祈荒解鎖至少 1 張後日談 CG 後開放重溫';
  }
}

function renderGalleryGrid() {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;
  refreshGalleryBadges();
  grid.innerHTML = '';

  GALLERY_CGS.forEach(cg => {
    const unlocked = isCGUnlocked(cg.id);
    const card = document.createElement('div');
    card.className = `gallery-card ${unlocked ? 'unlocked' : 'locked'}`;

    if (unlocked) {
      const catLabel = cg.category === 'title'
        ? 'KEY VISUAL'
        : (cg.category === 'secret' ? 'SECRET CG' : (cg.category === 'epilogue' ? 'EPILOGUE CG' : 'STORY CG'));
      card.innerHTML = `
        <div class="gc-thumb-wrap">
          <img class="gc-thumb" src="${cg.src}" alt="${cg.title}" loading="lazy" />
          <span class="gc-badge">NO.${cg.index}</span>
          <span class="gc-cat">${catLabel}</span>
        </div>
        <div class="gc-info">
          <div class="gc-chapter">${cg.chapter}</div>
          <div class="gc-title">${cg.title}</div>
        </div>
      `;
      card.onclick = () => {
        if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('select');
        openLightbox(cg.id);
      };
    } else {
      card.innerHTML = `
        <div class="gc-thumb-wrap gc-locked-bg">
          <div class="gc-noise-grid"></div>
          <div class="gc-lock-core">
            <div class="gc-lock-icon">🔒</div>
            <div class="gc-lock-label">LOCKED MEMORY</div>
            <div class="gc-lock-hint">${cg.unlockHint}</div>
          </div>
          <span class="gc-badge">NO.${cg.index}</span>
        </div>
        <div class="gc-info">
          <div class="gc-chapter">${cg.chapter}</div>
          <div class="gc-title" style="color:#64748b;">？？？ // 未解析記憶</div>
        </div>
      `;
    }

    grid.appendChild(card);
  });
}

function applyLightboxTransform() {
  const img = document.getElementById('lightbox-img');
  const zoomLabel = document.getElementById('lightbox-zoom-val');
  if (img) {
    img.style.transform = `translate(${galleryUI.panX}px, ${galleryUI.panY}px) scale(${galleryUI.zoom})`;
    img.style.cursor = galleryUI.zoom > 1.01 ? (galleryUI.isDragging ? 'grabbing' : 'grab') : 'zoom-in';
  }
  if (zoomLabel) {
    zoomLabel.textContent = `${Math.round(galleryUI.zoom * 100)}%`;
  }
}

function resetLightboxTransform() {
  galleryUI.zoom = 1.0;
  galleryUI.panX = 0;
  galleryUI.panY = 0;
  applyLightboxTransform();
}

function setLightboxPureMode(enabled) {
  galleryUI.pureMode = !!enabled;
  const lb = document.getElementById('cg-lightbox');
  if (lb) lb.classList.toggle('pure-mode', galleryUI.pureMode);
  const btn = document.getElementById('btn-lightbox-pure');
  if (btn) btn.textContent = galleryUI.pureMode ? '👁 顯示介面' : '👁 隱藏 UI（純淨鑑賞）';
}

function getUnlockedList() {
  return GALLERY_CGS.filter(cg => isCGUnlocked(cg.id));
}

function updateLightboxVoiceButton(isPlaying = false) {
  const btn = document.getElementById('btn-lightbox-voice');
  if (!btn) return;
  btn.classList.toggle('playing', !!isPlaying);
  btn.textContent = isPlaying ? '⏹ 停止語音' : '🔊 播放語音';
}

function renderLightboxCG(cgId) {
  const cg = GALLERY_CGS.find(c => c.id === cgId);
  if (!cg || !isCGUnlocked(cg.id)) return;
  if (galleryUI.callbacks.onStopCgVoice) galleryUI.callbacks.onStopCgVoice();
  updateLightboxVoiceButton(false);

  galleryUI.currentCgId = cg.id;
  resetLightboxTransform();

  const img = document.getElementById('lightbox-img');
  const numEl = document.getElementById('lightbox-num');
  const titleEl = document.getElementById('lightbox-title');
  const chapterEl = document.getElementById('lightbox-chapter');
  const storyEl = document.getElementById('lightbox-story');
  const voiceBtn = document.getElementById('btn-lightbox-voice');
  const unlockedList = getUnlockedList();
  const posIdx = unlockedList.findIndex(c => c.id === cg.id);

  if (img) img.src = cg.src;
  if (numEl) numEl.textContent = `MEMORY ${cg.index} // ${posIdx + 1} OF ${unlockedList.length} UNLOCKED`;
  if (titleEl) titleEl.textContent = `〈${cg.title}〉`;
  if (chapterEl) chapterEl.textContent = cg.chapter;
  if (storyEl) storyEl.textContent = cg.story;
  if (voiceBtn) {
    voiceBtn.style.display = cg.voiceSrc ? 'inline-flex' : 'none';
  }
}

function openLightbox(cgId) {
  const lb = document.getElementById('cg-lightbox');
  if (!lb) return;
  galleryUI.lightboxOpen = true;
  setLightboxPureMode(false);
  renderLightboxCG(cgId);
  lb.classList.add('show');
}

export function closeLightbox() {
  const lb = document.getElementById('cg-lightbox');
  if (!lb) return;
  if (galleryUI.callbacks.onStopCgVoice) galleryUI.callbacks.onStopCgVoice();
  updateLightboxVoiceButton(false);
  galleryUI.lightboxOpen = false;
  galleryUI.isDragging = false;
  setLightboxPureMode(false);
  lb.classList.remove('show');
}

function stepLightbox(delta) {
  const list = getUnlockedList();
  if (list.length <= 1) return;
  const idx = list.findIndex(c => c.id === galleryUI.currentCgId);
  const nextIdx = ((idx === -1 ? 0 : idx) + delta + list.length) % list.length;
  if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('nav');
  renderLightboxCG(list[nextIdx].id);
}

export function openGalleryModal() {
  const modal = document.getElementById('gallery-modal');
  if (!modal) return;
  galleryUI.isOpen = true;
  renderGalleryGrid();
  modal.classList.add('show');
  if (galleryUI.callbacks.onOpen) galleryUI.callbacks.onOpen();
}

export function closeGalleryModal() {
  if (galleryUI.lightboxOpen) closeLightbox();
  const modal = document.getElementById('gallery-modal');
  if (modal) modal.classList.remove('show');
  galleryUI.isOpen = false;
  if (galleryUI.callbacks.onClose) galleryUI.callbacks.onClose();
}

export function initGalleryUI(callbacks = {}) {
  galleryUI.callbacks = callbacks;
  refreshGalleryBadges();

  const btnClose = document.getElementById('btn-close-gallery');
  if (btnClose) btnClose.onclick = () => closeGalleryModal();

  const btnDevToggle = document.getElementById('btn-gallery-dev-toggle');
  if (btnDevToggle) {
    btnDevToggle.onclick = () => {
      const { unlocked, total } = getGalleryProgress();
      if (unlocked >= total) {
        resetGalleryProgress();
      } else {
        unlockAllCGs();
      }
      if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('select');
    };
  }

  const btnLbClose = document.getElementById('btn-lightbox-close');
  if (btnLbClose) btnLbClose.onclick = () => closeLightbox();

  const btnPrev = document.getElementById('btn-lightbox-prev');
  const btnNext = document.getElementById('btn-lightbox-next');
  if (btnPrev) btnPrev.onclick = (e) => { e.stopPropagation(); stepLightbox(-1); };
  if (btnNext) btnNext.onclick = (e) => { e.stopPropagation(); stepLightbox(1); };

  const btnPure = document.getElementById('btn-lightbox-pure');
  if (btnPure) {
    btnPure.onclick = (e) => {
      e.stopPropagation();
      setLightboxPureMode(!galleryUI.pureMode);
    };
  }

  const btnZoomIn = document.getElementById('btn-lightbox-zoom-in');
  const btnZoomOut = document.getElementById('btn-lightbox-zoom-out');
  const btnZoomReset = document.getElementById('btn-lightbox-zoom-reset');
  const btnLbVoice = document.getElementById('btn-lightbox-voice');
  if (btnLbVoice) {
    btnLbVoice.onclick = (e) => {
      e.stopPropagation();
      const cg = GALLERY_CGS.find(c => c.id === galleryUI.currentCgId);
      if (!cg || !cg.voiceSrc) return;
      if (btnLbVoice.classList.contains('playing')) {
        if (galleryUI.callbacks.onStopCgVoice) galleryUI.callbacks.onStopCgVoice();
        updateLightboxVoiceButton(false);
      } else if (galleryUI.callbacks.onPlayCgVoice) {
        updateLightboxVoiceButton(true);
        galleryUI.callbacks.onPlayCgVoice(cg.voiceSrc, () => {
          updateLightboxVoiceButton(false);
        });
      }
    };
  }
  if (btnZoomIn) {
    btnZoomIn.onclick = (e) => {
      e.stopPropagation();
      galleryUI.zoom = Math.min(4.0, +(galleryUI.zoom + 0.35).toFixed(2));
      applyLightboxTransform();
    };
  }
  if (btnZoomOut) {
    btnZoomOut.onclick = (e) => {
      e.stopPropagation();
      galleryUI.zoom = Math.max(1.0, +(galleryUI.zoom - 0.35).toFixed(2));
      if (galleryUI.zoom <= 1.01) { galleryUI.panX = 0; galleryUI.panY = 0; }
      applyLightboxTransform();
    };
  }
  if (btnZoomReset) {
    btnZoomReset.onclick = (e) => {
      e.stopPropagation();
      resetLightboxTransform();
    };
  }

  const stage = document.getElementById('lightbox-stage');
  if (stage) {
    stage.addEventListener('wheel', (e) => {
      if (!galleryUI.lightboxOpen) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.22 : -0.22;
      galleryUI.zoom = Math.max(1.0, Math.min(4.0, +(galleryUI.zoom + delta).toFixed(2)));
      if (galleryUI.zoom <= 1.01) {
        galleryUI.panX = 0;
        galleryUI.panY = 0;
      }
      applyLightboxTransform();
    }, { passive: false });

    stage.addEventListener('mousedown', (e) => {
      if (!galleryUI.lightboxOpen || e.button !== 0) return;
      galleryUI.isDragging = true;
      galleryUI.dragMoved = false;
      galleryUI.dragStartX = e.clientX;
      galleryUI.dragStartY = e.clientY;
      galleryUI.panStartX = galleryUI.panX;
      galleryUI.panStartY = galleryUI.panY;
      applyLightboxTransform();
    });

    stage.addEventListener('dblclick', (e) => {
      if (!galleryUI.lightboxOpen) return;
      e.stopPropagation();
      if (galleryUI.zoom > 1.05) {
        resetLightboxTransform();
      } else {
        galleryUI.zoom = 2.0;
        applyLightboxTransform();
      }
    });

    stage.addEventListener('click', (e) => {
      if (!galleryUI.lightboxOpen || galleryUI.dragMoved) return;
      if (galleryUI.pureMode) {
        setLightboxPureMode(false);
      }
    });
  }

  window.addEventListener('mousemove', (e) => {
    if (!galleryUI.lightboxOpen || !galleryUI.isDragging) return;
    const dx = e.clientX - galleryUI.dragStartX;
    const dy = e.clientY - galleryUI.dragStartY;
    if (Math.hypot(dx, dy) > 4) galleryUI.dragMoved = true;
    if (galleryUI.zoom > 1.01) {
      const maxPanX = window.innerWidth * 0.48 * (galleryUI.zoom - 1);
      const maxPanY = window.innerHeight * 0.48 * (galleryUI.zoom - 1);
      galleryUI.panX = Math.max(-maxPanX, Math.min(maxPanX, galleryUI.panStartX + dx));
      galleryUI.panY = Math.max(-maxPanY, Math.min(maxPanY, galleryUI.panStartY + dy));
      applyLightboxTransform();
    }
  });

  window.addEventListener('mouseup', () => {
    if (galleryUI.isDragging) {
      galleryUI.isDragging = false;
      applyLightboxTransform();
    }
  });

  const btnGalleryEpi = document.getElementById('btn-gallery-epilogue');
  if (btnGalleryEpi) {
    btnGalleryEpi.onclick = () => {
      if (btnGalleryEpi.disabled) return;
      if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('select');
      closeGalleryModal();
      startEpilogueCarousel({ previewAll: false, returnToGallery: true });
    };
  }

  // 通關後日談輪播（Epilogue Carousel）按鈕事件綁定
  const btnEpiPrev = document.getElementById('btn-epi-prev');
  const btnEpiNext = document.getElementById('btn-epi-next');
  const btnEpiToggle = document.getElementById('btn-epi-toggle');
  const btnEpiSkip = document.getElementById('btn-epi-skip');
  if (btnEpiPrev) btnEpiPrev.onclick = () => stepEpilogueSlide(-1);
  if (btnEpiNext) btnEpiNext.onclick = () => stepEpilogueSlide(1);
  if (btnEpiToggle) btnEpiToggle.onclick = () => toggleEpiloguePause();
  if (btnEpiSkip) btnEpiSkip.onclick = () => stopEpilogueCarousel(true);

  // 鍵盤支援：後日談輪播／方向鍵切換、H 隱藏/恢復 UI、ESC 關閉檢視器／相簿
  window.addEventListener('keydown', (e) => {
    if (galleryUI.epilogueOpen) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepEpilogueSlide(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepEpilogueSlide(1); }
      else if (e.code === 'Space') { e.preventDefault(); toggleEpiloguePause(); }
      else if (e.key === 'Escape') { e.preventDefault(); stopEpilogueCarousel(true); }
      return;
    }
    if (galleryUI.lightboxOpen) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
      else if (e.key === 'Escape') {
        e.preventDefault();
        if (galleryUI.pureMode) setLightboxPureMode(false);
        else closeLightbox();
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setLightboxPureMode(!galleryUI.pureMode);
      }
      return;
    }
    if (galleryUI.isOpen) {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeGalleryModal();
      } else if (e.key.toLowerCase() === 'g' && document.body.classList.contains('dev-mode-open')) {
        e.preventDefault();
        const { unlocked, total } = getGalleryProgress();
        if (unlocked >= total) resetGalleryProgress();
        else unlockAllCGs();
        if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('select');
      }
    }
  });
}

// =========================================================================
// [EPILOGUE CAROUSEL] 通關後日談 CG 輪播演出（Ken Burns ＋ 羈絆 5 語音 ＋ 彩蛋）
// =========================================================================
const epilogueState = {
  slides: [],
  idx: 0,
  paused: false,
  timer: null,
  returnToGallery: false,
  activeLayer: 0,
  hasShownFirst: false,
  renderToken: 0
};

function clearEpilogueTimer() {
  if (epilogueState.timer) {
    clearTimeout(epilogueState.timer);
    epilogueState.timer = null;
  }
}

function scheduleEpilogueAutoNext(delayMs) {
  clearEpilogueTimer();
  if (!galleryUI.epilogueOpen || epilogueState.paused) return;
  epilogueState.timer = setTimeout(() => {
    if (!galleryUI.epilogueOpen || epilogueState.paused) return;
    if (epilogueState.idx + 1 < epilogueState.slides.length) {
      renderEpilogueSlide(epilogueState.idx + 1);
    } else {
      stopEpilogueCarousel(false);
    }
  }, delayMs);
}

function renderEpilogueSlide(index) {
  clearEpilogueTimer();
  if (galleryUI.callbacks.onStopCgVoice) galleryUI.callbacks.onStopCgVoice();
  const slides = epilogueState.slides;
  if (!slides || slides.length === 0) {
    stopEpilogueCarousel(false);
    return;
  }
  epilogueState.idx = ((index % slides.length) + slides.length) % slides.length;
  const cg = slides[epilogueState.idx];
  const overlay = document.getElementById('epilogue-carousel');
  const imgA = document.getElementById('epi-img-a');
  const imgB = document.getElementById('epi-img-b');
  const badgeEl = document.getElementById('epi-progress-badge');
  const chapEl = document.getElementById('epi-sub-chapter');
  const titleEl = document.getElementById('epi-sub-title');
  const storyEl = document.getElementById('epi-sub-story');
  const voicePill = document.getElementById('epi-voice-pill');

  const isSecret = cg.id === 'cg_14';
  if (overlay) overlay.classList.toggle('epi-secret-mode', isSecret);
  if (badgeEl) {
    badgeEl.textContent = isSecret
      ? `SECRET EPILOGUE // ${epilogueState.idx + 1} / ${slides.length}`
      : `EPILOGUE // ${epilogueState.idx + 1} / ${slides.length}`;
  }
  if (chapEl) chapEl.textContent = cg.chapter;
  if (titleEl) titleEl.textContent = `〈${cg.title}〉`;
  if (storyEl) storyEl.textContent = cg.story;
  if (voicePill) voicePill.style.display = 'none';

  // 雙圖層柔和淡入淡出（Crossfade 1.05s）：舊圖於底層平滑淡出，新圖於上層淡入並銜接 Ken Burns
  if (imgA && imgB) {
    const layers = [imgA, imgB];
    const nextLayerIdx = epilogueState.hasShownFirst ? (1 - epilogueState.activeLayer) : 0;
    const prevEl = epilogueState.hasShownFirst ? layers[epilogueState.activeLayer] : null;
    const nextEl = layers[nextLayerIdx];
    const token = ++epilogueState.renderToken;

    const triggerCrossfade = () => {
      if (!galleryUI.epilogueOpen || epilogueState.renderToken !== token) return;
      if (prevEl && prevEl !== nextEl) {
        prevEl.classList.remove('is-active');
        prevEl.classList.add('is-prev');
      }
      nextEl.classList.remove('is-prev', 'is-active');
      void nextEl.offsetWidth;
      nextEl.classList.add('is-active');
      epilogueState.activeLayer = nextLayerIdx;
      epilogueState.hasShownFirst = true;
    };

    nextEl.classList.remove('is-active', 'is-prev');
    nextEl.onload = triggerCrossfade;
    nextEl.onerror = triggerCrossfade;
    nextEl.src = cg.src;
    if (nextEl.complete && nextEl.naturalWidth > 0) {
      triggerCrossfade();
    }
  }

  if (cg.voiceSrc && galleryUI.callbacks.onPlayCgVoice) {
    if (voicePill) voicePill.style.display = 'block';
    let advancedByVoice = false;
    const started = galleryUI.callbacks.onPlayCgVoice(cg.voiceSrc, () => {
      if (voicePill) voicePill.style.display = 'none';
      if (!advancedByVoice && galleryUI.epilogueOpen && epilogueState.slides[epilogueState.idx] === cg) {
        advancedByVoice = true;
        scheduleEpilogueAutoNext(2600);
      }
    });
    // 若靜音或瀏覽器阻擋自動播放，仍以 12.5 秒保底自動換下一張；有語音時等待完整播畢
    scheduleEpilogueAutoNext(started ? 28000 : 12500);
  } else {
    scheduleEpilogueAutoNext(isSecret ? 8600 : 9200);
  }
}

function stepEpilogueSlide(delta) {
  if (!galleryUI.epilogueOpen || epilogueState.slides.length <= 1) return;
  if (galleryUI.callbacks.onPlaySound) galleryUI.callbacks.onPlaySound('nav');
  renderEpilogueSlide(epilogueState.idx + delta);
}

function toggleEpiloguePause() {
  if (!galleryUI.epilogueOpen) return;
  epilogueState.paused = !epilogueState.paused;
  const overlay = document.getElementById('epilogue-carousel');
  const btn = document.getElementById('btn-epi-toggle');
  if (overlay) overlay.classList.toggle('paused', epilogueState.paused);
  if (btn) btn.textContent = epilogueState.paused ? '▶ 繼續播放' : '⏸ 暫停';
  if (epilogueState.paused) {
    clearEpilogueTimer();
  } else {
    scheduleEpilogueAutoNext(6400);
  }
}

export function startEpilogueCarousel(options = {}) {
  const previewAll = !!options.previewAll;
  const slides = EPILOGUE_ORDER
    .map(id => GALLERY_CGS.find(c => c.id === id))
    .filter(cg => cg && (previewAll || isCGUnlocked(cg.id)));

  if (slides.length === 0) {
    const fallback = GALLERY_CGS.find(c => c.id === 'cg_09');
    if (fallback) slides.push(fallback);
  }
  if (slides.length === 0) return;

  if (document.pointerLockElement) document.exitPointerLock();
  epilogueState.slides = slides;
  epilogueState.idx = 0;
  epilogueState.paused = false;
  epilogueState.returnToGallery = !!options.returnToGallery;
  epilogueState.activeLayer = 0;
  epilogueState.hasShownFirst = false;
  epilogueState.renderToken++;
  const imgA = document.getElementById('epi-img-a');
  const imgB = document.getElementById('epi-img-b');
  if (imgA) imgA.classList.remove('is-active', 'is-prev');
  if (imgB) imgB.classList.remove('is-active', 'is-prev');
  galleryUI.epilogueOpen = true;

  const overlay = document.getElementById('epilogue-carousel');
  const btn = document.getElementById('btn-epi-toggle');
  if (btn) btn.textContent = '⏸ 暫停';
  if (overlay) {
    overlay.classList.remove('paused', 'epi-secret-mode');
    overlay.classList.add('show');
  }
  if (galleryUI.callbacks.onEpilogueStart) galleryUI.callbacks.onEpilogueStart();
  renderEpilogueSlide(0);
}

export function stopEpilogueCarousel(wasSkipped = false) {
  clearEpilogueTimer();
  if (galleryUI.callbacks.onStopCgVoice) galleryUI.callbacks.onStopCgVoice();
  const overlay = document.getElementById('epilogue-carousel');
  if (overlay) overlay.classList.remove('show', 'paused', 'epi-secret-mode');
  const wasOpen = galleryUI.epilogueOpen;
  galleryUI.epilogueOpen = false;
  if (wasOpen && galleryUI.callbacks.onEpilogueEnd) {
    galleryUI.callbacks.onEpilogueEnd(wasSkipped, epilogueState.returnToGallery);
  }
  if (wasOpen && epilogueState.returnToGallery) {
    openGalleryModal();
  }
}

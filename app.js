/* ═══════════════════════════════════════════
   Constants
═══════════════════════════════════════════ */
const STORAGE_KEY   = 'kanji_radical_v1';
const PER_DAY       = 10;
const TOTAL_DAYS    = Math.ceil(RADICALS.length / PER_DAY);

/* ═══════════════════════════════════════════
   State
═══════════════════════════════════════════ */
const S = {
  screen:     'home',
  listFilter: 'all',
  session: {
    dayIdx:   0,
    queue:    [],
    idx:      0,
    results:  {},   // id → 'pass' | 'review'
    phase:    1,    // 1: initial run, 2: review-only run
    flipped:  false
  }
};

/* ═══════════════════════════════════════════
   localStorage helpers
═══════════════════════════════════════════ */
function loadProg() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { days: {} };
  } catch { return { days: {} }; }
}

function saveProg(p) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

function dayProg(dayIdx) {
  return loadProg().days[dayIdx] || { status: 'locked', cards: {} };
}

function markDayProgress(dayIdx, results) {
  const p = loadProg();
  if (!p.days[dayIdx]) p.days[dayIdx] = { status: 'in_progress', cards: {} };
  p.days[dayIdx].cards = { ...results };

  const cards  = cardsOf(dayIdx);
  const allDone = cards.length > 0 && cards.every(c => results[c.id]);
  if (allDone) {
    p.days[dayIdx].status = 'completed';
    const next = dayIdx + 1;
    if (next < TOTAL_DAYS && !p.days[next]) {
      p.days[next] = { status: 'in_progress', cards: {} };
    }
  }
  saveProg(p);
}

/* ═══════════════════════════════════════════
   Data helpers
═══════════════════════════════════════════ */
function cardsOf(dayIdx) {
  return RADICALS.slice(dayIdx * PER_DAY, (dayIdx + 1) * PER_DAY);
}

function isUnlocked(dayIdx) {
  if (dayIdx === 0) return true;
  return dayProg(dayIdx - 1).status === 'completed';
}

function streak() {
  const p = loadProg();
  let n = 0;
  for (let i = 0; i < TOTAL_DAYS; i++) {
    if (p.days[i] && p.days[i].status === 'completed') n++;
    else break;
  }
  return n;
}

function totalPassed() {
  const p = loadProg();
  return RADICALS.filter(r => {
    const di = Math.floor((r.id - 1) / PER_DAY);
    return p.days[di] && p.days[di].cards[r.id] === 'pass';
  }).length;
}

function todayLearned(dayIdx) {
  const prog = dayProg(dayIdx);
  return Object.keys(prog.cards).length;
}

/* ═══════════════════════════════════════════
   Screen router
═══════════════════════════════════════════ */
function goTo(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(`screen-${name}`).classList.add('active');
  S.screen = name;

  const showHeader  = name === 'home' || name === 'list';
  const showNav     = showHeader;
  document.getElementById('app-header').style.display  = showHeader ? '' : 'none';
  document.getElementById('bottom-nav').style.display  = showNav    ? '' : 'none';

  document.querySelectorAll('.nav-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.screen === name);
  });
}

/* ═══════════════════════════════════════════
   Home screen
═══════════════════════════════════════════ */
function renderHome() {
  const p = loadProg();

  // Init day 0 if first visit
  if (!p.days[0]) { p.days[0] = { status: 'in_progress', cards: {} }; saveProg(p); }

  // Overall bar
  const passed = totalPassed();
  document.getElementById('overall-count').textContent = `${passed} / ${RADICALS.length}`;
  document.getElementById('overall-fill').style.width  = `${(passed / RADICALS.length) * 100}%`;

  // Stats
  const todayDayIdx = activeDayIdx();
  document.getElementById('stat-today').textContent      = todayLearned(todayDayIdx);
  document.getElementById('stat-streak').textContent     = streak();
  document.getElementById('stat-total-pass').textContent = passed;

  // Day list
  const list = document.getElementById('day-list');
  list.innerHTML = '';

  for (let i = 0; i < TOTAL_DAYS; i++) {
    const dp    = p.days[i] || { status: i === 0 ? 'in_progress' : 'locked', cards: {} };
    const unlk  = isUnlocked(i);
    const cards = cardsOf(i);
    const cnt   = cards.length;
    const pCnt  = Object.values(dp.cards).filter(v => v === 'pass').length;
    const sCnt  = Object.keys(dp.cards).length;
    const done  = dp.status === 'completed';
    const pct   = cnt ? (pCnt / cnt) * 100 : 0;

    let cls    = 'day-card ' + (unlk ? (done ? 'done' : 'current') : 'locked');
    let icon   = unlk ? (done ? '✓' : String(i + 1)) : '🔒';
    let bdgCls = unlk ? (done ? 'badge-done' : 'badge-current') : 'badge-lock';
    let bdgTxt = unlk ? (done ? '완료' : (sCnt > 0 ? `${pCnt}/${cnt}` : `${cnt}개`)) : '잠김';

    const el = document.createElement('div');
    el.className = cls;
    el.innerHTML = `
      <div class="day-icon">${icon}</div>
      <div class="day-info">
        <div class="day-title">Day ${i + 1}</div>
        <div class="day-sub">부수 #${i * PER_DAY + 1}–${Math.min((i + 1) * PER_DAY, RADICALS.length)} · ${cnt}개</div>
        <div class="mini-bar-track">
          <div class="mini-bar-fill" style="width:${pct}%"></div>
        </div>
      </div>
      <div class="day-badge ${bdgCls}">${bdgTxt}</div>
    `;
    if (unlk) el.addEventListener('click', () => startStudy(i));
    list.appendChild(el);
  }
}

function activeDayIdx() {
  const p = loadProg();
  for (let i = 0; i < TOTAL_DAYS; i++) {
    if (!p.days[i] || p.days[i].status !== 'completed') return i;
  }
  return TOTAL_DAYS - 1;
}

/* ═══════════════════════════════════════════
   Study session
═══════════════════════════════════════════ */
function startStudy(dayIdx) {
  const dp = dayProg(dayIdx);
  S.session = {
    dayIdx,
    queue:   cardsOf(dayIdx),
    idx:     0,
    results: { ...dp.cards },
    phase:   1,
    flipped: false
  };
  goTo('study');
  renderCard();
  syncStudyHeader();
}

function syncStudyHeader() {
  const { dayIdx, queue, idx } = S.session;
  document.getElementById('study-day-lbl').textContent  = `Day ${dayIdx + 1}`;
  document.getElementById('study-card-lbl').textContent = `${idx + 1} / ${queue.length}`;
  document.getElementById('streak-pill').textContent    = `🔥 ${streak()}연속`;
  const pct = queue.length > 0 ? (idx / queue.length) * 100 : 0;
  document.getElementById('study-bar-fill').style.width = `${pct}%`;
}

function renderCard() {
  const { queue, idx } = S.session;
  if (idx >= queue.length) { advancePhase(); return; }

  const c = queue[idx];
  S.session.flipped = false;

  const cardEl = document.getElementById('study-card');
  cardEl.classList.remove('flipped', 'exit-pass', 'exit-review', 'entering');
  cardEl.style.cssText = '';

  // Front
  document.getElementById('role-badge').textContent  = c.role;
  document.getElementById('card-no').textContent     = String(c.id).padStart(2, '0');
  document.getElementById('kanji-front').textContent = c.kanji;
  document.getElementById('card-name').textContent   = c.name_kr;
  document.getElementById('card-pict').textContent   = c.pictograph;

  // Back
  document.getElementById('kanji-back').textContent = c.kanji;
  document.getElementById('on-yomi').textContent    = c.on_yomi;
  document.getElementById('kun-yomi').textContent   = c.kun_yomi;

  const fillWord = (rowId, w) => {
    document.getElementById(rowId).innerHTML =
      `<span class="w-kanji">${w.word}</span>
       <span class="w-reading">${w.reading}</span>
       <span class="w-meaning">${w.meaning}</span>`;
  };
  if (c.sample_words[0]) fillWord('word-row-1', c.sample_words[0]);
  if (c.sample_words[1]) fillWord('word-row-2', c.sample_words[1]);

  // Reset overlays
  document.getElementById('pass-ov').style.opacity   = '0';
  document.getElementById('review-ov').style.opacity = '0';

  // Entrance animation
  void cardEl.offsetWidth;
  cardEl.classList.add('entering');
}

function advancePhase() {
  const { phase, results, dayIdx } = S.session;
  const reviewCards = cardsOf(dayIdx).filter(c => results[c.id] === 'review');

  if (phase === 1 && reviewCards.length > 0) {
    S.session.queue = reviewCards;
    S.session.idx   = 0;
    S.session.phase = 2;
    syncStudyHeader();
    renderCard();
  } else {
    showComplete();
  }
}

function doResult(result) {
  const { queue, idx, results } = S.session;
  const card = queue[idx];
  S.session.results[card.id] = result;
  markDayProgress(S.session.dayIdx, S.session.results);

  const cardEl = document.getElementById('study-card');
  cardEl.classList.add(result === 'pass' ? 'exit-pass' : 'exit-review');

  setTimeout(() => {
    S.session.idx++;
    syncStudyHeader();
    renderCard();
  }, 310);
}

/* ═══════════════════════════════════════════
   Complete screen
═══════════════════════════════════════════ */
function showComplete() {
  const { dayIdx, results } = S.session;
  const cards   = cardsOf(dayIdx);
  const pCnt    = Object.values(results).filter(v => v === 'pass').length;
  const rCnt    = Object.values(results).filter(v => v === 'review').length;

  document.getElementById('complete-title').textContent = `Day ${dayIdx + 1} 완료!`;
  document.getElementById('c-pass').textContent         = pCnt;
  document.getElementById('c-review').textContent       = rCnt;

  const list = document.getElementById('complete-list');
  list.innerHTML = '';
  cards.forEach(c => {
    const res = results[c.id] || 'review';
    const el  = document.createElement('div');
    el.className = 'c-item';
    el.innerHTML = `
      <div class="c-kanji">${c.kanji}</div>
      <div class="c-info">
        <div class="c-name">${c.name_kr}</div>
        <div class="c-read">${c.on_yomi}</div>
      </div>
      <div class="c-badge ${res}">${res === 'pass' ? '완료' : '다시보기'}</div>
    `;
    list.appendChild(el);
  });

  const retryBtn = document.getElementById('btn-retry');
  const reviewCards = cards.filter(c => results[c.id] === 'review');
  retryBtn.style.display = reviewCards.length > 0 ? '' : 'none';

  retryBtn.onclick = () => {
    S.session.queue = reviewCards;
    S.session.idx   = 0;
    S.session.phase = 2;
    goTo('study');
    syncStudyHeader();
    renderCard();
  };

  goTo('complete');
}

/* ═══════════════════════════════════════════
   List screen
═══════════════════════════════════════════ */
function renderList(filter) {
  S.listFilter = filter;
  const p    = loadProg();
  const grid = document.getElementById('radical-grid');
  grid.innerHTML = '';

  const items = filter === 'all' ? RADICALS : RADICALS.filter(r => r.role === filter);

  items.forEach(r => {
    const di   = Math.floor((r.id - 1) / PER_DAY);
    const unlk = isUnlocked(di);
    const dp   = p.days[di] || { cards: {} };
    const done = dp.cards[r.id] === 'pass';

    const el = document.createElement('div');
    el.className = `r-cell ${!unlk ? 'locked' : ''} ${done ? 'done' : ''}`;
    el.innerHTML = `
      <div class="r-dot"></div>
      <div class="r-cell-kanji">${r.kanji}</div>
      <div class="r-cell-name">${r.name_kr}</div>
    `;
    if (unlk) el.addEventListener('click', () => openModal(r));
    grid.appendChild(el);
  });

  document.querySelectorAll('.filter-btn').forEach(b => {
    b.classList.toggle('active', b.dataset.filter === filter);
  });
}

/* ═══════════════════════════════════════════
   Modal
═══════════════════════════════════════════ */
function openModal(r) {
  document.getElementById('m-kanji').textContent = r.kanji;
  document.getElementById('m-name').textContent  = r.name_kr;
  document.getElementById('m-role').textContent  = r.role;
  document.getElementById('m-pict').textContent  = r.pictograph;
  document.getElementById('m-on').textContent    = r.on_yomi;
  document.getElementById('m-kun').textContent   = r.kun_yomi;

  document.getElementById('m-words').innerHTML = r.sample_words.map(w => `
    <div class="word-row">
      <span class="w-kanji">${w.word}</span>
      <span class="w-reading">${w.reading}</span>
      <span class="w-meaning">${w.meaning}</span>
    </div>
  `).join('');

  document.getElementById('modal-overlay').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

/* ═══════════════════════════════════════════
   Swipe & Flip gesture (Pointer Events)
═══════════════════════════════════════════ */
function initGestures() {
  const card = document.getElementById('study-card');
  let startX = 0, startY = 0, curX = 0, moved = false, active = false;

  card.addEventListener('pointerdown', e => {
    if (S.screen !== 'study') return;
    startX = e.clientX;
    startY = e.clientY;
    curX   = 0;
    moved  = false;
    active = true;
    card.setPointerCapture(e.pointerId);
    card.style.transition = 'none';
  });

  card.addEventListener('pointermove', e => {
    if (!active) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.abs(dx) < 4 && !moved) return;

    // Only allow horizontal swipes
    if (!moved && Math.abs(dy) > Math.abs(dx)) { active = false; return; }

    moved = true;
    curX  = dx;
    const rot = dx * 0.07;
    card.style.transform = `translateX(${dx}px) rotate(${rot}deg)`;

    const ratio = Math.min(Math.abs(dx) / 75, 1);
    document.getElementById('pass-ov').style.opacity   = dx > 0 ? ratio : 0;
    document.getElementById('review-ov').style.opacity = dx < 0 ? ratio : 0;
  });

  card.addEventListener('pointerup', () => {
    if (!active) return;
    active = false;
    card.style.transition = '';

    if (moved && Math.abs(curX) >= 70) {
      doResult(curX > 0 ? 'pass' : 'review');
    } else {
      // Snap back
      card.style.transition = 'transform .3s cubic-bezier(.34,1.56,.64,1)';
      card.style.transform  = '';
      document.getElementById('pass-ov').style.opacity   = '0';
      document.getElementById('review-ov').style.opacity = '0';
      setTimeout(() => { card.style.transition = ''; }, 310);

      // Flip if it was a tap (not a drag)
      if (!moved) {
        S.session.flipped = !S.session.flipped;
        card.classList.toggle('flipped', S.session.flipped);
      }
    }
    moved = false;
  });

  card.addEventListener('pointercancel', () => {
    active = false; moved = false;
    card.style.transition = '';
    card.style.transform  = '';
    document.getElementById('pass-ov').style.opacity   = '0';
    document.getElementById('review-ov').style.opacity = '0';
  });
}

/* ═══════════════════════════════════════════
   Event wiring
═══════════════════════════════════════════ */
function initEvents() {
  // Bottom nav
  document.querySelectorAll('.nav-btn').forEach(b => {
    b.addEventListener('click', () => {
      const sc = b.dataset.screen;
      goTo(sc);
      if (sc === 'home') renderHome();
      if (sc === 'list') renderList(S.listFilter);
    });
  });

  // Back button
  document.getElementById('back-btn').addEventListener('click', () => {
    goTo('home');
    renderHome();
  });

  // Complete → home
  document.getElementById('btn-home-from-complete').addEventListener('click', () => {
    goTo('home');
    renderHome();
  });

  // Study action buttons
  document.getElementById('btn-pass').addEventListener('click',   () => doResult('pass'));
  document.getElementById('btn-review').addEventListener('click', () => doResult('review'));

  // List filters
  document.querySelectorAll('.filter-btn').forEach(b => {
    b.addEventListener('click', () => renderList(b.dataset.filter));
  });

  // Modal
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modal-overlay')) closeModal();
  });

  initGestures();
}

/* ═══════════════════════════════════════════
   Boot
═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  const p = loadProg();
  if (!p.days[0]) { p.days[0] = { status: 'in_progress', cards: {} }; saveProg(p); }
  initEvents();
  renderHome();
});

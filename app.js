// AI লাইব্রেরি — আসল ওয়েবসাইটের অ্যাপ লজিক
// কনটেন্ট: cards-data.js (static, repo থেকে) — userState: Firestore (শুধু মালিকের edit)
// Firebase না পাওয়া গেলেও সাইট পুরোপুরি চলবে (read-only static মোডে)।

import { CARDS } from './cards-data.js';

const OWNER_EMAIL = 'nurmohammod346@gmail.com';
const STATUSES = ['নতুন', 'পরে দেখব', 'দেখা শেষ'];
const STATUS_CLASS = { 'নতুন': 'on-new', 'পরে দেখব': 'on-later', 'দেখা শেষ': 'on-done' };
const CAT_ORDER = ['টুল', 'প্রম্পট', 'ফ্রি রিসোর্স', 'ব্যবসা', 'কনটেন্ট', 'AI খবর', 'ভিডিও', 'ডিজাইন', 'কোডিং'];
const CATS = {
  'টুল':          { tagBg: '#dbeafe', tagFg: '#1e4f9c' },
  'প্রম্পট':      { tagBg: '#fdebec', tagFg: '#8f2d33' },
  'ফ্রি রিসোর্স': { tagBg: '#d9ecdd', tagFg: '#1d5c33' },
  'কনটেন্ট':      { tagBg: '#d7f0ee', tagFg: '#14665f' },
  'ব্যবসা':       { tagBg: '#fdf0cd', tagFg: '#7a5410' },
  'AI খবর':       { tagBg: '#fde8d8', tagFg: '#8a4b12' },
  'ভিডিও':        { tagBg: '#ede9fe', tagFg: '#5b21b6' },
  'ডিজাইন':       { tagBg: '#fce7f3', tagFg: '#9d174d' },
  'কোডিং':        { tagBg: '#e2e8f0', tagFg: '#1e293b' }
};
const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const bn = (n) => String(n).replace(/\d/g, (d) => BN_DIGITS[+d]);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// ---------- Local UI state (ডিভাইসে মনে থাকে) ----------
const ui = {
  view: localStorage.getItem('ai-lib-view') || 'gallery',
  status: localStorage.getItem('ai-lib-status') || 'নতুন',
  category: localStorage.getItem('ai-lib-category') || 'সব',
  favOnly: localStorage.getItem('ai-lib-fav') === '1'
};
function saveUi() {
  localStorage.setItem('ai-lib-view', ui.view);
  localStorage.setItem('ai-lib-status', ui.status);
  localStorage.setItem('ai-lib-category', ui.category);
  localStorage.setItem('ai-lib-fav', ui.favOnly ? '1' : '0');
}

// থিম (persist)
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('ai-lib-theme') || 'dark';
const themeBtn = document.getElementById('themeBtn');
function paintThemeBtn() { themeBtn.textContent = root.dataset.theme === 'dark' ? '☀️' : '🌙'; }
paintThemeBtn();
themeBtn.addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('ai-lib-theme', root.dataset.theme);
  paintThemeBtn();
});

// ---------- userState (Firestore থেকে; না থাকলে default) ----------
let userState = {};   // { [cardId]: {status, favourite, myExample, coverChoice, thumbRequest} }
let fb = null;        // { auth, db, user, isOwner, fns } — Firebase তৈরি হলে ভরবে
let currentDetailId = null;

function stateOf(card) {
  const s = userState[String(card.id)] || {};
  return {
    status: s.status || card.defaultStatus || 'নতুন',
    favourite: !!s.favourite,
    myExample: s.myExample || '',
    coverChoice: s.coverChoice || 'ai',
    thumbIndex: Number.isInteger(s.thumbIndex) ? s.thumbIndex : 0,
    thumbRequest: !!s.thumbRequest
  };
}
function coverFor(card) {
  const st = stateOf(card);
  if (st.coverChoice === 'original') return card.cover;
  if (card.aiThumbs && card.aiThumbs.length) {
    return card.aiThumbs[Math.min(st.thumbIndex, card.aiThumbs.length - 1)];
  }
  return card.cover;
}

// ---------- Toast ----------
const toastEl = document.getElementById('toast');
let toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 2600);
}

// ---------- Rendering ----------
const galleryEl = document.getElementById('galleryView');
const boardEl = document.getElementById('boardView');
const emptyEl = document.getElementById('emptyNote');
const countEl = document.getElementById('resultCount');

function visibleCards() {
  return CARDS.filter((c) => {
    const st = stateOf(c);
    if (ui.status !== 'all' && st.status !== ui.status) return false;
    if (ui.category !== 'সব' && c.category !== ui.category) return false;
    if (ui.favOnly && !st.favourite) return false;
    return true;
  });
}

function cardHtml(c) {
  const st = stateOf(c);
  const cat = CATS[c.category] || CATS['টুল'];
  const collected = c.collectedTimeLabel
    ? `<span class="collected" style="color:${cat.tagFg}">সংগৃহীত ${esc(c.collectedTimeLabel)}</span>` : '';
  return `
  <button type="button" class="card" data-open="${c.id}">
    <span class="card-cover">
      <img src="${esc(coverFor(c))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${esc(c.cover)}'">
      <span class="fav-btn ${st.favourite ? 'on' : ''}" data-fav="${c.id}" role="button" aria-label="পছন্দ" title="পছন্দ">★</span>
    </span>
    <span class="card-body">
      <span class="card-title" style="display:block">${esc(c.title)}</span>
      <span class="card-summary" style="display:block">${esc(c.summary)}</span>
      <span class="card-meta">
        <span class="tag" style="background:${cat.tagBg};color:${cat.tagFg}">${esc(c.category)}</span>
        ${collected}
      </span>
      <span class="card-foot">
        <span class="src">${esc(c.sourceProfile)}</span>
        <span>${esc(c.postDateLabel)}</span>
      </span>
    </span>
  </button>`;
}

function render() {
  const list = visibleCards();
  countEl.textContent = list.length
    ? `${bn(list.length)}টা কার্ড দেখছো (মোট ${bn(CARDS.length)}টা)`
    : '';
  emptyEl.hidden = list.length !== 0;
  if (ui.view === 'board') {
    galleryEl.hidden = true;
    boardEl.hidden = false;
    boardEl.innerHTML = STATUSES.map((s) => {
      const inCol = list.filter((c) => stateOf(c).status === s);
      return `<div class="board-col"><h4>${s} <span class="n">(${bn(inCol.length)})</span></h4>` +
        inCol.map((c) => `
          <button type="button" class="board-card" data-open="${c.id}">
            <img src="${esc(coverFor(c))}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${esc(c.cover)}'">
            <span>${esc(c.title)}</span>
          </button>`).join('') + `</div>`;
    }).join('');
  } else {
    boardEl.hidden = true;
    galleryEl.hidden = false;
    galleryEl.innerHTML = list.map(cardHtml).join('');
  }
  document.getElementById('viewGallery').setAttribute('aria-pressed', String(ui.view === 'gallery'));
  document.getElementById('viewBoard').setAttribute('aria-pressed', String(ui.view === 'board'));
  document.getElementById('favFilterBtn').setAttribute('aria-pressed', String(ui.favOnly));
  document.getElementById('statusSelect').value = ui.status;
  renderChips();
}

function renderChips() {
  const chipsEl = document.getElementById('chips');
  const names = ['সব', ...CAT_ORDER];
  chipsEl.innerHTML = names.map((name) => {
    const n = name === 'সব' ? CARDS.length : CARDS.filter((c) => c.category === name).length;
    return `<button type="button" class="chip" data-cat="${esc(name)}" aria-pressed="${String(ui.category === name)}">${esc(name)} <span class="n">${bn(n)}</span></button>`;
  }).join('');
}

// ---------- Detail ----------
const detailOverlay = document.getElementById('detailOverlay');
const detailBody = document.getElementById('detailBody');

function openDetail(id) {
  const card = CARDS.find((c) => c.id === id);
  if (!card) return;
  currentDetailId = id;
  const st = stateOf(card);
  const cat = CATS[card.category] || CATS['টুল'];
  document.getElementById('detailTitle').textContent = card.title;
  const when = card.collectedTimeLabel
    ? `<span class="when" style="color:${cat.tagFg}">সংগৃহীত ${esc(card.collectedTimeLabel)}</span> · ` : '';
  const canEdit = !!(fb && fb.isOwner);
  detailBody.innerHTML = `
    <div class="detail-cover">
      <div class="zoom-wrap"><img id="detailImg" src="${esc(coverFor(card))}" alt="" onerror="this.onerror=null;this.src='${esc(card.cover)}'"></div>
    </div>
    <div class="cover-tools">
      <button type="button" class="tool-btn" id="magicBtn">✨ ম্যাজিক — নতুন AI থাম্বনেইল</button>
      <button type="button" class="tool-btn" id="restoreBtn">↩ রিস্টোর — আসল ছবি</button>
      <button type="button" class="tool-btn" id="zoomBtn">🔍 জুম</button>
    </div>
    <p class="detail-meta">${when}${esc(card.sourceProfile)} · ${esc(card.postDateLabel)}</p>
    <div class="detail-body">${card.bodyHtml || ''}</div>
    ${card.promptText ? `
    <div class="prompt-box">
      <div class="prompt-head">
        <h4>প্রম্পট</h4>
        <button type="button" class="copy-btn" id="copyPromptBtn">কপি করুন</button>
      </div>
      <pre id="promptText">${esc(card.promptText)}</pre>
    </div>` : ''}
    <div class="status-row" role="group" aria-label="অবস্থা বদলান">
      ${STATUSES.map((s) => `<button type="button" class="status-btn ${st.status === s ? STATUS_CLASS[s] : ''}" data-status="${s}">${s}</button>`).join('')}
    </div>
    ${canEdit ? '' : '<p class="owner-note">অবস্থা, ★ আর নিজের উদাহরণ বদলাতে মালিককে Google দিয়ে সাইন ইন করতে হবে।</p>'}
    <div class="example-box">
      <h4>নিজের উদাহরণ</h4>
      ${card.example ? `<div class="detail-body">${esc(card.example)}</div>` : ''}
      <textarea id="myExample" rows="3" placeholder="নিজের উদাহরণ এখানে লিখুন…" aria-label="নিজের উদাহরণ" ${canEdit ? '' : 'disabled'}>${esc(st.myExample)}</textarea>
      ${canEdit ? '<p class="example-saved" id="exampleSaved"></p>' : ''}
    </div>
    ${card.useCases ? `<p class="use-line">ব্যবহার: ${esc(card.useCases)}</p>` : ''}
    ${card.sourceUrl ? `<p class="source-line">সোর্স: <a href="${esc(card.sourceUrl)}" target="_blank" rel="noopener">আসল Facebook পোস্ট</a></p>` : ''}
  `;
  detailOverlay.hidden = false;
  document.body.classList.add('locked');
  wireDetail(card);
  setupZoom();
}

function closeDetail() {
  detailOverlay.hidden = true;
  currentDetailId = null;
  if (menuOverlay.hidden) document.body.classList.remove('locked');
}

function setupZoom() {
  const img = document.getElementById('detailImg');
  const zoomBtn = document.getElementById('zoomBtn');
  if (!img) return;
  let scale = 1, tx = 0, ty = 0, dragging = false, sx = 0, sy = 0;
  const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; img.classList.toggle('zoomed', scale > 1); };
  const toggle = () => { scale = scale > 1 ? 1 : 2; tx = 0; ty = 0; apply(); };
  zoomBtn.addEventListener('click', toggle);
  img.addEventListener('click', () => { if (!dragging) toggle(); });
  img.addEventListener('pointerdown', (e) => {
    if (scale <= 1) return;
    dragging = true; sx = e.clientX - tx; sy = e.clientY - ty;
    img.setPointerCapture(e.pointerId);
  });
  img.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    tx = e.clientX - sx; ty = e.clientY - sy; apply();
  });
  img.addEventListener('pointerup', () => { setTimeout(() => { dragging = false; }, 0); });
}

function wireDetail(card) {
  const canEdit = !!(fb && fb.isOwner);
  const guard = () => {
    if (canEdit) return true;
    toast(fb && fb.user ? 'শুধু মালিক edit করতে পারবেন।' : 'আগে Google দিয়ে সাইন ইন করুন।');
    return false;
  };
  document.getElementById('copyPromptBtn')?.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(card.promptText); toast('প্রম্পট কপি হয়েছে'); }
    catch { toast('কপি করা যায়নি — লেখাটা ধরে কপি করুন।'); }
  });
  detailBody.querySelectorAll('[data-status]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!guard()) return;
      await saveState(card.id, { status: btn.dataset.status });
      openDetail(card.id);
    });
  });
  const ta = document.getElementById('myExample');
  if (ta && canEdit) {
    let t = null;
    ta.addEventListener('input', () => {
      clearTimeout(t);
      t = setTimeout(async () => {
        await saveState(card.id, { myExample: ta.value });
        const lbl = document.getElementById('exampleSaved');
        if (lbl) lbl.textContent = 'সেভ হয়েছে ✓';
      }, 700);
    });
  }
  document.getElementById('restoreBtn').addEventListener('click', async () => {
    if (!guard()) return;
    await saveState(card.id, { coverChoice: 'original' });
    toast('আসল ছবি বসানো হয়েছে');
    openDetail(card.id);
  });
  document.getElementById('magicBtn').addEventListener('click', async () => {
    if (!guard()) return;
    const st = stateOf(card);
    // লোকাল AI থাম্বনেইল একাধিক থাকলে পরেরটায় cycle; না হলে Mini-র কাছে অনুরোধ জমা
    if (card.aiThumbs && card.aiThumbs.length > 1) {
      await saveState(card.id, { coverChoice: 'ai', thumbIndex: (st.thumbIndex + 1) % card.aiThumbs.length });
      openDetail(card.id);
      return;
    }
    await requestThumb(card);
    openDetail(card.id);
  });
}

// ---------- Firestore writes ----------
async function saveState(cardId, patch) {
  const key = String(cardId);
  userState[key] = { ...(userState[key] || {}), ...patch };
  render();
  if (!fb || !fb.isOwner) return;
  try {
    const { doc, setDoc, serverTimestamp } = fb.fns;
    await setDoc(doc(fb.db, 'userState', key), { ...patch, updatedAt: serverTimestamp() }, { merge: true });
  } catch (e) {
    console.warn('userState সেভ হয়নি:', e);
    toast('সেভ হয়নি — ইন্টারনেট চেক করে আবার চেষ্টা করুন।');
  }
}

async function requestThumb(card) {
  const key = String(card.id);
  userState[key] = { ...(userState[key] || {}), thumbRequest: true };
  if (!fb || !fb.isOwner) { toast('অনুরোধ জমা হয়নি — সাইন ইন দরকার।'); return; }
  try {
    const { doc, setDoc, addDoc, collection, serverTimestamp } = fb.fns;
    await addDoc(collection(fb.db, 'thumbRequests'), { cardId: key, requestedAt: serverTimestamp(), done: false });
    await setDoc(doc(fb.db, 'userState', key), { thumbRequest: true, updatedAt: serverTimestamp() }, { merge: true });
    toast('থাম্বনেইলের অনুরোধ জমা হয়েছে — Mini বানিয়ে বসিয়ে দেবে');
  } catch (e) {
    console.warn('thumbRequest জমা হয়নি:', e);
    toast('অনুরোধ জমা হয়নি — আবার চেষ্টা করুন।');
  }
}

// ---------- Events ----------
document.addEventListener('click', (e) => {
  const fav = e.target.closest('[data-fav]');
  if (fav) {
    e.stopPropagation();
    const id = Number(fav.dataset.fav);
    const card = CARDS.find((c) => c.id === id);
    if (!fb || !fb.isOwner) { toast(fb && fb.user ? 'শুধু মালিক ★ দিতে পারবেন।' : '★ দিতে আগে Google দিয়ে সাইন ইন করুন।'); return; }
    saveState(id, { favourite: !stateOf(card).favourite });
    return;
  }
  const open = e.target.closest('[data-open]');
  if (open) { openDetail(Number(open.dataset.open)); return; }
  const chip = e.target.closest('[data-cat]');
  if (chip) { ui.category = chip.dataset.cat; saveUi(); render(); }
});

const menuOverlay = document.getElementById('menuOverlay');
function openMenu() { menuOverlay.hidden = false; document.body.classList.add('locked'); }
function closeMenuFn() { menuOverlay.hidden = true; if (detailOverlay.hidden) document.body.classList.remove('locked'); }
document.getElementById('menuBtn').addEventListener('click', openMenu);
document.getElementById('closeMenu').addEventListener('click', closeMenuFn);
menuOverlay.addEventListener('click', (e) => { if (e.target === menuOverlay) closeMenuFn(); });
document.getElementById('closeDetail').addEventListener('click', closeDetail);
detailOverlay.addEventListener('click', (e) => { if (e.target === detailOverlay) closeDetail(); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!detailOverlay.hidden) closeDetail();
  else if (!menuOverlay.hidden) closeMenuFn();
});

const tabFilter = document.getElementById('tabBtnFilter');
const tabIndex = document.getElementById('tabBtnIndex');
function showTab(which) {
  const isFilter = which === 'filter';
  tabFilter.setAttribute('aria-selected', String(isFilter));
  tabIndex.setAttribute('aria-selected', String(!isFilter));
  document.getElementById('tabPanelFilter').hidden = !isFilter;
  document.getElementById('tabPanelIndex').hidden = isFilter;
}
tabFilter.addEventListener('click', () => showTab('filter'));
tabIndex.addEventListener('click', () => showTab('index'));

document.getElementById('viewGallery').addEventListener('click', () => { ui.view = 'gallery'; saveUi(); render(); });
document.getElementById('viewBoard').addEventListener('click', () => { ui.view = 'board'; saveUi(); render(); });
document.getElementById('favFilterBtn').addEventListener('click', () => { ui.favOnly = !ui.favOnly; saveUi(); render(); });
document.getElementById('statusSelect').addEventListener('change', (e) => { ui.status = e.target.value; saveUi(); render(); });
document.getElementById('resetFilters').addEventListener('click', () => {
  ui.status = 'নতুন'; ui.category = 'সব'; ui.favOnly = false; saveUi(); render();
});
document.getElementById('homeBtn').addEventListener('click', () => {
  ui.status = 'all'; ui.category = 'সব'; ui.favOnly = false; ui.view = 'gallery';
  saveUi(); render(); window.scrollTo({ top: 0, behavior: 'smooth' });
});

// Header hide on scroll down, show on scroll up
let lastY = window.scrollY;
const header = document.getElementById('siteHeader');
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  header.classList.toggle('hide', y > 140 && y > lastY);
  lastY = y;
}, { passive: true });

// ---------- Firebase (ঐচ্ছিক স্তর — ব্যর্থ হলে static মোড) ----------
const signInBtn = document.getElementById('signInBtn');
const authUserEl = document.getElementById('authUser');
const authNameEl = document.getElementById('authName');

async function initFirebase() {
  try {
    const { firebaseConfig } = await import('./firebase-config.js');
    const appMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
    const authMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
    const fsMod = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js');
    const app = appMod.initializeApp(firebaseConfig);
    const auth = authMod.getAuth(app);
    const db = fsMod.getFirestore(app);
    fb = {
      auth, db, user: null, isOwner: false,
      fns: {
        doc: fsMod.doc, setDoc: fsMod.setDoc, addDoc: fsMod.addDoc,
        collection: fsMod.collection, getDocs: fsMod.getDocs, serverTimestamp: fsMod.serverTimestamp
      }
    };
    signInBtn.addEventListener('click', async () => {
      try { await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider()); }
      catch (e) { console.warn('সাইন ইন হয়নি:', e); toast('সাইন ইন হয়নি — আবার চেষ্টা করুন।'); }
    });
    document.getElementById('signOutBtn').addEventListener('click', () => authMod.signOut(auth));
    authMod.onAuthStateChanged(auth, async (user) => {
      fb.user = user;
      fb.isOwner = !!(user && user.email === OWNER_EMAIL);
      signInBtn.hidden = !!user;
      authUserEl.hidden = !user;
      if (user) authNameEl.textContent = user.displayName || user.email || '';
      userState = {};
      if (fb.isOwner) {
        try {
          const snap = await fsMod.getDocs(fsMod.collection(db, 'userState'));
          snap.forEach((d) => { userState[d.id] = d.data(); });
        } catch (e) { console.warn('userState পড়া যায়নি:', e); }
      }
      render();
      if (currentDetailId !== null) openDetail(currentDetailId);
      if (user && !fb.isOwner) toast('এই অ্যাকাউন্টে edit করা যাবে না — শুধু দেখা যাবে।');
    });
  } catch (e) {
    console.warn('Firebase চালু হয়নি — static মোডে চলছে:', e);
    fb = null;
    signInBtn.disabled = true;
    signInBtn.textContent = 'সাইন ইন এখন অফলাইন';
  }
}

render();
initFirebase();

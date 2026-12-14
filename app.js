// AI লাইব্রেরি — আসল ওয়েবসাইটের অ্যাপ লজিক
// ডিজাইন ও ইন্টারঅ্যাকশন: ব্যবহারকারীর অনুমোদিত Muse artifact পেজ থেকে
// হুবহু নেওয়া (header, মেনু প্যানেল, গ্যালারি/বোর্ড, কার্ড, detail sheet)।
// কনটেন্ট: cards-data.js (static, repo থেকে — ১৮টা launch কার্ড)।
// userState: Firestore (শুধু মালিকের edit) — status / ★ / myExample /
// coverChoice / thumbIndex সেভ হয় userState-এ। Firebase না পাওয়া
// গেলেও সাইট পুরোপুরি চলবে (read-only static মোডে)।

import { CARDS } from './cards-data.js';

var OWNER_EMAIL = 'nurmohammod346@gmail.com';

// ---------- Sources ----------
var SOURCES = {
  nasir: { name: "Nasir Uddin Shamim", url: "https://www.facebook.com/NasirUShamim", label: "facebook.com/NasirUShamim", seen: 57, since: "১৯ নভেম্বর ২০২৬" },
  ashib: { name: "Ashib AI & Web Academy", url: "https://www.facebook.com/ashib.ai.academy", label: "facebook.com/ashib.ai.academy", seen: 34, since: "২৪ নভেম্বর ২০২৬" },
  aitends: { name: "AI Trends", url: "https://www.facebook.com/aitrendstools", label: "facebook.com/aitrendstools", seen: 2, since: "৭ ডিসেম্বর ২০২৬" }
};

// ---------- Items: website cards in the artifact's item shape ----------
var ITEMS = CARDS.map(function (c) {
  return {
    id: c.id,
    src: c.sourceKey,
    title: c.title,
    summary: c.summary,
    cat: c.category,
    date: c.postDate,
    dateLabel: c.postDateLabel,
    timeLabel: c.collectedTimeLabel || "",
    status: c.defaultStatus || "নতুন",
    defaultStatus: c.defaultStatus || "নতুন",
    thumb: c.cover,
    aiThumbs: c.aiThumbs || [],
    postUrl: c.sourceUrl,
    boxLabel: c.boxLabel,
    prompt: c.promptText || "",
    boxHTML: c.bodyHtml || "",
    example: c.example || "",
    hideExample: !!c.hideExample,
    use: c.useCases || ""
  };
});

// ---------- userState (Firestore থেকে; না থাকলে default) ----------
var userState = {};   // { [cardId]: {status, favourite, myExample, coverChoice, thumbIndex, thumbRequest} }
var fb = null;        // { auth, db, user, isOwner, fns } — Firebase তৈরি হলে ভরবে

// ---------- লাইভ উদাহরণ AI switch (Batch -61, user's order,
// 2026-12-04): a switch beside the menu's লাইভ উদাহরণ heading,
// persisted in localStorage, default OFF. While OFF the site
// makes NO example-related Firestore reads or writes — no
// exampleRequests listener, no per-card example read, no
// request writes, no userState exampleRequestKeys mirror —
// example requests queue only in this device's local stores.
// While ON, example sync behaves exactly as before. Cards,
// ★ প্রিয় / userState sync and profile sync are NOT gated. --
var EXAMPLES_AI_KEY = "ai-lib-examples-ai-v1";
var aiExamplesOn = false;
try { aiExamplesOn = window.localStorage.getItem(EXAMPLES_AI_KEY) === "1"; } catch (e) {}

// ---------- উদাহরণ-কাজের স্বয়ংক্রিয় টগল (Batch -86, user's
// order, 2026-12-08): pressing a card's উদাহরণ button IS the
// start signal — the owner no longer has to remember the
// manual switch. A new example request turns the example
// work ON by itself: exActive (epoch ms of the moment it
// turned on; 0 = off) is kept in localStorage and in the
// userState "settings" doc beside examplesAi, the menu
// switch follows, and the section status shows "চলমান"
// while exActive > 0. Mini's per-minute check turns it
// back OFF (exActive = 0 and examplesAi = false, same
// settings doc) once no pending example/chat/review work
// remains, and while it is OFF that check only makes one
// light settings read per run. The per-source collection
// toggles (srcToggles/srcQuota) are a separate system and
// are NOT touched by any of this. --
var EX_ACTIVE_KEY = "ai-lib-ex-active-v1";
var exActive = 0;
try { exActive = Number(window.localStorage.getItem(EX_ACTIVE_KEY) || 0) || 0; } catch (e) {}
function saveExActiveLocal() {
  try { window.localStorage.setItem(EX_ACTIVE_KEY, String(exActive || 0)); } catch (e) {}
}
function activateExamplesWork() {
  exActive = Date.now();
  saveExActiveLocal();
  if (!aiExamplesOn) {
    aiExamplesOn = true;
    try { window.localStorage.setItem(EXAMPLES_AI_KEY, "1"); } catch (e) {}
    if (window.__syncAiSwitchUI) window.__syncAiSwitchUI();
    if (window.__setExamplesAiSync) window.__setExamplesAiSync(true);
  }
  if (window.__saveExActivePref) window.__saveExActivePref(exActive);
  else if (window.__saveExamplesAiPref) window.__saveExamplesAiPref(true);
  if (window.__syncExActiveUI) window.__syncExActiveUI();
}

// ---------- সোর্স সংগ্রহ টগল (Batch -71, user's order,
// 2026-12-07; grant semantics Batch -73, same day): a
// toggle beside each source in the menu's সোর্স panel. The
// stored value is the epoch-ms moment the source was
// turned ON (0 / absent = OFF). A press grants collection
// of up to 5 cards from that source; there is no time
// window — the source counts as ON while the value is
// > 0, and Mini's checks set it back to 0 once the 5
// cards are placed (or the source runs out of posts).
// The map persists in localStorage and syncs across the
// owner's devices through the userState "settings" doc
// (field srcToggles), mirroring the batch -66 AI switch.
// Mini's checks read the same field. --
var SRC_TOGGLES_KEY = "ai-lib-src-toggles-v1";
var srcToggles = {};
try {
  var srcTogglesParsed = JSON.parse(window.localStorage.getItem(SRC_TOGGLES_KEY) || "{}");
  if (srcTogglesParsed && typeof srcTogglesParsed === "object") srcToggles = srcTogglesParsed;
} catch (e) {}
function srcToggleOn(key) {
  var t = Number(srcToggles[key] || 0);
  return t > 0;
}
function saveSrcTogglesLocal() {
  try { window.localStorage.setItem(SRC_TOGGLES_KEY, JSON.stringify(srcToggles)); } catch (e) {}
}
// Batch -74 (2026-12-07, user's order): under the source
// cards, above the add-a-source form, a row of amount
// buttons (৫ / ১০ / ১৫ / ২০টি কার্ড) picks how many cards
// one toggle press grants. Batch -80 (2026-12-07, user's
// voice feedback): the choices became ৩ / ৫ / ১০ / ১৫টি
// কার্ড — 20 gone, 3 new; the default stayed 5.
// Batch -82 (2026-12-07, user's voice CORRECTION): he did
// NOT ask for a ৩টি option — batch -80 misheard him. The
// choices are exactly THREE buttons: ৫ / ১০ / ১৫টি কার্ড.
// The default stays 5. The
// choice (srcAmount) is one
// number shared by all sources; it persists in
// localStorage and in the same settings doc (field
// srcAmount). Turning a toggle ON also writes
// srcQuota[key] = { target: srcAmount, done: 0 } into the
// settings doc; Mini's checks raise "done" as each card
// lands (cards now arrive one by one), and the source
// card's status line counts live from srcQuota.
var SRC_AMOUNT_KEY = "ai-lib-src-amount-v1";
var SRC_AMOUNTS = [5, 10, 15];
var srcAmount = 5;
try {
  var srcAmountSaved = Number(window.localStorage.getItem(SRC_AMOUNT_KEY) || 0);
  if (SRC_AMOUNTS.indexOf(srcAmountSaved) !== -1) srcAmount = srcAmountSaved;
} catch (e) {}
var srcQuota = {};
// Batch -75 (2026-12-07, user's order): honest per-source
// counts — কতটি পোস্ট দেখা হয়েছে / যোগ হয়েছে / বাদ — sync
// through the same settings doc (field srcStats), written
// by Mini's collection runs after every collection. Until
// a run writes srcStats for a source, the seed below (built
// from the collection digests of 2026-12-07) is the
// fallback, so the counts line is right from the first open.
var srcStats = {};
// Batch -77 (2026-12-07, user's order): posts the owner
// threw away from the review list ("বাদ দাও") — each
// post's url (its title when it has no url) is kept in
// the same settings doc (field srcDiscarded) so Mini's
// collection runs never bring them back into a skipped
// list.
var srcDiscarded = [];
var SRC_STATS_SEED = {"nasir":{"reviewed":68,"taken":68,"skipped":[]},"ashib":{"reviewed":22,"taken":22,"skipped":[]},"aitends":{"reviewed":56,"taken":8,"skipped":[{"d":"৭ ডিসেম্বর ২০২৬","t":"ছবির সেট (১১টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid024LRLefgkouTou8h3M1H2zWsUtitB7vsoTCq6GHJxvWuaeyjLebXBu5dUJNqTzqoHl"},{"d":"৭ ডিসেম্বর ২০২৬","t":"ভিডিও পোস্ট — ক্যাপশন নেই","why":"বিষয় শনাক্ত করা যায়নি — কার্ডের মতো কনটেন্ট নেই","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (১২টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (৮টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট, ক্যাপশন '🔥🔥'","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ভিডিও — অ্যানিমেটেড হাতি, রাতের সাভানা","why":"ক্যাপশন/প্রম্পট নেই","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (৭টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (৩টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি; ক্যাপশনে 'Save This Post & Follow' লাইনও ছিল","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (১৫টি ছবি) — জন্মদিনের পোস্ট, 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (১২টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (৫টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"ছবির সেট (৪টি ছবি) — 'Open ChatGPT → Upload Your Image → Copy and Paste the Prompt' ধাঁচের ছবির সেট","why":"প্রম্পট শুধু ছবির ভেতরের লেখায় ছিল — লেখা আকারে প্রম্পট পাওয়া যায়নি","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"টিজার ভিডিও — 'I will Post it Tomorrow 😅'","why":"টিজার — আসল কনটেন্ট নেই","url":""},{"d":"৬ ডিসেম্বর ২০২৬","t":"'Don't act like this mouse' — নৈতিক গল্পের অ্যানিমেশন","why":"বিষয়ের বাইরে (মোটিভেশনাল)","url":""},{"d":"৫ ডিসেম্বর ২০২৬","t":"2027 New Year পোর্ট্রেট সেট (১৬টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02G9w15aWzM8VRcu3eEFFzzTZAdhu9a3B4xhuGrrgtLXdrNdtc8kZiA1DNw4WuoWqDl"},{"d":"৫ ডিসেম্বর ২০২৬","t":"2027 New Year পোর্ট্রেট সেট (১০টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02wH6izcQC1Pprz6CVdJoNm6q8uabHUxhXXSBTngStv2ZvF3gfWYanhspUSCXv5a8Fl"},{"d":"৫ ডিসেম্বর ২০২৬","t":"2027 পোর্ট্রেট সেট (১১টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02Y6cZHZrkrL7s1LzumRsQF1Whh5THmoTU92HizxUb9Lfj1SJzLqn312HEApfTaHYql"},{"d":"৫ ডিসেম্বর ২০২৬","t":"'Happy New Year 2027' পোস্টার সেট (৩টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02GVG9qT76fmEapWvdQk65N8LU2Pe33E3r1G7VBQuB6o5BAfJnGbZe4f38d5QHvXeEl"},{"d":"৪ ডিসেম্বর ২০২৬","t":"winter/royal থিমের পোর্ট্রেট সেট (১৮টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0k6wQxEb3QXuNoNVNWsPoteLjt4MAD2CND5ujrhYZB31B2jXqfrFjotU5EnLFBMDxl"},{"d":"৪ ডিসেম্বর ২০২৬","t":"আর্টিস্টিক পোর্ট্রেট সেট (৬টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0FfeWQJwXL2f9jtVpzCWUFyC7wsXHP1HQ1fXJtSS485ErEbrf5Bdk5hkw4vztqFgWl"},{"d":"৪ ডিসেম্বর ২০২৬","t":"2027 হুডি/creator flat-lay সেট (১০টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":""},{"d":"৪ ডিসেম্বর ২০২৬","t":"moody পোর্ট্রেট সেট (১৩টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid023ytVFLA2SJd2QCh213fZt91E3mwtDDaZeEpkRk6dUFMbG7SygQAY9qB1Jioncofml"},{"d":"৩ ডিসেম্বর ২০২৬","t":"cozy autumn পোর্ট্রেট সেট (১০টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid022egDc3ZN5fjJZuaQeKgTDXq3u96Y8rLcqroWoXQKUCfQpAnTe1PHaLRH42TFLJuel"},{"d":"৩ ডিসেম্বর ২০২৬","t":"চশমা/ক্লাউন/glitch পোর্ট্রেট সেট (১১টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0DMY8KS8HHsusQJNbtnCuAZTpLomU6pCSHEf2Rif1YAjALHVAxcNumRBzrMp9T6Jfl"},{"d":"৩ ডিসেম্বর ২০২৬","t":"cinematic পোর্ট্রেট সেট (৪টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02693Twb5kM7PnQj8ZfjR4ubmyhKatT2APdMYmDLBFryrDM4rTQyPc3rYbQpgQZps7l"},{"d":"৩ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট পোস্ট — পিন-কমেন্টে '50,000+ Master Prompts Vault' বিক্রির পিচ","why":"প্রম্পট শুধু ছবির ভেতরে; পিন-কমেন্ট কোর্স-বিক্রির প্রচার — বাদ","url":"https://www.facebook.com/aitrendstools/posts/pfbid0SiGsNPraz5vCvd4hs2trKGtGMT6JUveNj3RUwk6UrnkbTN2hRm6uu7ffzaw8MHpCl"},{"d":"৩ ডিসেম্বর ২০২৬","t":"ডেস্কে কাজ করা ক্লান্ত বাবা, মেয়ে জড়িয়ে ধরে আছে","why":"প্রম্পট শুধু রিপ্লাইয়ে — যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02JkKCdtRkYya6uTcwUhabQKQQZ1zJsuZvpWz2QMEjwZSAuwoN2E9iuNPRZ72Z9JdHl"},{"d":"৩ ডিসেম্বর ২০২৬","t":"Happy New Year 2027 সেট (৩টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0n5PchPukVqGM46AW3eN36DE9C3TajAEg9iuEe4Ktmzc1m4GQSJ1DLX3wBQ2Ri22ql"},{"d":"৩ ডিসেম্বর ২০২৬","t":"বৃষ্টির রাতে বাবা-মেয়ের আবেগঘন ছবি","why":"প্রম্পট শুধু রিপ্লাইয়ে — যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02FvVtzegiA35jZoCGR7gY6Vohc8r3tfFSs2Vk5H13idyKenqzDThBoXLH3n2Mqju9l"},{"d":"২ ডিসেম্বর ২০২৬","t":"Happy New Year 2027 সেট (৩টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0bY9B94fAQusAxagM8op1PUo4ypgn5CpXS2Vp9DqH3fJisJJzuybPottua1huSZHPl"},{"d":"২ ডিসেম্বর ২০২৬","t":"2027 পোর্ট্রেট সেট (১২টি ছবি)","why":"পিন-করা প্রম্পট কমেন্ট দেখা যায়নি — সে সেশনে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0JzQNVFgqjwmt9yg2MLTaoaCbnhxQJnXdK3byW4PTBdj1sTmevfhdHoHZA3xrrrbsl"},{"d":"২ ডিসেম্বর ২০২৬","t":"cinematic পুরুষ পোর্ট্রেট সেট (২১টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02wFTiFa5a5pdGFfPLCpcDsWaNdgyuRA257YRa8NatLB8RBdEsM8m18khHGpQ5VdT5l"},{"d":"২ ডিসেম্বর ২০২৬","t":"levitating/race-car/city পোর্ট্রেট সেট (১০টি ছবি)","why":"প্রম্পট কমেন্টে ছিল — সে সেশনে সময় শেষ হয়ে যাওয়ায় নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02kqy2Js45kdeSngCVDXAGGH7p3rD8GBJRKFJ9TZW8kL8A73K95RG1xWgN3MzvS7Shl"},{"d":"২ ডিসেম্বর ২০২৬","t":"মোটিভেশনাল রিল (ভিডিও)","why":"প্রম্পট/টুল কনটেন্ট নেই — বিষয়ের বাইরে","url":"https://www.facebook.com/reel/1629811925058322/"},{"d":"১ ডিসেম্বর ২০২৬","t":"দাড়ি-পোর্ট্রেট সেট (৪টি ছবি) — 'By ChatGPT'","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid028UaC16i4TEca2YzYgoC7wWy7DM8uBm2hb3sLk4UaUbgkpFPEgYpPVGFopd7QjAX4l"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১০টি ছবি) — '🤍🖤'","why":"পিন-কমেন্টে 'Prompts in comments' — পুরো প্রম্পট যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0chXPmLyD4FV9GJZ2GHRi61waY4MAN7wJVgaL7g2sa1XsUmJSQPGmjG6aZhiWL4Pdl"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১০টি ছবি)","why":"পিন-কমেন্টে 'Prompts in comments' — পুরো প্রম্পট যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid028RjW3q5vKU94mk32ydYN6da1rxSuUwVNH5LDJ2eaEu1rgbP1W1dEjh8Nent65TRyl"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১১টি ছবি)","why":"প্রম্পট কমেন্টে ('in comments') — যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0dsZbFcAoRyuLnDc4Q53uATp26Sg8rp6fuYPpYH8QgzZcB3EgYLqkHsCWtcYvRxupl"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১৩টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02VQfLeA6b8ypca886gfKiyEfs6UjXo1rZLogEsNWzHQppG1CYQ33ShF85dTsdeHG2l"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১২টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02ZShVzUVcdm7hFX22oPAKmGxVk78SF4UPn4yC625dgNNFrVSMEGT3EJcF6xq2KCE7l"},{"d":"১ ডিসেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১০টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02zRb9fGZbKFypvFM6ZDUjNhFnRZFqwHkofCdkhz2LkdoXhgbJQ4iC1NQ22y6YZ1qWl"},{"d":"৩০ নভেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১৫টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid09QXN1g5zLn5tLLpxBvoqiP3nEJMzpvQ5GMqXgUec4tngt3FW81e9n8tD942AixUrl"},{"d":"৩০ নভেম্বর ২০২৬","t":"টেক্সট-ছবির সেট (৩টি ছবি) — '🔥🔥'","why":"প্রম্পট লেখায় ছিল না — ছবির ভেতরে থাকতে পারে, যাচাই হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02aJHDnV9J7cP1ehZK5uFbXKfcwhHRypc1hHkLCb46XXseQeDuwJttxhhsSwbLaowrl"},{"d":"৩০ নভেম্বর ২০২৬","t":"অন্যের ভিডিও পোস্টের রিশেয়ার (আরবি লেখা)","why":"রিশেয়ার — প্রম্পট নেই, বিষয়ের বাইরে","url":"https://www.facebook.com/aitrendstools/posts/pfbid0FaQU2aiLma4z7WXX1ddHmBdxMMq9eRh5EUuBu5pEXW1VBFxmAuKfVdk7EP5xyJ29l"},{"d":"৩০ নভেম্বর ২০২৬","t":"ছবির সেট (২টি ছবি) — '🔥🔥'","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid02biQZ68Lv64Udnbz3emtEF6swXAKCpuw9njUZZCrvBSi2eUKcWnPNSzePzmTkSp8hl"},{"d":"২৯ নভেম্বর ২০২৬","t":"পোর্ট্রেট সেট (৯টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid035VoSwFpSLtUXbFpAa6LdmJ1Z4eBiszrBoWzci35U7H5ortyR7Wby7pUb426RwdApl"},{"d":"২৯ নভেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১৩টি ছবি) — '🔥🔥'","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0y6VJJeFyAApvpk6JVELew13tzWskoW7LWQtLnKEFDTWejPWjMJoMy8GNCUtT9KKgl"},{"d":"২৯ নভেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১৩টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0fuQ9s3tXJbmkGfKjooq47awcmjzTHrP5V6XSmyvgujZF2LMg9BDjRAdiJ49bDYXil"},{"d":"২৯ নভেম্বর ২০২৬","t":"পোর্ট্রেট সেট (১১টি ছবি)","why":"প্রম্পট পোস্টের লেখায় ছিল না — সে রানে নেওয়া হয়নি","url":"https://www.facebook.com/aitrendstools/posts/pfbid0m3epJY52gRo4rpxWJbrWbhMxFK6qmZWp2Kz4UepJKcgNG8qdmxPR4ayA2bfcCPErl"}]}};
function srcStatsFor(k, liveTaken) {
  var s = srcStats[k] || SRC_STATS_SEED[k] || null;
  var taken = liveTaken || 0;
  var reviewed = taken;
  var skipped = [];
  if (s) {
    if (Number(s.taken) > taken) taken = Number(s.taken);
    reviewed = Number(s.reviewed) || 0;
    if (reviewed < taken) reviewed = taken;
    if (Array.isArray(s.skipped)) skipped = s.skipped;
  }
  return { reviewed: reviewed, taken: taken, skipped: skipped };
}
var openSkipKey = "";
function saveSrcAmountLocal() {
  try { window.localStorage.setItem(SRC_AMOUNT_KEY, String(srcAmount)); } catch (e) {}
}

function stateOf(it) {
  var s = userState[String(it.id)] || {};
  return {
    status: s.status || it.defaultStatus || 'নতুন',
    favourite: !!s.favourite,
    myExample: s.myExample || '',
    coverChoice: s.coverChoice || 'ai',
    thumbIndex: Number.isInteger(s.thumbIndex) ? s.thumbIndex : 0,
    thumbRequest: !!s.thumbRequest
  };
}


// ---------- Edit permission (শুধু মালিক) ----------
function canEdit() { return !!(fb && fb.isOwner); }
function toastEditBlocked() {
  showToast(fb && fb.user ? 'শুধু মালিক edit করতে পারবেন।' : 'আগে Google দিয়ে সাইন ইন করুন।');
}
function guardEdit() {
  if (canEdit()) return true;
  toastEditBlocked();
  return false;
}

// ---------- Firestore writes ----------
function persistState(cardId, patch) {
  var key = String(cardId);
  var merged = {};
  var cur = userState[key] || {};
  for (var k in cur) merged[k] = cur[k];
  for (var p in patch) merged[p] = patch[p];
  userState[key] = merged;
  if (!fb || !fb.isOwner) return;
  // Batch -54 (2026-12-02, ছবি-ঝলকানি ফিক্স): patch-এর প্রতিটা
  // মানই যদি ইতিমধ্যে সেভ করা মানের হুবহু একই হয়, Firestore-এ
  // আবার লিখবে না। আগে প্রতিটা sync-পথ (adopt / sweep /
  // completion check / mirror) অপরিবর্তিত মানও লিখে দিত — সেই
  // লেখার echo snapshot হয়ে ফিরে এসে পুরো গ্যালারি + খোলা
  // শিট আবার বানাত, আর প্রতিটা <img> নতুন হয়ে ছবি ঝলকাত
  // (ব্যবহারকারীর পাঠানো স্ক্রিন-রেকর্ডিং)। অপরিবর্তিত লেখা
  // বাদ দিলে echo-লুপটাই থেমে যায়।
  var unchanged = true;
  for (var q in patch) {
    if (JSON.stringify(cur[q]) !== JSON.stringify(patch[q])) { unchanged = false; break; }
  }
  if (unchanged) return;
  var f = fb.fns;
  f.setDoc(f.doc(fb.db, 'userState', key),
    Object.assign({}, patch, { updatedAt: f.serverTimestamp() }), { merge: true })
    .catch(function (e) {
      console.warn('userState সেভ হয়নি:', e);
      showToast('সেভ হয়নি — ইন্টারনেট চেক করে আবার চেষ্টা করুন।');
    });
}

// ---------- Public-viewer state (Batch -65, Part B) ----------
// A signed-in public viewer's own marks (আমার লিস্ট) save to
// the Firestore `viewerState` collection: ONE document per
// viewer, doc id = the viewer's email, fields = the per-card
// map { [cardId]: { status, favourite } } plus updatedAt —
// mirroring the per-card userState shape, but in the viewer's
// own collection. The owner's userState is never read or
// written here. Signed out (or Firebase not ready), this is a
// no-op and the marks live only in the device's local store.
function persistViewerState() {
  if (!fb || !fb.user || fb.isOwner || !fb.fns || !fb.fns.setDoc) return;
  var marks = {};
  try { marks = JSON.parse(window.localStorage.getItem("ai-lib-viewer-marks-v1") || "{}") || {}; } catch (e) { marks = {}; }
  var docData = {};
  Object.keys(marks).forEach(function (k) {
    var m = marks[k] || {};
    docData[k] = { status: m.status || "", favourite: !!m.favourite };
  });
  var f = fb.fns;
  docData.updatedAt = f.serverTimestamp();
  f.setDoc(f.doc(fb.db, "viewerState", fb.user.email), docData)
    .catch(function (e) { console.warn("viewerState সেভ হয়নি:", e); });
}
window.__persistViewerState = persistViewerState;

var CAT_ORDER = ["টুল", "প্রম্পট", "ফ্রি রিসোর্স", "ব্যবসা", "কনটেন্ট", "AI খবর", "ভিডিও", "ডিজাইন", "কোডিং"];
      var CATS = {
        "টুল":          { tagBg: "#dbeafe", tagFg: "#1e4f9c", cover: "#dbe7f7", accent: "#2f6fd0", icon: "tool" },
        "প্রম্পট":      { tagBg: "#fdebec", tagFg: "#8f2d33", cover: "#f6dfe3", accent: "#c2434e", icon: "prompt" },
        "ফ্রি রিসোর্স":   { tagBg: "#d9ecdd", tagFg: "#1d5c33", cover: "#dcecdf", accent: "#3d8b57", icon: "book" },
        "কনটেন্ট":           { tagBg: "#d7f0ee", tagFg: "#14665f", cover: "#d5edeb", accent: "#1f8a80", icon: "creator" },
        "ব্যবসা": { tagBg: "#fdf0cd", tagFg: "#7a5410", cover: "#f7ecc9", accent: "#b8860b", icon: "income" },
        "AI খবর":                 { tagBg: "#fde8d8", tagFg: "#8a4b12", cover: "#f7e3cf", accent: "#c96a1e", icon: "news" },
        "ভিডিও":                 { tagBg: "#ede9fe", tagFg: "#5b21b6", cover: "#ede9fe", accent: "#7c3aed", icon: "video" },
        "ডিজাইন":                 { tagBg: "#fce7f3", tagFg: "#9d174d", cover: "#fdf2f8", accent: "#db2777", icon: "design" },
        "কোডিং":                 { tagBg: "#e2e8f0", tagFg: "#1e293b", cover: "#f1f5f9", accent: "#334155", icon: "code" }
      };

      var ICONS = {
        prompt:  '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/><path d="M8 10h8M8 13.5h5.5"/>',
        tool:    '<path d="M12 3l1.9 5.3L19.2 10l-5.3 1.9L12 17.2l-1.9-5.3L4.8 10l5.3-1.7z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
        book:    '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V4H6.5A2.5 2.5 0 0 0 4 6.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/><path d="M9 8h7"/>',
        news:    '<path d="M4 22h14a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-4 0V9"/><rect x="10" y="6" width="6" height="4" rx="0.5"/><path d="M10 14h6M10 17.5h6"/>',
        phone:   '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18.5h2"/>',
        income:  '<polyline points="3 17 9 11 13 15 21 7"/><polyline points="15 7 21 7 21 13"/>',
        creator: '<rect x="2.5" y="5" width="19" height="14" rx="3"/><polygon points="10.2 9.2 15.2 12 10.2 14.8" fill="currentColor" stroke="none"/>',
        video:   '<rect x="2" y="6" width="13" height="12" rx="2"/><path d="M15 10.5l7-3.5v10l-7-3.5"/>',
        design:  '<path d="M12 3l4.5 7.5L12 21l-4.5-10.5z"/><circle cx="12" cy="12" r="1.6"/><path d="M7.5 10.5H16.5"/>',
        code:    '<polyline points="8 7 3 12 8 17"/><polyline points="16 7 21 12 16 17"/><line x1="13.5" y1="5" x2="10.5" y2="19"/>',
        sun:     '<path d="M6.5 17a5.5 5.5 0 0 1 11 0"/><path d="M12 5.5V3M4.9 8.9 3.4 7.4M19.1 8.9l1.5-1.5M2.5 20.5h19M6 20.5v-2M18 20.5v-2"/>',
        tag:     '<path d="M20.6 13.4 12 4.8A2 2 0 0 0 10.6 4.2H5a1 1 0 0 0-1 1v5.6c0 .5.2 1 .6 1.4l8.6 8.6a2 2 0 0 0 2.8 0l4.6-4.6a2 2 0 0 0 0-2.8z"/><circle cx="8" cy="8" r="1.3"/>'
      };

      function coverSVG(catName) {
        var c = CATS[catName] || CATS["টুল"];
        return '' +
        '<svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" role="presentation" aria-hidden="true">' +
          '<rect width="400" height="225" fill="' + c.cover + '"/>' +
          '<circle cx="352" cy="26" r="58" fill="' + c.accent + '" opacity="0.14"/>' +
          '<circle cx="24" cy="206" r="44" fill="' + c.accent + '" opacity="0.12"/>' +
          '<circle cx="52" cy="42" r="5" fill="' + c.accent + '" opacity="0.35"/>' +
          '<circle cx="338" cy="182" r="4" fill="' + c.accent + '" opacity="0.35"/>' +
          '<rect x="128" y="56" width="144" height="112" rx="16" fill="#ffffff" opacity="0.92"/>' +
          '<g transform="translate(176,88) scale(2)" fill="none" stroke="' + c.accent + '" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="color:' + c.accent + '">' +
            ICONS[c.icon] +
          '</g>' +
        '</svg>';
      }
function mulberry32(a) {
        return function () {
          a |= 0; a = (a + 0x6D2B79F5) | 0;
          var t = Math.imul(a ^ (a >>> 15), 1 | a);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
      }
      var MAGIC_PALS = [
        { bg: ["#062a3a", "#0b5563", "#12836f"], glow: "#5eead4", badge: ["#ffffff", "#dcf7ee"], ink: "#0b6e5d" },
        { bg: ["#431407", "#9a3412", "#f59e0b"], glow: "#fcd34d", badge: ["#fff7ed", "#ffe4c7"], ink: "#b45309" },
        { bg: ["#4a044e", "#a21caf", "#f472b6"], glow: "#f9a8d4", badge: ["#ffffff", "#fae8ff"], ink: "#a21caf" },
        { bg: ["#172554", "#1d4ed8", "#38bdf8"], glow: "#7dd3fc", badge: ["#ffffff", "#e0f2fe"], ink: "#1d4ed8" },
        { bg: ["#052e16", "#166534", "#84cc16"], glow: "#bef264", badge: ["#ffffff", "#ecfccb"], ink: "#3f6212" },
        { bg: ["#450a0a", "#b91c1c", "#fb7185"], glow: "#fda4af", badge: ["#ffffff", "#ffe4e6"], ink: "#be123c" },
        { bg: ["#2e1065", "#6d28d9", "#c084fc"], glow: "#d8b4fe", badge: ["#ffffff", "#f3e8ff"], ink: "#7c3aed" },
        { bg: ["#0f172a", "#155e75", "#22d3ee"], glow: "#67e8f9", badge: ["#ffffff", "#cffafe"], ink: "#0e7490" },
        { bg: ["#292524", "#92400e", "#fbbf24"], glow: "#fde68a", badge: ["#fffbeb", "#fef3c7"], ink: "#92400e" },
        { bg: ["#500724", "#be185d", "#fb923c"], glow: "#fdba74", badge: ["#ffffff", "#ffe4e6"], ink: "#be123c" }
      ];
      function sparkPath(r) {
        var q = Math.round(r * 0.16 * 10) / 10;
        return "M0 " + (-r) + " Q " + q + " " + (-q) + " " + r + " 0 Q " + q + " " + q + " 0 " + r +
               " Q " + (-q) + " " + q + " " + (-r) + " 0 Q " + (-q) + " " + (-q) + " 0 " + (-r) + " Z";
      }
      function magicSVG(it, seed) {
        var c = CATS[it.cat] || CATS["টুল"];
        var rnd = mulberry32(((seed % 1000003) * 2654435761) ^ (it.id * 7919 + 101));
        function R(n) { return Math.round(n * 10) / 10; }
        var pal = MAGIC_PALS[Math.floor(rnd() * MAGIC_PALS.length)];
        var uid = "mg" + it.id + "x" + seed;
        var ang = [30, 115, 140, 65, 160][Math.floor(rnd() * 5)];
var gx = R(200 + (rnd() - 0.5) * 250), gy = R(112 + (rnd() - 0.5) * 110), gr = R(120 + rnd() * 90);
        var patKind = Math.floor(rnd() * 3);
        var shape = Math.floor(rnd() * 3);
        var bcx = R(200 + (rnd() - 0.5) * 44), bcy = R(112 + (rnd() - 0.5) * 20), bs = R(118 + rnd() * 18);
        var half = bs / 2;
        var deco = "";
        deco += '<circle cx="' + R(26 + rnd() * 60) + '" cy="' + R(24 + rnd() * 36) + '" r="' + R(15 + rnd() * 22) + '" fill="none" stroke="#ffffff" stroke-opacity="0.30" stroke-width="2"/>';
        deco += '<circle cx="' + R(374 - rnd() * 60) + '" cy="' + R(201 - rnd() * 36) + '" r="' + R(12 + rnd() * 18) + '" fill="none" stroke="#ffffff" stroke-opacity="0.24" stroke-width="2"/>';
        for (var i = 0; i < 3; i++) {
          deco += '<circle cx="' + R(20 + rnd() * 360) + '" cy="' + R(16 + rnd() * 193) + '" r="' + R(2 + rnd() * 2.4) + '" fill="#ffffff" opacity="' + R(0.25 + rnd() * 0.3) + '"/>';
        }
        var sparks = "";
        for (var j = 0; j < 3; j++) {
          sparks += '<path d="' + sparkPath(R(7 + rnd() * 9)) + '" transform="translate(' + R(36 + rnd() * 328) + ' ' + R(30 + rnd() * 165) + ')" fill="#ffffff" opacity="' + R(0.45 + rnd() * 0.4) + '"/>';
        }
        var badgeShape = shape === 1
          ? '<rect x="' + R(bcx - half) + '" y="' + R(bcy - half) + '" width="' + bs + '" height="' + bs + '" rx="' + R(bs * 0.28) + '" fill="url(#mbd-' + uid + ')"/>'
          : '<circle cx="' + bcx + '" cy="' + bcy + '" r="' + half + '" fill="url(#mbd-' + uid + ')"/>';
        var orbit = shape === 2
          ? '<circle cx="' + bcx + '" cy="' + bcy + '" r="' + R(half + 13) + '" fill="none" stroke="#ffffff" stroke-opacity="0.4" stroke-width="2" stroke-dasharray="2 8" stroke-linecap="round"/><circle cx="' + R(bcx + half + 13) + '" cy="' + bcy + '" r="4.5" fill="#ffffff" opacity="0.85"/>'
          : "";
        var patDef = "", patRect = "";
        if (patKind === 0) {
          patDef = '<pattern id="mpt-' + uid + '" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="3" cy="3" r="1.9" fill="#ffffff" opacity="0.13"/></pattern>';
          patRect = '<rect width="400" height="225" fill="url(#mpt-' + uid + ')"/>';
        } else if (patKind === 1) {
          patDef = '<pattern id="mpt-' + uid + '" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M0 0H30M0 0V30" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.07"/></pattern>';
          patRect = '<rect width="400" height="225" fill="url(#mpt-' + uid + ')"/>';
        }
        return '<svg viewBox="0 0 400 225" preserveAspectRatio="xMidYMid slice" role="presentation" aria-hidden="true">' +
          '<defs>' +
            '<linearGradient id="mbg-' + uid + '" x1="0" y1="0" x2="0" y2="1" gradientTransform="rotate(' + ang + ' 0.5 0.5)">' +
              '<stop offset="0" stop-color="' + pal.bg[0] + '"/><stop offset="0.55" stop-color="' + pal.bg[1] + '"/><stop offset="1" stop-color="' + pal.bg[2] + '"/>' +
            '</linearGradient>' +
            '<radialGradient id="mgl-' + uid + '"><stop offset="0" stop-color="' + pal.glow + '" stop-opacity="0.55"/><stop offset="1" stop-color="' + pal.glow + '" stop-opacity="0"/></radialGradient>' +
            '<linearGradient id="mbd-' + uid + '" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="' + pal.badge[0] + '"/><stop offset="1" stop-color="' + pal.badge[1] + '"/></linearGradient>' +
            '<radialGradient id="mvg-' + uid + '" cx="0.5" cy="0.42" r="0.85"><stop offset="0.62" stop-color="#000000" stop-opacity="0"/><stop offset="1" stop-color="#000000" stop-opacity="0.20"/></radialGradient>' +
            '<filter id="msh-' + uid + '" x="-45%" y="-45%" width="190%" height="190%"><feDropShadow dx="0" dy="9" stdDeviation="9" flood-color="#04121a" flood-opacity="0.30"/></filter>' +
            patDef +
          '</defs>' +
          '<rect width="400" height="225" fill="url(#mbg-' + uid + ')"/>' +
          patRect +
          '<circle cx="' + gx + '" cy="' + gy + '" r="' + gr + '" fill="url(#mgl-' + uid + ')"/>' +
          deco + sparks + orbit +
          '<g filter="url(#msh-' + uid + ')">' + badgeShape +
            '<ellipse cx="' + bcx + '" cy="' + R(bcy - half * 0.45) + '" rx="' + R(half * 0.62) + '" ry="' + R(half * 0.3) + '" fill="#ffffff" opacity="0.35"/>' +
          '</g>' +
          '<g transform="translate(' + bcx + ' ' + bcy + ') scale(' + R(bs * 0.56 / 24) + ') translate(-12 -12)" fill="none" stroke="' + pal.ink + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" style="color:' + pal.ink + '">' + ICONS[c.icon] + '</g>' +
          '<rect width="400" height="225" fill="url(#mvg-' + uid + ')"/>' +
        '</svg>';
      }

      // Thumbnail: while a generated thumbnail is on show for the entry
      // (the default for every card with no post photo, or the user's
      // magic choice), the installed AI thumbnail when Mini has made one
      // for the card, otherwise the drawn magic variation; otherwise the
      // entry's own post image (it.thumb) when one has been collected,
      // else the plain category cover.
      function thumbHTML(it) {
        // Website cover model (Firestore userState): the owner's cover
        // choice wins — coverChoice "original" shows the post photo,
        // otherwise the installed AI thumbnail at thumbIndex when the
        // card has one, else the post photo; a card with no image at
        // all falls back to the plain category cover.
        var st = stateOf(it);
        var src = "";
        if (st.coverChoice !== "original" && it.aiThumbs && it.aiThumbs.length) {
          src = it.aiThumbs[Math.min(st.thumbIndex, it.aiThumbs.length - 1)];
        } else if (it.thumb) {
          src = it.thumb;
        }
        if (src) return '<span class="thumb-wrap"><img class="framed" data-fid="' + it.id + '" src="' + esc(src) + '" alt="' + esc(it.title) + '" loading="lazy" draggable="false"></span>';
        return coverSVG(it.cat);
      }

      // Detail content box: only the kind each entry actually needs —
      // "নির্দেশনা", "প্রম্পট" or "ধাপ" — with the entry's own text, verbatim.
      function boxText(it) { return it.boxText || it.prompt || ""; }
      function boxLabel(it) { return it.boxLabel || "নির্দেশনা"; }

      // ---------- The standard detail layout (notes 1–5) ----------
      // The user's detail-view rules (note 1: a coloured Prompt
      // button instead of the prompt box, beside the existing কপি /
      // উদাহরণ buttons; note 2: করণীয় as a full-width green band with
      // the মূল শিক্ষা label font, and no separate "কপি করুন" button
      // under the lesson; note 3: the "Mini-কে বলুন" line's + toggle
      // for the hint + conversation, the input row always visible;
      // note 4: the roadmap in the fixed Option-1 scheme — neutral
      // light-grey band, white chips, black text, same on every card;
      // note 5: NO box-level "কপি করুন" button under the detail box,
      // above "Mini-কে বলুন", on any card — the button is removed
      // from the sheet entirely; only the per-prompt কপি buttons
      // stay). These rules began as a preview on four cards (id 66 —
      // Mental Imagery, his reference card; id 70 — আলাদিনের চেরাগ;
      // id 6 — ব্র্যান্ড পোস্টার; id 68 — OpenAI SEO খবর) and on
      // 2026-11-29 the user approved that format and ordered it
      // applied to EVERY card as the standard, so isPreview() is now
      // true for every item and every "preview" rule below is the
      // library-wide format.
      var PREVIEW_IDS = { 6: 1, 66: 1, 68: 1, 70: 1 };
      function isPreview(it) { return !!it; }

      // ---------- Clickable links in detail text ----------
      // Site/tool names whose official address is known — the name itself
      // becomes a link. Names not listed here are never linked (no guesses).
      var SITE_LINKS = [
        ["Google AI Studio", "https://aistudio.google.com"],
        ["Google Flow", "https://labs.google/fx/tools/flow"],
        ["Dreamina Seedance", "https://dreamina.capcut.com"],
        ["Claude Cowork", "https://claude.ai"],
        ["Opus Agent", "https://opus.pro/agent"],
        ["Best Free AI Websites", "https://bestfreeaiwebsites.com"],
        ["GetMocha", "https://getmocha.com"],
        ["Gamma", "https://gamma.app"],
        ["Cursor AI", "https://cursor.sh"],
        ["Windsurf AI", "https://windsurf.ai"],
        ["Moltbook", "https://moltbook.com"],
        ["Bachelorsportal", "https://bachelorsportal.com"],
        ["Mastersportal", "https://mastersportal.com"],
        ["TopUniversities", "https://topuniversities.com"],
        ["Pacdora", "https://pacdora.com"],
        ["ManyChat", "https://manychat.com"],
        ["Notion", "https://notion.so"],
        ["Zapier", "https://zapier.com"],
        ["yt-dlp", "https://github.com/yt-dlp/yt-dlp"],
        ["Ollama", "https://ollama.com"],
        ["Fooocus", "https://github.com/lllyasviel/Fooocus"],
        ["Whisper", "https://github.com/openai/whisper"],
        ["Plausible", "https://plausible.io"],
        ["AppFlowy", "https://appflowy.io"],
        ["Penpot", "https://penpot.app"],
        ["n8n", "https://n8n.io"],
        ["Cal.com", "https://cal.com"],
        ["Bitwarden", "https://bitwarden.com"],
        ["GitHub", "https://github.com"],
        ["BanglaCodes", "https://banglacodes.com"],
        ["Google Photos", "https://photos.google.com"],
        ["Google Docs", "https://docs.google.com"],
        ["Google Drive", "https://drive.google.com"],
        ["Drive", "https://drive.google.com"],
        ["Gmail", "https://mail.google.com"],
        ["Meta Business Suite", "https://business.facebook.com"],
        ["Ad Library", "https://www.facebook.com/ads/library"],
        ["Microsoft Learn", "https://learn.microsoft.com"],
        ["Cisco Skills for All", "https://skillsforall.com"],
        ["CS50", "https://cs50.harvard.edu"],
        ["Kaggle Learn", "https://www.kaggle.com/learn"],
        ["MIT OpenCourseWare", "https://ocw.mit.edu"],
        ["OpenStax", "https://openstax.org"],
        ["NotebookLM", "https://notebooklm.google.com"],
        ["Research Rabbit", "https://www.researchrabbit.ai"],
        ["SciSpace", "https://scispace.com"],
        ["Connected Papers", "https://www.connectedpapers.com"],
        ["Elicit", "https://elicit.com"],
        ["Claude AI", "https://claude.ai"],
        ["Perplexity AI", "https://www.perplexity.ai"],
        ["Litmaps", "https://www.litmaps.com"],
        ["Scite", "https://scite.ai"],
        ["QuillBot", "https://quillbot.com"],
        ["Grammarly", "https://www.grammarly.com"],
        ["Wordtune", "https://www.wordtune.com"],
        ["Overleaf", "https://www.overleaf.com"],
        ["ChatPDF", "https://www.chatpdf.com"],
        ["Humata", "https://www.humata.ai"],
        ["Zotero", "https://www.zotero.org"],
        ["Mendeley", "https://www.mendeley.com"],
        ["EndNote", "https://endnote.com"],
        ["Jamovi", "https://www.jamovi.org"],
        ["Julius AI", "https://julius.ai"],
        ["R Project", "https://www.r-project.org"],
        ["Turnitin", "https://www.turnitin.com"],
        ["DupliChecker", "https://www.duplichecker.com"],
        ["HyperFrames", "https://github.com/heygen-com/hyperframes"],
        ["Remotion Skills", "https://github.com/remotion-dev/skills"],
        ["Claude Animated Shorts", "https://github.com/mromidev/claude-animated-shorts"],
        ["Cinematic Director", "https://github.com/wuwangzhang1216/DirectorSKILL"],
        ["Drama Skills", "https://github.com/zenstory-ai/drama-skills"],
        ["Seedance Storyboard", "https://github.com/liangdabiao/Seedance2-Storyboard-Generator"],
        ["PixelFX", "https://github.com/patch-gg/pixelfx"],
        ["Shader Skills", "https://github.com/gokayfem/shader-skills"],
        ["WebGPU Skill", "https://github.com/dgreenheck/webgpu-claude-skill"],
        ["ComfyUI MCP", "https://github.com/artokun/comfyui-mcp"],
        ["ElevenLabs Skills", "https://github.com/elevenlabs/skills"],
        ["AI Music Skills", "https://github.com/bitwize-music-studio/claude-ai-music-skills"],
                ["Adobe Stock", "https://stock.adobe.com"],
        ["Shutterstock", "https://www.shutterstock.com"],
        ["Freepik", "https://www.freepik.com"],
        ["Amazon KDP", "https://kdp.amazon.com"],
        ["Google AdSense", "https://adsense.google.com"],
        ["AdMob", "https://admob.google.com"],
        ["ChatGPT", "https://chatgpt.com"],
        ["Gemini", "https://gemini.google.com"],
        ["Claude", "https://claude.ai"],
        ["Canva", "https://www.canva.com"],
        ["Photopea", "https://www.photopea.com"],
        ["Fiverr", "https://www.fiverr.com"],
        ["Upwork", "https://www.upwork.com"],
        ["Freelancer", "https://www.freelancer.com"],
        ["LinkedIn", "https://www.linkedin.com"],
        ["YouTube", "https://www.youtube.com"],
        ["Facebook", "https://www.facebook.com"],
        ["7movies.ws", "https://7movies.ws"],
        ["atlantic.bz", "https://atlantic.bz"],
        ["flystream.net", "https://flystream.net"],
        ["v6.olamovies.mov", "https://v6.olamovies.mov"],
        ["a.111477.xyz", "https://a.111477.xyz"],
        ["scloudx.pro", "https://scloudx.pro"],
        ["modlist.in", "https://modlist.in"],
        ["cobalt.tools", "https://cobalt.tools"],
        ["remove.bg", "https://remove.bg"],
        ["cleanup.pictures", "https://cleanup.pictures"],
        ["libgen.li", "https://libgen.li"],
        ["sci-hub.al", "https://sci-hub.al"],
        ["archive.ph", "https://archive.ph"],
        ["carbon.now.sh", "https://carbon.now.sh"],
        ["ray.so", "https://ray.so"],
        ["summarize.tech", "https://summarize.tech"],
        ["radio.garden", "https://radio.garden"]
      ];
      // Creator-skills card repos: direct repo addresses not confirmed, so
      // these link to a GitHub repository search for the name instead.
      var REPO_SEARCH = ["hyperframes", "OpenMontage", "video-shotcraft", "remotion skills", "claude-animated-shorts", "Proton", "anime"];
      function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
      var LINKIFY_RE = (function () {
        var parts = [
          "https?:\\/\\/[^\\s<>\"']+",
          "www\\.[^\\s<>\"']+",
          "(?:[a-zA-Z0-9-]+\\.)+(?:com|io|app|net|org|dev|ai|co|me|gg|tv|bd)\\b(?:\\/[^\\s<>\"']*)?"
        ];
        SITE_LINKS.forEach(function (p) { parts.push(escRe(p[0])); });
        REPO_SEARCH.forEach(function (n) { parts.push(escRe(n)); });
        return new RegExp("(" + parts.join("|") + ")", "g");
      })();
      function linkHref(m) {
        if (/^https?:\/\//i.test(m)) return m;
        if (/^www\./i.test(m)) return "https://" + m;
        for (var i = 0; i < SITE_LINKS.length; i++) if (SITE_LINKS[i][0] === m) return SITE_LINKS[i][1];
        if (REPO_SEARCH.indexOf(m) !== -1) return "https://github.com/search?q=" + encodeURIComponent(m) + "&type=repositories";
        return "https://" + m;
      }
      // Wraps URLs, bare domains and known site names in <a target="_blank">
      // inside an element's text nodes. Display-only: the stored text (and
      // what the copy buttons copy) is untouched. Skips existing links,
      // buttons and the literal copy-paste prompt blocks (.step-prompt).
      function linkifyEl(root) {
        if (!root || !document.createTreeWalker) return;
        var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
          acceptNode: function (n) {
            if (!n.nodeValue || !n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
            var p = n.parentNode;
            if (p && p.closest && p.closest("a, button, .step-prompt")) return NodeFilter.FILTER_REJECT;
            return NodeFilter.FILTER_ACCEPT;
          }
        });
        var nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        nodes.forEach(function (node) {
          var text = node.nodeValue;
          LINKIFY_RE.lastIndex = 0;
          if (!LINKIFY_RE.test(text)) return;
          LINKIFY_RE.lastIndex = 0;
          var frag = document.createDocumentFragment();
          var last = 0, m;
          while ((m = LINKIFY_RE.exec(text)) !== null) {
            if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
            var a = document.createElement("a");
            a.href = linkHref(m[0]);
            a.target = "_blank";
            a.rel = "noopener";
            a.textContent = m[0];
            frag.appendChild(a);
            last = m.index + m[0].length;
          }
          if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
          if (node.parentNode) node.parentNode.replaceChild(frag, node);
        });
      }

      // ---------- Rich-box sanitizer ----------
      // boxHTML strings are built from third-party post content, so they are
      // never trusted as markup: only the formatting tags/classes the steps
      // box CSS defines survive; every other tag is unwrapped (script/style
      // dropped whole) and every other attribute is stripped.
      var RICH_TAGS = { P: 1, DIV: 1, UL: 1, LI: 1, H4: 1, SPAN: 1, STRONG: 1, EM: 1, BR: 1 };
      var RICH_DROP = { SCRIPT: 1, STYLE: 1, IFRAME: 1, OBJECT: 1, EMBED: 1, LINK: 1, META: 1, IMG: 1, SVG: 1, FORM: 1, INPUT: 1, BUTTON: 1, TEXTAREA: 1, SELECT: 1, A: 1 };
      var RICH_CLASSES = {};
      ["steps-intro", "step-sec", "step-list", "chk", "steps-lesson", "lesson-label", "lesson-text", "steps-final", "roadmap", "rm-label", "rm-flow", "rm-chip", "rm-arrow", "step-act", "act-check", "step-prompt"].forEach(function (c) { RICH_CLASSES[c] = 1; });
      function sanitizeRich(html) {
        var tpl = document.createElement("template");
        tpl.innerHTML = String(html == null ? "" : html);
        var els = tpl.content.querySelectorAll("*");
        for (var i = els.length - 1; i >= 0; i--) {
          var el = els[i];
          if (RICH_DROP[el.tagName]) { el.remove(); continue; }
          if (!RICH_TAGS[el.tagName]) {
            while (el.firstChild) el.parentNode.insertBefore(el.firstChild, el);
            el.remove();
            continue;
          }
          var keepClass = "";
          if (el.getAttribute("class")) {
            keepClass = el.getAttribute("class").split(/\s+/).filter(function (c) { return RICH_CLASSES[c]; }).join(" ");
          }
          var keepHidden = el.getAttribute("aria-hidden") === "true";
          var keepStyle = /^\s*margin\s*:\s*0\s*;?\s*$/.test(el.getAttribute("style") || "");
          for (var j = el.attributes.length - 1; j >= 0; j--) el.removeAttribute(el.attributes[j].name);
          if (keepClass) el.setAttribute("class", keepClass);
          if (keepHidden) el.setAttribute("aria-hidden", "true");
          if (keepStyle) el.setAttribute("style", "margin:0");
        }
        return tpl.innerHTML;
      }
var BN = "০১২৩৪৫৬৭৮৯";
      function bnNum(n) { return String(n).replace(/[0-9]/g, function (d) { return BN[+d]; }); }
      function statusClass(s) { return s === "নতুন" ? "st-new" : (s === "পরে দেখব" ? "st-later" : "st-used"); }
      function tagStyle(cat) {
        var c = CATS[cat];
        return c ? ' style="background:' + c.tagBg + ';color:' + c.tagFg + '"' : "";
      }
      function esc(s) {
        return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
      }
      function srcName(it) { return SOURCES[it.src].name; }
      // Footer date text for a card: "সময় · তারিখ" when the collected
      // data carries a post time for this entry (it.timeLabel, or
      // it.time as a fallback), otherwise just the date. A time is
      // never invented — entries without one keep the date alone.
      function dateTimeLabel(it) {
        var t = it.timeLabel || it.time;
        return t ? t + " · " + it.dateLabel : it.dateLabel;
      }
      // Tag-matched colour for one card's TIME text only, in two
      // theme versions: the light theme takes the category tag's
      // TEXT colour (CATS tagFg) as --tc, the dark theme takes the
      // tag's BACKGROUND colour (CATS tagBg) as --tc-dark (see the
      // .card-time / .tmatch rules). Any place a card's time is
      // rendered uses this, so a time added to any future card
      // automatically matches that card's tag. Dates never use
      // this — they keep the plain default colour, like the
      // profile name.
      function timeStyle(cat) {
        var c = CATS[cat];
        return c ? ' style="--tc:' + c.tagFg + ';--tc-dark:' + c.tagBg + '"' : "";
      }
      // Status colour for one card's TIME text (Batch -59, user's
      // order, 2026-12-03): the collected time on the card face now
      // follows the card's STATUS colour — the same text colours
      // the .st-new / .st-later / .st-used pills wear (light theme
      // first, dark theme second, fed through the same --tc /
      // --tc-dark variables as timeStyle) — and renders in the
      // regular font weight (see the batch -59 .card-time rule).
      // The detail sheet's time keeps the tag-colour rule above.
      function statusTimeStyle(status) {
        var m = {
          "নতুন": ["#1e4f9c", "#a9ccf5"],
          "পরে দেখব": ["#7a5410", "#f2d98c"],
          "দেখা শেষ": ["#1d5c33", "#9fd8b4"]
        };
        var p = m[status] || m["নতুন"];
        return ' style="--tc:' + p[0] + ';--tc-dark:' + p[1] + '"';
      }
      // ---------- State ----------
      // Batch -65 (user's voice-call decision, 2026-12-04): the
      // DEFAULT list is নতুন লিস্ট — first load and every reset
      // (goHome) land on status "নতুন", never on সব.
      var state = { cat: "সব", status: "নতুন", view: "gallery", favOnly: false, src: "সব" };
      var favs = {};

      // ---------- User changes saved in the browser (survive reload) ----------
      var STATUSES = ["নতুন", "পরে দেখব", "দেখা শেষ"];
      // Migration: the third status was renamed from "ব্যবহার করেছি" to
      // "দেখা শেষ" — any pick saved under the old label still counts.
      function normStatus(s) { return s === "ব্যবহার করেছি" ? "দেখা শেষ" : s; }

      // Status changes: the default comes from the card data; the
      // owner's own picks live in Firestore userState and are synced
      // onto the items after sign-in (syncItemsFromState below).
      ITEMS.forEach(function (it) {
        if (STATUSES.indexOf(it.status) === -1) it.status = "নতুন";
      });
      function setStatus(it, s) {
        if (STATUSES.indexOf(s) === -1) return;
        if (canEdit()) {
          it.status = s;
          persistState(it.id, { status: s });
          return;
        }
        // Batch -65 (Part B): a public viewer (signed in or not)
        // marks the card for THEMSELVES — the mark lives in the
        // viewer's own store (Firestore viewerState when signed
        // in, this device's local store when not); the owner's
        // userState is never touched by a viewer.
        it.status = s;
        setViewerMark(it.id, { status: s });
      }

      // ---------- Public-viewer marks (Batch -65, Part B) ------
      // viewerMarks: { [cardId]: { status, favourite } } — the
      // per-card map a public viewer keeps for themselves. It
      // persists on this device (localStorage) and, while the
      // viewer is signed in, mirrors to the Firestore
      // `viewerState` collection under a doc whose id is the
      // viewer's email (see persistViewerState + the auth
      // handler). The owner's flow never reads or writes it:
      // applyViewerMarks() is a no-op for the owner.
      var VIEWER_MARKS_KEY = "ai-lib-viewer-marks-v1";
      var viewerMarks = loadStore(VIEWER_MARKS_KEY);
      function setViewerMark(id, patch) {
        var k = String(id);
        var merged = {};
        var cur = viewerMarks[k] || {};
        for (var a in cur) merged[a] = cur[a];
        for (var b in patch) merged[b] = patch[b];
        viewerMarks[k] = merged;
        saveStore(VIEWER_MARKS_KEY, viewerMarks);
        if (window.__persistViewerState) window.__persistViewerState();
              renderMyList();
      }
      function applyViewerMarks() {
        if (canEdit()) return;
        ITEMS.forEach(function (it) {
          var m = viewerMarks[String(it.id)];
          it.status = (m && STATUSES.indexOf(m.status) !== -1) ? m.status : (it.defaultStatus || "নতুন");
          if (m && m.favourite) favs[it.id] = true; else delete favs[it.id];
        });
      }
      window.__applyViewerMarks = applyViewerMarks;
      // A viewerState snapshot from Firestore replaces the local
      // map (the cloud is the viewer's cross-device truth). A
      // missing doc (null) keeps the local marks and pushes them
      // up instead — marks made while signed out are not lost.
      window.__setViewerMarksFromCloud = function (data) {
        if (!data || typeof data !== "object") {
          if (window.__persistViewerState) window.__persistViewerState();
          applyViewerMarks();
          renderMyList();
          return;
        }
        var marks = {};
        Object.keys(data).forEach(function (k) {
          if (k === "updatedAt") return;
          var v = data[k];
          if (v && typeof v === "object") marks[k] = { status: v.status || "", favourite: !!v.favourite };
        });
        viewerMarks = marks;
        saveStore(VIEWER_MARKS_KEY, viewerMarks);
        applyViewerMarks();
        renderMyList();
      };
      // The menu's আমার লিস্ট section (public viewers only):
      // every card the viewer has marked — ★ or a status —
      // newest post first, like the gallery. Tapping an entry
      // closes the menu and opens the card.
      var myListEl = document.getElementById("miMyList");
      function renderMyList() {
        if (!myListEl) return;
        if (canEdit()) { myListEl.innerHTML = ""; return; }
        var mine = ITEMS.filter(function (it) {
          if (deletedCards[it.id]) return false;
          var m = viewerMarks[String(it.id)];
          return !!((m && (m.status || m.favourite)) || favs[it.id]);
        });
        mine.sort(function (a, b) {
          if (a.date !== b.date) return a.date < b.date ? 1 : -1;
          return b.id - a.id;
        });
        if (!mine.length) {
          myListEl.innerHTML = '<p class="mi-mylist-empty">এখনো কোনো কার্ডে নিজের চিহ্ন দেননি — কার্ড খুলে নতুন / পরে দেখব / দেখা শেষ বা ★ বেছে নিন।</p>';
          return;
        }
        myListEl.innerHTML = mine.map(function (it) {
          var bits = [];
          if (favs[it.id]) bits.push("★ প্রিয়");
          bits.push(it.status);
          return '<button type="button" class="mi-mylist-item" data-id="' + it.id + '"><span class="t">' + esc(it.title) + '</span><span class="s">' + esc(bits.join(" · ")) + '</span></button>';
        }).join("");
        Array.prototype.forEach.call(myListEl.querySelectorAll(".mi-mylist-item"), function (b) {
          b.addEventListener("click", function () {
            closeMaster();
            openSheet(+b.getAttribute("data-id"));
          });
        });
      }
      window.__renderMyList = renderMyList;

      // ---------- Public bottom tab bar (Batch -68) ----------
      // The approved public-home sample's bottom navigation —
      // হোম / প্রিয় / আমার লিস্ট / অ্যাকাউন্ট — live at last
      // (it was a chat sample only until now; the user's order,
      // 2026-12-04 evening call). The bar shows ONLY in the
      // public view: the CSS keys off body.is-public (set by
      // applyViewerModeUI), and every function here no-ops for
      // the owner, whose view is untouched. The tabs drive the
      // SAME state/render the header dropdown uses — প্রিয় =
      // favOnly, আমার লিস্ট = the পরে দেখব status — over the
      // viewer's own marks (viewerMarks above), so the two
      // controls can never disagree. অ্যাকাউন্ট swaps the grid
      // for an account panel whose buttons reuse the existing
      // sign-in / sign-out flows by clicking the menu's own
      // buttons — no auth code is duplicated here.
      var pubTabbarEl = document.getElementById("pubTabbar");
      var pubAcctPanelEl = document.getElementById("pubAcctPanel");
      var pubSigninPromptEl = document.getElementById("pubSigninPrompt");
      var pubAcctOpen = false;
      var pubAcctSig = null;
      function pubSignedIn() { return !!(fb && fb.user); }
      function pubActiveTab() {
        if (pubAcctOpen) return "account";
        if (state.favOnly) return "fav";
        if (state.status === "পরে দেখব") return "list";
        return "home";
      }
      function pubClickAuthBtn(id) {
        var b = document.getElementById(id);
        if (b) b.click();
      }
      function renderPubAcct() {
        if (!pubAcctPanelEl) return;
        var user = (fb && fb.user) || null;
        var sig = user ? (user.email + "|" + (user.displayName || "") + "|" + (user.photoURL || "")) : "out";
        if (sig === pubAcctSig && !pubAcctPanelEl.hidden) return;
        pubAcctSig = sig;
        if (!user) {
          pubAcctPanelEl.innerHTML =
            '<span class="pub-acct-initial is-sil"><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12a4.2 4.2 0 1 0-4.2-4.2A4.2 4.2 0 0 0 12 12zm0 2.1c-3.5 0-8.4 1.8-8.4 5.4v2.7h16.8v-2.7c0-3.6-4.9-5.4-8.4-5.4z"/></svg></span>' +
            '<p class="pub-acct-name">সাইন ইন করা নেই</p>' +
            '<p class="pub-panel-text">সাইন ইন করলে আপনার প্রিয় আর আমার লিস্টের চিহ্ন সব ডিভাইসে সেভ থাকবে।</p>' +
            '<button type="button" class="pub-panel-btn" id="pubSignInBtn">Google দিয়ে সাইন ইন</button>';
          var si = document.getElementById("pubSignInBtn");
          if (si) si.addEventListener("click", function () { pubClickAuthBtn("signInBtn"); });
          return;
        }
        var name = user.displayName || user.email || "";
        var email = user.displayName ? (user.email || "") : "";
        var av = user.photoURL
          ? '<img class="pub-acct-photo" src="' + esc(user.photoURL) + '" alt="" />'
          : '<span class="pub-acct-initial">' + esc((name || "?").charAt(0).toUpperCase()) + '</span>';
        pubAcctPanelEl.innerHTML = av +
          '<p class="pub-acct-name">' + esc(name) + '</p>' +
          (email ? '<p class="pub-acct-email">' + esc(email) + '</p>' : '') +
          '<button type="button" class="pub-panel-btn is-ghost" id="pubSignOutBtn">সাইন আউট</button>';
        var so = document.getElementById("pubSignOutBtn");
        if (so) so.addEventListener("click", function () { pubClickAuthBtn("signOutBtn"); });
      }
      // Runs at the end of every render(): keeps the bar's
      // active tab, the account panel and the signed-out
      // sign-in prompt in step with state + auth. For the
      // owner it only makes sure the panels stay hidden.
      function syncPubTabView() {
        if (!pubTabbarEl) return;
        if (canEdit()) {
          if (pubAcctPanelEl) pubAcctPanelEl.hidden = true;
          if (pubSigninPromptEl) pubSigninPromptEl.hidden = true;
          return;
        }
        var tab = pubActiveTab();
        Array.prototype.forEach.call(pubTabbarEl.querySelectorAll(".pub-tab"), function (b) {
          var on = b.getAttribute("data-tab") === tab;
          b.classList.toggle("active", on);
          b.setAttribute("aria-pressed", on ? "true" : "false");
        });
        // Signed out, প্রিয় / আমার লিস্ট have no account to
        // hold marks yet — a simple sign-in prompt takes the
        // grid's place (হোম keeps working as usual).
        var showPrompt = !pubAcctOpen && !pubSignedIn() && (state.favOnly || state.status === "পরে দেখব");
        if (pubAcctPanelEl) pubAcctPanelEl.hidden = !pubAcctOpen;
        if (pubSigninPromptEl) pubSigninPromptEl.hidden = !showPrompt;
        if (pubAcctOpen || showPrompt) {
          galleryEl.hidden = true;
          emptyEl.hidden = true;
        }
        if (pubAcctOpen) renderPubAcct();
      }
      window.__syncPubTabView = syncPubTabView;
      function pubTabGo(tab) {
        if (canEdit()) return;
        if (tab === "account") {
          pubAcctOpen = true;
          render();
          window.scrollTo({ top: 0 });
          return;
        }
        pubAcctOpen = false;
        if (tab === "fav") {
          state.status = "all";
          state.favOnly = true;
        } else if (tab === "list") {
          state.status = "পরে দেখব";
          state.favOnly = false;
        } else {
          state.cat = "সব";
          state.status = "নতুন";
          state.favOnly = false;
          state.src = "সব";
          buildChips();
          buildSrcList();
        }
        render();
        window.scrollTo({ top: 0 });
      }
      if (pubTabbarEl) {
        Array.prototype.forEach.call(pubTabbarEl.querySelectorAll(".pub-tab"), function (b) {
          b.addEventListener("click", function () { pubTabGo(b.getAttribute("data-tab")); });
        });
      }
      var pubPromptSignInBtn = document.getElementById("pubPromptSignIn");
      if (pubPromptSignInBtn) pubPromptSignInBtn.addEventListener("click", function () { pubClickAuthBtn("signInBtn"); });

      // Favourites (★): the owner's picks live in Firestore userState
      // (favourite) and are synced into the favs map after sign-in;
      // toggling a star writes through persistState.
      function setFav(id, on) {
        if (on) { favs[id] = true; } else { delete favs[id]; }
        if (canEdit()) { persistState(id, { favourite: !!on }); return; }
        // Batch -65: a public viewer's ★ is their own mark.
        setViewerMark(id, { favourite: !!on });
      }
      function favTotal() {
        return ITEMS.filter(function (it) { return favs[it.id] && !deletedCards[it.id]; }).length;
      }

      // Deleted cards (batch -39, 2026-12-02): the ⋮ menu inside
      // a card can delete the WHOLE card. The card data itself
      // (cards-data.js) is never touched — the delete is a
      // hide-override kept in this device's localStorage
      // (library-deleted-cards-v1) and mirrored into the card's
      // Firestore userState document as `deletedCard: true`
      // through persistState (the undoneExamples pattern of
      // batch -38), so with the owner signed in the card
      // vanishes on every device, and syncItemsFromState folds
      // the flag back in through __applyDeletedCards below.
      // Signed out, the delete is local-only, exactly like the
      // other overrides. Because the data stays, a mistaken
      // delete can be brought back later by clearing the flag.
      var deletedCards = loadStore("library-deleted-cards-v1");
      function isCardDeleted(id) { return !!deletedCards[id]; }
      function setCardDeleted(id, on) {
        if (on) { deletedCards[id] = true; } else { delete deletedCards[id]; }
        saveStore("library-deleted-cards-v1", deletedCards);
        persistState(id, { deletedCard: !!on });
      }
      // Everything that pointed at a card goes with it (batch
      // -39 follow-up): its লাইভ উদাহরণ entries — dynamic AND
      // hand-written, pending AND completed — and its pending
      // example requests, whose Firestore documents are marked
      // "cancelled" so the auto-check cron never builds an
      // example for a dead card. A Firestore sweep catches
      // pending documents this device never adopted (requested
      // on another device): any still-"pending" document for
      // the card is cancelled too.
      function sweepDeletedStaticUpdItems(id) {
        Array.prototype.forEach.call(document.querySelectorAll("#masterOverlay .upd-item:not(.dyn)"), function (el) {
          if (el.getAttribute("data-card-id") !== String(id)) return;
          var w = el.closest ? el.closest(".upd-swipe") : null;
        if (w) w.remove(); else el.remove();
        });
      }
      function purgeCardTraces(id) {
        var before = updEntries.length;
        updEntries = updEntries.filter(function (e) {
          return e.cardId !== id && String(e.key || "").split(":")[0] !== String(id);
        });
        if (updEntries.length !== before) { saveUpdEntries(); renderUpdateEntries(); }
              sweepDeletedStaticUpdItems(id);
        var hadReq = false;
        Object.keys(exampleRequests).forEach(function (key) {
          if (String(key).split(":")[0] !== String(id)) return;
          delete exampleRequests[key];
          hadReq = true;
          setExampleRequestDocStatus(key, "cancelled");
          if (exampleShown[key]) delete exampleShown[key];
        });
        if (hadReq) {
          saveStore("library-example-requests-v1", exampleRequests);
          saveStore("library-example-shown-v1", exampleShown);
          syncExampleRequestToState(id + ":sync");
        }
        if (aiExamplesOn && fb && fb.isOwner && fb.fns && fb.fns.getDocs) {
          var f = fb.fns;
          f.getDocs(f.collection(fb.db, "exampleRequests")).then(function (snap) {
            snap.forEach(function (d) {
              var v = d.data() || {};
              if (String(v.cardId) === String(id) && v.status === "pending") {
                f.updateDoc(f.doc(fb.db, "exampleRequests", d.id), { status: "cancelled" }).catch(function () {});
              }
            });
          }).catch(function () {});
        }
      }
      // Read-back merge for card deletes (batch -39):
      // syncItemsFromState hands over the ids whose userState
      // carries `deletedCard: true`. UNION, like undoneExamples
      // — a delete made on any device applies here, and a stale
      // cloud copy never un-deletes a card deleted here. Newly
      // applied deletes purge the card's traces on this device
      // too (purgeCardTraces) and the lists re-render.
      window.__applyDeletedCards = function (ids) {
        var changed = false;
        (ids || []).forEach(function (id) {
          if (id == null || deletedCards[id]) return;
          deletedCards[id] = true;
          changed = true;
          purgeCardTraces(+id);
        });
        if (!changed) return;
        saveStore("library-deleted-cards-v1", deletedCards);
        buildChips();
        render();
      };
      function deleteCardCompletely(it) {
        setCardDeleted(it.id, true);
        purgeCardTraces(it.id);
        buildChips();
        render();
        closeSheet();
        showToast("কার্ড ডিলিট করা হয়েছে");
      }

      // User-written examples: the owner's own example lives in
      // Firestore userState (myExample). The card's built-in example
      // stays untouched underneath (it.origExample), so clearing the
      // text brings the original back — the artifact's rule.
      ITEMS.forEach(function (it) {
        it.origExample = it.example || "";
        var own = stateOf(it).myExample;
        if (own) it.example = own;
      });
      function saveExampleFor(it, text) {
        if (!guardEdit()) return;
        if (text) { it.example = text; }
        else { it.example = it.origExample || undefined; }
        persistState(it.id, { myExample: text || "" });
      }

      // ---------- Stores for prompt tools + Mini chat (same localStorage pattern) ----------
      function loadStore(key) {
        try {
          var raw = window.localStorage.getItem(key);
          var v = raw ? JSON.parse(raw) : null;
          return (v && typeof v === "object") ? v : {};
        } catch (e) { return {}; }
      }
      function saveStore(key, obj) {
        try { window.localStorage.setItem(key, JSON.stringify(obj)); } catch (e) {}
      }
      // ---------- Thumbnail framing ----------
      // A real post image can be reframed in the detail sheet: drag to pan,
      // pinch or mouse-wheel to zoom (no buttons). The framing — { z, fx, fy },
      // zoom factor and focal point as fractions — is stored per entry like
      // the other per-card stores, and the gallery card shows the same framing.
      var frameStore = loadStore("library-frames-v1");
      function clampNum(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
      function frameFor(it) {
        var f = it ? frameStore[it.id] : null;
        if (f && isFinite(f.z) && isFinite(f.fx) && isFinite(f.fy)) {
          return { z: clampNum(+f.z, 1, 4), fx: clampNum(+f.fx, 0, 1), fy: clampNum(+f.fy, 0, 1) };
        }
        return { z: 1, fx: 0.5, fy: 0.5 };
      }
      function saveFrameFor(it, fr) {
        if (fr.z === 1 && Math.abs(fr.fx - 0.5) < 0.001 && Math.abs(fr.fy - 0.5) < 0.001) delete frameStore[it.id];
        else frameStore[it.id] = { z: Math.round(fr.z * 1000) / 1000, fx: Math.round(fr.fx * 1000) / 1000, fy: Math.round(fr.fy * 1000) / 1000 };
        saveStore("library-frames-v1", frameStore);
      }
      // Cover geometry: an image's base size as % of the 3:2 wrapper before
      // zoom, from its own aspect ratio.
      function frameGeom(el) {
        // Generated magic art is exactly 3:2, so it needs no cover crop.
        if (el.tagName !== "IMG") return { bw: 100, bh: 100 };
        var A = el.naturalWidth / el.naturalHeight, C = 3 / 2;
        if (A > C) return { bw: 100 * A / C, bh: 100 };
        return { bw: 100, bh: 100 * C / A };
      }
      function applyFrame(el, fr) {
        if (el.tagName === "IMG" && (!el.naturalWidth || !el.naturalHeight)) return;
        if (!fr) {
          var it = ITEMS.filter(function (x) { return x.id === +el.getAttribute("data-fid"); })[0];
          if (!it) return;
          fr = frameFor(it);
        }
        var g = frameGeom(el);
        var w = g.bw * fr.z, h = g.bh * fr.z;
        el.style.width = w + "%";
        el.style.height = h + "%";
        el.style.left = (-(w - 100) * fr.fx) + "%";
        el.style.top = (-(h - 100) * fr.fy) + "%";
      }
      function applyAllFrames(root) {
        Array.prototype.forEach.call((root || document).querySelectorAll(".framed"), function (el) {
          if (el.tagName !== "IMG" || (el.complete && el.naturalWidth)) applyFrame(el);
        });
      }
      // Framed images finish loading after each render; catch each as it lands.
      document.addEventListener("load", function (e) {
        var t = e.target;
        if (t && t.tagName === "IMG" && t.classList && t.classList.contains("framed")) applyFrame(t);
      }, true);
      // On-demand example requests, per prompt: key = "<itemId>:p<index>" or "<itemId>:box"
      var exampleRequests = loadStore("library-example-requests-v1");
      // Which built examples are currently shown (toggle state), same key shape
      var exampleShown = loadStore("library-example-shown-v1");
      // Firestore read-back: when the owner's saved userState loads
      // (syncItemsFromState), requests stored there merge into the
      // local request store, so a request made on one device also
      // shows on the owner's other devices.
      window.__applyExampleRequests = function (map) {
        // Batch -61: AI switch OFF — cloud example requests are
        // not merged in; the section shows only on-device state.
        if (!aiExamplesOn) return;
        var changed = false;
        Object.keys(map || {}).forEach(function (cid) {
          (map[cid] || []).forEach(function (k) {
            if (!exampleRequests[k]) { exampleRequests[k] = true; changed = true; }
          });
        });
        if (changed) {
          saveStore("library-example-requests-v1", exampleRequests);
          // Restored requests belong in the আপডেট tab too — the
          // sync gives each one its pending entry (with whatever
          // built state it already has), same as a request made
          // in this session.
          if (window.__syncUpdateEntries) window.__syncUpdateEntries();
        }
      };
      // Per-card Mini chat history: { itemId: [ { from: "me"|"mini", text } ] }
      var chatStore = loadStore("library-chat-v1");
      // Chat requests the page could not apply itself, kept per card for Mini
      var pendingStore = loadStore("library-pending-v1");
      // Unread Mini replies per card: { itemId: { replyDocId: 1 } } —
      // drives the green dot beside the "Mini-কে বলুন" heading; a
      // card's entry is cleared when its chat is opened and read.
      var chatUnreadStore = loadStore("library-chat-unread-v1");
      // Default estimated wait for a chat request sent to Mini
      // (~5 minutes, the example-request pattern): the pending
      // line in the chat counts down from the send moment.
      var CHAT_REQ_EST_SECONDS = 300;
      // Title / summary changes applied from the chat
      var overrides = loadStore("library-overrides-v1");
      ITEMS.forEach(function (it) {
        it.origTitle = it.title;
        it.origSummary = it.summary;
        var o = overrides[it.id];
        if (o) {
          if (o.title) it.title = o.title;
          if (o.summary) it.summary = o.summary;
        }
      });

      var chipsEl = document.getElementById("chips");
      var galleryEl = document.getElementById("galleryView");
      var emptyEl = document.getElementById("emptyState");
      var statusDdEl = document.getElementById("statusDd");
      var statusDdBtn = document.getElementById("statusDdBtn");
      var statusDdLabel = document.getElementById("statusDdLabel");
      var statusDdPanel = document.getElementById("statusDdPanel");
      var statusDdItems = statusDdPanel ? Array.prototype.slice.call(statusDdPanel.querySelectorAll(".status-dd-item")) : [];
      // Batch -64 (user's voice-call decision, 2026-12-04): the
      // header slot before the theme icon is a list DROPDOWN,
      // not the batch -63 display-only label. The button always
      // shows the current selection; the five choices write the
      // SAME state the menu uses (state.status / state.favOnly):
      //   সব              → status "all",    favOnly false
      //   নতুন লিস্ট       → status "নতুন",   favOnly false
      //   পরে দেখার লিস্ট  → status "পরে দেখব", favOnly false
      //   দেখা হয়ে গেছে   → status "দেখা শেষ", favOnly false
      //   প্রিয়           → status "all",    favOnly true
      // syncStatusDd() runs inside render(), so the button text
      // and the panel's tick follow the filter state no matter
      // which route changed it — this dropdown, the detail
      // sheet's picker / ★, or goHome. (Batch -65: the menu's
      // own segments / প্রিয় pill / ✓-রিসেট were removed with
      // the sticky bar.)
      var STATUS_DD_TEXT = { "নতুন": "নতুন লিস্ট", "পরে দেখব": "পরে দেখার লিস্ট", "দেখা শেষ": "দেখা হয়ে গেছে" };
      function statusDdSelection() {
        if (state.favOnly) return { status: "all", fav: true };
        return { status: state.status, fav: false };
      }
      function syncStatusDd() {
        if (!statusDdBtn || !statusDdLabel) return;
        var sel = statusDdSelection();
        statusDdLabel.textContent = sel.fav ? "প্রিয়" : (STATUS_DD_TEXT[sel.status] || "সব");
        // Batch -65: প্রিয় selected wears its own GOLD colour
        // (the --star gold of the ★) on the button — not white.
        statusDdBtn.className = "status-dd-btn" + (sel.fav ? " st-fav" : (sel.status !== "all" ? " " + statusClass(sel.status) : ""));
        statusDdItems.forEach(function (b) {
          var on = b.getAttribute("data-dd-status") === sel.status && (b.getAttribute("data-dd-fav") === "1") === sel.fav;
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
      }
      function closeStatusDd() {
        if (!statusDdPanel || statusDdPanel.hidden) return;
        statusDdPanel.hidden = true;
        if (statusDdBtn) statusDdBtn.setAttribute("aria-expanded", "false");
      }
      function toggleStatusDd() {
        if (!statusDdPanel) return;
        var open = statusDdPanel.hidden;
        statusDdPanel.hidden = !open;
        if (statusDdBtn) statusDdBtn.setAttribute("aria-expanded", open ? "true" : "false");
      }
      if (statusDdBtn) statusDdBtn.addEventListener("click", function (e) {
        e.stopPropagation();
        toggleStatusDd();
      });
      statusDdItems.forEach(function (b) {
        b.addEventListener("click", function () {
          state.status = b.getAttribute("data-dd-status");
          state.favOnly = b.getAttribute("data-dd-fav") === "1";
                    syncStatusSeg();
          closeStatusDd();
          render();
        });
      });
      document.addEventListener("click", function (e) {
        if (statusDdEl && e.target && e.target.closest && !e.target.closest("#statusDd")) closeStatusDd();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeStatusDd();
      });
      // (Batch -65: the menu's ★ প্রিয় pill was removed with
      // the sticky bar; প্রিয় filtering lives in the header
      // dropdown now.)

      function buildChips() {
        var counts = {};
        ITEMS.forEach(function (it) { if (!deletedCards[it.id]) counts[it.cat] = (counts[it.cat] || 0) + 1; });
        var cats = ["সব"].concat(CAT_ORDER);
        chipsEl.innerHTML = cats.map(function (c) {
          var n = c === "সব" ? ITEMS.filter(function (it) { return !deletedCards[it.id]; }).length : (counts[c] || 0);
          var pressed = state.cat === c ? "true" : "false";
          return '<button type="button" class="chip" data-cat="' + esc(c) + '" aria-pressed="' + pressed + '">' +
                 esc(c) + '<span class="n">' + bnNum(n) + '</span></button>';
        }).join("");
        Array.prototype.forEach.call(chipsEl.querySelectorAll(".chip"), function (btn) {
          btn.addEventListener("click", function () {
            state.cat = btn.getAttribute("data-cat");
            buildChips();
            render();
          });
        });
      }

      function filtered(skipStatus) {
        var list = ITEMS.filter(function (it) {
          if (deletedCards[it.id]) return false;
          if (state.cat !== "সব" && it.cat !== state.cat) return false;
          if (state.src !== "সব" && it.src !== state.src) return false;
          if (!skipStatus && state.status !== "all" && it.status !== state.status) return false;
          if (state.favOnly && !favs[it.id]) return false;
          return true;
        });
        // Fixed order: date, newest first (no sort control in the UI);
        // within one date the newest entry (highest id) comes first.
        list.sort(function (a, b) {
          if (a.date !== b.date) return a.date < b.date ? 1 : -1;
          return b.id - a.id;
        });
        return list;
      }

      // The card's time as a .card-time span (STATUS colour via
      // statusTimeStyle — Batch -59; it was the tag colour before),
      // or an empty string when the card has no known
      // time — a time is never invented. The time is always preceded
      // by the word "সংগৃহীত" (the user collected the post at that
      // time), in the same span so it carries the same colour.
      function cardTimeSpan(it) {
        var t = it.timeLabel || it.time || "";
        return t ? '<span class="card-time"' + statusTimeStyle(it.status) + '>সংগৃহীত ' + esc(t) + '</span>' : '';
      }

      // The card face's whole meta block: the tag/status row plus the
      // footer line. (The detail sheet no longer repeats this block —
      // its tag and time sit at the very top of the sheet and its own
      // meta line below the main text is built by sheetMetaHTML below.)
      // Every card uses the same layout. The tag/status row carries
      // the tag and the status on the left and, when the card has a
      // known post time, the time at the far right end of that same
      // line (in the tag's colour, via .card-time). Below it, the
      // footer line has the profile name on the left and the date at
      // the right end — the time never drops onto the name/date line.
      // Cards with no known time show just the tag/status row as-is
      // and the same name/date footer line.
      function cardMetaHTML(it) {
        var metaRow =
            '<div class="meta">' +
              '<span class="tag"' + tagStyle(it.cat) + '>' + esc(it.cat) + '</span>' +
              '<span class="status ' + statusClass(it.status) + '">' + esc(it.status) + '</span>' +
              cardTimeSpan(it) +
            '</div>';
        var footRow =
            '<div class="meta meta-foot">' +
              '<span class="src src-left">' + esc(srcName(it)) + '</span>' +
              '<span class="date date-right">' + esc(it.dateLabel) + '</span>' +
            '</div>';
        return metaRow + footRow;
      }

      // The detail sheet's meta line: one line only — profile name
      // on the left, date on the right. It is rendered directly
      // under the summary text that follows the title, above the
      // props rows. No tag, no time and no status badge here: the
      // tag and time sit at the very top of the sheet (see
      // the close-row in openSheet), and the status lives in the
      // props row below it.
      function sheetMetaHTML(it) {
        return '<div class="meta meta-foot">' +
          '<span class="src src-left">' + esc(srcName(it)) + '</span>' +
          '<span class="date date-right">' + esc(it.dateLabel) + '</span>' +
        '</div>';
      }

      function cardHTML(it) {
        // Batch -39 (user's rule, 2026-12-02): NO ★ button on
        // the home cards any more — the favourite star lives
        // only inside the card (detail sheet, top-left of the
        // thumbnail). The favs store and the ★ filter are
        // untouched; only this overlay button is gone.
        return '<article class="card" data-id="' + it.id + '" tabindex="0" role="button" aria-label="' + esc(it.title) + ' — বিস্তারিত দেখুন">' +
          '<div class="thumb">' + thumbHTML(it) +
          '</div>' +
          '<div class="body">' +
            '<h3>' + esc(it.title) + '</h3>' +
            '<p class="sum">' + esc(it.summary) + '</p>' +
            cardMetaHTML(it) +
          '</div>' +
        '</article>';
      }

      function render() {
        // Batch -65: gallery is the ONLY view — the গ্যালারি/বোর্ড
        // toggle was removed with the menu's sticky bar.
        state.view = "gallery";
        var list = filtered();

        // Batch -64 (user's voice-call decision, 2026-12-04):
        // the header slot before the theme icon is a list
        // DROPDOWN (সব / নতুন লিস্ট / পরে দেখার লিস্ট / দেখা
        // হয়ে গেছে / প্রিয়). syncStatusDd() runs on every
        // render, so the dropdown's button text and tick always
        // follow state.status / state.favOnly, whichever route
        // changed them. Batch -65: the DEFAULT selection is
        // নতুন লিস্ট (state boots on "নতুন" and goHome returns
        // there). The card faces keep their own status chip in
        // EVERY state (batch -62 revision 2, user's order);
        // the body class below remains only as a state marker.
        var sfOn = state.status !== "all";
        syncStatusDd();
        document.body.classList.toggle("status-filter-on", sfOn);

        // Batch -54 (2026-12-02, ছবি-ঝলকানি ফিক্স): তৈরি HTML
        // আগের render-এর সঙ্গে হুবহু একই হলে DOM ছোঁবেই না।
        // আগে প্রতিটা background sync-এ innerHTML বদলে সব
        // থাম্বনেইল <img> নতুন করে বানানো হতো — লোড হওয়া ছবি
        // ফাঁকা হয়ে আবার আসত (ঝলকানি)। HTML একই মানে কার্ড,
        // ক্রম, অবস্থা সব একই — listener-ও আগেরগুলোই চলবে।
        // applyAllFrames শুধু style বসায় (নোড বদলায় না), তাই
        // সেটা সবসময়ই চলতে পারে — ফ্রেম বদলালে সেটাই যথেষ্ট।
        var galleryHTML = list.map(cardHTML).join("");
        if (galleryHTML !== render._gHTML) {
          render._gHTML = galleryHTML;
          galleryEl.innerHTML = galleryHTML;
          Array.prototype.forEach.call(galleryEl.querySelectorAll(".card"), function (card) {
            card.addEventListener("click", function (e) {
              openSheet(+card.getAttribute("data-id"));
            });
            card.addEventListener("keydown", function (e) {
              if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSheet(+card.getAttribute("data-id")); }
            });
          });
        }
        applyAllFrames(galleryEl);

        galleryEl.hidden = false;
        emptyEl.hidden = list.length !== 0;
        // Batch -68: the public tab bar / account panel /
        // sign-in prompt follow state + auth on every render
        // (a no-op for the owner beyond keeping panels hidden).
        syncPubTabView();
      }

      // ---------- Scroll lock ----------
      // While the menu or the detail sheet is open, the page behind it
      // must not scroll. Setting overflow:hidden on the body alone does
      // not stop touch scrolling on mobile browsers/webviews, so
      // lockScroll also pins the body with position:fixed at the
      // current scroll offset (the .scroll-locked CSS above) and
      // unlockScroll restores the exact scroll position afterwards.
      // A counter keeps the lock correct if both overlays were ever
      // open at once: the page unlocks only when the last one closes.
      var scrollLockCount = 0;
      var scrollLockY = 0;
      function lockScroll() {
        if (scrollLockCount === 0) {
          scrollLockY = window.scrollY || window.pageYOffset || 0;
          document.documentElement.classList.add("scroll-locked");
          document.body.classList.add("scroll-locked");
          document.body.style.top = "-" + scrollLockY + "px";
        }
        scrollLockCount++;
      }
      function unlockScroll() {
        if (scrollLockCount === 0) return;
        scrollLockCount--;
        if (scrollLockCount > 0) return;
        document.documentElement.classList.remove("scroll-locked");
        document.body.classList.remove("scroll-locked");
        document.body.style.top = "";
        window.scrollTo(0, scrollLockY);
        lastScrollY = scrollLockY;
      }

      // ---------- Detail sheet ----------
      var overlay = document.getElementById("overlay");
      var currentItem = null;
      // Return marker for a card opened from the menu's আপডেট
      // tab (user's rule, 2026-11-30, ported from the Muse
      // page 2026-12-01): while it is set, closing this sheet
      // reopens the menu on the আপডেট tab, scrolled back to
      // where the reader left it (see closeSheet).
      var sheetReturn = null;
      var sheetScrollY = null;
      // The card's ⋮ menu (batch -39, user's rule, 2026-12-02):
      // a round glossy disc in the ★ button's own style, sitting
      // at the thumbnail's top-RIGHT corner — the corner the ★
      // vacated when it moved to the top-left. It reuses the
      // built-example menu's exact markup and CSS
      // (.example-menu-wrap / .example-menu-btn / .example-menu),
      // so it looks and behaves like the popup menu the user
      // already knows: শেয়ার and ডিলিট, one menu open at a
      // time, a tap anywhere outside closes it.
      function sheetCardMenuHTML(it) {
        return '<span class="example-menu-wrap">' +
          '<button type="button" class="example-menu-btn" data-sheet-menu="' + it.id + '" aria-label="কার্ডের অপশন" aria-haspopup="true">' + EXAMPLE_MENU_ICON + '</button>' +
          '<span class="example-menu" hidden>' +
          '<button type="button" data-card-act="share">শেয়ার</button>' +
          '<button type="button" data-card-act="delete" class="example-menu-del">ডিলিট</button>' +
          '</span></span>';
      }
      // Share a card (batch -39): the card's source-post link
      // with its title through the Web Share API; where sharing
      // is unavailable (or fails), the link is copied with a
      // toast — the built-example share's fallback pattern. A
      // card with no post link shares the site link instead.
      function copyCardLink(abs) {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(abs).then(function () {
            showToast("কার্ডের লিংক কপি হয়েছে");
          }, function () { showToast("লিংক কপি হয়নি"); });
        } else { showToast("লিংক কপি হয়নি"); }
      }
      function shareCard(it) {
        var s = SOURCES[it.src] || {};
        var url = it.postUrl || s.url || location.href;
        var abs = url;
              try { abs = new URL(url, location.href).href; } catch (e) {}
        if (navigator.share) {
          navigator.share({ title: it.title, text: it.title, url: abs }).catch(function (err) {
            if (err && err.name === "AbortError") return;
            copyCardLink(abs);
          });
        } else {
          copyCardLink(abs);
        }
      }
      // Delete confirmation (batch -39, user's rule): pressing
      // ডিলিট in the card menu NEVER deletes at once — first a
      // হ্যাঁ/না confirmation appears, and only হ্যাঁ deletes.
      // One shared overlay, rebuilt once; it rides the same
      // counter-based scroll lock as the sheet beneath it.
      var cardConfirmEl = null;
      var cardConfirmTimer = null;
      function hideCardConfirm() {
        if (!cardConfirmEl || cardConfirmEl.hidden || cardConfirmEl._closing) return;
        // Smooth close (batch -41): the dialog used to vanish
        // the instant না / হ্যাঁ / the backdrop was tapped. Now
        // it fades and settles out first (.confirm-closing in
        // styles.css); `hidden` and the scroll-lock release
        // land when the fade finishes. The হ্যাঁ handler has
        // already captured the item by then, so the delete
        // itself is not delayed.
        cardConfirmEl._closing = true;
        cardConfirmEl.classList.add("confirm-closing");
        cardConfirmTimer = setTimeout(function () {
          cardConfirmTimer = null;
          if (!cardConfirmEl) return;
          cardConfirmEl._closing = false;
          cardConfirmEl.classList.remove("confirm-closing");
          cardConfirmEl.hidden = true;
          cardConfirmEl._item = null;
          unlockScroll();
        }, 160);
      }
      function askDeleteCard(it) {
        if (!cardConfirmEl) {
          cardConfirmEl = document.createElement("div");
          cardConfirmEl.className = "confirm-overlay";
          cardConfirmEl.innerHTML =
            '<div class="confirm-box" role="alertdialog" aria-modal="true" aria-label="ডিলিট নিশ্চিত করুন">' +
              '<p class="confirm-title">কার্ডটা ডিলিট করবেন?</p>' +
              '<p class="confirm-sub"></p>' +
              '<div class="confirm-row">' +
                '<button type="button" class="confirm-btn confirm-no">না</button>' +
                '<button type="button" class="confirm-btn confirm-yes">হ্যাঁ</button>' +
              '</div>' +
            '</div>';
          document.body.appendChild(cardConfirmEl);
          cardConfirmEl.addEventListener("click", function (ev) { if (ev.target === cardConfirmEl) hideCardConfirm(); });
          cardConfirmEl.querySelector(".confirm-no").addEventListener("click", hideCardConfirm);
          cardConfirmEl.querySelector(".confirm-yes").addEventListener("click", function () {
            var it2 = cardConfirmEl._item;
            hideCardConfirm();
            if (it2) deleteCardCompletely(it2);
          });
        }
        // Reopening while a smooth close is still in flight
        // (batch -41): cancel the pending hide — its scroll
        // lock was never released, so it must not be taken
        // twice.
        var wasHidden = cardConfirmEl.hidden;
        var wasClosing = !!cardConfirmEl._closing;
        if (cardConfirmTimer) { clearTimeout(cardConfirmTimer); cardConfirmTimer = null; }
        cardConfirmEl._closing = false;
        cardConfirmEl.classList.remove("confirm-closing");
        cardConfirmEl._item = it;
        cardConfirmEl.querySelector(".confirm-sub").textContent = "«" + it.title + "» — ডিলিট করলে কার্ডটা হোম, বোর্ড — সব জায়গা থেকে মুছে যাবে।";
        cardConfirmEl.hidden = false;
        if (wasHidden || !wasClosing) lockScroll();
      }
      // The thumbnail area carries the ⋮ card menu at its
      // top-right (batch -39, user's rule, 2026-12-02). Batch
      // -60 (user's order, 2026-12-03): the ★ favourite button
      // no longer sits on the thumbnail — it lives in the
      // sheet's sticky bottom bar beside the status picker
      // (see syncSheetBar below). Mini makes every card's AI
      // thumbnail itself and installs it as the default view.
      function renderSheetThumb() {
        var host = document.getElementById("sheetThumb");
        if (!currentItem) { host.innerHTML = ""; return; }
        // The thumbnail itself, plus the ⋮ button — a sibling
        // of the .thumb-wrap, never inside it, so the framing
        // gestures leave it alone.
        host.innerHTML = thumbHTML(currentItem);
        applyAllFrames(host);
      }
      // ⋮ on the detail thumbnail: one delegated click listener
      // on the thumbnail host (the button is rebuilt with every
      // renderSheetThumb). The ⋮ opens the card menu; its
      // শেয়ার / ডিলিট items act on the open card, ডিলিট always
      // through the হ্যাঁ/না confirmation (askDeleteCard) and
      // the owner guard. (Batch -60: the ★ that used to share
      // this listener moved to the bottom bar — syncSheetBar.)
      document.getElementById("sheetThumb").addEventListener("click", function (e) {
        var menuBtn = e.target && e.target.closest ? e.target.closest("[data-sheet-menu]") : null;
        if (menuBtn) {
          e.stopPropagation();
          wireExampleMenuDoc();
          var wrap = menuBtn.closest ? menuBtn.closest(".example-menu-wrap") : null;
          var menu = wrap ? wrap.querySelector(".example-menu") : null;
          if (menu) toggleExampleMenu(menu);
          return;
        }
        var actBtn = e.target && e.target.closest ? e.target.closest("[data-card-act]") : null;
        if (actBtn) {
          e.stopPropagation();
          closeExampleMenus();
          if (!currentItem) return;
          var act = actBtn.getAttribute("data-card-act");
          if (act === "share") shareCard(currentItem);
          else if (act === "delete") { if (guardEdit()) askDeleteCard(currentItem); }
          return;
        }
      });
      // ---------- Batch -60 (user's order, 2026-12-03): the
      // detail sheet's sticky bottom bar carries, on ONE line,
      // the status picker, the ★ প্রিয় button and the মূল
      // পোস্ট link (মূল পোস্ট last). The bar is static markup
      // in index.html, so its wiring binds once here;
      // syncSheetBar() refreshes the ★ state and the post link
      // for whichever card is open (called from openSheet on
      // both its paths). Toggling the ★ writes through setFav —
      // the same store the ★ filter reads — and the sheet
      // stays open.
      var sheetBarFav = document.getElementById("sheetBarFav");
      var sheetPostLink = document.getElementById("sheetPostLink");
      var sheetBarMenuSlot = document.getElementById("sheetBarMenuSlot");
      // Amendment 1 (user, 2026-12-04): the bar is [round ★ icon
      // at the left] [status picker] [round ⋮ menu at the right];
      // ★ and ⋮ no longer sit on the thumbnail, and মূল পোস্ট
      // moved out of the bar to beside the বিস্তারিত header.
      function syncSheetBar() {
        if (!currentItem) return;
        if (sheetBarFav) {
          var on = !!favs[currentItem.id];
          sheetBarFav.classList.toggle("on", on);
          sheetBarFav.setAttribute("aria-pressed", on ? "true" : "false");
          sheetBarFav.setAttribute("aria-label", on ? "পছন্দ থেকে সরান" : "পছন্দে যোগ করুন");
        }
        if (sheetPostLink) {
          var s = SOURCES[currentItem.src];
          sheetPostLink.href = currentItem.postUrl || (s && s.url) || "#";
        }
        if (sheetBarMenuSlot) {
          sheetBarMenuSlot.innerHTML = sheetCardMenuHTML(currentItem);
        }
      }
      if (sheetBarMenuSlot) {
        sheetBarMenuSlot.addEventListener("click", function (e) {
          var menuBtn = e.target && e.target.closest ? e.target.closest("[data-sheet-menu]") : null;
          if (menuBtn) {
            e.stopPropagation();
            wireExampleMenuDoc();
            var wrap = menuBtn.closest ? menuBtn.closest(".example-menu-wrap") : null;
            var menu = wrap ? wrap.querySelector(".example-menu") : null;
            if (menu) toggleExampleMenu(menu);
            return;
          }
          var actBtn = e.target && e.target.closest ? e.target.closest("[data-card-act]") : null;
          if (actBtn) {
            e.stopPropagation();
            closeExampleMenus();
            if (!currentItem) return;
            var act = actBtn.getAttribute("data-card-act");
            if (act === "share") shareCard(currentItem);
            else if (act === "delete") { if (guardEdit()) askDeleteCard(currentItem); }
          }
        });
      }
      if (sheetBarFav) {
        sheetBarFav.addEventListener("click", function () {
          if (!currentItem) return;
          setFav(currentItem.id, !favs[currentItem.id]);
          syncSheetBar();
        });
      }
      function openSheet(id) {
        var it = ITEMS.filter(function (x) { return x.id === id; })[0];
        if (!it || deletedCards[it.id]) return;
        // Batch -56 (2026-12-03): on sheet open, refresh THIS
        // card's example state (done/cancelled/pending) with a
        // cardId-filtered read instead of relying on a
        // whole-collection snapshot (__fetchCardExampleState).
        if (window.__fetchCardExampleState) window.__fetchCardExampleState(id);
        // Batch -54 (2026-12-02, ছবি-ঝলকানি ফিক্স): এই কার্ডের
        // শিট ইতিমধ্যে খোলা থাকলে (background sync-এর done()
        // আবার openSheet ডাকে) পুরো শিট আবার বানাবে না — নিচের
        // পূর্ণ বিল্ড প্রম্পট-বক্সের innerHTML বদলে প্রতিটা
        // উদাহরণের <img> নতুন করে বানায়, লোড-কাউন্টডাউন আবার
        // শুরু হয়, আর দেখানো ছবি আসে-যায় করে (ব্যবহারকারীর
        // স্ক্রিন-রেকর্ডিং)। শুধু সস্তা টেক্সট-অবস্থাটুকু
        // (অবস্থা পিকার, নিজের-উদাহরণ অংশ, ★-এর রঙ) জায়গায়
        // বসিয়ে ফিরে যাবে — ছবির কোনো নোড ছোঁয়া হবে না।
        // sheetScrollY-ও এখানে আবার সেভ হবে না, নইলে বন্ধ
        // করার ফেরার জায়গাটা নষ্ট হতো।
        if (currentItem && currentItem.id === id && overlay.classList.contains("open")) {
          syncStatusPicker();
          refreshExampleSection();
          syncSheetBar();
          return;
        }
        // Save the page's scroll position at the very moment the
        // card opens (user's rule, 2026-11-30): closing the card
        // returns to exactly this spot. (For a card opened from the
        // menu's আপডেট tab the menu return path in closeSheet
        // takes precedence.)
        sheetScrollY = window.scrollY || window.pageYOffset || 0;
        currentItem = it;
        renderSheetThumb();
        syncSheetBar();
        document.getElementById("sheetTitle").textContent = it.title;
        linkifyEl(document.getElementById("sheetTitle"));
        document.getElementById("sheetSummary").textContent = it.summary;
        linkifyEl(document.getElementById("sheetSummary"));
        // The meta line (sheetMetaHTML): the #sheetMeta element sits
        // directly under the summary text that follows the title —
        // profile name on the left, date on the right, no tag, time
        // or status badge on this line. The tag and the time sit
        // together at the very top of the sheet (the close-row,
        // filled in below), and the date lives only on this line.
        document.getElementById("sheetMeta").innerHTML = sheetMetaHTML(it);
        var s = SOURCES[it.src];
        // Batch -60: the card's post link no longer sits on the
        // detail header line — it is the "মূল পোস্ট" button at
        // the end of the sheet's sticky bottom bar, and
        // syncSheetBar() (called above) sets its href.
        var catTagEl = document.getElementById("sheetCatTag");
        catTagEl.textContent = it.cat;
        var catStyle = CATS[it.cat];
        if (catStyle) { catTagEl.style.background = catStyle.tagBg; catTagEl.style.color = catStyle.tagFg; } else { catTagEl.style.background = ""; catTagEl.style.color = ""; }
        // The time sits right beside the category tag at the top of
        // the sheet, coloured from the tag itself (the --tc rule, as
        // everywhere a card's time shows). Cards with no known time
        // show the tag alone.
        var timeEl = document.getElementById("sheetTime");
        var timeText = it.timeLabel || it.time || "";
        if (timeText) {
          timeEl.textContent = "সংগৃহীত " + timeText;
          if (catStyle) { timeEl.style.setProperty("--tc", catStyle.tagFg); timeEl.style.setProperty("--tc-dark", catStyle.tagBg); }
          else { timeEl.style.removeProperty("--tc"); timeEl.style.removeProperty("--tc-dark"); }

          timeEl.hidden = false;
        } else {
          timeEl.textContent = "";
          timeEl.hidden = true;
        }
        syncStatusPicker();
        var pw = document.getElementById("sheetPromptWrap");
        var bt = boxText(it);
        if (bt || it.boxHTML) {
          pw.hidden = false;
          var bl = boxLabel(it);
          var boxLabelEl = document.getElementById("sheetBoxLabel");
          boxLabelEl.textContent = bl;
          // The user's rule (2026-11-29, after opening cards and seeing
          // "প্রম্পট" on one and "তালিকা" on another): under the
          // "বিস্তারিত / সোর্স" header line there is NO extra label
          // text at all — the content box starts directly below that
          // line. So the block's own label (প্রম্পট, তালিকা, নির্দেশনা,
          // ধাপ, বিস্তারিত, …) is hidden on EVERY card, the preview
          // cards included; the box content itself is untouched.
          boxLabelEl.hidden = true;
          var sp = document.getElementById("sheetPrompt");
          if (it.boxHTML) { sp.innerHTML = sanitizeRich(it.boxHTML); sp.classList.add("rich"); }
          else { sp.textContent = bt; sp.classList.remove("rich"); }
          sp.hidden = false;
          // Every card gets the standard detail layout (notes 1–5,
          // see the isPreview definition): the .preview class scopes
          // the prompt / করণীয় styling, the করণীয় bands are split
          // into label + plain summary text, and the roadmap takes
          // the fixed Option-1 scheme. There is no box-level
          // "কপি করুন" button under the box on any card (note 5) —
          // the per-prompt কপি buttons stay.
          sp.classList.toggle("preview", isPreview(it));
          if (isPreview(it)) splitActBands(sp);
          markWarnBands(sp);
          linkifyEl(sp);
        } else {
          pw.hidden = true;
        }
        applyRoadmapColors();
        refreshExampleSection();
        preloadBuiltExamples(it.id);
        setupPromptTools(it);
        // Batch -62 (user's find, 2026-12-04): a freshly built
        // sheet must start at its very top — the sheet's .inner
        // is one shared scroller, so without this reset a new
        // card opened at the scroll depth the PREVIOUS card was
        // left at, with the thumbnail and title scrolled away.
        // Full-build path only: the already-open refresh path
        // above returns early and never lands here, and the
        // লাইভ উদাহরণ entry path scrolls its example slot into
        // the middle AFTER openSheet returns, so it is
        // unaffected.
        var sheetInner = overlay.querySelector(".sheet .inner");
        if (sheetInner) sheetInner.scrollTop = 0;
        overlay.classList.add("open");
        lockScroll();
        document.getElementById("closeSheet").focus();
      }
      function closeSheet() {
        var wasOpen = overlay.classList.contains("open");
        overlay.classList.remove("open");
        // Forget any half-finished double-tap pair, so the tap that
        // closed the sheet can never pair with a tap on the next one.
        if (window.__resetSheetTapState) window.__resetSheetTapState();
        if (wasOpen) unlockScroll();
        // Return path for a card opened from the আপডেট tab:
        // every close path funnels through here — the × button,
        // the double-tap on a non-interactive area, a backdrop
        // tap and Escape — so the return to the আপডেট tab
        // behaves identically however the card was closed.
        if (wasOpen && sheetReturn) {
          var ret = sheetReturn;
          sheetReturn = null;
          reopenMenuAtUpdates(ret.scrollTop);
        } else if (wasOpen && sheetScrollY != null) {
          // Return to origin (user's rule, 2026-11-30): closing a
          // gallery-opened card restores the exact scroll position
          // the page had when the card was opened. unlockScroll
          // above already restored the position captured when the
          // scroll was locked; this re-applies the position saved
          // at openSheet, after the browser has settled, so the
          // reader lands back at the same spot.
          var y = sheetScrollY;
          sheetScrollY = null;
          window.scrollTo(0, y);
          if (window.requestAnimationFrame) {
            window.requestAnimationFrame(function () { window.scrollTo(0, y); });
          }
        }
      }
      // ---------- Detail-sheet thumbnail gestures ----------
      // Drag pans the image, two-finger pinch and the mouse wheel zoom it —
      // gestures only, no buttons. Only framed thumbnails (a .thumb-wrap —
      // a real post image or a magic thumbnail) respond; colour-cover
      // entries have no wrap and stay untouched.
      (function setupThumbGestures() {
        var host = document.getElementById("sheetThumb");
        var pointers = {};  // pointerId -> { x, y }
        var prev = null;    // previous pointer snapshot { midX, midY, dist }
        var live = null;    // framing being adjusted, saved on release
        function parts() {
          var wrap = host.querySelector(".thumb-wrap");
          var img = host.querySelector(".framed");
          return (wrap && img && currentItem) ? { wrap: wrap, img: img } : null;
        }
        function snapshot() {
          var pts = Object.keys(pointers).map(function (k) { return pointers[k]; });
          var mx = 0, my = 0;
          pts.forEach(function (p) { mx += p.x; my += p.y; });
          var dist = 0;
          if (pts.length === 2) dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          return { midX: mx / pts.length, midY: my / pts.length, dist: dist };
        }
        // Zoom keeping the image point under client (px, py) fixed on screen.
        function zoomAt(fr, img, wrap, px, py, newZ) {
          var rect = wrap.getBoundingClientRect();
          var g = frameGeom(img);
          var w0 = g.bw * fr.z, h0 = g.bh * fr.z;
          var cx = (px - rect.left) / rect.width, cy = (py - rect.top) / rect.height;
          var ux = (cx + (w0 - 100) * fr.fx / 100) / (w0 / 100);
          var uy = (cy + (h0 - 100) * fr.fy / 100) / (h0 / 100);
          var z = clampNum(newZ, 1, 4);
          var w1 = g.bw * z, h1 = g.bh * z;
          return {
            z: z,
            fx: w1 > 100 ? clampNum((ux * (w1 / 100) - cx) / ((w1 - 100) / 100), 0, 1) : fr.fx,
            fy: h1 > 100 ? clampNum((uy * (h1 / 100) - cy) / ((h1 - 100) / 100), 0, 1) : fr.fy
          };
        }
        function panBy(fr, img, wrap, dx, dy) {
          var rect = wrap.getBoundingClientRect();
          var g = frameGeom(img);
          var rangeX = (g.bw * fr.z - 100) / 100 * rect.width;
          var rangeY = (g.bh * fr.z - 100) / 100 * rect.height;
          return {
            z: fr.z,
            fx: rangeX > 0 ? clampNum(fr.fx - dx / rangeX, 0, 1) : fr.fx,
            fy: rangeY > 0 ? clampNum(fr.fy - dy / rangeY, 0, 1) : fr.fy
          };
        }
        function commit(fr) {
          var p = parts();
          if (!p || !fr) return;
          applyFrame(p.img, fr);
          saveFrameFor(currentItem, fr);
          applyAllFrames(galleryEl);
        }
        host.addEventListener("pointerdown", function (e) {
          var p = parts();
          if (!p || !p.wrap.contains(e.target)) return;
          pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
          try { host.setPointerCapture(e.pointerId); } catch (err) {}
          prev = snapshot();
          live = frameFor(currentItem);
          p.wrap.classList.add("dragging");
          e.preventDefault();
        });
        host.addEventListener("pointermove", function (e) {
          if (!prev || !pointers[e.pointerId]) return;
          pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
          var p = parts();
          if (!p) return;
          var s = snapshot();
          var fr = panBy(live, p.img, p.wrap, s.midX - prev.midX, s.midY - prev.midY);
          if (s.dist > 0 && prev.dist > 0) fr = zoomAt(fr, p.img, p.wrap, s.midX, s.midY, fr.z * (s.dist / prev.dist));
          live = fr;
          prev = s;
          applyFrame(p.img, live);
        });
        function endPointer(e) {
          if (!pointers[e.pointerId]) return;
          delete pointers[e.pointerId];
          if (Object.keys(pointers).length === 0) {
            var p = parts();
            if (p) p.wrap.classList.remove("dragging");
            commit(live);
            prev = null;
            live = null;
          } else {
            prev = snapshot();
          }
        }
        host.addEventListener("pointerup", endPointer);
        host.addEventListener("pointercancel", endPointer);
        host.addEventListener("wheel", function (e) {
          var p = parts();
          if (!p) return;
          e.preventDefault();
          var cur = frameFor(currentItem);
          commit(zoomAt(cur, p.img, p.wrap, e.clientX, e.clientY, cur.z * Math.exp(-e.deltaY * 0.0016)));
        }, { passive: false });
      })();
      // ---------- Double-tap / double-click to close (shared) ----------
      // A double-tap (touch) or double-click (mouse) on a non-interactive
      // area of an open overlay closes it through that overlay's own
      // close function — the exact same path its × button uses, so the
      // close behaviour is identical. There is no swipe-to-close: a
      // horizontal swipe does nothing. Interactive elements are
      // excluded: taps on buttons, links, form fields and the prompt /
      // status / filter controls never count toward a double-tap, so
      // those controls keep working exactly as before. A press on an
      // interactive element ALSO opens a short suppression window
      // (see noteInteractive): a button whose action shifts the
      // sheet's layout can push the second tap of a double-tap a few
      // pixels off the button, and that second tap must still not
      // close the card — a double-tap that starts on a button never
      // closes, only a double-tap elsewhere does. Whether a tap
      // is interactive is judged ONCE, from where the press STARTED —
      // a release that lands a few pixels away, on an inline link
      // inside the tapped paragraph, no longer discards the tap.
      // A "tap" here is a short press that barely moves — a drag
      // (scrolling the sheet, or panning the thumbnail) or a
      // two-finger pinch never counts, so the thumbnail's
      // pan/pinch-zoom stays untouched.
      //
      // Why the previous version did nothing on a real phone (the
      // user's screen recording: double-taps on the thumbnail and on
      // text only scrolled the sheet): it counted pairs at
      // touchend / pointerup time, but on iOS the SECOND tap of a
      // pair is claimed by the platform before it ever completes —
      // the scrollable sheet takes it as a scroll, or the text under
      // the finger as a word selection / double-tap zoom — so the
      // second touchend is cancelled or never delivered and no pair
      // ever completes. The touch path below therefore acts at
      // touchstart: when a press starts that pairs with the previous
      // completed tap, its default is prevented on the spot, so the
      // browser cannot turn it into a scroll, a zoom or a selection;
      // the close itself still waits for that press to end as a real
      // tap (short, barely moved), so a tap followed by a scroll
      // drag starting nearby does not close the sheet. The legacy
      // iOS gesturestart (double-tap zoom) is prevented for the same
      // reason, and the sheet opts out of text selection in CSS.
      //
      // Three independent counters still watch for the pair, so one
      // platform quirk cannot silently disable the gesture:
      //   1. pointerup pairs;
      //   2. touchend pairs — touch only (with the touchstart guard
      //      above keeping the second tap alive until it ends);
      //   3. click pairs, plus the native dblclick event (mouse).
      // Each counter keeps its OWN last-tap record: one physical tap
      // produces several of these events, and shared state would let a
      // single tap pair with itself and close on one tap. A
      // pointercancel / touchcancel only drops that press's own
      // record — it never erases an already-counted first tap.
      function setupDoubleTapToClose(overlayEl, closeFn) {
        // Human-paced gestures, not machine-paced ones: the two taps
        // may land up to WINDOW_MS apart (a real finger double-tap is
        // often 400–600 ms), one tap may drift up to MOVE_MAX px
        // while pressed (a quick tap rolls the fingertip), and the
        // two taps may land TAP_DIST px apart.
        var WINDOW_MS = 650;
        var MOVE_MAX = 28;
        var TAP_DIST = 84;
        var TAP_MAX_MS = 700;
        var lastPtr = null;   // { t, x, y } of the previous pointer tap
        var lastTouch = null; // { t, x, y } of the previous touch tap
        var lastClick = null; // { t, x, y } of the previous counted click
        var ptrDowns = {};    // pointerId -> { x, y, t, interactive, multi }
        var touchDowns = {};  // touch id -> { x, y, t, interactive, multi }
        function isInteractive(target) {
          // Walk the ancestor chain by hand instead of relying on
          // target.closest alone: a tap that lands on an SVG icon or
          // path INSIDE a button (the eye / copy / image icons) has
          // that SVG node as its target, and on some webviews SVG
          // nodes do not expose a working closest() — the old check
          // then judged an icon tap as plain sheet area and a
          // double-tap on the button could close the card.
          var el = target;
          while (el && el !== overlayEl) {
            if (el.nodeType === 1) {
              var tag = (el.tagName || "").toLowerCase();
              if (tag === "a" || tag === "button" || tag === "input" ||
                  tag === "textarea" || tag === "select" || tag === "label") return true;
              if (el.getAttribute && (el.getAttribute("role") === "button" ||
                  el.getAttribute("contenteditable") === "true")) return true;
              var cls = el.className;
              if (typeof cls === "string" &&
                  (cls.indexOf("prompt-tools") !== -1 || cls.indexOf("status-picker") !== -1)) return true;
              if (el.closest && el.closest("a, button, input, textarea, select, label, [contenteditable='true'], [role='button'], .prompt-tools, .status-picker")) return true;
            }
            el = el.parentElement || el.parentNode;
          }
          return false;
        }
        // Button-press suppression (user's rule, 2026-11-29): a
        // double-tap ON a button must NEVER close the card — only a
        // double-tap elsewhere closes. The per-counter interactive
        // checks above were not enough on a real phone: a button
        // whose own action changes the sheet (the "প্রম্পট দেখুন"
        // button reveals the prompt under it, the উদাহরণ button
        // grows a slot, a status button re-renders) shifts the
        // layout between the two taps ("screen moves"), so the
        // second tap can land a few pixels OFF the button and pair
        // with a counter that never saw the first tap as a button
        // tap. So ANY press on an interactive element also poisons
        // every counter and opens a suppression window: no
        // double-tap close may complete while the window is live,
        // whichever counter or event path delivers the second tap.
        var lastInteractiveAt = 0;
        var SUPPRESS_MS = WINDOW_MS + 350;
        function noteInteractive() {
          lastInteractiveAt = Date.now();
          lastPtr = null; lastTouch = null; lastClick = null;
        }
        function suppressed() { return Date.now() - lastInteractiveAt <= SUPPRESS_MS; }
        function isPair(prev, x, y, now) {
          return !!prev && now - prev.t <= WINDOW_MS &&
            Math.hypot(x - prev.x, y - prev.y) <= TAP_DIST;
        }
        function reset() { lastPtr = null; lastTouch = null; lastClick = null; ptrDowns = {}; touchDowns = {}; }
        function isOpen() { return overlayEl.classList.contains("open"); }
        // Fall-through guard: when a pair completes mid-gesture (a
        // single tap, then a double-tap whose FIRST tap already
        // completes the pair), the gesture's remaining click would
        // land on the gallery card that was underneath the sheet and
        // instantly open another card. After any double-tap close,
        // the first click within 450 ms is swallowed at document
        // capture phase; normal tapping afterwards is unaffected.
        var shieldUntil = 0;
        document.addEventListener("click", function (e) {
          if (shieldUntil && Date.now() <= shieldUntil) {
            shieldUntil = 0;
            e.preventDefault();
            e.stopPropagation();
            if (e.stopImmediatePropagation) e.stopImmediatePropagation();
          }
        }, true);
        function doClose() {
          if (suppressed()) return; // a button press is still inside its window — never close
          closeFn(); // exactly the × button's close path — nothing else
          shieldUntil = Date.now() + 450;
        }
        // Feed one counted tap into one counter; on a completed pair,
        // close through the overlay's own close function.
        function countTap(which, x, y) {
          if (suppressed()) return; // taps near a button press never count toward a pair
          var now = Date.now();
          var prev = which === "ptr" ? lastPtr : which === "touch" ? lastTouch : lastClick;
          if (isPair(prev, x, y, now)) {
            reset();
            doClose();
            return;
          }
          var rec = { t: now, x: x, y: y };
          if (which === "ptr") lastPtr = rec;
          else if (which === "touch") lastTouch = rec;
          else lastClick = rec;
        }
        // iOS Safari's legacy gesture event (double-tap / pinch
        // zoom): preventing it keeps the platform from claiming the
        // second tap of a pair as a zoom before it can complete.
        overlayEl.addEventListener("gesturestart", function (e) { e.preventDefault(); });
        overlayEl.addEventListener("pointerdown", function (e) {
          if (!isOpen()) return;
          // Multi-touch is derived from the live downs map, so a
          // pointerup the overlay somehow missed can never wedge the
          // counter and silently disable double-tap for good.
          var multi = Object.keys(ptrDowns).length > 0;
          var inter = isInteractive(e.target);
          if (inter) noteInteractive();
          ptrDowns[e.pointerId] = {
            x: e.clientX, y: e.clientY,
            t: Date.now(),
            interactive: inter,
            multi: multi
          };
        });
        function endPtr(e, cancelled) {
          var info = ptrDowns[e.pointerId];
          delete ptrDowns[e.pointerId];
          if (cancelled || !info) return; // a cancel drops only this press
          if (!isOpen()) { lastPtr = null; return; }
          if (info.multi || Object.keys(ptrDowns).length > 0) return; // pinch, not taps
          if (info.interactive) { lastPtr = null; return; } // judged at press start only
          var moved = Math.hypot(e.clientX - info.x, e.clientY - info.y);
          if (moved > MOVE_MAX || Date.now() - info.t > TAP_MAX_MS) { lastPtr = null; return; }
          countTap("ptr", e.clientX, e.clientY);
        }
        overlayEl.addEventListener("pointerup", function (e) { endPtr(e, false); });
        overlayEl.addEventListener("pointercancel", function (e) { endPtr(e, true); });
        overlayEl.addEventListener("touchstart", function (e) {
          if (!isOpen()) return;
          for (var i = 0; i < e.changedTouches.length; i++) {
            var t = e.changedTouches[i];
            var info = {
              x: t.clientX, y: t.clientY,
              t: Date.now(),
              interactive: isInteractive(e.target),
              multi: Object.keys(touchDowns).length > 0 || e.touches.length > 1,
              second: false
            };
            if (info.interactive) noteInteractive();
            // The press that would complete a pair: claim it NOW,
            // at touchstart, before the platform can — preventing
            // the default stops this touch from becoming a scroll of
            // the sheet, a double-tap zoom, or a word selection, any
            // of which cancels the touch and silently eats the
            // gesture. The listener is explicitly non-passive so the
            // preventDefault is honoured. The close itself is still
            // decided at touchend (a drag that starts here must not
            // close anything).
            if (!info.interactive && !info.multi && !suppressed() &&
                isPair(lastTouch, t.clientX, t.clientY, Date.now())) {
              info.second = true;
              if (e.cancelable) e.preventDefault();
            }
            touchDowns[t.identifier] = info;
          }
        }, { passive: false });
        overlayEl.addEventListener("touchend", function (e) {
          for (var i = 0; i < e.changedTouches.length; i++) {
            var t = e.changedTouches[i];
            var info = touchDowns[t.identifier];
            delete touchDowns[t.identifier];
            if (!info || info.multi) continue;
            if (!isOpen()) { lastTouch = null; continue; }
            if (info.interactive) { lastTouch = null; continue; } // judged at press start only
            var moved = Math.hypot(t.clientX - info.x, t.clientY - info.y);
            if (moved > MOVE_MAX || Date.now() - info.t > TAP_MAX_MS) { lastTouch = null; continue; }
            if (info.second) {
              // This tap was claimed at touchstart as the second of
              // a pair and it ended as a real tap: close now, and
              // swallow the trailing click so it cannot land on
              // whatever shows up underneath the closing sheet.
              if (e.cancelable) e.preventDefault();
              reset();
              doClose();
              continue;
            }
            countTap("touch", t.clientX, t.clientY);
          }
        }, { passive: false });
        overlayEl.addEventListener("touchcancel", function (e) {
          for (var i = 0; i < e.changedTouches.length; i++) {
            delete touchDowns[e.changedTouches[i].identifier];
          }
        });
        // Click-pair fallback: every browser/webview synthesizes a
        // click for a mouse click and for a stationary touch tap.
        // Two clicks on non-interactive areas within the same window
        // close through the same closeFn() path. Clicks on the
        // backdrop itself are left to the backdrop handler, which
        // already closes on the first tap.
        overlayEl.addEventListener("click", function (e) {
          if (!isOpen()) { lastClick = null; return; }
          if (e.target === overlayEl) { lastClick = null; return; }
          if (isInteractive(e.target)) { noteInteractive(); return; }
          countTap("click", e.clientX, e.clientY);
        });
        // Mouse double-click fallback (same closeFn path, same
        // interactive-element exclusion); if a pair counter above
        // already closed the overlay this is a no-op.
      overlayEl.addEventListener("dblclick", function (e) {
          if (!isOpen()) return;
          if (isInteractive(e.target)) return;
          if (suppressed()) return; // the pair began on a button — not a close gesture
          reset();
          doClose();
        });
        return reset;
      }
      // Detail sheet: double-tap / double-click to close. closeSheet()
      // calls the returned reset (via window.__resetSheetTapState) so
      // a tap made just before the sheet closed can never pair with a
      // tap on the next sheet.
      window.__resetSheetTapState = setupDoubleTapToClose(overlay, closeSheet);
      // ---------- Status picker ----------
      var statusPicker = document.getElementById("sheetStatusPicker");
      function syncStatusPicker() {
        if (!currentItem) return;
        // Rebuild the sheet's meta line (it carries no status badge
        // any more, so this simply keeps it in step with the item).
        document.getElementById("sheetMeta").innerHTML = sheetMetaHTML(currentItem);
        Array.prototype.forEach.call(statusPicker.querySelectorAll("button"), function (btn) {
          var on = btn.getAttribute("data-status") === currentItem.status;
          btn.setAttribute("aria-pressed", on ? "true" : "false");
          btn.className = on ? statusClass(currentItem.status) : "";
        });
      }
      Array.prototype.forEach.call(statusPicker.querySelectorAll("button"), function (btn) {
        btn.addEventListener("click", function () {
          if (!currentItem) return;
          setStatus(currentItem, btn.getAttribute("data-status"));
          syncStatusPicker();
          render();
        });
      });

      // ---------- Example section + editor ----------
      function refreshExampleSection() {
        var it = currentItem;
        if (!it) return;
        var ew = document.getElementById("sheetExampleWrap");
        if (it.hideExample) {
          // This entry keeps its example inside its steps box — no separate
          // example box or editor in the detail sheet (the user's approved
          // artifact design; the website's forced-visible "নিজের উদাহরণ
          // যুক্ত করুন" editor button is removed — the user's word,
          // 2026-11-30). Saved myExample data in Firestore is untouched;
          // it simply has no editor entry point here, as in the artifact.
          ew.hidden = true;
          document.getElementById("editExampleBtn").hidden = true;
          document.getElementById("exampleEditor").hidden = true;
          return;
        }
        // Batch -65: "নিজের উদাহরণ যোগ করুন" is the owner's
        // editor — public viewers never see it.
        document.getElementById("editExampleBtn").hidden = !canEdit();
        if (it.example) {
          ew.hidden = false;
          document.getElementById("sheetExample").textContent = it.example;
          linkifyEl(document.getElementById("sheetExample"));
          document.getElementById("copyExample").textContent = "উদাহরণ কপি করুন";
        } else {
          ew.hidden = true;
        }
        document.getElementById("editExampleBtn").textContent = stateOf(it).myExample ? "নিজের উদাহরণ সম্পাদনা করুন" : "নিজের উদাহরণ যোগ করুন";
        document.getElementById("exampleEditor").hidden = true;
      }
      document.getElementById("editExampleBtn").addEventListener("click", function () {
        if (!currentItem) return;
        var ed = document.getElementById("exampleEditor");
        var ta = document.getElementById("exampleTextarea");
        ta.value = stateOf(currentItem).myExample || "";
        ed.hidden = false;
        ta.focus();
      });
      document.getElementById("cancelExample").addEventListener("click", function () {
        document.getElementById("exampleEditor").hidden = true;
      });
      document.getElementById("saveExample").addEventListener("click", function () {
        if (!currentItem) return;
        var text = document.getElementById("exampleTextarea").value.trim();
        saveExampleFor(currentItem, text);
        refreshExampleSection();
      });

      document.getElementById("closeSheet").addEventListener("click", closeSheet);
      overlay.addEventListener("click", function (e) {
        if (e.target !== overlay) return;
        // A backdrop tap on the (dimmed) heading's spot = Home,
        // not just close (see clickOnHeadingArea).
        if (clickOnHeadingArea(e)) { goHome(); return; }
        closeSheet();
      });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeSheet(); });
      // ---------- Prompt box copy ----------
      // There is NO box-level "কপি করুন" button under the detail
      // box (above the "Mini-কে বলুন" section) on any card — the
      // user's rule (note 5, 2026-11-29): the button was removed
      // from the sheet entirely. Copying stays available through
      // the per-step কপি buttons inside rich boxes and the plain
      // box's own কপি tool button beside its Prompt button.
      document.getElementById("copyExample").addEventListener("click", function () {
        var btn = this;
        if (!currentItem || !currentItem.example) return;
        function done() { btn.textContent = "কপি হয়েছে ✓"; flashCopyBtn(btn); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(currentItem.example).then(done, function () { fallback(); });
        } else { fallback(); }
        function fallback() {
          var ta = document.createElement("textarea");
          ta.value = currentItem.example;
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); } catch (err) { btn.textContent = "কপি হয়নি — হাতে কপি করুন"; }
          document.body.removeChild(ta);
        }
      });

      // ---------- Toast ----------
      var toastTimer = null;
      function showToast(msg) {
        var el = document.getElementById("toast");
        el.textContent = msg;
        el.hidden = false;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.hidden = true; }, 2200);
      }

      // ---------- Copy feedback flash ----------
      // Momentary background flash on the copy button that was just
      // used (user's two-version rule, 2026-11-29): the .copied-flash
      // CSS paints it white in the dark theme and deep/dark in the
      // light theme, so the success feedback is visible in both.
      function flashCopyBtn(btn) {
        if (!btn || !btn.classList) return;
        btn.classList.add("copied-flash");
        if (btn.__flashTimer) clearTimeout(btn.__flashTimer);
        btn.__flashTimer = setTimeout(function () { btn.classList.remove("copied-flash"); }, 650);
      }

      // ---------- Clipboard ----------
      // প্রম্পট কপির সময় প্রোফাইলের placeholder-গুলোতে (যেমন
      // [নাম], [আপনার নিশ]) প্রোফাইলের মান বসে (batch -42);
      // placeholder না থাকলে লেখা হুবহু কপি হয়।
      function copyTextToClipboard(text, btn) {
        var sub = applyProfilePlaceholders(text);
        text = sub.text;
        function done() {
          showToast(sub.changed ? "প্রম্পট কপি হয়েছে — প্রোফাইলের তথ্য বসানো হয়েছে" : "প্রম্পট কপি হয়েছে");
          flashCopyBtn(btn);
        }
        function fallback() {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); }
          catch (err) { showToast("কপি হয়নি — হাতে কপি করো"); }
          document.body.removeChild(ta);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done, fallback);
        } else { fallback(); }
      }

      // ---------- Per-prompt tools: copy icon + on-demand example icon ----------
      var COPY_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      var IMG_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>';
      var EYE_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
      // Closed-eye (eye-off) icon, the EYE_SVG's counterpart: on the
      // preview cards the coloured "Prompt" button carries an eye
      // icon BEFORE its "Prompt" text, as part of the button itself
      // (user's request, 2026-11-29) — EYE_OFF_SVG (closed eye)
      // while the prompt is hidden, EYE_SVG (open eye) while it is
      // shown.
      var EYE_OFF_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
      // Example-button icons by prompt type (user's rule,
      // 2026-11-30, ported from the Muse page 2026-12-01): a
      // video prompt's উদাহরণ button carries a play icon, a
      // content prompt's carries a note icon; an image prompt
      // keeps IMG_SVG above. Same 15px outline family as the
      // other tool icons.
      var VIDEO_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5l5 2.5-5 2.5z"/></svg>';
      var CONTENT_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9 13h6"/><path d="M9 17h6"/></svg>';
      // Batch -55 (2026-12-02, example-icon fix): the step prompt's
// marked type wins here - a "content" prompt's built example
// used to fall through to the image icon, because this helper
// could never return "content".
// The উদাহরণ button's icon follows the example's type
      // (user's rule, 2026-11-30): a video example gets the video
      // icon, an image example the image icon. A built example
      // that declares its type wins; otherwise the type is
      // inferred from the step heading + prompt text (video
      // keywords → video); the default is image.
      function exampleTypeFor(built, headingText, promptText, markedType) {
        if (markedType === "image" || markedType === "video" || markedType === "content") return markedType;
        if (built && built.type) {
          if (built.type === "content") return "content";
          return built.type === "video" ? "video" : "image";
        }
        var t = ((headingText || "") + " " + (promptText || "")).toLowerCase();
        if (/ভিডিও|রিল|শর্টস|ইউটিউব|video|reel|shorts|youtube/.test(t)) return "video";
        return "image";
      }
      function exampleIconFor(built, headingText, promptText, markedType) {
        var t = exampleTypeFor(built, headingText, promptText, markedType);
        return t === "video" ? VIDEO_SVG : (t === "content" ? CONTENT_SVG : IMG_SVG);
      }
      // Swap a tool button's icon, keeping its current label text.
      function setBtnIcon(btn, svg) {
        var span = btn.querySelector("span");
        var label = span ? span.textContent : btn.textContent;
        btn.innerHTML = svg + "<span>" + esc(label) + "</span>";
      }
      // Prompt types (user's rule, 2026-11-30, ported from the
      // Muse page 2026-12-01): each step prompt is one of three
      // types — "image" (its output is an image), "video" (its
      // output is a video) or "content" (its output is a piece of
      // content — a script, post, caption, letter, calendar,
      // story or similar finished writing). Examples exist ONLY
      // for these three types, and the উদাহরণ button's icon
      // follows the type (image icon, play icon, note icon). A
      // prompt whose output is advice / strategy / analysis / a
      // plan / an audit / an explanation / tutoring interaction,
      // or a meta-prompt that only writes another prompt, is
      // "none": it takes NO example button at all — the button
      // is never created for it. The type is marked in the card
      // data: a data-ptype attribute on the prompt element wins;
      // this map classifies every prompt of every card that has
      // step prompts — one type per step prompt, in order.
      var PROMPT_TYPES = {
        6: ["image", "image", "image", "image", "image"],
        13: ["none", "content", "none"],
        17: ["none"],
        19: ["none"],
        26: ["content", "content", "content", "content"],
        27: ["video"],
        32: ["content", "content"],
        33: ["none"],
        34: ["none", "none"],
        35: ["none", "none", "none", "none", "none", "none", "none", "none"],
        38: ["none", "none", "none", "none", "none", "none", "none", "none"],
        39: ["image", "image", "image", "image", "image", "image", "image", "none"],
        42: ["none"],
        43: ["content", "content"],
        44: ["none", "none", "none"],
        48: ["content"],
        49: ["none", "none", "content", "none", "content", "none", "none"],
        50: ["none", "none", "content", "content", "content", "content"],
        52: ["content", "content", "none"],
        53: ["none", "content"],
        55: ["content", "content", "content", "content", "content", "none", "content", "content"],
        58: ["content", "content"],
        65: ["content", "content", "content", "content", "content", "content"],
        66: ["image", "content"],
        70: ["none", "none", "none", "content", "none", "none", "none", "none"],
        74: ["none", "content", "content", "content", "content", "content", "content", "content"],
        75: ["content", "none", "none", "content", "none", "none", "none", "none", "none"],
        77: ["none"],
        78: ["image", "image", "image", "image", "image", "image", "image", "image", "image"],
        80: ["none", "none", "none", "none", "none", "none", "none", "none"]
      };
      // Built examples, keyed by card id — an ARRAY per card
      // (ported from the Muse page, 2026-12-01), each entry
      // matched against its step's heading text. All live in
      // assets/, hidden until the step's example button is
      // clicked. (Cards 58 and 66 are not on the website yet;
      // their entries stay ready for when those cards arrive.)
      // Entry shape: { match, ts, img, alt } (video examples use
      // `video` instead of `img`). Batch -84 (2026-12-07): an
      // entry may ALSO carry an optional `text` field — the
      // written "বাস্তব উদাহরণ" (worked example) for কনটেন্ট-type
      // prompts, supplied by the fulfilment run and shown under
      // the image in the inline example view. Plain text format:
      // one line per line; lines starting with "• " render as
      // bullet items, other lines as paragraphs (see
      // builtExampleTextHtml). Entries without `text` render
      // exactly as before.
      var BUILT_STEP_EXAMPLES = {
        "6": [
          { match: "প্রোডাক্টের ছবি আপলোড", ts: Date.UTC(2026, 10, 30, 11, 39, 28), img: "assets/example-card6-step2.webp", alt: "ধাপ ২-এর উদাহরণ — দিনের আলোতে তোলা মধুর জারের পরিষ্কার প্রোডাক্ট ছবি" },
          { match: "মেইন হিরো ছবি", ts: Date.UTC(2026, 10, 28, 19, 57, 33), img: "assets/hero-example-brand-poster.jpg", alt: "ধাপ ৩-এর প্রম্পট দিয়ে বানানো মেইন হিরো ছবির উদাহরণ" },
          { match: "কাস্টমার ব্যবহারের সিন", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card6-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — সকালের নাশতার টেবিলে কাস্টমার টোস্টে মধু ঢালছে" },
          { match: "অফারের লেখার জায়গাসহ পোস্টার", ts: Date.UTC(2026, 11, 2, 15, 49, 29), img: "assets/example-card6-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — ডানদিকে বড় মধুর জার, বাঁদিকে অফার-লেখার খালি জায়গা, উৎসবের মুডের পোস্টার" },
          { match: "কোলাজ স্টাইল পোস্টার", ts: Date.UTC(2026, 11, 3, 8, 6, 42), img: "assets/example-card6-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — একই মধুর জারের কোলাজ পোস্টার: মাঝে হিরো শট, হাতে ধরা ক্লোজ-আপ, প্রাকৃতিক উপকরণসহ ফ্ল্যাট লে ও ব্যবহারের ক্লোজ-আপ" }
        ],
        "75": [
          { match: "বিশেষজ্ঞের ভূমিকা", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card75-technique1-v3.webp", alt: "টেকনিক ১-এর নতুন উদাহরণ — হোয়াইটবোর্ডে সেলস ফানেল বোঝাচ্ছেন সিনিয়র মার্কেটিং স্ট্রাটেজিস্ট" },
          { match: "নিজের পছন্দের নমুনা", ts: Date.UTC(2026, 11, 2, 8, 6, 0), img: "assets/example-card75-technique4.webp", alt: "টেকনিক ৪-এর উদাহরণ — হাতে লেখা নমুনা আর ল্যাপটপে নতুন লেখা, রাতের ডেস্ক" }
        ],
        "66": [
          { match: "Whisk", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card66-lifestyle-v2.webp", alt: "ঢাকার ক্যাফেতে ঘড়ি পরা তরুণ — golden hour-এ তোলা লাইফস্টাইল ছবি" }
        ],
        "58": [
          { match: "অডিট prompt", ts: Date.UTC(2026, 10, 30, 15, 15, 26), img: "assets/example-card58-audit.webp", alt: "কন্টেন্ট পারফরম্যান্সের analytics dashboard — কোন পোস্ট ভাইরাল, কোনটা ফ্লপ" }
        ],
        "74": [
          { match: "৩ লাইনের প্রফেশনাল সামারি", ts: Date.UTC(2026, 10, 30, 16, 18, 46), img: "assets/example-card74-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — সিভির উপরের অংশে নাম, পদের নাম ও ৩ লাইনের প্রফেশনাল সামারি" },
          { match: "কোল্ড ইমেইল ও কভার লেটার", ts: Date.UTC(2026, 10, 30, 16, 27, 11), img: "assets/example-card74-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — ১২০ শব্দের কভার লেটারের নমুনা ডকুমেন্ট" },
          { match: "STAR মেথডে উত্তর সাজানো", ts: Date.UTC(2026, 10, 30, 16, 24, 55), img: "assets/example-card74-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — STAR মেথডে (Situation, Task, Action, Result) সাজানো ইন্টারভিউ উত্তরের নমুনা ডকুমেন্ট" },
          { match: "স্যালারি নেগোসিয়েশন স্ক্রিপ্ট", ts: Date.UTC(2026, 10, 30, 16, 27, 10), img: "assets/example-card74-step8.webp", alt: "ধাপ ৮-এর উদাহরণ — বেতন নিয়ে দরকষাকষির স্ক্রিপ্ট ডকুমেন্ট (ফোন কল ও ইমেইল দুটো ভার্সন)" }
        ],
        "78": [
          { match: "Parallel Universe", ts: Date.UTC(2026, 11, 5, 11, 21, 0), img: "assets/example-card78-step1-v3.webp", alt: "ধাপ ১-এর নতুন উদাহরণ — লাইব্রেরিতে একই মুখের ৫ রূপ: বিলিয়নেয়ার, উদ্ভাবক, সামুরাই, নভোচারী, এজেন্ট" },
          { match: "Miniature Empire", ts: Date.UTC(2026, 11, 5, 11, 21, 0), img: "assets/example-card78-step2-v3.webp", alt: "ধাপ ২-এর নতুন উদাহরণ — কাঠের ডেস্কে বসা মানুষের চারপাশে ক্ষুদে 3D ভার্সন: ক্যামেরা, কিবোর্ড, কফির মগে চড়ছে, ব্লুপ্রিন্ট সাজাচ্ছে" },
          { match: "Reality Breaker", ts: Date.UTC(2026, 11, 1, 21, 13, 0), img: "assets/example-card78-step3-v2.webp", alt: "ধাপ ৩-এর উদাহরণ — ভাঙা কাঁচের স্মার্টফোন স্ক্রিন ভেঙে বেরিয়ে আসা মানুষ, চারপাশে রিঅ্যাকশন আইকন" },
          { match: "Living Action Figure", ts: Date.UTC(2026, 11, 1, 21, 13, 0), img: "assets/example-card78-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — লাক্সারি ব্লিস্টার প্যাকেজিংয়ে ডিজিটাল ক্রিয়েটর অ্যাকশন ফিগার, ল্যাপটপ-ফোন-ক্যামেরা-কফি কাপসহ" },
          { match: "Giant in the City", ts: Date.UTC(2026, 11, 1, 21, 13, 0), img: "assets/example-card78-step5-v2.webp", alt: "ধাপ ৫-এর উদাহরণ — ফিউচারিস্টিক শহরের কাঁচের টাওয়ারের মাঝে বসা দৈত্যাকার মানুষ, নিচে হলুদ ট্যাক্সি" },
          { match: "Cartoon Doppelgänger", ts: Date.UTC(2026, 11, 1, 18, 42, 0), img: "assets/example-card78-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — বাস্তব মানুষের পাশে একই পোশাকে তার 3D কার্টুন ভার্সন, কাঁধে হাত রেখে হাসছে" },
          { match: "Time Traveller", ts: Date.UTC(2026, 11, 1, 18, 42, 0), img: "assets/example-card78-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — একই মুখের ৫ যুগ: প্রাচীন রাজা, মধ্যযুগীয় যোদ্ধা, ১৯২০-এর ভদ্রলোক, আধুনিক উদ্যোক্তা ও সাইবারপাঙ্ক লিডার" },
          { match: "Impossible Selfie", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card78-step8-v2.webp", alt: "ধাপ ৮-এর উদাহরণ — মহাকাশ স্টেশনের বাইরে ভাসমান নভোচারীর সেলফি, পেছনে নীল পৃথিবী" },
          { match: "গোপন টিপস", ts: Date.UTC(2026, 11, 1, 23, 16, 0), img: "assets/example-card78-bonus-v3.webp", alt: "বোনাস টিপসের উদাহরণ — সরাসরি আলোয় তোলা পরিষ্কার মুখের পোর্ট্রেট" }
        ],
        "39": [
          { match: "ভাঁজ, ছেঁড়া", ts: Date.UTC(2026, 11, 4, 2, 37, 41), img: "assets/example-card39-step1-v2.webp", alt: "ধাপ ১-এর উদাহরণ — উঠোনে ১৯৮০-র পরিবারের পরিষ্কার ছবি" },
          { match: "সাদা-কালো", ts: Date.UTC(2026, 11, 4, 2, 38, 52), img: "assets/example-card39-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — রঙিন করা পুরনো পারিবারিক ছবি: উঠোনে বাবা-মা ও দুই সন্তান" },
          { match: "Lighting", ts: Date.UTC(2026, 11, 4, 2, 37, 52), img: "assets/example-card39-step5-v2.webp", alt: "ধাপ ৫-এর উদাহরণ — সুষম প্রাকৃতিক আলোয় তোলা ঘরের ভেতরের পারিবারিক ছবি" },
          { match: "Print-ready master", ts: Date.UTC(2026, 11, 4, 2, 38, 3), img: "assets/example-card39-step7-v2.webp", alt: "ধাপ ৭-এর উদাহরণ — ঘরের ভেতরে ফরমাল পারিবারিক পোর্ট্রেট" }
        ],
        "50": [
          { match: "50 Viral Ideas", ts: Date.UTC(2026, 10, 30, 20, 0, 13), img: "assets/example-card50-prompt3.webp", alt: "প্রম্পট ৩-এর উদাহরণ — নোটবুকে ভাইরাল কনটেন্ট আইডিয়ার তালিকা, ফোনে ফেসবুক ফিড" },
          { match: "Reels & Hook", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card50-prompt4-v2.webp", alt: "প্রম্পট ৪-এর উদাহরণ — রিং লাইটের সামনে ফোনে Reels বানাচ্ছেন ক্রিয়েটর, পাশে হুক-মেইন-CTA লেখা নোট ও আচারের জার" },
          { match: "Audit & Rewrite", ts: Date.UTC(2026, 10, 30, 20, 0, 11), img: "assets/example-card50-prompt5.webp", alt: "প্রম্পট ৫-এর উদাহরণ — ফোন ও ল্যাপটপে পোস্ট অডিট ও নতুন করে লেখা" },
          { match: "Content That Converts", ts: Date.UTC(2026, 11, 1, 16, 46, 0), img: "assets/example-card50-prompt6.webp", alt: "প্রম্পট ৬-এর উদাহরণ — ফোনে কাস্টমারের কমেন্ট ও মেসেজ, পাশে নোটবুকে কনটেন্ট আইডিয়া ও মধুর জার" }
        ],
        "26": [
          { match: "High-Retention Viral Specialist", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card26-prompt1-v2.webp", alt: "Prompt ১-এর উদাহরণ — হোম স্টুডিওতে ক্যামেরার দিকে ঝুঁকে হুক রেকর্ড করছেন ক্রিয়েটর, পাশে রিটেনশন গ্রাফ" },
          { match: "Documentary & Suspense", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card26-prompt2-v2.webp", alt: "Prompt ২-এর উদাহরণ — কুয়াশা-ভোরে নদীতে নৌকায় জেলে, ডকুমেন্টারি মুড" },
          { match: "Watch-Time Strategist", ts: Date.UTC(2026, 10, 30, 20, 0, 35), img: "assets/example-card26-prompt3.webp", alt: "Prompt ৩-এর উদাহরণ — রিটেনশন গ্রাফ ও এডিট টাইমলাইনসহ ক্রিয়েটরের ডেস্ক" },
          { match: "Human Psychology & Climax Builder", ts: Date.UTC(2026, 11, 2, 14, 54, 0), img: "assets/example-card26-prompt4.webp", alt: "Prompt ৪-এর উদাহরণ — গোধূলিতে পাহাড়ের চূড়ায় গল্পের ক্লাইম্যাক্সে পৌঁছানো গল্পকার, নিচে শ্রোতারা" }
        ],
        "87": [
          { match: "The Email Master", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card87-step2-v2.webp", alt: "ধাপ ২-এর উদাহরণ — ল্যাপটপে প্রফেশনাল ইমেইল লিখছেন আত্মবিশ্বাসী পেশাজীবী" },
          { match: "The Meeting Intelligence", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card87-step3-v2.webp", alt: "ধাপ ৩-এর উদাহরণ — ল্যাপটপে মিটিং নোটস থেকে সাজানো সিদ্ধান্ত, অ্যাকশন আইটেম ও ডেডলাইনের সারাংশ" },
          { match: "The Excel & Data Expert", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card87-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — ল্যাপটপে সেলস চার্টে লাল বৃত্তে চিহ্নিত অসঙ্গতি দেখছেন পেশাজীবী" },
          { match: "The Work Automator", ts: Date.UTC(2026, 11, 2, 12, 0, 0), img: "assets/example-card87-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — ল্যাপটপে ইমেইল থেকে স্প্রেডশিট, ক্যালেন্ডার ও মেসেজে অটোমেশন ফ্লো" }
        ],
        "96": [
          { match: "প্রতিদিনের ক্যাজুয়াল চ্যাট", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card96-step1-v2.webp", alt: "ধাপ ১-এর উদাহরণ — ক্যাফেতে বসে ক্যাজুয়াল ইংরেজি চ্যাট প্র্যাকটিস করছেন তিনি" },
          { match: "নিজের ভুল ধরার ব্যক্তিগত কোচ", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card96-step2-v2.webp", alt: "ধাপ ২-এর উদাহরণ — ফোনে AI কোচের সঙ্গে ইংরেজি বলার প্র্যাকটিস করছেন তিনি, পাশে ল্যাপটপ" },
          { match: "বিদেশি ক্লায়েন্টের সঙ্গে মিটিং", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card96-step3-v2.webp", alt: "ধাপ ৩-এর উদাহরণ — হেডসেট পরে ল্যাপটপে বিদেশি ক্লায়েন্টের সঙ্গে মিটিং" },
          { match: "চাকরির ইন্টারভিউ / ভাইভা প্র্যাকটিস", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card96-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — অফিসে HR ম্যানেজারের সামনে চাকরির ইন্টারভিউ দিচ্ছেন তিনি" },
          { match: "ফ্রি IELTS স্পিকিং মক টেস্ট", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card96-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — ফোনে AI এক্সামিনারের সঙ্গে IELTS স্পিকিং মক টেস্ট দিচ্ছেন তিনি" },
          { match: "বাংলায় ভেবে অনুবাদ করা বন্ধ করা", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card96-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — খাবারের দোকানে দ্রুত ইংরেজিতে অর্ডার করছেন তিনি" },
          { match: "সাধারণ ইংরেজিকে উন্নত করা", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card96-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — ফোনে ইংরেজি বলার প্র্যাকটিস করছেন তিনি, তিনটি উন্নত সংস্করণের কার্ড সামনে" }
        ],
        "89": [
          { match: "Media Buying Blueprint", ts: Date.UTC(2026, 11, 2, 8, 6, 0), img: "assets/example-card89-mediabuying.webp", alt: "Media Buying Blueprint প্রম্পটের উদাহরণ — অ্যাডস ড্যাশবোর্ড আর বাজেটের নোটবুক" },

          { match: "৫টি ভিন্ন Ad Variation", ts: Date.UTC(2026, 11, 2, 8, 6, 0), img: "assets/example-card89-advariation.webp", alt: "৫টি ভিন্ন Ad Variation প্রম্পটের উদাহরণ — ডেস্কে সাজানো ৫টি আলাদা অ্যাড কনসেপ্ট" }
        ],
        "91": [
          { match: "প্রম্পট", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card91-prompt-v2.webp", alt: "প্রম্পটের উদাহরণ — বাক্সের ভেতর ছোট্ট ঘর, ওপরে দৈত্য — একই মানুষের তিন রূপ" }
        ],
        "100": [
          { match: "ল্যান্ডিং পেজ কপি", ts: Date.UTC(2026, 11, 4, 14, 12, 0), img: "assets/example-card100-step5-v2.webp", alt: "ধাপ ৫-এর নতুন উদাহরণ — ল্যাপটপে ক্যাশ অন ডেলিভারি ব্যাজসহ বাংলাদেশি ই-কমার্স ল্যান্ডিং পেজ, পাশে ফোনে ফেসবুক অ্যাড, ডেস্কে পার্সেল বাক্স" },
          { match: "AI প্রম্পট — পেজ রেস্ট্রিক্টেড হলে রিকভারি ক্যাম্পেইন", ts: Date.UTC(2026, 11, 2, 12, 0, 0), img: "assets/example-card100-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — হাতে ফোনে ব্যাকআপ পেজের পোস্ট, ল্যাপটপে ভাউচারসহ ওয়েবসাইট" }
        ],
        "88": [
          { match: "প্রম্পট", ts: Date.UTC(2026, 11, 2, 10, 5, 0), img: "assets/example-card88-collage.webp", alt: "প্রম্পটের উদাহরণ — ৩×৩ গ্রিডে ৯ প্যানেলের ক্যারেক্টার কোলাজ: সার্ফবোর্ড, পাহাড়, পেপার প্লেন, কফি কাপ, দোলনা, জাগলিং, চ্যাট ইন্টারফেস, ওয়েটলিফটিং, চাঁদ — সব প্যানেলে একই মানুষ, কালো টি-শার্ট আর নীল জিন্স" }
        ],
        "108": [
          { match: "প্রম্পট দিয়ে পুরো এডিট করান", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card108-step2-v2.webp", alt: "ধাপ ২-এর উদাহরণ — ফোনে ৯:১৬ ভার্টিকাল রিল, নিচে বড় বোল্ড সাবটাইটেলসহ তৈরি ভিডিও; পাশে ল্যাপটপে এডিটিং টাইমলাইন" }
        ],
        "34": [
          { match: "Fill-in template — নিজে পূরণ করে ব্যবহার করো", ts: Date.UTC(2026, 11, 4, 8, 13, 0), img: "assets/example-card34-template.webp", alt: "Fill-in template-এর উদাহরণ — ল্যাপটপে CREATE ফ্রেমওয়ার্কের খালি টেমপ্লেট ফরম, পাশে নোটবুক আর কফি" }
        ],
        "116": [
          { match: "প্রতিপক্ষের চোখে প্ল্যান", ts: Date.UTC(2026, 11, 4, 8, 51, 0), img: "assets/example-card116-step1.webp", alt: "ধাপ ১-এর উদাহরণ — লাল চিহ্নে তিনটি দুর্বল জায়গা চিহ্নিত ব্যবসায়িক পরিকল্পনা, ম্যাগনিফাইং গ্লাস আর ল্যাপটপ" },
          { match: "বিশেষজ্ঞ প্যানেল", ts: Date.UTC(2026, 11, 5, 11, 32, 0), img: "assets/example-card116-step2-v2.webp", alt: "ধাপ ২-এর উদাহরণ — বিশেষজ্ঞ প্যানেলে একই মানুষের চারটি রূপ — ডাক্তার, ইঞ্জিনিয়ার, ব্যবসায়ী ও প্রেজেন্টার" },
          { match: "উল্টো দিক থেকে ভাবা", ts: Date.UTC(2026, 11, 4, 8, 51, 0), img: "assets/example-card116-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — সোনালি তারকা লক্ষ্য থেকে নিচে আজকের ৬০ মিনিটের কাজ পর্যন্ত স্টিকি নোটের চেইন" },
          { match: "জ্ঞানের ফাঁক খোঁজা", ts: Date.UTC(2026, 11, 4, 14, 12, 0), img: "assets/example-card116-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — হাতে লেখা নোটে লাল কলমে ফাঁক চিহ্নিত করা, ম্যাগনিফাইং গ্লাস আর লাল প্রশ্নবোধক চিহ্ন" },
          { match: "ব্যর্থতার আগেই ময়নাতদন্ত", ts: Date.UTC(2026, 11, 5, 11, 21, 0), img: "assets/example-card116-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — প্রজেক্ট পোস্ট-মর্টেম রিপোর্ট: ব্যর্থতার ৫টি সম্ভাব্য কারণ, আগাম সতর্ক-সংকেত ও সস্তা সমাধানসহ" },
          { match: "ইন্টারভিউয়ার", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card116-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — কনসালট্যান্টের প্রশ্নের উত্তর দিচ্ছেন তিনি" },
          { match: "সহজ করে বোঝা", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card116-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — খেলনার ব্লক, বই আর জ্বলন্ত বাল্বের তিন ধাপের সিঁড়ি — একই ধারণা তিন স্তরে বোঝানোর উপমা" },
          { match: "সিদ্ধান্তের স্কোরকার্ড", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card116-step8.webp", alt: "ধাপ ৮-এর উদাহরণ — তিনটি বিকল্পের ওজন দেওয়া স্কোরকার্ড টেবিল, বিজয়ী বিকল্প সবুজ চিহ্নে" },
          { match: "এডিটর", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card116-step9.webp", alt: "ধাপ ৯-এর উদাহরণ — লাল কলমে ছোট করা সম্পাদিত খসড়া, পাশে বদলের কারণের নোট" },
          { match: "৮০/২০ শর্টকাট", ts: Date.UTC(2026, 11, 6, 8, 8, 0), img: "assets/example-card116-step10.webp", alt: "ধাপ ১০-এর উদাহরণ — ৩০ দিনের শেখার পরিকল্পনার ক্যালেন্ডার ও অগ্রগতির চার্ট" }
        ],
        "132": [
          { match: "নিজের স্কিল থেকেই লাভজনক আইডিয়া", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card132-step1.webp", alt: "ধাপ ১-এর উদাহরণ — ল্যাপটপের উপরে জ্বলন্ত আইডিয়ার বাল্ব, চারপাশে পাঁচটি আইডিয়া কার্ড" },
          { match: "নতুনদের জন্য সহজ প্রোডাক্ট", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card132-step2.webp", alt: "ধাপ ২-এর উদাহরণ — ল্যাপটপের পাশে চেকলিস্ট, টেমপ্লেট আর ছোট গাইড — প্রথম সহজ প্রোডাক্টের সেট" },
          { match: "নিজের জ্ঞান দিয়ে মিনি কোর্স", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card132-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — ল্যাপটপে পাঁচটি লেসন মডিউল, পাশে নোটবুক আর ক্যামেরা — মিনি কোর্সের কাঠামো" },
          { match: "বানানোর আগেই চাহিদা যাচাই", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card132-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — হাতে ধরা ফোনে সোশ্যাল পোস্ট, চারপাশে হার্ট আর কমেন্টের বুদবুদ — চাহিদা যাচাই" }
        ],
        "134": [
          { match: "প্রম্পটের ভূমিকা", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card134-step1.webp", alt: "ধাপ ১-এর উদাহরণ — জানালার আলোয় ট্রাইপডে ফোন, পাশে তিন প্যানেলের স্টোরিবোর্ড" },
          { match: "ম্যাগনেটিক পজিশনিং", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card134-step2.webp", alt: "ধাপ ২-এর উদাহরণ — সাদা বোর্ডের সামনে একজন, বোর্ডে একটাই জ্বলন্ত তীর — এক লাইনের পজিশনিং" },
          { match: "এভারগ্রিন ভিডিও টপিক", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card134-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — টেবিলে দুই সারিতে সাজানো দশটি ভিডিও টপিক কার্ড" },
          { match: "ভাইরাল রিলস স্ক্রিপ্ট", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card134-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — ট্রাইপডে ফোনে শুটিং, পাশে হুক, মূল ভ্যালু আর শেষের তিনটি স্টোরিবোর্ড ফ্রেম" },
          { match: "মিনিমালিস্ট শুটিং", ts: Date.UTC(2026, 11, 7, 8, 14, 0), img: "assets/example-card134-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — জানালার আলোয় ট্রাইপডে ফোন, পাশে চেকলিস্ট ক্লিপবোর্ড আর রিং লাইট" }
        ],
        "144": [
          { match: "শট ১", ts: Date.UTC(2026, 11, 7, 10, 7, 0), img: "assets/example-card144-step1-v2.webp", alt: "ধাপ ১-এর উদাহরণ — ক্যাফের ফুটপাথে হোঁচট খাওয়া ব্যবহারকারী নিজে, 'NUR' লেখা আইসড কফির কাপ বাতাসে ছিটকে যাচ্ছে" },
          { match: "শট ২", ts: Date.UTC(2026, 11, 7, 10, 15, 0), img: "assets/example-card144-step2.webp", alt: "ধাপ ২-এর উদাহরণ — ক্যাফের পাশের সবুজ ঝোপে পড়ে যাওয়া ব্যবহারকারী নিজে, 'NUR' লেখা আইসড কফির কাপ বাতাসে ভাসছে, রোদে ঝলমলে কফির ফোঁটা আর পাপড়ি উড়ছে" },
          { match: "শট ৩", ts: Date.UTC(2026, 11, 7, 10, 15, 30), img: "assets/example-card144-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — 'NUR' লেখা আইসড কফির কাপ আর সানগ্লাস ক্যামেরার লেন্সের দিকে উড়ে আসছে, লেন্সে কফির ছিটা, ব্যবহারকারী নিজে পেছনে" },
          { match: "লোগোর শর্ত", ts: Date.UTC(2026, 11, 7, 10, 7, 30), img: "assets/example-card144-step4-v2.webp", alt: "ধাপ ৪-এর উদাহরণ — ক্যাফের টেবিলে 'NUR' লেখা স্পষ্ট দেখা যাওয়া আইসড কফির কাপ, অন্য কোনো লোগো বা লেখা নেই" }
        ],
        "151": [
          { match: "পার্সোনাল ব্র্যান্ডিং পোস্টার", ts: Date.UTC(2026, 11, 7, 11, 50, 0), img: "assets/example-card151-step1.webp", alt: "ধাপ ১-এর উদাহরণ — পান্না-সবুজ ফ্রেমে সাদা টার্টলনেক পরা ব্যবহারকারী নিজে, চোখে চশমা, 'NUR Creative Studio' লেবেল আর 'HAPPY NEW YEAR 2027'" },
          { match: "লাইফস্টাইল বিজ্ঞাপন পোস্টার", ts: Date.UTC(2026, 11, 7, 11, 50, 0), img: "assets/example-card151-step2.webp", alt: "ধাপ ২-এর উদাহরণ — ওপর থেকে তোলা, কমলা হুডি পরে সোফায় শোয়া ব্যবহারকারী নিজে, পাশে ল্যাপটপ-ফোন-নোটবুক-হেডফোন, 'HAPPY NEW YEAR 2027' আর 'NUR • 2027'" },
          { match: "ব্র্যান্ড বিজ্ঞাপন পোস্টার", ts: Date.UTC(2026, 11, 8, 8, 15, 0), img: "assets/example-card151-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — সাদা টি-শার্ট পরে ফোন হাতে তিনি, ফোনে সবুজ ড্যাশবোর্ড, পাশে 'HAPPY NEW YEAR — LET'S MAKE 2027 COUNT' আর 'AI Library'" }
        ],
        "159": [
          { match: "ডিজিটাল মার্কেটিং বিজ্ঞাপন পোস্টার", ts: Date.UTC(2026, 11, 9, 8, 10, 0), img: "assets/example-card159-step1-v3.webp", alt: "ধাপ ১-এর উদাহরণ — সবুজ হুডি পরে সার্চ বারের ওপরে বসে ফোন দেখছেন তিনি, পাশে গাছের টব আর সবুজ মগ" },
          { match: "জানুয়ারি মাসের শুভেচ্ছা পোস্টার", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step2.webp", alt: "ধাপ ২-এর উদাহরণ — সাদা শার্ট পরে সাদা চেয়ারে বসে হাসছেন তিনি, পেছনে বিশাল JANUARY লেখা" },
          { match: "উইকএন্ড লাইফস্টাইল পোস্টার", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — গেম কন্ট্রোলার হাতে উইকএন্ড মুডে তিনি, নিচে বিশাল WEEK END লেখা" },
          { match: "২০২৭-এ শেখার সেরা দক্ষতা", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — ল্যাপটপ কোলে নিয়ে ভাবছেন তিনি, পেছনে শেখার দক্ষতার সার্চ-তালিকা" },
          { match: "মোটিভেশনাল পোস্টার", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — সোফায় বসে ল্যাপটপে কাজ করছেন তিনি, ওপরে বিশাল Don't Overthink লেখা" },
          { match: "ক্রিয়েটিভ এজেন্সি পোস্টার", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — নীল বিনব্যাগে বসে ল্যাপটপে কাজ করছেন তিনি, পাশে You Handle The Vision লেখা" },
          { match: "ফিউচারিস্টিক এজেন্সি পোস্টার", ts: Date.UTC(2026, 11, 7, 14, 51, 34), img: "assets/example-card159-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — নীল চেয়ারে বসে তিনি, পেছনে বিশাল 2027 লেখা" }
        ],
        "164": [
          { match: "সান্তা SUV পোস্টার", ts: Date.UTC(2026, 11, 8, 8, 15, 0), img: "assets/example-card164-step1.webp", alt: "ধাপ ১-এর উদাহরণ — লাল সান্তা পোশাকে কালো বিলাসবহুল SUV-এর বনেটে বসে তিনি, পাশে উপহারের লাল ঝোলা, পেছনে 'HAPPY NEW YEAR 2027' আর 'AI Library'" },
          { match: "লাল ফ্যাশন এডিটোরিয়াল", ts: Date.UTC(2026, 11, 8, 8, 15, 0), img: "assets/example-card164-step2.webp", alt: "ধাপ ২-এর উদাহরণ — লাল কোট আর লাল সানগ্লাসে ফ্যাশন এডিটোরিয়াল পোর্ট্রেট, চারপাশে লাল-সাদা রঙের ছিটে, 'HAPPY NEW YEAR 2027' আর 'AI Library'" }
        ],
        "169": [
          { match: "মিনিমালিস্ট মোটিভেশনাল পোস্টার", ts: Date.UTC(2026, 11, 9, 8, 10, 0), img: "assets/example-card169-step1.webp", alt: "ধাপ ১-এর উদাহরণ — কালো পোশাকে সাদা চেয়ারে বসে তিনি, চারপাশে হাতে আঁকা ডুডল আর 'HAPPY NEW YEAR 2027'" },
          { match: "TRENDS লাইফস্টাইল ক্যাম্পেইন", ts: Date.UTC(2026, 11, 9, 8, 10, 0), img: "assets/example-card169-step2.webp", alt: "ধাপ ২-এর উদাহরণ — সাদা টেডি জ্যাকেটে ফিরোজা পেছনে বসে তিনি, পেছনে বিশাল 'TRENDS' আর নিচে '2027'" },
          { match: "জ্যামিতিক ফটো-কোলাজ", ts: Date.UTC(2026, 11, 9, 13, 29, 0), img: "assets/example-card169-step3-v2.webp", alt: "ধাপ ৩-এর উদাহরণ — ধাতব চেয়ারে বসে তিনি, চারপাশে সাতটি ত্রিভুজাকার ছবির জ্যামিতিক কোলাজ, উপরে 'HAPPY NEW YEAR', নিচে বড় '2027'" },
          { match: "প্যারিস স্ট্রিটওয়্যার", ts: Date.UTC(2026, 11, 9, 13, 29, 0), img: "assets/example-card169-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — আইফেল টাওয়ার ও আর্ক দ্য ট্রিয়ম্ফের কোলাজের সামনে কালো-সাদা স্ট্রিটওয়্যারে দাঁড়িয়ে তিনি, পাশে ফ্যাশন ব্যাকপ্যাক, নিচে 'HAPPY NEW YEAR 2027' স্টিকার" },
          { match: "হাউস পার্টি পপ-আর্ট", ts: Date.UTC(2026, 11, 9, 13, 29, 0), img: "assets/example-card169-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — গরম গোলাপি পপ-আর্ট পার্টিতে গোলাপি-বারগান্ডি জ্যাকেটে তিনি, পাশে রেট্রো টিভি আর গোলাপি সোফা, উপরে 'THE HOUSE PARTY' আর 'NEW YEAR 2027'" },
          { match: "অ্যানিমে শহর", ts: Date.UTC(2026, 11, 9, 14, 5, 0), img: "assets/example-card169-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — জাপানি শহরের রাস্তায় নিচু কোণ থেকে অ্যানিমে-স্টাইলে দাঁড়িয়ে তিনি, উপরে বিশাল নীল আকাশ আর '2027' আলোকিত সাইন" },
          { match: "স্কেটবোর্ডিং", ts: Date.UTC(2026, 11, 9, 14, 5, 0), img: "assets/example-card169-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — লংবোর্ডে বসার ভঙ্গিতে স্কেটবোর্ডিং করছেন তিনি, পেছনে গ্রাফিতি দেয়াল আর '2027' ম্যুরাল" },
          { match: "কামব্যাক ক্যাম্পেইন", ts: Date.UTC(2026, 11, 9, 14, 5, 0), img: "assets/example-card169-step8.webp", alt: "ধাপ ৮-এর উদাহরণ — পাহাড়ি দৃশ্যে লাল সিঁড়িতে বসে তিনি, চারপাশে বড় হলুদ হাতে লেখা 'I'M BACK'" },
          { match: "স্নিকার্স বিজ্ঞাপন", ts: Date.UTC(2026, 11, 9, 14, 5, 0), img: "assets/example-card169-step9.webp", alt: "ধাপ ৯-এর উদাহরণ — ক্যামেরার দিকে হেঁটে আসছেন তিনি, সামনে বিশাল লাল-সাদা হাই-টপ স্নিকার্স, পাশে '2027'" },
          { match: "আন্ডারগ্রাউন্ড স্ট্রিটওয়্যার", ts: Date.UTC(2026, 11, 9, 14, 5, 0), img: "assets/example-card169-step10.webp", alt: "ধাপ ১০-এর উদাহরণ — নীল-কালো টেক্সচার পটভূমিতে কালো গ্রাফিক টি-শার্টে বসে তিনি, বিশাল লাল 'NO' আর সাদা 'SIGNAL'" }
        ],
        "163": [
          { match: "BE YOU", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step1.webp", alt: "ধাপ ১-এর উদাহরণ — পাউডার-ব্লু স্টুডিওতে সাদা চেয়ারে বসে তিনি, পেছনে বিশাল 'BE YOU', উপরে 'AI Library' আর 'NEW YEAR EDITION'" },
          { match: "LET'S MAKE IT SIMPLE", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step2.webp", alt: "ধাপ ২-এর উদাহরণ — গাঢ় সবুজ স্টুডিওতে কালো স্টুলে বসে তিনি, উপরে 'LET'S MAKE IT SIMPLE', নিচে 'HAPPY NEW YEAR 2027'" },
          { match: "NEW YEAR / HELLO 2027", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — কমলা এডিটোরিয়াল স্টুডিওতে কমলা ব্লকে বসে তিনি, বামে বিশাল 'NEW YEAR', নিচে 'HELLO 2027'" },
          { match: "রেট্রো ভ্রমণ", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — হলুদ রেট্রো পোস্টারে সানগ্লাস ঠিক করছেন তিনি, পেছনে ফিরোজা ভিনটেজ গাড়ি আর ভ্রমণের ব্যাগ" },
          { match: "হাতে আঁকা শুভেচ্ছা", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — হাতে আঁকা জলরঙের পোর্ট্রেটে হাসছেন তিনি, পেছনে '2027', নিচে 'AI Library' ক্যালিগ্রাফি" },
          { match: "Design That Works", ts: Date.UTC(2026, 11, 9, 16, 50, 0), img: "assets/example-card163-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — অন্ধকার স্টুডিওতে নীল হুডিতে কাঠের চেয়ারে বসে তিনি, পাশে 'Design That Works' আর সার্ভিসের প্যানেল" }
        ],
        "174": [
          { match: "ভিড়ের মধ্যে একা", ts: Date.UTC(2026, 11, 9, 23, 1, 0), img: "assets/example-card174-step1.webp", alt: "ধাপ ১-এর উদাহরণ — মুখ-লুকানো কালো হুড-পরা মানুষের ভিড়ের মাঝে কেন্দ্রে ব্যবহারকারী নিজে, ওপরে রূপালি '2027' আর নিচে 'AI Library'" }
        ],
        "173": [
          { match: "সোনালি ধুলোয় মিলিয়ে যাওয়া", ts: Date.UTC(2026, 11, 11, 20, 56, 0), img: "assets/example-card173-step1.webp", alt: "ধাপ ১-এর উদাহরণ — ক্রিম শার্টে তিনি, শরীর সোনালি ধুলো হয়ে ওপরে '2027' হচ্ছে, নিচে একা কালো জুতো, 'Happy New Year 2027'" },
          { match: "লাল ধোঁয়ায় ভেঙে পড়া", ts: Date.UTC(2026, 11, 11, 20, 56, 0), img: "assets/example-card173-step2.webp", alt: "ধাপ ২-এর উদাহরণ — ধূসর সোয়েটশার্টে তিনি লাল ধোঁয়া আর জ্বলন্ত ছাইয়ে ভেঙে যাচ্ছেন, পেছনে ইট-কংক্রিটের বিশাল লাল '2027'" },
          { match: "শরতের পাতায় মিলিয়ে যাওয়া", ts: Date.UTC(2026, 11, 11, 20, 56, 0), img: "assets/example-card173-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — শরতের শার্টে তিনি জ্বলজ্বলে পাতা আর মেঘে মিলিয়ে যাচ্ছেন, দূরে সাদা ঘুঘু, ওপরে 'Happy New Year 2027'" },
          { match: "কালি আর হাতের লেখায় মিলিয়ে যাওয়া", ts: Date.UTC(2026, 11, 11, 20, 56, 0), img: "assets/example-card173-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — ব্ল্যাক-হোয়াইট পোর্ট্রেটে তিনি সাদা কালি, ধোঁয়া আর হাতে লেখা অক্ষরে ভেঙে যাচ্ছেন, নিচে 'Happy New Year 2027'" },
          { match: "পাখির ঝাঁকে রূপান্তর", ts: Date.UTC(2026, 11, 11, 21, 6, 0), img: "assets/example-card173-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — দুই হাত খোলা তিনি পাখির ঝাঁকে রূপান্তরিত হচ্ছেন, সোনালি মেঘে '2027', নিচে 'Happy New Year 2027'" },
          { match: "ডাবল এক্সপোজারে পাহাড়ি সূর্যাস্ত", ts: Date.UTC(2026, 11, 11, 21, 6, 0), img: "assets/example-card173-step6.webp", alt: "ধাপ ৬-এর উদাহরণ — পাশ থেকে দেখা তাঁর সিলুয়েটে পাহাড়ি সূর্যাস্ত, হ্রদ আর উড়ন্ত পাখির ডাবল এক্সপোজার, নিচে '2027'" },
          { match: "ছায়া-দানব", ts: Date.UTC(2026, 11, 11, 21, 6, 0), img: "assets/example-card173-step7.webp", alt: "ধাপ ৭-এর উদাহরণ — ওপর থেকে কংক্রিটের মেঝেতে দাঁড়ানো তিনি, পেছনে ধারালো নখ আর জ্বলজ্বলে চোখের ছায়া-দানব, পাশে জ্বলজ্বলে '2027'" },
          { match: "ভিড়ের মধ্যে স্থির স্ট্রিট ফ্যাশন", ts: Date.UTC(2026, 11, 11, 21, 6, 0), img: "assets/example-card173-step8.webp", alt: "ধাপ ৮-এর উদাহরণ — কালো জ্যাকেট আর সাদা হুডিতে ঝাপসা ভিড়ের শহরের রাস্তায় স্থির তিনি, ওপরে জ্বলজ্বলে '2027', নিচে 'NEW YEAR NEW JOURNEY'" }
        ],
        "171": [
          { match: "খণ্ডিত ব্ল্যাক-হোয়াইট পোর্ট্রেট", ts: Date.UTC(2026, 11, 11, 21, 16, 0), img: "assets/example-card171-step1.webp", alt: "ধাপ ১-এর উদাহরণ — সাদা পটভূমিতে পাঁচটি উল্লম্ব প্যানেলে খণ্ডিত ব্ল্যাক-হোয়াইট পোর্ট্রেটে তিনি, ডেনিম জ্যাকেট ও সানগ্লাস, অন্ধকার প্যানেলে '2027'" },
          { match: "মেঘের ওপরে উড়ন্ত কার্পেট", ts: Date.UTC(2026, 11, 11, 21, 16, 0), img: "assets/example-card171-step2.webp", alt: "ধাপ ২-এর উদাহরণ — সোনালি সন্ধ্যায় মেঘের সমুদ্রের ওপরে পারস্য কার্পেটে পা মুড়ে বসা তিনি, মেঘে গড়া '2027'" },
          { match: "সৈকতে খবরের কাগজ আর জ্বলন্ত ট্যাংক", ts: Date.UTC(2026, 11, 11, 21, 16, 0), img: "assets/example-card171-step3.webp", alt: "ধাপ ৩-এর উদাহরণ — সৈকতে ক্যাম্পিং চেয়ারে বসে খবরের কাগজ পড়ছেন তিনি, শিরোনামে 'Happy New Year 2027', পেছনে জ্বলন্ত ট্যাংক" },
          { match: "হেলিকপ্টারে ঝুলন্ত ফ্যাশন", ts: Date.UTC(2026, 11, 11, 21, 16, 0), img: "assets/example-card171-step4.webp", alt: "ধাপ ৪-এর উদাহরণ — গ্রামের ওপরে হেলিকপ্টারের স্কিডে এক হাতে ঝুলছেন তিনি, অন্য হাতে ব্রিফকেস, হেলিকপ্টারে '2027'" },
          { match: "আকাশচুম্বী ভবনের মাঝে দৈত্য", ts: Date.UTC(2026, 11, 12, 1, 1, 0), img: "assets/example-card171-step5.webp", alt: "ধাপ ৫-এর উদাহরণ — দুই আকাশচুম্বী কংক্রিট ভবনের মাঝে দৈত্যের মতো তিনি, সানগ্লাস ও বাদামি শার্টে বিশাল হাত ক্যামেরার দিকে বাড়ানো, ভবনের দেয়ালে আলোকিত '2027'" }
        ],
        "146": [
          { match: "মূল দৃশ্য", ts: Date.UTC(2026, 11, 11, 21, 24, 0), img: "assets/example-card146-step1.webp", alt: "ধাপ ১-এর উদাহরণ — এসপ্রেসো মেশিনের নিচে 'AI Library' লেখা দৈত্যাকার কফি মাগে হেলান দেওয়া ক্ষুদে তিনি, সাদা টি-শার্টে 'AI Library'" },
          { match: "কফি, বাষ্প আর আলো", ts: Date.UTC(2026, 11, 11, 21, 24, 0), img: "assets/example-card146-step2.webp", alt: "ধাপ ২-এর উদাহরণ — দৈত্যাকার মাগে কফি ঢালছে এসপ্রেসো মেশিন, উষ্ণ আলোয় বাষ্প উঠছে, পাশে ক্ষুদে তিনি" }
        ],
        "148": [
          { match: "পরিবেশ ও টাইপোগ্রাফি", ts: Date.UTC(2026, 11, 11, 21, 24, 0), img: "assets/example-card148-step2.webp", alt: "ধাপ ২-এর উদাহরণ — সবুজ বোটানিক্যাল পরিবেশে দৈত্যাকার সাদা '2027', সামনে বেঞ্চে সাদা-কালো তিনি" }
        ],
        "149": [
          { match: "আর্ট স্টাইল, রং ও আলো", ts: Date.UTC(2026, 11, 11, 21, 24, 0), img: "assets/example-card149-step2.webp", alt: "ধাপ ২-এর উদাহরণ — ভিনটেজ ইউরোপীয় স্টোরিবুক ইলাস্ট্রেশনে শরতের ব্যালকনিতে তিনি, পাশে সাদা বিড়াল, কমলা পাতা আর সোয়ালো" }
        ]
      };
      // Built examples the reader has undone by deleting their
      // Updates entry (swipe-to-delete, user's rule 2026-11-30),
      // keyed "<cardId>|<built match>": an undone example stops
      // counting as built everywhere — the step's example box
      // returns to its default, example-less state and its
      // button reads "উদাহরণ" again.
      var undoneBuilt = loadStore("library-example-undone-v1");
      if (!undoneBuilt || typeof undoneBuilt !== "object") undoneBuilt = {};
      // Batch -40 (2026-12-02): an undone mark is tied to the
      // VERSION of the built example that was deleted. A delete
      // records the entry's own ts as the mark's value; a mark
      // that arrives from another device through userState
      // carries no version and is stored as 1 (it blocks every
      // version on this device until this device's own fresh
      // request for the step completes). A built entry whose
      // ts DIFFERS from the recorded mark is a NEWER placement
      // by Mini: it replaces the deleted example, the stale
      // mark is dropped (and the drop is mirrored to userState
      // through syncUndoneToState), and the entry counts as
      // built again. Every "is this built example undone?"
      // question goes through this one helper.
      function builtIsUndone(cardId, b) {
        if (!b || !b.match) return false;
        var k = cardId + "|" + b.match;
        var v = undoneBuilt[k];
        if (!v) return false;
        // Batch -41: a mark may be an object { ts, at } — ts is
        // the deleted version's placement moment, at the moment
        // of the delete itself. Older marks are the bare ts
        // number, or 1 when no version was recorded; both keep
        // their meaning here.
        var mts = (v && typeof v === "object") ? (+v.ts || 1) : v;
        if (typeof mts !== "number" || mts === 1) return true;
        if (b.ts && +b.ts !== mts) {
          delete undoneBuilt[k];
          saveStore("library-example-undone-v1", undoneBuilt);
          syncUndoneToState(cardId);
          return false;
        }
        return true;
      }
      // Batch -41: the newest moment an undone mark can prove —
      // the delete moment when it was recorded, else the deleted
      // version's placement moment; 0 when the mark carries no
      // timing at all (the version-less value 1). The adoption
      // guard (builtUndoneForKey) compares a pending document's
      // own moment against this to tell a stale document from a
      // deliberate re-request made after the delete.
      function undoneMarkRef(v) {
        if (!v) return 0;
        if (typeof v === "object") return Math.max(+v.ts || 0, +v.at || 0);
        return (typeof v === "number" && v !== 1) ? v : 0;
      }
      // Background preload (user's request, 2026-11-30): the
      // moment a card's detail view opens, that card's BUILT
      // example images start loading in the background, so by
      // the time "উদাহরণ দেখুন" is tapped the image is usually
      // already in the browser cache. Each image is preloaded
      // once per page session.
      var preloadedExampleImgs = {};
      function preloadBuiltExamples(cardId) {
        var list = BUILT_STEP_EXAMPLES[cardId];
        if (!list) return;
        (Array.isArray(list) ? list : [list]).forEach(function (b) {
          if (!b || !b.img || preloadedExampleImgs[b.img]) return;
          if (builtIsUndone(cardId, b)) return;
          preloadedExampleImgs[b.img] = true;
          var im = new Image();
          im.src = b.img;
        });
      }

      // Load countdown (user's design, 2026-11-30, ported from
      // the Muse page 2026-12-01): while a built example's image
      // is still loading, the caption line above the image
      // carries a small countdown at its straight RIGHT end
      // (.example-load) — the estimated remaining seconds in
      // Bangla numerals, counting down from ~3 (a normal load).
      // The moment the image arrives the countdown disappears;
      // if the load runs past the estimate, the number gives
      // way to "লোড হচ্ছে…" until the image lands. An image that
      // is already cached (preloaded) shows no countdown at all.
      // The optional onReady callback fires at exactly that
      // arrival moment — and ONLY then: callers use it to flip
      // the step's button to "উদাহরণ বন্ধ করুন" (the label must
      // NOT change at the click or while this countdown is
      // still running).
      var EXAMPLE_LOAD_SECONDS = 3;
      // The built example's action button (user's updates,
      // 2026-12-02): the plain "ডিলিট" word is gone, and the
      // ⋮ icon has left the caption line entirely. Tapping a
      // built example's IMAGE opens it large in a popup
      // (openExampleLightbox below), and the ⋮ sits in that
      // popup's top-right corner as a round button in the
      // ★ favourite button's style — present only when the
      // caller hands over an onDelete, i.e. only on a BUILT
      // example, never on a pending/request state. Video
      // examples get neither the popup nor the button.
      // Tapping the icon opens
      // a small popup with three options — শেয়ার, ডাউনলোড,
      // ডিলিট. Share goes through the Web Share API with the
      // example file itself where the browser supports it, and
      // falls back to copying the file's link with a toast;
      // Download saves the asset; Delete is the exact same
      // onDelete undo as before. Only one menu is open at a
      // time, and a tap anywhere outside closes it.
      var EXAMPLE_MENU_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg>';
      function exampleMenuHtml(onDelete) {
        if (!onDelete) return "";
        return '<span class="example-menu-wrap">' +
          '<button type="button" class="example-menu-btn" aria-label="উদাহরণের অপশন" aria-haspopup="true">' + EXAMPLE_MENU_ICON + '</button>' +
          '<span class="example-menu" hidden>' +
          '<button type="button" data-act="share">শেয়ার</button>' +
          '<button type="button" data-act="download">ডাউনলোড</button>' +
          '<button type="button" data-act="delete" class="example-menu-del">ডিলিট</button>' +
          '</span></span>';
      }
      // Smooth open/close (batch -41, user's report, 2026-12-02):
      // the ⋮ menus used to flip the `hidden` attribute with no
      // transition at all, so they popped in and out with a
      // jolt. Now opening clears `hidden` and, after a reflow,
      // adds .menu-open so the CSS transition (fade + slight
      // scale/rise, styles.css) runs; closing removes the class
      // and only sets `hidden` once the fade-out has finished.
      // A menu mid-fade-out counts as closed for the toggle
      // handlers (its _menuClosing flag), and reopening it
      // cancels the pending hide. All existing callers keep
      // working: closeExampleMenus() with no argument still
      // closes every menu, just smoothly now.
      var EXAMPLE_MENU_CLOSE_MS = 170;
      function showExampleMenu(menu) {
        if (!menu) return;
        if (menu._menuCloseTimer) { clearTimeout(menu._menuCloseTimer); menu._menuCloseTimer = null; }
        menu._menuClosing = false;
        if (!menu.hidden && menu.classList.contains("menu-open")) return;
        menu.hidden = false;
        void menu.offsetWidth;
        menu.classList.add("menu-open");
      }
      function hideExampleMenu(menu) {
        if (!menu || menu.hidden) return;
        menu.classList.remove("menu-open");
        if (menu._menuCloseTimer) clearTimeout(menu._menuCloseTimer);
        menu._menuClosing = true;
        menu._menuCloseTimer = setTimeout(function () {
          menu._menuCloseTimer = null;
          menu._menuClosing = false;
          menu.hidden = true;
                }, EXAMPLE_MENU_CLOSE_MS);
      }
      function closeExampleMenus(except) {
        Array.prototype.forEach.call(document.querySelectorAll(".example-menu"), function (m) {
          if (m !== except) hideExampleMenu(m);
        });
      }
      function toggleExampleMenu(menu) {
        if (!menu) return;
        var isOpen = !menu.hidden && !menu._menuClosing;
        closeExampleMenus(menu);
        if (isOpen) hideExampleMenu(menu);
        else showExampleMenu(menu);
      }
      var exampleMenuDocWired = false;
      function wireExampleMenuDoc() {
        if (exampleMenuDocWired) return;
        exampleMenuDocWired = true;
        document.addEventListener("click", function (ev) {
          if (!ev.target || !ev.target.closest || !ev.target.closest(".example-menu-wrap")) closeExampleMenus();
        });
        document.addEventListener("keydown", function (ev) {
          if (ev.key === "Escape") closeExampleMenus();
        });
      }
      function exampleFileName(url) {
        var seg = String(url || "").split("/").pop() || "example";
        try { seg = decodeURIComponent(seg); } catch (e) {}
        return seg;
      }
      function copyExampleLink(url, isVideo) {
        var abs = new URL(url, location.href).href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(abs).then(function () {
            showToast(isVideo ? "ভিডিওর লিংক কপি হয়েছে" : "ছবির লিংক কপি হয়েছে");
          }, function () { showToast("লিংক কপি হয়নি"); });
        } else { showToast("লিংক কপি হয়নি"); }
      }
      function shareBuiltExample(built) {
        var url = built.video || built.img;
        if (!url) return;
        var isVideo = !!(built.video || built.type === "video");
        if (navigator.share && navigator.canShare) {
          fetch(url).then(function (r) { return r.blob(); }).then(function (blob) {
            var mime = blob.type || (isVideo ? "video/mp4" : "image/jpeg");
            var file = new File([blob], exampleFileName(url), { type: mime });
            if (navigator.canShare({ files: [file] })) {
              return navigator.share({ files: [file], title: built.alt || "উদাহরণ" });
            }
            throw new Error("files-share-unsupported");
          }).catch(function (err) {
            if (err && err.name === "AbortError") return;
            copyExampleLink(url, isVideo);
          });
        } else {
          copyExampleLink(url, isVideo);
        }
      }
      function downloadBuiltExample(built) {
        var url = built.video || built.img;
        if (!url) return;
        var a = document.createElement("a");
        a.href = url;
        a.download = exampleFileName(url);
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      function wireExampleMenu(slot, built, onDelete) {
        if (!onDelete) return;
        var wrap = slot.querySelector(".example-menu-wrap");
        if (!wrap) return;
        wireExampleMenuDoc();
        var btn = wrap.querySelector(".example-menu-btn");
        var menu = wrap.querySelector(".example-menu");
        btn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          toggleExampleMenu(menu);
        });
        Array.prototype.forEach.call(menu.querySelectorAll("button[data-act]"), function (b) {
          b.addEventListener("click", function (ev) {
            ev.stopPropagation();
            var act = b.getAttribute("data-act");
            closeExampleMenus();
            if (act === "share") shareBuiltExample(built);
            else if (act === "download") downloadBuiltExample(built);
            else if (act === "delete") onDelete();
          });
        });
      }
      // Built-example image popup (user's update, 2026-12-02):
      // one shared overlay, rebuilt on every open. It holds
      // the large image, a round × at the top-left, and —
      // when an onDelete exists — the ⋮ menu wrap at the
      // top-right, wired by the same wireExampleMenu as
      // before; choosing ডিলিট closes the popup first, then
      // runs the caller's delete. A tap on the dark backdrop
      // or Escape closes the popup.
      var exampleLightboxEl = null;
      function closeExampleLightbox() {
        if (!exampleLightboxEl || exampleLightboxEl.hidden) return;
        exampleLightboxEl.hidden = true;
        exampleLightboxEl.innerHTML = "";
        unlockScroll();
      }
      // Pinch zoom inside the popup (user's report, 2026-12-02):
      // pinching used to zoom the whole PAGE — the browser
      // took the gesture because the popup had no touch
      // handling of its own. Now the gesture belongs to the
      // image alone: the overlay carries touch-action:none
      // (styles.css) plus the handlers below, the page behind
      // stays frozen (the shared scroll lock is held for the
      // popup's lifetime too), and only the img is transformed
      // — the × and ⋮ buttons are its siblings, so they never
      // move and stay tappable. Two fingers pinch (1×–4×), one
      // finger drags the zoomed image, a double-tap toggles
      // 1× ↔ 2× toward the tapped point. State lives here, not
      // on the element, and resets on every open (the img is
      // rebuilt then anyway, so no transform can carry over).
      var lbScale = 1, lbTx = 0, lbTy = 0;
      var lbPinchDist = 0, lbPinchScale = 1;
      var lbPanX = 0, lbPanY = 0, lbPanTx = 0, lbPanTy = 0;
      var lbGestured = false;
      var lbLastTapAt = 0, lbLastTapX = 0, lbLastTapY = 0;
      var lbSuppressClick = false, lbSuppressTimer = null;
      function lbImg() {
        return exampleLightboxEl ? exampleLightboxEl.querySelector(".example-lightbox-box > img") : null;
      }
      function lbApply() {
        var img = lbImg();
        if (!img) return;
        if (lbScale <= 1.001) { lbScale = 1; lbTx = 0; lbTy = 0; }
        img.style.transform = lbScale === 1 ? "" : "translate(" + lbTx + "px, " + lbTy + "px) scale(" + lbScale + ")";
      }
      function lbClampPan() {
        var img = lbImg();
        if (!img) return;
        var mx = (img.offsetWidth || 0) * (lbScale - 1) / 2 + 24;
        var my = (img.offsetHeight || 0) * (lbScale - 1) / 2 + 24;
        if (lbTx > mx) lbTx = mx;
        if (lbTx < -mx) lbTx = -mx;
        if (lbTy > my) lbTy = my;
        if (lbTy < -my) lbTy = -my;
      }
      function lbTouchDist(t) {
        var dx = t[0].clientX - t[1].clientX;
        var dy = t[0].clientY - t[1].clientY;
        return Math.sqrt(dx * dx + dy * dy);
      }
      // A pinch or a pan must never end as a "tap": the click
      // a browser may still synthesise after the gesture is
      // swallowed once, so the backdrop-tap close only ever
      // answers a genuine tap. The flag clears itself shortly
      // after, so a real tap that follows is never eaten.
      function lbSuppressNextClick() {
        lbSuppressClick = true;
        if (lbSuppressTimer) clearTimeout(lbSuppressTimer);
        lbSuppressTimer = setTimeout(function () {
          lbSuppressClick = false;
          lbSuppressTimer = null;
        }, 400);
      }
      // Gestures belong to the image and the backdrop only —
      // never to the × / ⋮ / menu buttons, whose taps must
      // reach their own click handlers untouched.
      function lbInZoomArea(target) {
        if (!target || !target.closest) return false;
        if (target.closest("button") || target.closest(".example-menu-wrap")) return false;
        return target === exampleLightboxEl || target === lbImg();
      }
      function lbTouchStart(ev) {
        if (!lbInZoomArea(ev.target)) return;
        if (ev.touches.length === 2) {
          lbPinchDist = lbTouchDist(ev.touches);
          lbPinchScale = lbScale;
          lbGestured = true;
          ev.preventDefault();
        } else if (ev.touches.length === 1) {
          lbPanX = ev.touches[0].clientX;
          lbPanY = ev.touches[0].clientY;
          lbPanTx = lbTx;
          lbPanTy = lbTy;
          lbGestured = false;
        }
      }
      function lbTouchMove(ev) {
        if (ev.touches.length === 2 && lbPinchDist > 0) {
          ev.preventDefault();
          lbScale = Math.min(4, Math.max(1, lbPinchScale * lbTouchDist(ev.touches) / lbPinchDist));
          lbClampPan();
          lbApply();
        } else if (ev.touches.length === 1 && lbScale > 1 && lbInZoomArea(ev.target)) {
          var dx = ev.touches[0].clientX - lbPanX;
          var dy = ev.touches[0].clientY - lbPanY;
          if (!lbGestured && Math.abs(dx) + Math.abs(dy) < 5) return;
          lbGestured = true;
          ev.preventDefault();
          lbTx = lbPanTx + dx;
          lbTy = lbPanTy + dy;
          lbClampPan();
          lbApply();
        }
      }
      function lbTouchEnd(ev) {
        if (ev.touches.length === 1) {
          // One finger lifted off a pinch: re-anchor the pan
          // to the remaining finger so the image does not
          // jump, and keep the sequence marked as a gesture.
          lbPinchDist = 0;
          lbPanX = ev.touches[0].clientX;
          lbPanY = ev.touches[0].clientY;
          lbPanTx = lbTx;
          lbPanTy = lbTy;
          lbGestured = true;
          return;
        }
        if (ev.touches.length > 0) return;
        var wasPinch = lbPinchDist > 0;
        lbPinchDist = 0;
        if (wasPinch || lbGestured) {
          lbGestured = false;
          lbSuppressNextClick();
          return;
        }
        // A plain tap: only a double-tap ON THE IMAGE toggles
        // zoom. Taps anywhere else just reset the pairing, so
        // a backdrop tap can never pair with an image tap.
        var img = lbImg();
        if (!img || ev.target !== img || !ev.changedTouches || ev.changedTouches.length !== 1) {
          lbLastTapAt = 0;
          return;
        }
        var t = ev.changedTouches[0];
        var now = Date.now();
        if (now - lbLastTapAt < 300 && Math.abs(t.clientX - lbLastTapX) < 40 && Math.abs(t.clientY - lbLastTapY) < 40) {
          lbLastTapAt = 0;
          if (lbScale > 1) {
            lbScale = 1;
            lbTx = 0;
            lbTy = 0;
          } else {
            var r = img.getBoundingClientRect();
            lbScale = 2;
            lbTx = r.left + r.width / 2 - t.clientX;
            lbTy = r.top + r.height / 2 - t.clientY;
            lbClampPan();
          }
          lbApply();
          lbSuppressNextClick();
        } else {
          lbLastTapAt = now;
          lbLastTapX = t.clientX;
          lbLastTapY = t.clientY;
        }
      }
      function openExampleLightbox(built, onDelete) {
        if (!exampleLightboxEl) {
          exampleLightboxEl = document.createElement("div");
          exampleLightboxEl.className = "example-lightbox";
          exampleLightboxEl.setAttribute("role", "dialog");
          exampleLightboxEl.setAttribute("aria-modal", "true");
          exampleLightboxEl.hidden = true;
          document.body.appendChild(exampleLightboxEl);
          exampleLightboxEl.addEventListener("click", function (ev) {
            if (lbSuppressClick) {
              lbSuppressClick = false;
              if (lbSuppressTimer) { clearTimeout(lbSuppressTimer); lbSuppressTimer = null; }
            return;
            }
            if (ev.target === exampleLightboxEl) closeExampleLightbox();
          });
          exampleLightboxEl.addEventListener("touchstart", lbTouchStart, { passive: false });
          exampleLightboxEl.addEventListener("touchmove", lbTouchMove, { passive: false });
          exampleLightboxEl.addEventListener("touchend", lbTouchEnd, { passive: false });
          exampleLightboxEl.addEventListener("touchcancel", lbTouchEnd, { passive: false });
          // iOS Safari's own pinch gesture event: blocking it
          // keeps the browser from page-zooming over the popup.
          exampleLightboxEl.addEventListener("gesturestart", function (ev) { ev.preventDefault(); });
                document.addEventListener("keydown", function (ev) {
            if (ev.key === "Escape" && !exampleLightboxEl.hidden) closeExampleLightbox();
          });
        }
        closeExampleMenus();
        var wasHidden = exampleLightboxEl.hidden;
        exampleLightboxEl.innerHTML =
          '<div class="example-lightbox-box">' +
          '<img src="' + built.img + '" alt="' + esc(built.alt || "") + '">' +
          '<button type="button" class="example-lightbox-close" aria-label="বন্ধ করুন">×</button>' +
          exampleMenuHtml(onDelete) +
          "</div>";
        exampleLightboxEl.hidden = false;
        if (wasHidden) lockScroll();
        lbScale = 1;
        lbTx = 0;
        lbTy = 0;
        lbPinchDist = 0;
        lbGestured = false;
        lbLastTapAt = 0;
        exampleLightboxEl.querySelector(".example-lightbox-close").addEventListener("click", function () { closeExampleLightbox(); });
        if (onDelete) {
          wireExampleMenu(exampleLightboxEl, built, function () { closeExampleLightbox(); onDelete(); });
        }
      }
      // Batch -84 (2026-12-07): the written "বাস্তব উদাহরণ" block
      // of a built example (see the `text` field documented at
      // BUILT_STEP_EXAMPLES). Lines starting with "• " become
      // bullet items in a .step-list, other non-empty lines
      // become paragraphs — the same look as the detail body's
      // real-example sections (.step-sec). No `text` on the
      // entry → empty string, and the example renders exactly
      // as before this batch.
      function builtExampleTextHtml(built) {
        if (!built || !built.text) return "";
        var lines = String(built.text).split(/\r?\n/);
        var html = "";
        var inList = false;
        lines.forEach(function (raw) {
          var line = raw.replace(/^\s+|\s+$/g, "");
          if (line.indexOf("• ") === 0 || line === "•") {
            if (!inList) { html += '<ul class="step-list">'; inList = true; }
            html += "<li>" + esc(line.replace(/^•\s*/, "")) + "</li>";
          } else {
            if (inList) { html += "</ul>"; inList = false; }
            if (line) html += "<p>" + esc(line) + "</p>";
          }
        });
        if (inList) html += "</ul>";
        if (!html) return "";
        return '<div class="example-real"><h4>বাস্তব উদাহরণ</h4>' + html + "</div>";
      }
      function showBuiltExample(slot, built, onReady, onDelete) {
        // Creation time (user's flow, 2026-12-01): caption line
        // first, then the image, then — BELOW the image, on the
        // left — "তৈরির সময় · তারিখ · সময়" in small text when
        // the fulfilment time is recorded (built.ts); only the
        // words "তৈরির সময়" are green, the date and time stay
        // muted (2026-12-02). The same form as the উদাহরণ tab's
        // done entries. Examples with no recorded time show no
        // time line.
        var timeLine = built.ts ? '<p class="example-time-line"><span class="done-word">তৈরির সময়</span> · ' + esc(bnDateTime(built.ts)) + "</p>" : "";
        // Batch -84: the optional written "বাস্তব উদাহরণ" block
        // sits BELOW the image/video and ABOVE the time line —
        // the time line stays the last element of the example.
        var textHtml = builtExampleTextHtml(built);
        if (built.video || built.type === "video") {
          // Video examples: the player exactly as before —
          // no caption-line menu, no image popup (user's
          // update, 2026-12-02).
          slot.innerHTML = '<p class="example-cap"><span>প্রম্পট দিয়ে বানানো</span></p>' +
            '<video controls preload="metadata" src="' + built.video + '" aria-label="' + esc(built.alt || "") + '"></video>' + textHtml + timeLine;
          slot.hidden = false;
          if (onReady) onReady();
          return;
        }
        // Batch -54 (2026-12-02, ছবি-ঝলকানি ফিক্স): এই স্লটে
        // হুবহু এই ছবিটাই যদি ইতিমধ্যে বসে থাকে, স্লট আবার
        // বানাবে না — নতুন <img> মানেই লোড হওয়া ছবি ফাঁকা
        // হয়ে যাওয়া আর লোড-কাউন্টডাউন নতুন করে শুরু।
        // ছবিটা এসে গিয়ে থাকলে onReady তখনই চলবে (বাটনের
        // লেবেল বদলানোর নিয়ম আগের মতোই — ছবি আসার পরেই);
        // এখনো লোড হতে থাকলে আগের ডাকের finishLoad-ই
        // onReady চালাবে।
        var existingImg = slot.querySelector("img");
        if (slot._builtSrc === built.img && slot._builtText === (built.text || "") && existingImg) {
          if (existingImg.complete && existingImg.naturalWidth > 0 && onReady) onReady();
          return;
        }
        slot._builtSrc = built.img;
        slot._builtText = built.text || "";
        if (slot._loadTimer) { clearInterval(slot._loadTimer); slot._loadTimer = null; }
        slot.innerHTML = '<p class="example-cap"><span>প্রম্পট দিয়ে বানানো</span><span class="example-load" hidden></span></p>';
        var loadEl = slot.querySelector(".example-load");
        var img = document.createElement("img");
        img.alt = built.alt;
        img.setAttribute("loading", "lazy");
        var done = false;
        var tp = null;
        var txp = null;
        function finishLoad() {
          if (done) return;
          done = true;
          if (slot._loadTimer) { clearInterval(slot._loadTimer); slot._loadTimer = null; }
          if (loadEl) loadEl.hidden = true;
          // Only once the image has actually arrived does it
          // become tappable: a tap opens the big popup that
          // carries the ⋮ menu (user's update, 2026-12-02).
          img.classList.add("example-zoomable");
          img.addEventListener("click", function () { openExampleLightbox(built, onDelete); });
          // The creation-time line is revealed WITH the image,
          // at this same arrival moment — never before it
          // (user's rule, 2026-12-01).
          if (tp) tp.hidden = false;
          // Batch -84: the written example text is revealed at
          // the same arrival moment, together with the image.
          if (txp) txp.hidden = false;
          if (onReady) onReady();
        }
        img.addEventListener("load", finishLoad);
        img.addEventListener("error", finishLoad);
        slot.appendChild(img);
        if (textHtml) {
          // Batch -84: written "বাস্তব উদাহরণ" block — appended
          // after the image and before the time line, hidden
          // until the image arrives (finishLoad reveals it).
          txp = document.createElement("div");
          txp.innerHTML = textHtml;
          txp.hidden = true;
          slot.appendChild(txp);
        }
        if (built.ts) {
          tp = document.createElement("p");
          tp.className = "example-time-line";
          tp.innerHTML = '<span class="done-word">তৈরির সময়</span> · ' + esc(bnDateTime(built.ts));
          tp.hidden = true;
          slot.appendChild(tp);
        }
        slot.hidden = false;
        img.src = built.img;
        if (img.complete && img.naturalWidth > 0) { finishLoad(); return; }
        var left = EXAMPLE_LOAD_SECONDS;
        if (loadEl) { loadEl.hidden = false; loadEl.textContent = bnNum(left) + " সেকেন্ড"; }
        slot._loadTimer = setInterval(function () {
          if (!loadEl || !document.contains(loadEl)) {
            clearInterval(slot._loadTimer); slot._loadTimer = null; return;
          }
          left -= 1;
          if (left <= 0) {
            loadEl.textContent = "লোড হচ্ছে…";
            clearInterval(slot._loadTimer); slot._loadTimer = null;
          } else {
            loadEl.textContent = bnNum(left) + " সেকেন্ড";
          }
        }, 1000);
      }
      // A card-level example Mini added (plain text, from the card's
      // own example field): shown in the same slot, under the buttons.
      function showTextExample(slot, text) {
        slot.innerHTML = '<p class="example-cap">উদাহরণ — Mini যোগ করেছে</p>' +
          '<p class="example-text">' + esc(text).replace(/\n/g, "<br>") + '</p>';
        slot.hidden = false;
      }
      // Mirror one card's example requests into userState (Firestore
      // when the owner is signed in) through the existing persistState
      // adapter — the card's request keys are saved as one array, so
      // a cancelled request disappears from the saved list too.
      function syncExampleRequestToState(key) {
        // Batch -61: AI switch OFF — the exampleRequestKeys
        // mirror is part of example sync, so it is not written;
        // the request stays in the local store only.
        if (!aiExamplesOn) return;
        var cardId = String(key).split(":")[0];
        var keys = Object.keys(exampleRequests).filter(function (k) {
          return String(k).split(":")[0] === cardId;
        });
        persistState(cardId, { exampleRequestKeys: keys });
      }
      // Mirror one card's undone (deleted) built examples into
      // userState (batch -38, 2026-12-02): the built examples
      // themselves are baked into this file for every device,
      // but a DELETE used to live only in this device's
      // localStorage (library-example-undone-v1) — delete on the
      // desktop and the phone kept showing the example, while
      // the desktop treated the step as never-built and could
      // turn a later tap into a brand-new request. The card's
      // undone match strings now ride in its userState document
      // as `undoneExamples`, the same per-card array pattern as
      // exampleRequestKeys above; the read-back merge is
      // __applyUndoneExamples (beside the adopt flow below).
      // Called from every place undoneBuilt changes.
      function syncUndoneToState(cardId) {
        var prefix = String(cardId) + "|";
        var entries = Object.keys(undoneBuilt).filter(function (k) {
          return k.indexOf(prefix) === 0;
        }).map(function (k) {
          var v = undoneBuilt[k];
          // Batch -41: each entry carries the deleted version's
          // ts AND the delete moment, not just the match string —
          // the receiving device's mark then stays version-aware
          // (batch -40) and its adoption guard can tell a stale
          // pending document from a deliberate re-request.
          // Legacy string entries already stored in userState
          // are still understood on read (__applyUndoneExamples).
          if (v && typeof v === "object") return { m: k.slice(prefix.length), ts: +v.ts || 1, at: +v.at || 0 };
          return { m: k.slice(prefix.length), ts: (typeof v === "number" ? v : 1), at: 0 };
        });
        persistState(cardId, { undoneExamples: entries });
      }
      // ---------- Example requests → Firestore (user's rule,
      // 2026-11-30): besides the local store + userState mirror
      // above, a request is ALSO written as a document in the
      // Firestore collection `exampleRequests` (cardId, promptKey,
      // heading, requestedAt, status "pending"), so Mini can pick
      // it up without the user sending a chat message. The write
      // is attempted only when the owner is signed in; ANY failure
      // (Firebase absent, signed out, or the collection's security
      // rule not published yet) leaves the existing local behaviour
      // exactly as it was. Cancelling a request marks its document
      // "cancelled"; a fulfilled one is marked "done" by the
      // completion check below. ----------
      var exampleRequestDocs = loadStore("library-example-request-docs-v1");
      function setExampleRequestDocStatus(key, status) {
        var docId = exampleRequestDocs[key];
        if (!docId) return;
        delete exampleRequestDocs[key];
        saveStore("library-example-request-docs-v1", exampleRequestDocs);
        // Batch -61: AI switch OFF — no example-related
        // Firestore writes; the local doc map above is still
        // cleaned so nothing stale is sent if the switch
        // comes back on.
        if (!aiExamplesOn) return;
        if (!fb || !fb.isOwner || !fb.fns.updateDoc) return;
        var f = fb.fns;
        f.updateDoc(f.doc(fb.db, "exampleRequests", docId), { status: status })
          .catch(function (e) { console.warn("exampleRequests status বদলায়নি:", e); });
      }
      function sendExampleRequest(key, headingText) {
        // Batch -61: AI switch OFF — the request stays in the
        // local pending store only; nothing is written to
        // Firestore until the switch is turned on.
        if (!aiExamplesOn) return;
        if (!fb || !fb.isOwner) return; // local behaviour only, as before
        if (exampleRequestDocs[key]) { showToast("অনুরোধ পাঠানো হয়েছে"); return; }
        var parts = String(key).split(":");
        var f = fb.fns;
        f.addDoc(f.collection(fb.db, "exampleRequests"), {
          cardId: parts[0],
          promptKey: parts.slice(1).join(":"),
          heading: headingText || "",
          requestedAt: f.serverTimestamp(),
          status: "pending"
        }).then(function (ref) {
          exampleRequestDocs[key] = ref.id;
          saveStore("library-example-request-docs-v1", exampleRequestDocs);
          showToast("অনুরোধ পাঠানো হয়েছে");
        }).catch(function (e) {
          console.warn("exampleRequests লেখা যায়নি:", e);
          showToast("অনুরোধ পাঠানো যায়নি — এই ডিভাইসে রাখা হয়েছে");
        });
      }
      // ---------- Example-request completion (user's rule,
      // 2026-11-30): when a requested example now EXISTS — a built
      // step example matching the requested heading, a card-level
      // example for a ":box" request, or a Firestore request
      // document Mini marked "done" — the request is cleared and
      // the user is told ONCE with the toast
      // "উদাহরণ তৈরি হয়ে গেছে". Runs at load, after the
      // Firestore userState sync, and when Mini's "done" documents
      // arrive. ----------
      var fsDoneRequests = {};
      function builtForRequestKey(key) {
        var parts = String(key).split(":");
        var cid = parts[0], pk = parts.slice(1).join(":");
        var it = null;
        ITEMS.forEach(function (x) { if (String(x.id) === cid) it = x; });
        if (!it) return null;
        if (pk === "box") return it.example ? { text: it.example } : null;
        var list = BUILT_STEP_EXAMPLES[it.id];
                if (!list) return null;
        list = Array.isArray(list) ? list : [list];
        var meta = stepMetaForKey(key);
        var heading = (meta && meta.match) || "";
        if (!heading) {
          var rec = exampleRequests[key];
          heading = (rec && typeof rec === "object") ? (rec.heading || "") : "";
        }
        for (var i = 0; i < list.length; i++) {
          if (builtIsUndone(it.id, list[i])) continue;
          if (heading && heading.indexOf(list[i].match) !== -1) return list[i];
        }
        return null;
      }
      // True when the step behind a request key HAS a built
      // example on record but every matching one is undone
      // (deleted) on this device (batch -38) — such a step must
      // not (re)gain a pending countdown from a stale pending
      // document adopted from another device.
      // Batch -41 (user's live report, 2026-12-02): batch -38's
      // guard also blocked a LEGITIMATE re-request — the user
      // deleted a step's example on the phone, pressed উদাহরণ
      // again (a brand-new pending document, created AFTER the
      // delete), and the desktop refused to adopt it because
      // the synced undone mark made the step "undone" there.
      // The guard now takes the document's own moment (reqTs):
      // a document created after BOTH the deleted version's
      // placement and the delete itself is a deliberate
      // re-request and is NOT blocked; only a document from
      // before that moment is the stale one batch -38 meant to
      // stop. No document moment keeps the old block behaviour.
      function builtUndoneForKey(key, reqTs) {
        var parts = String(key).split(":");
        var cid = parts[0], pk = parts.slice(1).join(":");
        if (pk === "box") return false;
        var list = BUILT_STEP_EXAMPLES[cid];
        if (!list) return false;
        var meta = stepMetaForKey(key);
        var heading = (meta && meta.match) || "";
        if (!heading) return false;
        list = Array.isArray(list) ? list : [list];
        var found = false;
        for (var i = 0; i < list.length; i++) {
          if (heading.indexOf(list[i].match) === -1) continue;
          found = true;
          if (!builtIsUndone(cid, list[i])) return false;
        }
        if (!found) return false;
        if (reqTs && isFinite(reqTs) && reqTs > 0) {
          var provablyNew = true;
          for (var j = 0; j < list.length; j++) {
            if (heading.indexOf(list[j].match) === -1) continue;
            var ref = Math.max(undoneMarkRef(undoneBuilt[cid + "|" + list[j].match]), +list[j].ts || 0);
            if (!ref || !(reqTs > ref)) { provablyNew = false; break; }
          }
          if (provablyNew) return false;
        }
        return true;
      }
      // Batch -40 (2026-12-02): fsDoneRequests maps a request
      // key to the NEWEST requestedAt (millis) among its
      // Firestore documents Mini marked "done" — NOT a bare
      // boolean. A done document only completes a local request
      // when it belongs to that request's own moment: a step
      // that was built once, deleted, and then deliberately
      // re-requested carries an old done document from the
      // FIRST build, and that stale document used to clear the
      // brand-new request instantly (no countdown, no new
      // image — the deleted example simply came back). A done
      // moment older than the request's own moment (beyond a
      // 5-minute slack for device-clock skew; an adopted
      // request's moment IS its document's moment, so it always
      // matches) never completes it. No moment on either side
      // keeps the old behaviour.
      function fsDoneCoversRequest(key) {
        if (!fsDoneRequests || !(key in fsDoneRequests)) return false;
        var doneTs = fsDoneRequests[key];
        if (doneTs === true) return true;
        doneTs = +doneTs || 0;
        if (!doneTs) return true;
        var reqTs = 0;
        try { reqTs = tsOfRequest(key) || 0; } catch (e) {}
        if (!reqTs) return true;
        return doneTs >= reqTs - 300000;
      }
      // Batch -40: when Mini's "done" for a request is what
      // completes it (fsDoneCoversRequest), the step's undone
      // marks retire with it: Mini has just placed a NEW image
      // for this very request, and a deleted older version
      // must not keep the new one hidden — least of all the
      // version-less (value 1) marks written before marks
      // carried a ts, which no ts comparison can retire. Only
      // the fsDone path clears marks; a completion through
      // builtForRequestKey means the visible built example
      // itself satisfied the request, so nothing was deleted-
      // and-replaced and no mark is touched.
      function clearUndoneForRequestKey(key) {
        var parts = String(key).split(":");
        var cid = parts[0];
        if (parts.slice(1).join(":") === "box") return;
        var list = BUILT_STEP_EXAMPLES[cid];
        if (!list) return;
        var meta = stepMetaForKey(key);
        var heading = (meta && meta.match) || "";
        if (!heading) {
          var rec = exampleRequests[key];
          heading = (rec && typeof rec === "object") ? (rec.heading || "") : "";
        }
        if (!heading) return;
        var changed = false;
        (Array.isArray(list) ? list : [list]).forEach(function (b) {
          var k = cid + "|" + b.match;
          if (undoneBuilt[k] && heading.indexOf(b.match) !== -1) { delete undoneBuilt[k]; changed = true; }
        });
        if (changed) {
          saveStore("library-example-undone-v1", undoneBuilt);
          syncUndoneToState(cid);
        }
      }
      function checkExampleRequestsDone() {
        var doneKeys = [];
        var fsDoneKeys = {};
        Object.keys(exampleRequests).forEach(function (key) {
          if (builtForRequestKey(key)) doneKeys.push(key);
          else if (fsDoneCoversRequest(key)) { doneKeys.push(key); fsDoneKeys[key] = true; }
        });
        if (!doneKeys.length) return;
        var cardsTouched = {};
        doneKeys.forEach(function (key) {
          if (fsDoneKeys[key]) clearUndoneForRequestKey(key);
          markUpdateBuilt(key);
          delete exampleRequests[key];
          setExampleRequestDocStatus(key, "done");
          cardsTouched[String(key).split(":")[0]] = true;
        });
        saveStore("library-example-requests-v1", exampleRequests);
        Object.keys(cardsTouched).forEach(function (cid) {
          syncExampleRequestToState(cid + ":sync");
        });
        showToast("উদাহরণ তৈরি হয়ে গেছে");
      }
      window.__checkExampleRequestsDone = checkExampleRequestsDone;
      window.__setFsDoneRequests = function (map) {
        fsDoneRequests = map || {};
        checkExampleRequestsDone();
        // Batch -52: devices that never held a done request
        // locally still gain its completed entry from the
        // shared done map (see ensureDoneEntries below).
        ensureDoneEntries(fsDoneRequests);
      };
      // ---------- Pending-request adoption (batch -36,
      // 2026-12-02): a request's Firestore document is written
      // by whichever device asked, but the pending DISPLAY used
      // to live only in that device's local store — a request
      // made on the desktop never showed its countdown on the
      // phone. The owner sign-in read of the `exampleRequests`
      // collection (initFirebase below) now also hands every
      // "pending" document here, and each one this device does
      // not already track is ADOPTED: a local record is created
      // from the document itself — heading from the document,
      // request moment from its server timestamp — and the
      // document's id is registered in exampleRequestDocs, so
      // cancelling here marks THAT document "cancelled" and no
      // duplicate document is ever written for the same key.
      // The countdown's total length needs no adopting: it is
      // waitMsForKey(key) — the same per-step STEP_WAIT_MS
      // estimate (FALLBACK_WAIT_MS when a key has none) the
      // requesting device counts with — so from the same start
      // moment both devices show the same remaining time, digit
      // for digit. A record restored from userState as a plain
      // `true` (no moment — it read as time-up) is UPGRADED in
      // place to the document's real moment; a record already
      // carrying its own moment is never touched. Signed out,
      // or the read failed: this simply never runs and the
      // local behaviour is exactly as before.
      window.__adoptFsPendingRequests = function (list) {
        var changedReq = false, changedDocs = false;
        var touchedCards = {};
        // Batch -41: several pending documents can exist for
        // one key — a stale one from before a delete plus the
        // deliberate re-request made after it. Only the NEWEST
        // document per key is considered below; letting
        // snapshot order decide could pick the stale one and
        // block (or adopt) the wrong document.
        var byKey = {};
        (list || []).forEach(function (p) {
          if (!p || !p.key || !p.docId) return;
          var cur = byKey[p.key];
          if (!cur || (+p.ts || 0) >= (+cur.ts || 0)) byKey[p.key] = p;
        });
        Object.keys(byKey).forEach(function (key) {
          var p = byKey[key];
          // Batch -38: a step whose built example was DELETED
          // on this device never adopts a STALE pending
          // document — its countdown must not resurrect here
          // for an example this device deliberately removed.
          // The document itself is left alone (the requesting
          // device's own flow resolves it), and no document id
          // is registered, so a later deliberate press here is
          // free to act on its own. Batch -41: a document
          // created after the delete is a deliberate re-request
          // and DOES adopt (builtUndoneForKey with the
          // document's own moment decides which is which).
          if (!exampleRequests[p.key] && builtUndoneForKey(p.key, p.ts)) return;
          // Batch -39: a request for a card DELETED on this
          // device is never adopted either — the card is gone,
          // its countdown must not appear, and the deleting
          // device's sweep cancels the document itself.
          if (deletedCards[String(p.key).split(":")[0]]) return;
          if (exampleRequestDocs[p.key] !== p.docId) {
            exampleRequestDocs[p.key] = p.docId;
            changedDocs = true;
          }
          var rec = exampleRequests[p.key];
          var docTs = (typeof p.ts === "number" && isFinite(p.ts) && p.ts > 0) ? p.ts : 0;
          if (!rec) {
            exampleRequests[p.key] = { heading: p.heading || "", ts: docTs };
            changedReq = true;
            touchedCards[String(p.key).split(":")[0]] = true;
          } else if (docTs && !tsOfRequest(p.key)) {
            var oldHeading = (rec && typeof rec === "object") ? (rec.heading || "") : "";
            exampleRequests[p.key] = { heading: oldHeading || p.heading || "", ts: docTs };
            changedReq = true;
            touchedCards[String(p.key).split(":")[0]] = true;
          }
        });
        if (changedDocs) saveStore("library-example-request-docs-v1", exampleRequestDocs);
        if (!changedReq) return;
        saveStore("library-example-requests-v1", exampleRequests);
        Object.keys(touchedCards).forEach(function (cid) { syncExampleRequestToState(cid + ":sync"); });
        if (window.__syncUpdateEntries) window.__syncUpdateEntries();
        checkExampleRequestsDone();
      };
      // ---------- Cross-device cancel (batch -38, 2026-12-02):
      // a request cancelled on one device marks its Firestore
      // document "cancelled", but a device that had ADOPTED the
      // request (-36) kept its countdown — the sign-in read only
      // ever looked at "done" documents. The read now also hands
      // the cancelled documents here, and a local pending record
      // is dropped ONLY when its registered document id is
      // exactly the cancelled one: a purely local request (no
      // document — e.g. made signed out) is never touched, and a
      // newer request for the same step (a different document)
      // survives. Silent — no toast; the pending entry just goes.
      window.__clearFsCancelledRequests = function (list) {
        var changedReq = false, changedDocs = false;
        var touchedCards = {};
        (list || []).forEach(function (c) {
          if (!c || !c.key || !c.docId) return;
          if (exampleRequestDocs[c.key] !== c.docId) return;
          delete exampleRequestDocs[c.key];
          changedDocs = true;
          if (exampleRequests[c.key]) {
            delete exampleRequests[c.key];
            changedReq = true;
            touchedCards[String(c.key).split(":")[0]] = true;
            removeUpdateRequest(c.key);
          }
        });
        if (changedDocs) saveStore("library-example-request-docs-v1", exampleRequestDocs);
        if (!changedReq) return;
        saveStore("library-example-requests-v1", exampleRequests);
        Object.keys(touchedCards).forEach(function (cid) { syncExampleRequestToState(cid + ":sync"); });
      };
      // ---------- Ghost-request sweep (batch -52, 2026-12-02):
      // a pending record could outlive its Firestore document —
      // mirrored in from userState (exampleRequestKeys) or kept
      // from a request whose document write never landed — and
      // then sat in the লাইভ উদাহরণ list as a permanent "চলমান"
      // ghost: Firestore pending is 0, yet a device kept showing
      // pending entries, and every device's counts drifted
      // apart. The exampleRequests snapshot (applyExampleRequestsSnap)
      // knows the LIVE pending set; after cancels, adoption and
      // the completion check have run, any local record that is
      // (a) not in that live set AND (b) past its own countdown
      // is a ghost and is cleared here — record, stale document
      // registration and pending entry together, with the
      // userState mirror rewritten so the ghost does not travel
      // to the next device. A record whose countdown is still
      // running is NEVER swept: it may be a fresh request made
      // on this very device whose document write is still in
      // flight. Silent — no toast.
      window.__sweepGhostRequests = function (livePendingKeys) {
        var changedReq = false, changedDocs = false;
        var touchedCards = {};
        Object.keys(exampleRequests).forEach(function (key) {
          if (livePendingKeys && livePendingKeys[key]) return;
          var ts = 0;
          try { ts = tsOfRequest(key) || 0; } catch (e) {}
          if (ts && !countdownDone(key)) return;
          delete exampleRequests[key];
          changedReq = true;
          touchedCards[String(key).split(":")[0]] = true;
          if (exampleRequestDocs[key]) { delete exampleRequestDocs[key]; changedDocs = true; }
          removeUpdateRequest(key);
        });
        if (changedDocs) saveStore("library-example-request-docs-v1", exampleRequestDocs);
        if (!changedReq) return;
        saveStore("library-example-requests-v1", exampleRequests);
        Object.keys(touchedCards).forEach(function (cid) { syncExampleRequestToState(cid + ":sync"); });
        if (window.__syncUpdateEntries) window.__syncUpdateEntries();
      };
      // ---------- Completed-entry convergence (batch -52,
      // 2026-12-02): a completed dynamic entry used to exist
      // only on devices that had held the request while it was
      // pending. A device that signed in after Mini had already
      // marked the document "done" never held the entry — and
      // the green counts differed per device. The snapshot's done map is a shared source:
      // for every done key with no entry here, whose step has a
      // built example (builtForKey skips undone/deleted steps,
      // so a swipe-deleted example is NOT resurrected) and no
      // hand-written twin, the completed entry is created from
      // that shared data alone. Idempotent — runs on every
      // snapshot, adds only what is missing.
      function ensureDoneEntries(doneMap) {
        var changed = false;
        Object.keys(doneMap || {}).forEach(function (key) {
          if (updEntries.some(function (e) { return e.key === key; })) return;
          var cardId = +String(key).split(":")[0];
          if (!cardId || deletedCards[cardId]) return;
          var b = builtForKey(key);
          if (!b) return;
          if (staticCovers(cardId, b.match)) return;
          var meta = stepMetaForKey(key);
          if (!meta) return;
          updEntries.push({
            key: key, cardId: cardId, title: meta.title, stepLabel: meta.stepLabel, match: meta.match,
            reqTs: +doneMap[key] || 0,
            builtTs: b.ts || (+doneMap[key] || 0) || Date.now()
          });
          changed = true;
        });
        if (!changed) return;
        saveUpdEntries();
        if (window.__syncUpdateEntries) window.__syncUpdateEntries();
        else renderUpdateEntries();
      }
      // ---------- Deleted-example sync (batch -38, 2026-12-02):
      // syncItemsFromState hands this device the per-card
      // `undoneExamples` arrays from userState (written by
      // syncUndoneToState wherever a delete happens). The merge
      // is a UNION — a delete made on ANY device applies here:
      // the local undone store gains the match, the hand-written
      // Updates entry for it is swept out of the markup list,
      // any dynamic entry for it goes, and a step left "shown"
      // for it is un-shown. A delete made only here is never
      // undone by an older cloud copy, because the cloud array
      // for a card is rewritten from the deleting device's full
      // local set on every delete. Signed out this never runs
      // and the local behaviour is exactly as before.
      window.__applyUndoneExamples = function (map) {
        var changed = false;
        var fresh = [];
        Object.keys(map || {}).forEach(function (cid) {
          (map[cid] || []).forEach(function (e) {
            if (!e) return;
            // Batch -41: entries arrive either as legacy plain
            // match strings or as { m, ts, at } objects (batch
            // -41's syncUndoneToState). A string names only the
            // match — bind it to the version baked into this
            // build (identical on every device), so the mark
            // stays version-aware instead of the old value 1,
            // which blocked every future version on this device
            // and every later re-request's adoption.
            var m = "", ets = 0, eat = 0;
            if (typeof e === "string") {
              m = e;
              var bl = BUILT_STEP_EXAMPLES[cid];
              if (bl) (Array.isArray(bl) ? bl : [bl]).forEach(function (b) { if (b && b.match === m && b.ts) ets = +b.ts; });
            } else {
              m = e.m || ""; ets = +e.ts || 0; eat = +e.at || 0;
            }
            if (!m) return;
            var k = cid + "|" + m;
            var cur = undoneBuilt[k];
            if (!cur) {
              undoneBuilt[k] = (ets || eat) ? { ts: ets || 1, at: eat } : 1;
              changed = true;
              fresh.push({ cardId: +cid, match: m });
            } else if (typeof cur !== "object" && eat) {
              // A local legacy mark gains the delete moment
              // another device recorded — the adoption guard
              // needs it to tell stale documents from
              // re-requests. The mark's own version (when it
              // carries one) is kept.
              undoneBuilt[k] = { ts: (typeof cur === "number" && cur !== 1) ? cur : (ets || 1), at: eat };
              changed = true;
            }
          });
        });
        if (!changed) return;
        saveStore("library-example-undone-v1", undoneBuilt);
        sweepUndoneStaticEntries();
        var entriesChanged = false;
        fresh.forEach(function (f) {
          var key = findStepKeyForMatch(f.cardId, f.match);
          if (key && exampleShown[key]) { delete exampleShown[key]; saveStore("library-example-shown-v1", exampleShown); }
          var before = updEntries.length;
          updEntries = updEntries.filter(function (e) {
            return !(e.cardId === f.cardId && e.match && e.match.indexOf(f.match) !== -1);
          });
          if (updEntries.length !== before) entriesChanged = true;
        });
        if (entriesChanged) saveUpdEntries();
        if (window.__syncUpdateEntries) window.__syncUpdateEntries();
      };
      // ---------- Request countdown (user's FINAL rule,
      // 2026-11-30, ported from the Muse page 2026-12-01;
      // line format + estimate scale updated 2026-12-02):
      // there is NO single wait time. Every step that carries
      // an উদাহরণ button has its OWN estimated time in
      // STEP_WAIT_MS below, judged from that step's prompt —
      // the real time it takes Mini to make the step's example
      // AND place it, so the example lands at about the moment
      // the countdown ends. The easiest / shortest prompts get
      // ~2 minutes, medium ones ~3 minutes, and the longest,
      // most complex ones ~5 minutes (the whole scale was
      // compressed from 3–8 minutes down to 2–5 minutes on
      // 2026-12-02, per-step order preserved). A request's
      // countdown starts from ITS step's estimate, counted
      // from the stored request moment; the card's own
      // countdown line and the Updates tab's pending entry
      // both read countdownHTML(key) from that same moment and
      // that same per-step estimate, so the two places always
      // agree digit for digit. While counting, the line reads
      // "অনুরোধ · বাকি X মিনিট Y সেকেন্ড" in Bangla digits,
      // ticking live every second — ONLY the word "অনুরোধ" is
      // red, the rest is the normal muted colour. Once the
      // step's time is up and the example is still not placed,
      // the line reads "চলমান · অপেক্ষা করুন AI তৈরি করছে" —
      // ONLY "চলমান" is amber, the rest muted. Requests
      // restored from Firestore (stored as a plain `true`, no
      // moment recorded) read as time-up.
      var STEP_WAIT_MS = {
        "6:p0": 120000, "6:p1": 144000, "6:p2": 144000, "6:p3": 144000, "6:p4": 192000,
        "13:p1": 126000,
        "16:box": 144000,
        "26:p0": 237000, "26:p1": 237000, "26:p2": 237000, "26:p3": 270000,
        "27:p0": 270000,
        "32:p0": 270000, "32:p1": 192000,
        "39:p0": 192000, "39:p1": 192000, "39:p2": 144000, "39:p3": 192000, "39:p4": 144000, "39:p5": 144000, "39:p6": 237000,
        "43:p0": 270000, "43:p1": 207000,
        "48:p0": 270000,
        "49:p2": 192000, "49:p4": 126000,
        "50:p2": 207000, "50:p3": 192000, "50:p4": 192000, "50:p5": 192000,
        "52:p0": 237000, "52:p1": 192000,
        "53:p1": 192000,
        "55:p0": 126000, "55:p1": 144000, "55:p2": 144000, "55:p3": 144000, "55:p4": 123000, "55:p6": 123000, "55:p7": 192000,
        "58:p0": 300000, "58:p1": 207000,
        "65:p0": 144000, "65:p1": 144000, "65:p2": 126000, "65:p3": 192000, "65:p4": 126000, "65:p5": 126000,
        "66:p0": 123000, "66:p1": 270000,
        "70:p3": 192000,
        "74:p1": 192000, "74:p2": 126000, "74:p3": 144000, "74:p4": 192000, "74:p5": 192000, "74:p6": 144000, "74:p7": 192000,
        "75:p0": 207000, "75:p3": 192000,
        "78:p0": 237000, "78:p1": 207000, "78:p2": 192000, "78:p3": 207000, "78:p4": 192000, "78:p5": 192000, "78:p6": 207000, "78:p7": 192000, "78:p8": 120000
      };
      // The step's own estimated wait for a request key. The
      // fallback only covers a key with no estimate on record.
      var FALLBACK_WAIT_MS = 192000;
      function waitMsForKey(key) {
        var w = STEP_WAIT_MS[key];
        return (typeof w === "number" && isFinite(w) && w > 0) ? w : FALLBACK_WAIT_MS;
              }
      // The stored request moment for a key: a fresh request
      // stores { heading, ts }; older stores hold a plain
      // number or `true` (no moment — reads as time-up).
      function tsOfRequest(key) {
        var rec = exampleRequests[key];
        if (typeof rec === "number" && isFinite(rec)) return rec;
        if (rec && typeof rec === "object" && typeof rec.ts === "number" && isFinite(rec.ts)) return rec.ts;
        return 0;
      }
      // The countdown line as HTML (user's rule, 2026-12-02):
      // only the leading state word carries a colour — "অনুরোধ"
      // red while counting, "চলমান" amber once the time is up —
      // and the rest of the line stays the normal muted colour
      // (the .cd-req / .cd-run spans carry the colours).
      function countdownHTML(key) {
        var ts = tsOfRequest(key);
        var left = ts ? ts + waitMsForKey(key) - Date.now() : 0;
        if (!ts || left <= 0) return '<span class="cd-run">চলমান</span> · অপেক্ষা করুন AI তৈরি করছে';
        var secs = Math.ceil(left / 1000);
        var mins = Math.floor(secs / 60);
        var rem = secs % 60;
        return '<span class="cd-req">অনুরোধ</span> · বাকি ' + (mins > 0 ? bnNum(mins) + " মিনিট " : "") + bnNum(rem) + " সেকেন্ড";
      }
      // True once a request's own step estimate is up (or no
      // request moment was ever recorded): the line then reads
      // "চলমান · অপেক্ষা করুন AI তৈরি করছে" and the element
      // carries the .count-done class (which the menu header
      // counts read to split pending into অনুরোধ vs চলমান).
      function countdownDone(key) {
        var ts = tsOfRequest(key);
        if (!ts) return true;
        return ts + waitMsForKey(key) - Date.now() <= 0;
      }
      function refreshCountdowns() {
        // Both countdown homes tick from this one refresh: the
        // line inside the card (.example-count) and the
        // Updates-tab entry's line (.upd-count). Both read
        // countdownHTML(key) from the SAME stored request
        // moment, so the two places always show the same
        // remaining time.
        // Batch -55 (ব্যবহারকারী, 2026-12-02): কোনো উদাহরণ-
        // এন্ট্রির কাউন্টডাউন এই টিকে শেষ হলে (অনুরোধ →
        // চলমান) সেটা ধরে রাখা হয় — নিচে তালিকাটা আবার
        // সাজানো হবে, যাতে চলমান এন্ট্রি নিজে থেকে তার
        // দলের জায়গায় (তৈরির উপরে) উঠে যায়।
        var updFlipped = false;
        Array.prototype.forEach.call(document.querySelectorAll(".example-count[data-count-key], .upd-count[data-count-key]"), function (el) {
          var key = el.getAttribute("data-count-key");
          var wasDone = el.classList.contains("count-done");
          var nowDone = countdownDone(key);
          el.innerHTML = countdownHTML(key);
          el.classList.toggle("count-done", nowDone);
          if (nowDone && !wasDone && el.classList.contains("upd-count")) updFlipped = true;
        });
        // The menu header's three live counts ride this same
        // tick, so a request crossing its deadline moves from
        // the red count to the amber one without a re-render
        // (updateLiveCount itself only writes when the counts
        // actually changed).
        if (typeof updateLiveCount === "function") updateLiveCount();
        // Batch -55: চলমান-বদলের মুহূর্তে তালিকা আবার সাজাও
        // (syncUpdateEntries দল-ক্রমে সাজিয়ে আবার আঁকে)।
        if (updFlipped && window.__syncUpdateEntries) window.__syncUpdateEntries();
      }
      // Live tick: refresh every visible countdown every second.
      setInterval(refreshCountdowns, 1000);
      function showRequestNote(slot, key) {
        // The note line itself stays exactly as it always read;
        // the countdown is a SEPARATE line under it, never
        // merged into or replacing the note text.
        slot.innerHTML = '<p class="example-note">উদাহরণের অনুরোধ হয়েছে — Mini বানিয়ে যোগ করবে।</p>' +
          '<p class="example-count' + (countdownDone(key) ? " count-done" : "") + '" data-count-key="' + esc(key) + '">' + countdownHTML(key) + '</p>';
        slot.hidden = false;
      }
      // ---------- Updates tab: SHORT entries — heading + status only ----------
      // (Ported from the Muse page, 2026-12-01.) The আপডেট tab
      // is the LIVE list of example requests:
      //   - The moment a step's উদাহরণ button is clicked to
      //     REQUEST an example, an entry for that request
      //     appears at the TOP of the Updates list. Its main line
      //     is only the card/step heading (short card name +
      //     step number); its one small line is only the LIVE
      //     remaining time, minutes AND seconds — the same
      //     countdownHTML(key) the card's own countdown line
      //     shows, so the card and the tab always agree digit
      //     for digit, ticking every second.
      //   - When that example is BUILT, the same entry flips:
      //     the countdown line is replaced by "তৈরির সময় · [built
      //     moment]" — no checkmark, no green background; only
      //     the words "তৈরির সময়" are green, the date and time
      //     stay the normal muted colour (2026-12-02).
      //   - Cancelling a request removes its entry again.
      //   - Swiping an entry right-to-left reveals Delete:
      //     deleting removes the entry and undoes that step's
      //     example, back to its default state.
      // Entries are UNLIMITED and accumulate, newest first;
      // they are stored in library-updates-v1 so the list
      // survives reloads. The hand-written entries in the
      // markup (cards 74, 75 and card 6 steps 2 and 4 — the
      // built examples whose cards are on this website) carry
      // the same short format inline.
      // Built moments for the examples baked into the page,
      // keyed "<cardId>|<built match>".
      var BUILT_EXAMPLE_TIMES = {
        "6|প্রোডাক্টের ছবি আপলোড": Date.UTC(2026, 10, 30, 11, 39, 28),
        "6|মেইন হিরো ছবি": Date.UTC(2026, 10, 28, 19, 57, 33),
        "6|কাস্টমার ব্যবহারের সিন": Date.UTC(2026, 11, 5, 11, 32, 0),
        "75|বিশেষজ্ঞের ভূমিকা": Date.UTC(2026, 11, 5, 11, 32, 0),
        "66|Whisk": Date.UTC(2026, 11, 5, 11, 32, 0),
        "58|অডিট prompt": Date.UTC(2026, 10, 30, 15, 15, 26),
        "74|৩ লাইনের প্রফেশনাল সামারি": Date.UTC(2026, 10, 30, 16, 18, 46),
        "74|STAR মেথডে উত্তর সাজানো": Date.UTC(2026, 10, 30, 16, 24, 55),
        "74|কোল্ড ইমেইল ও কভার লেটার": Date.UTC(2026, 10, 30, 16, 27, 11),
        "74|স্যালারি নেগোসিয়েশন স্ক্রিপ্ট": Date.UTC(2026, 10, 30, 16, 27, 10),
        "78|Parallel Universe": Date.UTC(2026, 11, 1, 21, 13, 0),
        "78|গোপন টিপস": Date.UTC(2026, 11, 1, 23, 16, 0),
        "78|Miniature Empire": Date.UTC(2026, 11, 1, 21, 13, 0),
        "78|Reality Breaker": Date.UTC(2026, 11, 1, 21, 13, 0),
        "78|Living Action Figure": Date.UTC(2026, 11, 1, 21, 13, 0),
        "78|Giant in the City": Date.UTC(2026, 11, 1, 21, 13, 0),
        "78|Cartoon Doppelgänger": Date.UTC(2026, 11, 1, 18, 42, 0),
        "78|Time Traveller": Date.UTC(2026, 11, 1, 18, 42, 0),
        "78|Impossible Selfie": Date.UTC(2026, 11, 5, 11, 32, 0),
        "39|ভাঁজ, ছেঁড়া": Date.UTC(2026, 10, 30, 19, 51, 36),
        "39|সাদা-কালো": Date.UTC(2026, 11, 1, 16, 46, 0),
        "39|Lighting": Date.UTC(2026, 10, 30, 20, 0, 8),
        "39|Print-ready master": Date.UTC(2026, 10, 30, 19, 51, 35),
        "50|50 Viral Ideas": Date.UTC(2026, 10, 30, 20, 0, 13),
        "50|Reels & Hook": Date.UTC(2026, 11, 5, 11, 32, 0),
        "50|Audit & Rewrite": Date.UTC(2026, 10, 30, 20, 0, 11),
        "50|Content That Converts": Date.UTC(2026, 11, 1, 16, 46, 0),
        "26|Documentary & Suspense": Date.UTC(2026, 11, 5, 11, 32, 0),
        "26|Watch-Time Strategist": Date.UTC(2026, 10, 30, 20, 0, 35),
        "88|প্রম্পট": Date.UTC(2026, 11, 2, 10, 5, 0),
        "87|The Excel & Data Expert": Date.UTC(2026, 11, 5, 11, 32, 0),
        "87|The Work Automator": Date.UTC(2026, 11, 2, 12, 0, 0),
        "100|AI প্রম্পট — পেজ রেস্ট্রিক্টেড হলে রিকভারি ক্যাম্পেইন": Date.UTC(2026, 11, 2, 12, 0, 0)
      };
      var BN_MONTHS = ["জানুয়ারি", "ফেব্রুয়ারি", "মার্চ", "এপ্রিল", "মে", "জুন", "জুলাই", "আগস্ট", "সেপ্টেম্বর", "অক্টোবর", "নভেম্বর", "ডিসেম্বর"];
      function bnDayPart(h) {
        if (h >= 4 && h < 12) return "সকাল";
        if (h >= 12 && h < 15) return "দুপুর";
        if (h >= 15 && h < 18) return "বিকেল";
        if (h >= 18 && h < 20) return "সন্ধ্যা";
        return "রাত";
      }
      // "৩০ নভেম্বর ২০২৬ · রাত ৮:১১" — Bangla date + time-of-day.
      function bnDateTime(ts) {
        var d = new Date(ts);
        var h = d.getHours();
        var h12 = h % 12; if (h12 === 0) h12 = 12;
        var mm = d.getMinutes(); var ms = (mm < 10 ? "0" : "") + mm;
        return bnNum(d.getDate()) + " " + BN_MONTHS[d.getMonth()] + " " + bnNum(d.getFullYear()) +
          " · " + bnDayPart(h) + " " + bnNum(h12) + ":" + bnNum(ms);
      }
      var updEntries = loadStore("library-updates-v1");
      if (!Array.isArray(updEntries)) updEntries = [];
      function saveUpdEntries() { saveStore("library-updates-v1", updEntries); }
      function updListEl() { return document.querySelector("#masterOverlay .upd-list"); }
      function stepLabelOf(htext) {
        var t = String(htext || "");
        var m = t.match(/(?:ধাপ|টেকনিক|প্রম্পট|Prompt)\s*[০-৯0-9]+/);
        if (m) return m[0].replace(/\s+/g, " ");
        // Some cards number their step headings without naming
        // the unit ("৬. The Cartoon Doppelgänger"): fall back
        // to the site's generic step word so the entry still
        // says which step it is — "ধাপ ৬" (user's format,
        // 2026-12-02: card part first, then the step part).
        var lead = t.match(/^\s*([০-৯0-9]+)\s*[.)]/);
        if (!lead) return "";
        var num = lead[1].replace(/[০-৯]/g, function (d) { return "০১২৩৪৫৬৭৮৯".indexOf(d); });
        return "ধাপ " + bnNum(parseInt(num, 10));
      }
      // Card title / step label / step-heading text for a
      // request key ("<id>:p<i>" or "<id>:box"), read back from
      // the item data — used when an entry must be rebuilt.
      function stepMetaForKey(key) {
        var parts = String(key).split(":");
        var cardId = +parts[0];
        var it = ITEMS.filter(function (x) { return x.id === cardId; })[0];
        if (!it) return null;
        if (parts[1] === "box" || !it.boxHTML) return { cardId: cardId, title: it.title, stepLabel: "", match: "" };
        var idx = parseInt(String(parts[1] || "").slice(1), 10);
        if (isNaN(idx)) return null;
        var tmp = document.createElement("div");
        tmp.innerHTML = it.boxHTML;
        var pel = tmp.querySelectorAll(".step-prompt")[idx];
        if (!pel) return null;
        var sec = pel.closest ? pel.closest(".step-sec") : null;
        var h = sec ? sec.querySelector("h4") : null;
        var htext = h ? String(h.textContent || "").trim() : "";
        return { cardId: cardId, title: it.title, stepLabel: stepLabelOf(htext), match: htext };
      }
      // If the step behind a request key now has a BUILT
      // example, return { match, ts } for it (ts 0 when no
      // moment is on record); otherwise null.
      function builtForKey(key) {
        var cardId = +String(key).split(":")[0];
        var list = BUILT_STEP_EXAMPLES[cardId];
        if (!list) return null;
        list = Array.isArray(list) ? list : [list];
        var meta = stepMetaForKey(key);
        if (!meta || !meta.match) return null;
        for (var i = 0; i < list.length; i++) {
          if (builtIsUndone(cardId, list[i])) continue;
          if (meta.match.indexOf(list[i].match) !== -1) {
            return { match: list[i].match, ts: BUILT_EXAMPLE_TIMES[cardId + "|" + list[i].match] || 0 };
          }
        }
        return null;
      }
      // A hand-written (static) entry already covers this built
      // example — no dynamic twin is created for it.
      function staticCovers(cardId, builtMatch) {
              var items = document.querySelectorAll("#masterOverlay .upd-item:not(.dyn)");
        for (var i = 0; i < items.length; i++) {
          if (+items[i].getAttribute("data-card-id") === cardId &&
              items[i].getAttribute("data-step-match") === builtMatch) return true;
        }
        return false;
      }
      // Short card names for the Updates entries: an entry's
      // main line is ONLY the card's short name + the step
      // number — never the card's full title.
      var SHORT_TITLES = {
        "6": "ব্র্যান্ড পোস্টার", "75": "আন্দাজে AI", "58": "কন্টেন্ট অডিট", "66": "Mental Imagery",
        "13": "PDF পড়া", "26": "YouTube স্ক্রিপ্ট", "27": "Natural ভিডিও", "32": "কনটেন্ট ক্যালেন্ডার",
        "39": "ছবি Restore", "43": "Facebook মার্কেটিং", "48": "Inbox সেলস", "49": "AI টিচার",
        "50": "Claude Agency", "52": "Pricing ট্রিক", "53": "Selling Price", "55": "ভিডিও স্ক্রিপ্ট",
        "65": "সারপ্রাইজ প্রম্পট", "70": "ম্যাজিক প্রম্পট", "74": "CV প্রম্পট", "78": "সেলফি প্রম্পট"
      };
      var STEP_SHORT_LABELS = {
        "58|অডিট prompt — ১০ মিনিটের অডিট": "অডিট প্রম্পট",
        "66|Whisk-এ ফ্রি লাইফস্টাইল ছবি": "Whisk লাইফস্টাইল ছবি"
      };
      function shortTitleOf(e) { return SHORT_TITLES[e.cardId] || e.title; }
      // A PENDING entry's short part stays within 2–3 words
      // (user's rule, 2026-12-02) so the heading fits on one
      // line on mobile: the curated SHORT_TITLES already
      // comply; an unlisted card falls back to its title's
      // first 3 words — 2 when one of those words is long.
      // Completed entries keep shortTitleOf exactly as before.
      function pendingShortTitleOf(e) {
        if (SHORT_TITLES[e.cardId]) return SHORT_TITLES[e.cardId];
        var words = String(e.title || "").split(/\s+/).filter(Boolean);
        var take = words.slice(0, 3).some(function (w) { return w.length > 9; }) ? 2 : 3;
        return words.slice(0, take).join(" ");
      }
      // Swipe wrapper for one entry: the entry button slides
      // inside this clipped wrapper and reveals the Delete
      // button parked at its right edge.
      function updSwipeWrap(btn) {
        var wrap = document.createElement("div");
        wrap.className = "upd-swipe";
        var del = document.createElement("button");
        del.type = "button";
        del.className = "upd-del";
        del.setAttribute("aria-label", "এই এন্ট্রিটি মুছে ফেলুন");
        del.textContent = "ডিলিট";
        wrap.appendChild(del);
        if (btn) wrap.appendChild(btn);
        return wrap;
      }
      function wrapUpdInPlace(btn) {
        if (!btn || !btn.parentNode) return;
        if (btn.parentNode.classList && btn.parentNode.classList.contains("upd-swipe")) return;
        var wrap = updSwipeWrap(null);
        btn.parentNode.insertBefore(wrap, btn);
        wrap.appendChild(btn);
      }
      // Batch -55 (ব্যবহারকারী, 2026-12-02): একটা এন্ট্রির
      // অবস্থা-দল — ০ = অনুরোধ (কাউন্টডাউন চলছে), ১ = চলমান
      // (সময় পেরিয়েছে, তৈরি হয়নি), ২ = তৈরি। লাইভ উদাহরণের
      // তালিকা সবসময় এই দল-ক্রমে সাজানো থাকবে।
      function updStatusRank(e) {
        if (e.builtTs) return 2;
        return countdownDone(e.key) ? 1 : 0;
      }
      function sortUpdEntries() {
        updEntries.sort(function (a, b2) {
          var ra = updStatusRank(a), rb = updStatusRank(b2);
          if (ra !== rb) return ra - rb;
          return (b2.builtTs || b2.reqTs || 0) - (a.builtTs || a.reqTs || 0);
        });
      }
      function renderUpdateEntries() {
        var list = updListEl();
        if (!list) return;
        sortUpdEntries();
        Array.prototype.forEach.call(list.querySelectorAll(".upd-item.dyn"), function (el) {
          var w = el.closest ? el.closest(".upd-swipe") : null;
          if (w) w.remove(); else el.remove();
        });
        var frag = document.createDocumentFragment();
        updEntries.forEach(function (e) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "upd-item dyn" + (e.builtTs ? " upd-done" : "");
          b.setAttribute("data-card-id", String(e.cardId));
          b.setAttribute("data-upd-key", e.key);
          if (e.match) b.setAttribute("data-step-match", e.match);
          var stepPart = e.stepLabel || STEP_SHORT_LABELS[e.cardId + "|" + e.match] || stepLabelOf(e.match) || "";
          var label = (e.builtTs ? shortTitleOf(e) : pendingShortTitleOf(e)) + (stepPart ? " · " + stepPart : "");
          if (e.builtTs) {
            b.innerHTML = '<span class="upd-main">' + esc(label) + '</span>' +
              '<span class="upd-meta"><span class="done-word">তৈরির সময়</span> · ' + esc(bnDateTime(e.builtTs)) + '</span>';
          } else {
            b.innerHTML = '<span class="upd-main">' + esc(label) + '</span>' +
              '<span class="upd-count' + (countdownDone(e.key) ? " count-done" : "") + '" data-count-key="' + esc(e.key) + '">' + countdownHTML(e.key) + '</span>';
          }
          frag.appendChild(updSwipeWrap(b));
        });
        // Dynamic entries are the newest: they go above the
        // hand-written ones, newest first among themselves.
        list.insertBefore(frag, list.firstChild);
        updateLiveCount();
      }
function updateLiveCount() {
  // Menu "লাইভ উদাহরণ" header, right side (user's final form,
  // 2026-12-02): THREE counts, numbers only, dot-separated —
  // pending-not-yet-due in red, pending-past-deadline
  // ("চলমান") in amber, completed in green, e.g. "২টি · ১টি ·
  // ১৯টি". Derived from the rendered entries themselves: a
  // pending entry whose countdown line carries .count-done
  // (kept current every second by refreshCountdowns) counts
  // as চলমান, any other pending entry as অনুরোধ.
  var el = document.getElementById("miLiveCount");
  if (!el) return;
  var req = 0, run = 0, done = 0;
  Array.prototype.forEach.call(document.querySelectorAll("#masterOverlay .upd-item"), function (b) {
    if (b.classList.contains("upd-done")) { done++; return; }
    var c = b.querySelector(".upd-count");
    if (c && c.classList.contains("count-done")) run++; else req++;
  });
  var html = '<span class="lc-req">' + bnNum(req) + 'টি</span> · ' +
    '<span class="lc-run">' + bnNum(run) + 'টি</span> · ' +
    '<span class="lc-done">' + bnNum(done) + 'টি</span>';
  if (el._lcHtml !== html) { el._lcHtml = html; el.innerHTML = html; }
}
      // A request was just made (toggleExample): its entry
      // appears at the top of the Updates list in the same moment.
      function addUpdateRequest(key, meta, ts) {
        if (!meta) meta = stepMetaForKey(key);
        if (!meta) return;
        updEntries = updEntries.filter(function (e) { return e.key !== key; });
        updEntries.unshift({ key: key, cardId: meta.cardId, title: meta.title, stepLabel: meta.stepLabel, match: meta.match, reqTs: ts || 0, builtTs: 0 });
        saveUpdEntries();
        renderUpdateEntries();
      }
      // A request was cancelled: its (still pending) entry goes.
      function removeUpdateRequest(key) {
        var before = updEntries.length;
        updEntries = updEntries.filter(function (e) { return e.key !== key || e.builtTs; });
        if (updEntries.length !== before) { saveUpdEntries(); renderUpdateEntries(); }
      }
      // The example behind a pending entry has been built: the
      // entry flips in place to the তৈরি + built-time form and
      // moves to the top. If a hand-written entry already covers
      // that built example, the dynamic one simply goes away.
      function markUpdateBuilt(key) {
        var idx = -1;
        updEntries.forEach(function (e, i) { if (e.key === key) idx = i; });
        if (idx === -1) return;
        var e = updEntries[idx];
        if (e.builtTs) return;
        var b = builtForKey(key);
        updEntries.splice(idx, 1);
        if (!(b && staticCovers(e.cardId, b.match))) {
          e.builtTs = (b && b.ts) ? b.ts : Date.now();
          updEntries.unshift(e);
        }
        saveUpdEntries();
        renderUpdateEntries();
      }
      // Startup reconciliation: flip entries whose example has
      // been built since, drop entries whose request was
      // cancelled while the page was away, and give every
      // stored request that has no entry yet one of its own.
      function syncUpdateEntries() {
        var changed = false;
        updEntries.forEach(function (e) {
          if (!e.builtTs) {
            var b = builtForKey(e.key);
            if (b) {
              e.builtTs = b.ts || Date.now();
              var meta = stepMetaForKey(e.key);
              if (meta) { e.title = meta.title; e.stepLabel = meta.stepLabel; e.match = meta.match; }
              changed = true;
            }
          }
        });
        updEntries = updEntries.filter(function (e) {
          var b = builtForKey(e.key);
          if (b && staticCovers(e.cardId, b.match)) { changed = true; return false; }
          return true;
        });
        updEntries = updEntries.filter(function (e) {
          if (e.builtTs || exampleRequests[e.key]) return true;
          changed = true;
          return false;
        });
        Object.keys(exampleRequests).forEach(function (key) {
          if (updEntries.some(function (e) { return e.key === key; })) return;
          var meta = stepMetaForKey(key);
          if (!meta) return;
          var b = builtForKey(key);
          if (b && staticCovers(meta.cardId, b.match)) return;
          updEntries.push({
            key: key, cardId: meta.cardId, title: meta.title, stepLabel: meta.stepLabel, match: meta.match,
            reqTs: tsOfRequest(key) || 0,
            builtTs: b ? (b.ts || Date.now()) : 0
          });
          changed = true;
        });
        // Batch -55 (ব্যবহারকারী, 2026-12-02): সিরিয়াল সবসময়
        // অবস্থা-দল অনুযায়ী — অনুরোধ → চলমান → তৈরি — তার
        // ভেতরে নতুন আগে (sortUpdEntries, উপরে সংজ্ঞাযিত)।
        // আগে শুধু সময় দিয়ে সাজানো হতো, তাই সময় পেরিয়ে
        // চলমান হওয়া এন্ট্রি নতুন তৈরি এন্ট্রির নিচে পড়ে
        // থাকত (ওয়েবে দেখা গেছে; সংখ্যা ঠিকই ছিল, কারণ
        // সংখ্যা DOM-এর ক্লাস থেকে আসে)।
        sortUpdEntries();
        // Batch -52 (2026-12-02): one entry per step, one entry
        // per completed step identity. The filters above key on
        // the request key, but a completed step could still be
        // counted twice — a dynamic twin whose built match the
        // heading check could no longer resolve (step data moved
        // after the entry was stored), or two keys resolving to
        // the same built example after prompt indices shifted.
        // Entries are newest-first here, so the first of each
        // identity wins: same key twice → drop the repeat; a
        // completed entry whose step key is exactly the key a
        // hand-written entry covers (findStepKeyForMatch) → the
        // dynamic twin goes; two completed entries resolving to
        // the same built match → keep only the newest.
        var seenKeys = {}, seenBuilt = {};
        updEntries = updEntries.filter(function (e) {
          if (seenKeys[e.key]) { changed = true; return false; }
          seenKeys[e.key] = true;
          if (!e.builtTs) return true;
          var b = builtForKey(e.key);
          if (!b) {
            var statics = document.querySelectorAll("#masterOverlay .upd-item:not(.dyn)");
            for (var i = 0; i < statics.length; i++) {
              if (+statics[i].getAttribute("data-card-id") !== e.cardId) continue;
              var sm = statics[i].getAttribute("data-step-match") || "";
              if (sm && findStepKeyForMatch(e.cardId, sm) === e.key) { changed = true; return false; }
            }
            return true;
          }
          var idn = e.cardId + "|" + b.match;
          if (seenBuilt[idn]) { changed = true; return false; }
          seenBuilt[idn] = true;
          return true;
        });
        if (changed) saveUpdEntries();
        renderUpdateEntries();
              }
      window.__syncUpdateEntries = syncUpdateEntries;
      // Sweep for swipe-deleted hand-written entries: a static
      // entry whose built example the reader undid is removed,
      // so it stays deleted across reloads. Runs once here,
      // before the first reconciliation, and again whenever a
      // delete arrives from another device through
      // __applyUndoneExamples (batch -38).
      function sweepUndoneStaticEntries() {
        Array.prototype.forEach.call(document.querySelectorAll("#masterOverlay .upd-item:not(.dyn)"), function (el) {
          var cid = el.getAttribute("data-card-id");
          var m = el.getAttribute("data-step-match") || "";
          if (!cid || !m || !undoneBuilt[cid + "|" + m]) return;
          // Batch -40: a NEWER built version of this step is
          // not undone (builtIsUndone drops the stale mark) —
          // its entry must stay.
          var bl = BUILT_STEP_EXAMPLES[cid];
          var be = null;
          if (bl) (Array.isArray(bl) ? bl : [bl]).forEach(function (x) { if (x && x.match === m) be = x; });
          if (be && !builtIsUndone(cid, be)) return;
          el.remove();
        });
      }
      sweepUndoneStaticEntries();
      // Batch -39: the hand-written আপডেট entries of cards
      // deleted on this device go at startup too (their
      // dynamic twins are purged in purgeCardTraces /
      // __applyDeletedCards).
      Object.keys(deletedCards).forEach(function (id) { sweepDeletedStaticUpdItems(id); });
      syncUpdateEntries();

      // ---------- Updates entries: swipe right-to-left to delete ----------
      var updSuppressClick = false;
      // The request key ("<cardId>:p<index>") behind an entry,
      // found by matching its step text against the card's steps.
      function findStepKeyForMatch(cardId, match) {
        if (!match) return "";
        var it = ITEMS.filter(function (x) { return x.id === cardId; })[0];
        if (!it || !it.boxHTML) return "";
        for (var i = 0; i < 40; i++) {
          var meta = stepMetaForKey(cardId + ":p" + i);
          if (!meta) break;
          if (meta.match && meta.match.indexOf(match) !== -1) return cardId + ":p" + i;
        }
        return "";
      }
      function deleteUpdateEntry(itemEl) {
        var cardId = +itemEl.getAttribute("data-card-id");
        var match = itemEl.getAttribute("data-step-match") || "";
        var key = itemEl.getAttribute("data-upd-key") || "";
        if (!key) key = findStepKeyForMatch(cardId, match);
        var before = updEntries.length;
        updEntries = updEntries.filter(function (e) {
          if (key && e.key === key) return false;
          if (e.cardId === cardId && match && e.match === match) return false;
          return true;
        });
        if (updEntries.length !== before) saveUpdEntries();
        // Any stored request / shown state for that step goes
        // too, so the card reopens in its default state — and a
        // pending Firestore request document is cancelled, the
        // same way a button-cancel behaves.
        if (key) {
          if (exampleRequests[key]) {
            delete exampleRequests[key];
            saveStore("library-example-requests-v1", exampleRequests);
            syncExampleRequestToState(key);
            setExampleRequestDocStatus(key, "cancelled");
          }
          if (exampleShown[key]) { delete exampleShown[key]; saveStore("library-example-shown-v1", exampleShown); }
        }
        // A built example behind the entry is undone: from now
        // on the step behaves as if no example had been built.
        var heading = match;
        if (key) { var meta = stepMetaForKey(key); if (meta && meta.match) heading = meta.match; }
        var blist = BUILT_STEP_EXAMPLES[cardId];
        if (blist && heading) {
          (Array.isArray(blist) ? blist : [blist]).forEach(function (b) {
            // Batch -40: the mark records WHICH version was
            // deleted (its ts), so a newer placement by Mini
            // replaces it instead of staying hidden. Batch -41:
            // the delete moment (at) rides along — the adoption
            // guard uses it to recognise a deliberate re-request
            // made after this delete.
            if (b && heading.indexOf(b.match) !== -1) undoneBuilt[cardId + "|" + b.match] = { ts: b.ts || 1, at: Date.now() };
          });
          saveStore("library-example-undone-v1", undoneBuilt);
          syncUndoneToState(cardId);
        }
        if (itemEl.classList.contains("dyn")) renderUpdateEntries();
        else {
          var w = itemEl.closest ? itemEl.closest(".upd-swipe") : null;
          if (w) w.remove(); else itemEl.remove();
        }
        updateLiveCount();
      }
      // In-card twin of the entry delete above (user's request,
      // 2026-12-02): the ডিলিট option in a built example's
      // caption-line menu removes that step's example, so
      // the step returns to its never-built state — the SAME undo
      // the Updates list's swipe-delete performs, over the SAME
      // store (library-example-undone-v1). Where the step has an
      // entry in the list, that entry's own delete runs
      // (deleteUpdateEntry), so the two places can never
      // disagree; the store operations in the else-branch only
      // cover a built example that has no entry at all.
      function deleteBuiltExample(key, meta, slot, btn) {
        // Batch -65: built examples are the owner's to delete —
        // a public viewer's lightbox carries no delete callback
        // at all; this guard is the second lock.
        if (!canEdit()) return;
        var cardId = meta && meta.cardId != null ? +meta.cardId : +String(key).split(":")[0];
        var heading = (meta && meta.match) || "";
        var blist0 = BUILT_STEP_EXAMPLES[cardId];
        var matches = [];
        var matchTs = {};
        if (blist0 && heading) {
          (Array.isArray(blist0) ? blist0 : [blist0]).forEach(function (b) {
            if (b && heading.indexOf(b.match) !== -1) { matches.push(b.match); matchTs[b.match] = b.ts || 1; }
          });
        }
        var entryEl = null;
        Array.prototype.forEach.call(document.querySelectorAll("#masterOverlay .upd-item"), function (el) {
          if (entryEl) return;
          if (+el.getAttribute("data-card-id") !== cardId) return;
          var k = el.getAttribute("data-upd-key") || "";
          var m = el.getAttribute("data-step-match") || "";
          if ((k && k === key) || (m && (m === heading || matches.indexOf(m) !== -1))) entryEl = el;
        });
        if (entryEl) {
          deleteUpdateEntry(entryEl);
        } else {
          var before = updEntries.length;
          updEntries = updEntries.filter(function (e) {
            if (key && e.key === key) return false;
            if (e.cardId === cardId && heading && e.match === heading) return false;
            return true;
          });
          if (updEntries.length !== before) saveUpdEntries();
          if (exampleRequests[key]) {
            delete exampleRequests[key];
            saveStore("library-example-requests-v1", exampleRequests);
            syncExampleRequestToState(key);
            setExampleRequestDocStatus(key, "cancelled");
          }
          if (matches.length) {
            // Batch -40: record the deleted version's ts (see
            // deleteUpdateEntry) — a newer placement replaces it.
            // Batch -41: the delete moment (at) rides along too.
            var delAt = Date.now();
            matches.forEach(function (m) { undoneBuilt[cardId + "|" + m] = { ts: matchTs[m] || 1, at: delAt }; });
            saveStore("library-example-undone-v1", undoneBuilt);
            syncUndoneToState(cardId);
          }
          renderUpdateEntries();
        }
        // The card side of the undo: any shown state goes, the
        // example box empties and hides, and the button returns
        // to its plain, never-built form — just "উদাহরণ", ready
        // to be requested again.
        if (exampleShown[key]) { delete exampleShown[key]; saveStore("library-example-shown-v1", exampleShown); }
        if (slot) {
          if (slot._loadTimer) { clearInterval(slot._loadTimer); slot._loadTimer = null; }
          slot.innerHTML = "";
          slot.hidden = true;
        }
        if (btn) {
          btn.classList.remove("has-example");
          btn.setAttribute("aria-pressed", "false");
          var bs = btn.querySelector("span");
          if (bs) bs.textContent = "উদাহরণ";
        }
      }
      function setupUpdSwipe() {
        var list = updListEl();
        if (!list) return;
        Array.prototype.forEach.call(list.querySelectorAll(".upd-item:not(.dyn)"), function (b) { wrapUpdInPlace(b); });
        var drag = null;
        list.addEventListener("pointerdown", function (ev) {
          var item = ev.target && ev.target.closest ? ev.target.closest(".upd-item") : null;
          if (!item || !list.contains(item)) return;
          if (ev.target.closest && ev.target.closest(".upd-del")) return;
          if (typeof ev.button === "number" && ev.button !== 0) return;
          Array.prototype.forEach.call(list.querySelectorAll(".upd-swipe.open"), function (w) {
            if (!w.contains(item)) w.classList.remove("open");
          });
          var wrap = item.closest ? item.closest(".upd-swipe") : null;
          if (!wrap) return;
          drag = { item: item, wrap: wrap, x0: ev.clientX, y0: ev.clientY, dx: 0, active: false, wasOpen: wrap.classList.contains("open") };
        });
        window.addEventListener("pointermove", function (ev) {
          if (!drag) return;
          var dx = ev.clientX - drag.x0;
          var dy = ev.clientY - drag.y0;
          if (!drag.active) {
            if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
            drag.active = true;
            drag.item.classList.add("swiping");
          }
          drag.dx = dx;
          var x = (drag.wasOpen ? -92 : 0) + dx;
          if (x > 0) x = 0;
          if (x < -92) x = -92;
          drag.item.style.transform = "translateX(" + x + "px)";
        }, { passive: true });
        function endDrag() {
          if (!drag) return;
          var d = drag; drag = null;
          d.item.classList.remove("swiping");
          d.item.style.transform = "";
          if (d.active) {
            var finalX = (d.wasOpen ? -92 : 0) + d.dx;
            d.wrap.classList.toggle("open", finalX < -40);
            updSuppressClick = true;
            setTimeout(function () { updSuppressClick = false; }, 80);
          }
        }
        window.addEventListener("pointerup", endDrag);
        window.addEventListener("pointercancel", endDrag);
      }
      setupUpdSwipe();
      function markRequested(btn) {
        btn.classList.add("requested");
        var s = btn.querySelector("span");
        if (s) s.textContent = "অনুরোধ হয়েছে";
      }
      // The reverse of markRequested: the button returns to its
      // plain state — no "requested" styling, label back to
      // "উদাহরণ" (used when a request is cancelled, preview cards).
      function unmarkRequested(btn) {
        btn.classList.remove("requested");
        var s = btn.querySelector("span");
        if (s) s.textContent = "উদাহরণ";
      }
      // canToggle (every card since the 2026-11-29 rollout; user's
      // request 2026-11-29): where NO built example exists, the
      // উদাহরণ button is a two-state toggle for the REQUEST —
      // first click requests (button shows the requested state,
      // note appears), second click CANCELS the request (request
      // removed, note hidden, button back to its plain state).
      // Where a built example exists it keeps its show/hide
      // behaviour.
      // meta (ported from the Muse page, 2026-12-01) carries
      // the step's Updates-tab identity — { cardId, title,
      // stepLabel, match } — so a request made here appears as
      // its own entry in the আপডেট tab the moment it is made.
      // headingText still travels to Firestore with the request
      // so Mini knows which prompt it belongs to.
      function toggleExample(key, slot, btn, built, canToggle, meta, headingText) {
        // Batch -40 (2026-12-02): NO revive. Batch -38 made a
        // press on a deleted (undone) step clear the undone
        // mark and instantly re-show the OLD baked image — so
        // the user who deleted card 78's examples, attached his
        // own selfie in "Mini-কে বলুন" and pressed উদাহরণ again
        // just got the old pictures back: no request was sent,
        // no countdown ran, and Mini never made a new example
        // from his photo. Now such a press falls through to
        // the request branch below exactly like a never-built
        // step: a genuine new pending request (local record +
        // Firestore document) with its countdown, and the
        // undone mark STAYS in place — it retires only when
        // Mini places a NEW image for the step (builtIsUndone:
        // the newer ts supersedes the recorded one).
        // Batch -65 (Part B): a public viewer can never create
        // or cancel an example request — with no built example
        // a press does nothing for them. (Their request buttons
        // are not rendered at all; this is the second lock, and
        // it also keeps them out of every exampleRequests read
        // and write.)
        if (!built && !canEdit()) return;
        if (built) {
          var bs = btn.querySelector("span");
          if (exampleShown[key]) {
            delete exampleShown[key];
            slot.hidden = true;
            slot.innerHTML = "";
            btn.setAttribute("aria-pressed", "false");
            if (bs) bs.textContent = "উদাহরণ দেখুন";
          } else {
            exampleShown[key] = true;
            showBuiltExample(slot, built, function () {
              if (!exampleShown[key]) return;
              btn.setAttribute("aria-pressed", "true");
              if (bs) bs.textContent = "উদাহরণ বন্ধ করুন";
            }, canEdit() ? function () { deleteBuiltExample(key, meta, slot, btn); } : null);
          }
          saveStore("library-example-shown-v1", exampleShown);
        } else if (exampleRequests[key] && canToggle) {
          delete exampleRequests[key];
          saveStore("library-example-requests-v1", exampleRequests);
          syncExampleRequestToState(key);
          setExampleRequestDocStatus(key, "cancelled");
          removeUpdateRequest(key);
          unmarkRequested(btn);
          slot.hidden = true;
          slot.innerHTML = "";
        } else {
          if (!exampleRequests[key]) {
            // The request moment is stored with the request —
            // the countdown in the card and the countdown in
            // the Updates tab both read this one moment. The
            // heading travels with the request (locally and to
            // Firestore) so Mini knows which prompt it belongs
            // to (and the completion check can match a built
            // example to it later).
            var nowTs = Date.now();
            exampleRequests[key] = { heading: headingText || (meta && meta.match) || "", ts: nowTs };
            saveStore("library-example-requests-v1", exampleRequests);
            // Batch -86: the press itself turns the example
            // work ON (exActive + the AI switch) BEFORE the
            // state mirror and the Firestore request write
            // below, both of which are gated on aiExamplesOn.
            activateExamplesWork();
            syncExampleRequestToState(key);
            markRequested(btn);
            // The request's Updates-tab entry is born in this
            // same moment, with the same timestamp.
            addUpdateRequest(key, meta, nowTs);
            sendExampleRequest(key, headingText || (meta && meta.match) || "");
          }
          showRequestNote(slot, key);
        }
      }

      function makeToolBtn(svg, label, ariaLabel) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = "tool-btn";
        b.setAttribute("aria-label", ariaLabel);
        b.innerHTML = svg + "<span>" + label + "</span>";
        return b;
      }

      // ---------- Preview layout helpers (the four PREVIEW_IDS cards) ----------
      // Note 2: split each করণীয় line into its label ("✓ করণীয়", set in
      // the মূল শিক্ষা label font by the .preview CSS) and the action
      // text under it (small, plain). Runs on the live DOM after the
      // rich box is sanitised, before linkify, so links inside the
      // action text still linkify exactly as before. The stored
      // boxHTML is untouched.
      function splitActBands(root) {
        Array.prototype.forEach.call(root.querySelectorAll(".step-act"), function (act) {
          var full = act.textContent || "";
          var idx = full.indexOf("করণীয়");
          if (idx === -1) return;
          var rest = full.slice(idx + "করণীয়".length).replace(/^\s*[:：]\s*/, "").trim();
          act.innerHTML = "";
          var lab = document.createElement("p");
          lab.className = "act-label";
          lab.innerHTML = '<span class="act-check" aria-hidden="true">✓</span> করণীয়';
          var txt = document.createElement("p");
          txt.className = "act-text";
          txt.textContent = rest;
          act.appendChild(lab);
          act.appendChild(txt);
        });
      }
      // Warning bands (Muse page parity, 2026-12-01): a করণীয়
      // band whose text is actually a warning (contains "সতর্কতা"
      // or "জরুরি") is tagged .is-warn so it wears the very light
      // red tint instead of the green; a .steps-final closing note
      // carrying a warning is tagged the same way. Runs after
      // splitActBands, on the live DOM only — stored boxHTML is
      // untouched.
      function markWarnBands(root) {
        if (!root || !root.querySelectorAll) return;
        Array.prototype.forEach.call(root.querySelectorAll(".step-act, .steps-final"), function (el) {
          var t = el.textContent || "";
          if (t.indexOf("সতর্কতা") !== -1 || t.indexOf("জরুরি") !== -1) el.classList.add("is-warn");
        });
      }
      // Note 4 — Option 1 (user's choice, 2026-11-29): the roadmap
      // band on the preview cards is a neutral light grey, the SAME
      // on every preview card, with no relation to the card's
      // category-tag colour at all. The chips are white, and all
      // text on the band — the label and the chips — is black.
      // That Option-1 scheme is the LIGHT-theme look. In the DARK
      // theme the band takes the user's sample-4 scheme instead
      // (chosen 2026-11-29): a deep slate-blue band (#1f2a44),
      // chips a slightly lighter blue (#2c3a5c), the label in pale
      // blue (#dbe7ff), the chip text in pure white (#ffffff —
      // user's follow-up, 2026-11-29: ONLY the chip text turned
      // white; the label stays pale blue), and the arrows in light
      // blue (#8fa8d8). Chips stay flat (no border, no shadow) and the band stays
      // full width. The মূল শিক্ষা band on these preview cards no
      // longer follows this scheme: it has its own "নতুন"-tag blue
      // scheme via --lesson-pv-* (see the #sheetPrompt.preview
      // .steps-lesson rule), so the lesson's pale yellow does not
      // appear there either; the করণীয় green band is untouched.
      // The colours are set as inline custom properties on the
      // prompt box, so they win over the :root defaults in both
      // themes; the properties are removed only while no card is
      // open (every open card now follows this scheme — see the
      // isPreview definition).
      function applyRoadmapColors() {
        var sp = document.getElementById("sheetPrompt");
        if (!sp) return;
        var props = ["--rm-bg", "--rm-text", "--rm-chip-bg", "--rm-chip-text", "--rm-arrow"];
        if (!(currentItem && isPreview(currentItem))) {
          props.forEach(function (p) { sp.style.removeProperty(p); });
          return;
        }
        if (effectiveTheme() === "dark") {
          // Sample 4 (user's choice, 2026-11-29): deep slate-blue
          // band, slightly lighter blue chips, pale-blue label,
          // pure-white chip text, light-blue arrows.
          sp.style.setProperty("--rm-bg", "#1f2a44");
          sp.style.setProperty("--rm-text", "#dbe7ff");
          sp.style.setProperty("--rm-chip-bg", "#2c3a5c");
          sp.style.setProperty("--rm-chip-text", "#ffffff");
          sp.style.setProperty("--rm-arrow", "#8fa8d8");
        } else {
          // Option 1: light-grey band, white chips, black text.
          sp.style.setProperty("--rm-bg", "#ececea");
          sp.style.setProperty("--rm-text", "#000000");
          sp.style.setProperty("--rm-chip-bg", "#ffffff");
          sp.style.setProperty("--rm-chip-text", "#000000");
          sp.style.setProperty("--rm-arrow", "#000000");
        }
      }

      // (Batch -40: undoneBuiltObjForStep — the batch -38
      // revive — is GONE. A deleted example is never brought
      // back by a press; see toggleExample above.)

      // The BUILT example object behind one step of a card, or
      // null — an undone (deleted) example never counts, exactly
      // as the setup loop below has always treated it. Read
      // fresh at click time so an example deleted moments ago —
      // from its caption line or from the Updates list — stays
      // deleted instead of reappearing from a stale closure.
      // Batch -40: "undone" is version-aware (builtIsUndone) —
      // a placement NEWER than the deleted version counts.
      function builtObjForStep(cardId, headingText) {
        var list = BUILT_STEP_EXAMPLES[cardId];
        if (!list || !headingText) return null;
        list = Array.isArray(list) ? list : [list];
        for (var i = 0; i < list.length; i++) {
          if (builtIsUndone(cardId, list[i])) continue;
          if (headingText.indexOf(list[i].match) !== -1) return list[i];
        }
        return null;
      }

      function setupPromptTools(it) {
        var preview = isPreview(it);
        // Prompt divider lines (user's rule, 2026-11-30): the plain
        // box's heading + buttons row (.prompt-head) is bracketed by
        // the lines only when that row is the prompt block in use.
        var promptHeadEl = document.querySelector(".prompt-head");
        if (promptHeadEl) promptHeadEl.classList.toggle("prompt-divided", !it.boxHTML);
        var boxTools = document.getElementById("boxTools");
        var boxSlot = document.getElementById("boxExampleSlot");
        boxSlot.hidden = true;
        boxSlot.innerHTML = "";
        if (it.boxHTML) {
          // Rich steps box: one copy + example pair per .step-prompt, in place.
          boxTools.hidden = true;
          boxTools.classList.remove("prompt-bar");
          var sp = document.getElementById("sheetPrompt");
          var builtForItem = BUILT_STEP_EXAMPLES[it.id] || null;
          var prompts = sp.querySelectorAll(".step-prompt");
          var lastTools = null;
          Array.prototype.forEach.call(prompts, function (pel, i) {
            var raw = pel.textContent || "";
            var m = raw.match(/"([\s\S]+)"/);
            var ptext = m ? m[1] : raw.replace(/^প্রম্পট\s*[:：]\s*/, "").trim();
            var key = it.id + ":p" + i;
            var sec = pel.closest ? pel.closest(".step-sec") : null;
            var h = sec ? sec.querySelector("h4") : null;
            var headingText = h ? h.textContent : "";
            // Prompt divider lines (user's FINAL rule, 2026-11-30):
            // the step section carries the line ABOVE its heading
            // (.step-sec.prompt-divided in the CSS) and the buttons
            // row below carries the line UNDER the buttons
            // (.prompt-tools.prompt-divided) — no line between the
            // heading and the buttons.
            if (sec) sec.classList.add("prompt-divided");
            var built = h ? builtObjForStep(it.id, headingText) : null;
            var tools = document.createElement("div");
            tools.className = "prompt-tools";
            lastTools = tools;
            var slot = document.createElement("div");
                        slot.className = "example-slot";
            slot.hidden = true;
            var cb = makeToolBtn(COPY_SVG, "কপি", "এই প্রম্পটটি কপি করুন");
            cb.classList.add("prompt-copy");
            cb.addEventListener("click", function () { copyTextToClipboard(ptext, cb); });
            // The example button exists only for the three
            // prompt types, and its icon follows the type (see
            // PROMPT_TYPES above); a "none" prompt gets no
            // button at all — eb stays null and every use below
            // is guarded.
            // Batch -65 (Part B): for a public viewer the button
            // exists ONLY when this step already has a built
            // example — they get "উদাহরণ দেখুন"; with nothing
            // built there is NO request button for them at all.
            var ptype = pel.getAttribute("data-ptype") || (PROMPT_TYPES[it.id] && PROMPT_TYPES[it.id][i]) || "content";
            var eb = null;
            if ((ptype === "image" || ptype === "video" || ptype === "content") && (built || canEdit())) {
              eb = makeToolBtn(exampleIconFor(built, headingText, ptext, ptype), "উদাহরণ", "এই ধাপের উদাহরণ");
            }
            // Updates-tab identity for this step (card, title,
            // step label, heading text) — handed to toggleExample
            // so a request made here can appear as its own entry
            // in the আপডেট tab the moment it is made.
            var ebMeta = { cardId: it.id, title: it.title, stepLabel: stepLabelOf(String(headingText || "").trim()), match: String(headingText || "").trim() };
            if (eb) eb.addEventListener("click", function () { toggleExample(key, slot, eb, builtObjForStep(it.id, headingText), preview, ebMeta, headingText); });
            if (preview) {
              // Preview cards (user's decision, 2026-11-29 — the
              // full-width Option-4 bar is reverted to the earlier
              // separate-buttons style): THREE separate buttons in
              // one row — the coloured main "Prompt" button toggles
              // the prompt text open/closed (hidden at first) and
              // carries an eye icon BEFORE its "Prompt" text, as
              // part of the button itself: closed eye while the
              // prompt is hidden, open eye while it is shown. The
              // outline কপি button copies the prompt exactly, and
              // the outline উদাহরণ button keeps its toggleExample
              // behaviour (with the request cancel toggle). The
              // row sits where the prompt box was, above the
              // (initially hidden) prompt text.
              var pb = document.createElement("button");
              pb.type = "button";
              pb.className = "tool-btn prompt-main";
              pb.setAttribute("aria-label", "প্রম্পট দেখুন বা লুকান");
              pb.setAttribute("aria-pressed", "false");
              pb.innerHTML = EYE_OFF_SVG + "<span>প্রম্পট দেখুন</span>";
              pel.hidden = true;
              pb.addEventListener("click", function () {
                var show = pel.hidden;
                pel.hidden = !show;
                pb.setAttribute("aria-pressed", show ? "true" : "false");
                pb.innerHTML = (show ? EYE_SVG : EYE_OFF_SVG) + "<span>প্রম্পট দেখুন</span>";
              });
              tools.appendChild(pb);
              tools.appendChild(cb);
              if (eb) tools.appendChild(eb);
              pel.parentNode.insertBefore(tools, pel);
              pel.parentNode.insertBefore(slot, pel.nextSibling);
            } else {
              tools.appendChild(cb);
              if (eb) tools.appendChild(eb);
              pel.parentNode.insertBefore(tools, pel.nextSibling);
              tools.parentNode.insertBefore(slot, tools.nextSibling);
            }
            if (built && eb) {
              // a show/hide TOGGLE — "উদাহরণ দেখুন" (GREEN, the
              // .has-example class) while the example is hidden,
              // "উদাহরণ বন্ধ করুন" (DEEP TEAL-GREEN) once it is
              // shown. The label/colour flip happens ONLY when
              // showBuiltExample's onReady fires — the load
              // countdown over, the example arrived and open —
              // never at the tap itself (user's rules,
              // 2026-11-30, ported from the Muse page).
              // A built example supersedes any stored request
              // for this step: drop it, so no "অনুরোধ হয়েছে"
              // state or request note can linger for the step.
              if (exampleRequests[key]) {
                delete exampleRequests[key];
                saveStore("library-example-requests-v1", exampleRequests);
                syncExampleRequestToState(key);
                setExampleRequestDocStatus(key, "done");
                // The built example supersedes the request: its
                // Updates-tab entry flips from countdown to the
                // তৈরি + built-time form in this same moment.
                markUpdateBuilt(key);
              }
              eb.classList.add("has-example");
              var ebs = eb.querySelector("span");
              if (ebs) ebs.textContent = "উদাহরণ দেখুন";
              eb.setAttribute("aria-pressed", "false");
              if (exampleShown[key]) {
                showBuiltExample(slot, built, function () {
                  if (!exampleShown[key]) return;
                  eb.setAttribute("aria-pressed", "true");
                  if (ebs) ebs.textContent = "উদাহরণ বন্ধ করুন";
                }, canEdit() ? function () { deleteBuiltExample(key, ebMeta, slot, eb); } : null);
              }
            } else if (eb && exampleRequests[key]) {
              markRequested(eb);
              showRequestNote(slot, key);
            }
          });
          // Under-buttons line for the LAST prompt block
          // (user's divider rule, 2026-11-30, narrowed by
          // batch -39 below): intermediate blocks rely on the
          // next section's top line, so no junction ever shows
          // two lines. Skipped when a .steps-final block follows
          // the last prompt — its own top border is then the
          // single line under the buttons.
          // Divider lines only BETWEEN steps (user's rule,
          // batch -39, 2026-12-02): no line above the FIRST
          // step's heading, and no line under the LAST step's
          // buttons when nothing follows it inside the box —
          // the stray top and bottom lines are gone; the lines
          // between steps stay exactly as they were. (This is
          // also what made card 74's last step row look
          // different from its other steps: the last row alone
          // carried .prompt-divided — full-bleed side margins,
          // extra bottom padding and the line under its
          // buttons. With the line gone the row is built
          // exactly like every other step's.)
          var firstDivided = sp.querySelector(".step-sec.prompt-divided");
          if (firstDivided) firstDivided.classList.remove("prompt-divided");
          if (lastTools) {
            var finEl = sp.querySelector(".steps-final");
            var lastSec = lastTools.closest ? lastTools.closest(".step-sec") : null;
            var finAfter = false;
            if (finEl && lastSec && !lastSec.contains(finEl)) {
              finAfter = !!(lastSec.compareDocumentPosition(finEl) & Node.DOCUMENT_POSITION_FOLLOWING);
            }
            var contentAfter = finAfter;
            if (!contentAfter && lastSec) {
              var sib = lastSec.nextElementSibling;
              while (sib) {
                if ((sib.textContent || "").trim() || sib.querySelector("img, video")) { contentAfter = true; break; }
                sib = sib.nextElementSibling;
              }
            }
            // Batch -41 (user's rule, 2026-12-02): NO divider
            // line directly before a solid-colour band — the
            // মূল শিক্ষা band (.steps-lesson), the roadmap
            // band, a করণীয়/সতর্কতা box (.step-act) or the
            // final band. The band's own background is what
            // separates it; a line at its edge only dirties it.
            // (This is the stray line that survived under the
            // last prompt of "নিজের কাজের টুল এখন নিজেই বানান —
            // ৮টি প্রম্পট", whose lesson band follows the last
            // step as a sibling.) The first real content element
            // after the buttons row decides: inside a band → no
            // line; anything else → the line stays.
            var bandAfter = false;
            var allEls = sp.querySelectorAll("*");
            var pastTools = false;
            for (var ai = 0; ai < allEls.length; ai++) {
              var ael = allEls[ai];
              if (ael === lastTools) { pastTools = true; continue; }
              if (!pastTools || lastTools.contains(ael)) continue;
              if ((ael.textContent || "").trim() || ael.tagName === "IMG" || ael.tagName === "VIDEO" || ael.querySelector("img, video")) {
                bandAfter = !!(ael.closest && ael.closest(".steps-lesson, .steps-final, .roadmap, .step-act"));
                break;
              }
            }
            if (!finAfter && !bandAfter && contentAfter) lastTools.classList.add("prompt-divided");
          }
          // Batch -41, the mirror case: a step section whose
          // previous content sibling IS a solid band loses its
          // top line too — the line would sit on the band's own
          // bottom edge. Lines live only between blocks on the
          // plain background.
          Array.prototype.forEach.call(sp.querySelectorAll(".step-sec.prompt-divided"), function (secEl) {
            var prev = secEl.previousElementSibling;
            while (prev && !(prev.textContent || "").trim() && !prev.querySelector("img, video")) prev = prev.previousElementSibling;
            if (prev && prev.matches && prev.matches(".steps-lesson, .steps-final, .roadmap, .step-act")) secEl.classList.remove("prompt-divided");
          });
        } else {
          // Plain prompt/instruction box: tools sit beside the box label.
          boxTools.hidden = false;
          // Note 1 (preview cards): the same three-button rule — the
          // coloured Prompt button joins the row and the box text
          // starts hidden behind it. Other cards keep the box as-is.
          var pb3 = document.getElementById("boxPromptBtn");
          var spEl = document.getElementById("sheetPrompt");
          var boxCopyBtnEl = document.getElementById("boxCopyBtn");
          if (preview) {
            // Preview cards (user's decision, 2026-11-29 — the
            // full-width Option-4 bar is reverted to the earlier
            // separate-buttons style, same as the rich-box path):
            // THREE separate buttons in the row — the coloured
            // main "Prompt" button toggles the box open/closed
            // (hidden at first) and carries an eye icon BEFORE
            // its "Prompt" text, as part of the button itself:
            // closed eye while the box is hidden, open eye while
            // it is shown. The outline কপি button copies without
            // toggling, and উদাহরণ keeps its icon and its
            // behaviour (with the request cancel toggle).
            pb3.hidden = false;
            spEl.hidden = true;
            pb3.setAttribute("aria-pressed", "false");
            pb3.className = "tool-btn prompt-main";
            pb3.innerHTML = EYE_OFF_SVG + "<span>প্রম্পট দেখুন</span>";
            pb3.onclick = function () {
              var show = spEl.hidden;
              spEl.hidden = !show;
              pb3.setAttribute("aria-pressed", show ? "true" : "false");
              pb3.innerHTML = (show ? EYE_SVG : EYE_OFF_SVG) + "<span>প্রম্পট দেখুন</span>";
            };
            boxCopyBtnEl.className = "tool-btn";
            boxCopyBtnEl.innerHTML = COPY_SVG + "<span>কপি</span>";
                      } else {
            // Restore the original separate buttons for every other card.
            boxTools.classList.remove("prompt-bar");
            document.getElementById("boxExampleBtn").classList.remove("bar-seg");
            var comboOld = document.getElementById("boxCombo");
            if (comboOld && comboOld.parentNode === boxTools) {
              boxTools.insertBefore(pb3, comboOld);
              boxTools.insertBefore(boxCopyBtnEl, comboOld);
              boxTools.insertBefore(document.getElementById("boxExampleBtn"), comboOld);
              comboOld.remove();
            }
            pb3.hidden = true;
            pb3.onclick = null;
            pb3.className = "tool-btn prompt-main";
            pb3.innerHTML = "Prompt";
            boxCopyBtnEl.className = "tool-btn";
            boxCopyBtnEl.innerHTML = COPY_SVG + "<span>কপি</span>";
          }
          var key = it.id + ":box";
          document.getElementById("boxCopyBtn").onclick = function () { copyTextToClipboard(boxText(it), document.getElementById("boxCopyBtn")); };
          var eb2 = document.getElementById("boxExampleBtn");
          // When Mini has added an example to this card (it.example),
          // the button becomes "উদাহরণ দেখুন" and toggles that
          // example in the slot under the buttons; with no example
          // it keeps the request toggle (user's rule, 2026-11-30).
          var boxBuilt = it.example ? { text: it.example } : null;
          // The box button's icon follows the example type too
          // (user's rule, 2026-11-30), inferred from the box
          // label + card title + prompt text.
          var boxLabelEl = document.getElementById("sheetBoxLabel");
          var boxHeading = (boxLabelEl ? boxLabelEl.textContent : "") + " " + (it.title || "");
          setBtnIcon(eb2, exampleIconFor(boxBuilt, boxHeading, boxText(it)));
          eb2.onclick = function () {
            if (boxBuilt) {
              var sbT = eb2.querySelector("span");
              if (exampleShown[key]) {
                delete exampleShown[key];
                boxSlot.hidden = true;
                boxSlot.innerHTML = "";
                eb2.setAttribute("aria-pressed", "false");
                if (sbT) sbT.textContent = "উদাহরণ দেখুন";
              } else {
                exampleShown[key] = true;
                showTextExample(boxSlot, boxBuilt.text);
                eb2.setAttribute("aria-pressed", "true");
                if (sbT) sbT.textContent = "উদাহরণ বন্ধ করুন";
              }
              saveStore("library-example-shown-v1", exampleShown);
            } else {
              toggleExample(key, boxSlot, eb2, null, preview, { cardId: it.id, title: it.title, stepLabel: "", match: "" }, boxHeading);
            }
          };
          if (boxBuilt) {
            eb2.classList.remove("requested");
            eb2.classList.add("has-example");
            var sb2 = eb2.querySelector("span");
            if (sb2) sb2.textContent = exampleShown[key] ? "উদাহরণ বন্ধ করুন" : "উদাহরণ দেখুন";
            eb2.setAttribute("aria-pressed", exampleShown[key] ? "true" : "false");
            if (exampleShown[key]) showTextExample(boxSlot, boxBuilt.text);
          }
          else if (exampleRequests[key]) { markRequested(eb2); showRequestNote(boxSlot, key); }
          else {
            eb2.classList.remove("requested");
            var s2 = eb2.querySelector("span");
            if (s2) s2.textContent = "উদাহরণ";
          }
          // Batch -65 (Part B): on the plain box too, a public
          // viewer gets NO request button — the button shows
          // only when a built (text) example exists.
          if (!canEdit() && !boxBuilt) { eb2.hidden = true; eb2.onclick = null; }
          else eb2.hidden = false;
        }
      }

      // ---------- Card chat removed (Batch -57, 2026-12-03) ----------
      // The user removed the "AI ke bolun" chat section from the
      // card detail sheet: he works through the example buttons
      // and will ask if he wants chat back. The Firestore
      // chatRequests/chatReplies documents are untouched (they
      // stay as records and standing photo references), and the
      // local chat stores are left in place -- only the UI and
      // its code are gone.

      // ---------- Controls ----------
      // Batch -65 (user's voice-call decisions, 2026-12-04): the
      // menu's sticky bottom bar is REMOVED entirely — সোর্স
      // pill, ★ প্রিয় pill, গ্যালারি/বোর্ড icons, the ✓/রিসেট
      // button and the menu's অবস্থা segments all went with it.
      // Status selection now lives in the header dropdown
      // (batch -64) and the detail sheet's picker; ★ প্রিয়
      // filtering lives in the dropdown's প্রিয়; reset is the
      // logo/title (goHome). সোর্স is its own one-line dropdown
      // section in the menu body, directly above লাইভ উদাহরণ
      // (markup in index.html) — its content and logic below
      // are the same the bar's popover carried.
      var miSrcBtn = document.getElementById("miSrcBtn");
      var miSrcPop = document.getElementById("miSrcPop");
      var statusSegBtns = Array.prototype.slice.call(document.querySelectorAll(".filter-status button"));
      function syncStatusSeg() {
        statusSegBtns.forEach(function (b) {
        b.setAttribute("aria-pressed", b.getAttribute("data-fstatus") === state.status ? "true" : "false");
        });
      }
      // Batch -65: the menu's status segments, ★ প্রিয় pill
      // and গ্যালারি/বোর্ড icons were removed with the sticky
      // bar, so statusSegBtns is always empty now and
      // syncStatusSeg() has nothing to sync — it stays only
      // because the header dropdown's handler calls it.
      syncStatusSeg();
      // সোর্স section is collapsible (user's update, 2026-12-01):
      // only its heading line with a chevron shows by default;
      // a tap opens/closes the body.
      var srcToggle = document.getElementById("srcToggle");
      var srcBody = document.getElementById("srcBody");
      if (srcToggle && srcBody) {
        srcToggle.addEventListener("click", function () {
          var open = srcToggle.getAttribute("aria-expanded") === "true";
          srcToggle.setAttribute("aria-expanded", open ? "false" : "true");
          srcBody.hidden = open;
        });
      }
      // Batch -65: the সোর্স dropdown section in the menu body
      // (directly above লাইভ উদাহরণ) opens this source panel —
      // the same content the removed sticky bar's popover
      // carried (batch -59/-60): informational profile cards
      // (avatar, name, entry count, profile link), display
      // only, plus the add-a-source option below them.
      var miSrcList = document.getElementById("miSrcList");
      // Batch -60 (user's order, 2026-12-04): the menu's upper
      // সোর্স section is REMOVED; this popover now carries the
      // same informational profile cards it had (avatar, name,
      // entry count, profile link) — display only, NOT selectable
      // (no source filtering from here, no tick). Below the cards
      // sits the add-a-source option: the user pastes a page or
      // profile link, it is written to the Firestore
      // "sourceRequests" collection as pending, and Mini verifies
      // and adds the source automatically.
      // Batch -71: per-source collection toggles (see the
      // srcToggles note at the top of this file). Only the
      // signed-in owner may flip one; the flip persists
      // locally at once and to the userState "settings" doc
      // through window.__saveSrcToggles when Firebase is
      // ready.
      // Batch -73 (2026-12-07, user's order): the ON note no
      // longer counts down minutes — a press now grants
      // collection of up to 5 cards from that source and the
      // backend turns the toggle off once they are placed,
      // so the 30-second countdown refresh timer is gone;
      // remote changes still re-render at once through
      // window.__syncSrcTogglesUI below.
      function onSrcToggleClick(ev) {
        var btn = ev && ev.currentTarget;
        if (!btn) return;
        var key = btn.getAttribute("data-key");
        if (!key) return;
        if (!(fb && fb.isOwner)) {
          showToast("শুধু সাইন-ইন করা মালিক টগল বদলাতে পারবেন");
          return;
        }
        if (srcToggleOn(key)) { srcToggles[key] = 0; delete srcQuota[key]; }
        else {
          srcToggles[key] = Date.now();
          srcQuota[key] = { target: srcAmount, done: 0 };
        }
        saveSrcTogglesLocal();
        buildSrcList();
        if (window.__saveSrcToggles) window.__saveSrcToggles();
      }
      // Batch -74: the amount buttons — the owner picks how
      // many cards the next toggle press grants (one choice
      // shared by all sources). Persists locally at once and
      // to the settings doc through window.__saveSrcToggles,
      // the same save path as the toggles.
      function onSrcAmountClick(ev) {
        var btn = ev && ev.currentTarget;
        if (!btn) return;
        var n = Number(btn.getAttribute("data-amount") || 0);
        if (SRC_AMOUNTS.indexOf(n) === -1) return;
        if (!(fb && fb.isOwner)) {
          showToast("শুধু সাইন-ইন করা মালিক কার্ডের সংখ্যা বদলাতে পারবেন");
          return;
        }
        if (n === srcAmount) return;
        srcAmount = n;
        saveSrcAmountLocal();
        buildSrcList();
        if (window.__saveSrcToggles) window.__saveSrcToggles();
      }
      // Batch -75: the বাদ count button opens/closes that
      // source's skipped-post review list (view-only).
      // Batch -76 (2026-12-07, user's feedback): the count
      // itself is plain text now ("Kটি পোস্ট বাদ") and a
      // separate "রিভিউ" button beside it opens the list.
      // Batch -78 (2026-12-07, user's voice-call feedback):
      // the list no longer opens inline under the card —
      // "রিভিউ" opens a popup (detail-popup style) holding
      // that source's skipped posts; openSkipKey now names
      // the source whose popup is open ("" = none).
      function onSrcReviewClick(ev) {
        var btn = ev && ev.currentTarget;
        if (!btn) return;
        var key = btn.getAttribute("data-key") || "";
        if (!key) return;
        openSrcReview(key);
      }
      // Batch -78: the review popup — one lazily built
      // overlay (the cardConfirm pattern), above the menu
      // sheet. The menu underneath never moves, so closing
      // the popup lands exactly where the reader was.
      var srcReviewEl = null;
      function ensureSrcReviewPopup() {
        if (srcReviewEl) return srcReviewEl;
        srcReviewEl = document.createElement("div");
        srcReviewEl.className = "src-review-overlay";
        srcReviewEl.hidden = true;
        srcReviewEl.innerHTML =
          '<div class="src-review-box" role="dialog" aria-modal="true" aria-label="বাদ যাওয়া পোস্ট">' +
            '<div class="src-review-head">' +
              '<p class="src-review-title"></p>' +
              '<button type="button" class="src-review-close" aria-label="বন্ধ করুন">×</button>' +
            '</div>' +
            '<div class="src-review-list"></div>' +
          '</div>';
        document.body.appendChild(srcReviewEl);
        srcReviewEl.addEventListener("click", function (ev) { if (ev.target === srcReviewEl) closeSrcReview(); });
        srcReviewEl.querySelector(".src-review-close").addEventListener("click", closeSrcReview);
        return srcReviewEl;
      }
      function openSrcReview(key) {
        ensureSrcReviewPopup();
        openSkipKey = key;
        buildSrcList();
        if (srcReviewEl.hidden) {
          srcReviewEl.hidden = false;
          lockScroll();
        }
        renderSrcReviewList();
      }
      function closeSrcReview() {
        if (!srcReviewEl || srcReviewEl.hidden) return;
        srcReviewEl.hidden = true;
        openSkipKey = "";
        unlockScroll();
        buildSrcList();
      }
      // Batch -78: render the open popup's list from the
      // current stats. Each item follows the লাইভ উদাহরণ
      // separation rhythm (styles.css): a short heading,
      // the original-post link when there is one, and the
      // যুক্ত করো / বাদ দাও pair below in two clearly
      // different colours. The add/discard handlers are
      // the very same ones the inline list used — they
      // re-render through buildSrcList, whose tail calls
      // back into this function while the popup is open,
      // so the list updates in place.
      function renderSrcReviewList() {
        if (!srcReviewEl || srcReviewEl.hidden || !openSkipKey) return;
        var key = openSkipKey;
        var src = SOURCES[key];
        var st = srcStatsFor(key, 0);
        var titleEl = srcReviewEl.querySelector(".src-review-title");
        // Batch -82 (2026-12-07, user's voice feedback):
        // the popup heading shows ONLY the profile name —
        // the "বাদ যাওয়া পোস্ট — " prefix is gone.
        if (titleEl) titleEl.textContent = src ? src.name : "";
        var listEl = srcReviewEl.querySelector(".src-review-list");
        if (!listEl) return;
        var items = (st && st.skipped) ? st.skipped.slice(0, 30) : [];
        if (!items.length) {
          listEl.classList.add("is-empty");
          listEl.innerHTML = '<p class="src-review-empty">কোনো বাদ যাওয়া পোস্ট নেই</p>';
          return;
        }
        listEl.classList.remove("is-empty");
        var sentAdds = reviewAddsSent();
        var html = "";
        items.forEach(function (e, ei) {
          if (!e) return;
          var addSent = sentAdds.indexOf(reviewAddId(key, e)) !== -1;
          // Batch -80 (2026-12-07, user's voice feedback):
          // a small muted WHY line under the heading (the
          // skipped entry's own "why", one line, ellipsis
          // when long), and "বাদ দাও" is now an ICON-ONLY
          // button — a trash glyph, no text; the aria-label
          // keeps its name and the discard behaviour (the
          // same onSrcDiscardClick + srcDiscarded write) is
          // untouched.
          // Batch -83 (2026-12-07, user's voice feedback):
          // the item's actions now share ONE row —
          // [আসল পোস্ট] [যুক্ত করো] [বাদ দাও icon] — the
          // post link moves INTO the button row as an
          // outline chip carrying an up-right arrow
          // glyph, and "যুক্ত করো" gains a plus glyph;
          // the two text buttons are equal size
          // (styles.css batch -83 block). No URL → no
          // post button; the row then holds just the
          // add + discard buttons.
          html += '<div class="src-review-item">' +
            '<p class="src-review-item-head">' + esc(skipHead(e.t)) + '</p>' +
            (e.why ? '<p class="src-review-item-why">' + esc(e.why) + '</p>' : '') +
            '<div class="src-review-btns">' +
              (e.url ? '<a class="chip src-post-btn" href="' + esc(e.url) + '" target="_blank" rel="noopener">আসল পোস্ট<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M8 7h9v9"/></svg></a>' : '') +
              '<button type="button" class="chip src-add-btn" data-key="' + esc(key) + '" data-idx="' + ei + '"' + (addSent ? ' disabled' : '') + '><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>' + (addSent ? 'অনুরোধ পাঠানো হয়েছে' : 'যুক্ত করো') + '</button>' +
              '<button type="button" class="chip src-discard-btn" data-key="' + esc(key) + '" data-idx="' + ei + '" aria-label="বাদ দাও" title="বাদ দাও"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/><path d="M6.5 7l.9 12.1A1 1 0 0 0 8.4 20h7.2a1 1 0 0 0 1-0.9L17.5 7"/><path d="M10 11v5M14 11v5"/></svg></button>' +
            '</div>' +
            '</div>';
        });
        listEl.innerHTML = html;
        try {
          var pAddBtns = listEl.querySelectorAll(".src-add-btn");
          for (var pai = 0; pai < pAddBtns.length; pai++) {
            pAddBtns[pai].addEventListener("click", onSrcReviewAddClick);
          }
          var pDisBtns = listEl.querySelectorAll(".src-discard-btn");
          for (var pdi = 0; pdi < pDisBtns.length; pdi++) {
            pDisBtns[pdi].addEventListener("click", onSrcDiscardClick);
          }
        } catch (e) {}
      }
      // Batch -76: the review list's "যুক্ত করো" button —
      // the owner, after reading the original post, asks
      // for that skipped post to be carded after all. The
      // request lands in the Firestore "reviewAdds"
      // collection ({sourceKey, url, title, createdAt});
      // Mini's checks pick it up from there. The sent
      // state is remembered in localStorage so the button
      // cannot be pressed twice for the same post.
      var REVIEW_ADDS_KEY = "ai-lib-review-adds-v1";
      function reviewAddsSent() {
        try {
          var a = JSON.parse(window.localStorage.getItem(REVIEW_ADDS_KEY) || "[]");
          return Array.isArray(a) ? a : [];
        } catch (e) { return []; }
      }
      function reviewAddId(key, e) {
        return key + "|" + ((e && (e.url || e.t)) || "");
      }
      function markReviewAddSent(id) {
        var a = reviewAddsSent();
        if (a.indexOf(id) !== -1) return;
        a.push(id);
        try { window.localStorage.setItem(REVIEW_ADDS_KEY, JSON.stringify(a)); } catch (e) {}
      }
      function sendReviewAdd(key, e) {
        var f = fb && fb.fns;
        if (!f || !fb.db) return Promise.reject(new Error("firebase-not-ready"));
        return f.addDoc(f.collection(fb.db, "reviewAdds"), {
          sourceKey: key,
          url: (e && e.url) || "",
          title: (e && e.t) || "",
          createdAt: f.serverTimestamp ? f.serverTimestamp() : null
        });
      }
      function onSrcReviewAddClick(ev) {
        var btn = ev && ev.currentTarget;
        if (!btn || btn.disabled) return;
        var key = btn.getAttribute("data-key") || "";
        var idx = Number(btn.getAttribute("data-idx"));
        if (!key || !(idx >= 0)) return;
        var st = srcStatsFor(key, 0);
        var e = st && st.skipped ? st.skipped[idx] : null;
        if (!e) return;
        if (!(fb && fb.isOwner)) {
          showToast("শুধু সাইন-ইন করা মালিক যোগ করার অনুরোধ পাঠাতে পারবেন");
          return;
        }
        btn.disabled = true;
        btn.textContent = "পাঠানো হচ্ছে…";
        sendReviewAdd(key, e).then(function () {
          markReviewAddSent(reviewAddId(key, e));
          buildSrcList();
          showToast("অনুরোধ পাঠানো হয়েছে");
        }).catch(function () {
          btn.disabled = false;
          btn.textContent = "যুক্ত করো";
          showToast("এখন পাঠানো যায়নি — পরে আবার চেষ্টা করুন");
        });
      }
      // Batch -77 (2026-12-07, user's order): the review
      // list's "বাদ দাও" button, beside "যুক্ত করো" — the
      // owner throws a skipped post away for good. The
      // entry leaves srcStats[key].skipped at once and
      // reviewed drops with it, so the counts line
      // (reviewed − taken) stays exact; the post's url
      // (its title when it has no url) joins srcDiscarded
      // in the settings doc so collection runs never
      // re-add it. A failed save restores the entry.
      function onSrcDiscardClick(ev) {
        var btn = ev && ev.currentTarget;
        if (!btn || btn.disabled) return;
        var key = btn.getAttribute("data-key") || "";
        var idx = Number(btn.getAttribute("data-idx"));
        if (!key || !(idx >= 0)) return;
        var st0 = srcStatsFor(key, 0);
        var e = st0 && st0.skipped ? st0.skipped[idx] : null;
        if (!e) return;
        if (!(fb && fb.isOwner)) {
          showToast("শুধু সাইন-ইন করা মালিক বাদ দিতে পারবেন");
          return;
        }
        // Materialise the effective stats (cloud or seed)
        // into srcStats, so the removal is what gets saved.
        var hadStats = Object.prototype.hasOwnProperty.call(srcStats, key);
        var prevStats = srcStats[key];
        var prevDiscarded = srcDiscarded.slice();
        var work = { reviewed: st0.reviewed, taken: st0.taken, skipped: st0.skipped.slice() };
        work.skipped.splice(idx, 1);
        if (work.reviewed > work.taken) work.reviewed -= 1;
        srcStats[key] = work;
        var ident = e.url || e.t || "";
        if (ident && srcDiscarded.indexOf(ident) === -1) srcDiscarded.push(ident);
        buildSrcList();
        var revert = function () {
          if (hadStats) srcStats[key] = prevStats; else delete srcStats[key];
          srcDiscarded = prevDiscarded;
          buildSrcList();
          showToast("এখন সেভ করা যায়নি — পরে আবার চেষ্টা করুন");
        };
        var saved = null;
        try { saved = window.__saveSrcDiscard ? window.__saveSrcDiscard(key) : null; } catch (err) { saved = null; }
        if (!saved || !saved.then) { revert(); return; }
        saved.then(function () {
          showToast("বাদ দেওয়া হয়েছে");
        }).catch(revert);
      }
      // Batch -76: a review item's simple heading — the
      // skipped entry's own words, trimmed to at most
      // five words (the user's ৩–৫ শব্দের হেডিং rule).
      // Batch -79: the 5-word cut must never leave a
      // dangling separator at the end (e.g. "ছবির সেট
      // (১১টি ছবি) —") — trailing separator words are
      // dropped and trailing separator characters are
      // stripped from the last remaining word.
      function skipHead(t) {
        var w = String(t || "").trim().split(/\s+/).filter(function (x) { return !!x; });
        if (!w.length) return "বাদ যাওয়া পোস্ট";
        var out = w.slice(0, 5);
        var sepTail = /[-—–·•,;:→»…]+$/;
        while (out.length > 1) {
          var last = out[out.length - 1].replace(sepTail, "");
          if (last) { out[out.length - 1] = last; break; }
          out.pop();
        }
        var s = out.join(" ").trim();
        if (!s || /^[-—–·•,;:→»…\s]+$/.test(s)) return "বাদ যাওয়া পোস্ট";
        return s;
      }
      // Batch -71: the Firebase userState listener calls this
      // when the toggle map arrives from another device —
      // re-render the list silently.
      window.__syncSrcTogglesUI = function () {
        try { buildSrcList(); } catch (e) {}
      };
      function buildSrcList() {
        if (!miSrcList) return;
        var counts = {};
        var total = 0;
        ITEMS.forEach(function (it) {
          if (deletedCards[it.id]) return;
          total++;
          counts[it.src] = (counts[it.src] || 0) + 1;
        });
        var keys = Object.keys(SOURCES);
        var html = '<div class="src-summary"><span class="src-summary-num">' + bnNum(total) + 'টা এন্ট্রি</span>' +
          '<span class="src-summary-sub">' + bnNum(keys.length) + 'টা প্রোফাইল থেকে সংগ্রহ</span></div>';
        // Batch -78: the source cards form ONE grouped
        // block (.src-group) in the লাইভ উদাহরণ rhythm —
        // first card rounds only its top corners, the last
        // only its bottom corners, hairlines between
        // (styles.css). The summary above stays OUTSIDE
        // the group: plain text, no container.
        html += '<div class="src-group">';
        keys.forEach(function (k, idx) {
          var src = SOURCES[k];
          var n = counts[k] || 0;
          var togOn = srcToggleOn(k);
          // Batch -74: while a session runs, the note counts
          // live from srcQuota — arrived up, remaining down.
          // Sessions started before srcQuota existed keep
          // the batch -73 line.
          var onNote = '';
          if (togOn) {
            var q = srcQuota[k];
            if (q && Number(q.target) > 0) {
              var qDone = Number(q.done) || 0;
              var qLeft = Number(q.target) - qDone;
              if (qLeft < 0) qLeft = 0;
              onNote = qDone > 0
                ? 'চালু আছে · ' + bnNum(qDone) + 'টি এসেছে · আর ' + bnNum(qLeft) + 'টি আনা হচ্ছে'
                : 'চালু আছে · ' + bnNum(q.target) + 'টি কার্ড আনা হচ্ছে';
            } else {
              onNote = 'চালু আছে · ৫টি কার্ড আনা হচ্ছে';
            }
          }
          // Batch -75: honest counts from srcStats (cloud or
          // seed) — reviewed / taken / skipped. Batch -76:
          // the বাদ count is plain text; the রিভিউ button
          // beside it opens the review list below.
          var st = srcStatsFor(k, n);
          var kSkip = st.reviewed - st.taken;
          if (kSkip < 0) kSkip = 0;
          // Batch -76 (2026-12-07, user's feedback): the
          // card is laid out in the লাইভ উদাহরণ (upd-item)
          // rhythm — first line: avatar + name with the
          // toggle at the line's right end (in flow, no
          // longer absolute); below it ONE counts line
          // (batch -83 wording: "Nটি পোস্ট থেকে Mটি
          // যুক্ত হয়েছে · Kটি পোস্ট বাদ");
          // below that only the profile link, then the
          // live on-note when a session runs.
          // Batch -78 (2026-12-07, user's voice-call
          // feedback): the রিভিউ button moves OFF the
          // counts line onto the profile-link line — link
          // at the left, রিভিউ at that line's far right
          // end — and the skipped list itself now opens
          // in the review popup (renderSrcReviewList),
          // no longer inline under the card.
          // Batch -82 (2026-12-07, user's voice
          // CORRECTION): the toggle must NOT sit on the
          // profile-name line at all — it leaves .src-head
          // and becomes a direct child of the card, pinned
          // by CSS to the card's own top-right end
          // (styles.css batch -82 block). The batch -80
          // knob-in-track fix is untouched.
          html += '<div class="src-card mi-src-card">' +
            '<div class="src-head">' +
              '<span class="src-avatar src-av-' + ((idx % 3) + 1) + '" aria-hidden="true">' + esc(src.name.charAt(0)) + '</span>' +
              '<p class="src-name">' + esc(src.name) + '</p>' +
            '</div>' +
            '<button type="button" class="src-toggle" role="switch" data-key="' + esc(k) + '" aria-checked="' + (togOn ? 'true' : 'false') + '" aria-label="' + esc(src.name) + ' সংগ্রহ টগল"><span class="src-toggle-knob"></span></button>' +
            '<p class="src-meta"><span class="src-counts">' + bnNum(st.reviewed) + 'টি পোস্ট থেকে ' + bnNum(st.taken) + 'টি যুক্ত হয়েছে · ' + bnNum(kSkip) + 'টি পোস্ট বাদ</span></p>' +
            '<div class="src-link-row"><a class="src-link" href="' + esc(src.url) + '" target="_blank" rel="noopener">' + esc(src.label) + '</a>' +
              (st.skipped.length
                ? '<button type="button" class="src-review-btn" data-key="' + esc(k) + '" aria-expanded="' + (openSkipKey === k ? 'true' : 'false') + '">রিভিউ</button>'
                : '') + '</div>' +
            (onNote ? '<p class="src-on-note">' + onNote + '</p>' : '') +
            '</div>';
        });
        html += '</div>';
        // Batch -74: the amount row — under the source
        // cards, above the add-a-source form. The selected
        // amount is what the next toggle press grants.
        html += '<div class="chips src-amount-row" role="group" aria-label="একবারে কয়টি কার্ড আনতে চান">';
        SRC_AMOUNTS.forEach(function (n) {
          html += '<button type="button" class="chip src-amount-btn" data-amount="' + n + '" aria-pressed="' + (n === srcAmount ? 'true' : 'false') + '">' + bnNum(n) + 'টি কার্ড</button>';
        });
        html += '</div>';
        html += '<p class="src-rule"><span class="k">নিয়ম:</span> যে পোস্ট একবার নেওয়া হয়েছে তা আর নেওয়া হবে না।</p>';
        miSrcList.innerHTML = html;
        try {
          var togBtns = miSrcList.querySelectorAll(".src-toggle");
          for (var ti = 0; ti < togBtns.length; ti++) {
            togBtns[ti].addEventListener("click", onSrcToggleClick);
          }
          var amtBtns = miSrcList.querySelectorAll(".src-amount-btn");
          for (var abi = 0; abi < amtBtns.length; abi++) {
            amtBtns[abi].addEventListener("click", onSrcAmountClick);
          }
          var skipBtns = miSrcList.querySelectorAll(".src-review-btn");
          for (var sbi = 0; sbi < skipBtns.length; sbi++) {
            skipBtns[sbi].addEventListener("click", onSrcReviewClick);
          }
          var addBtns = miSrcList.querySelectorAll(".src-add-btn");
          for (var adi = 0; adi < addBtns.length; adi++) {
            addBtns[adi].addEventListener("click", onSrcReviewAddClick);
          }
          var disBtns = miSrcList.querySelectorAll(".src-discard-btn");
          for (var ddi = 0; ddi < disBtns.length; ddi++) {
            disBtns[ddi].addEventListener("click", onSrcDiscardClick);
          }
        } catch (e) {}
        // Batch -78: while the review popup is open, keep
        // its list in step with the panel — an add/discard
        // pressed inside the popup re-renders through
        // here. A no-op when the popup is closed.
        renderSrcReviewList();
      }
      var miSrcAddBtn = document.getElementById("miSrcAddBtn");
      var miSrcAddForm = document.getElementById("miSrcAddForm");
      var miSrcAddInput = document.getElementById("miSrcAddInput");
      var miSrcAddGo = document.getElementById("miSrcAddGo");
      var miSrcAddNote = document.getElementById("miSrcAddNote");
      // Batch -61 (user's order, 2026-12-04): if the
      // sourceRequests write cannot go out (quota, offline,
      // not signed in), the pasted link is NOT lost — it waits
      // in a localStorage queue on this device and is retried
      // whenever the source popover opens; the note under the
      // form tells the user it will be sent later.
      var SRC_REQ_QUEUE_KEY = "ai-lib-src-req-queue-v1";
      function srcReqQueue() {
        try {
          var q = JSON.parse(window.localStorage.getItem(SRC_REQ_QUEUE_KEY) || "[]");
          return Array.isArray(q) ? q : [];
        } catch (e) { return []; }
      }
      function srcReqQueueSave(q) {
        try { window.localStorage.setItem(SRC_REQ_QUEUE_KEY, JSON.stringify(q)); } catch (e) {}
      }
      function srcReqQueueAdd(url) {
        var q = srcReqQueue();
        if (q.indexOf(url) === -1) { q.push(url); srcReqQueueSave(q); }
      }
      function sendSrcRequest(url) {
        var f = fb.fns;
        return f.addDoc(f.collection(fb.db, "sourceRequests"), {
          url: url,
          status: "pending",
          createdAt: f.serverTimestamp()
        });
      }
      function flushSrcReqQueue() {
        if (!fb || !fb.isOwner || !fb.fns || !fb.fns.addDoc) return;
        var rest = srcReqQueue();
        if (!rest.length) return;
        rest.slice().forEach(function (url) {
          sendSrcRequest(url).then(function () {
            var i = rest.indexOf(url);
            if (i !== -1) { rest.splice(i, 1); srcReqQueueSave(rest); }
        }).catch(function () { /* stays queued for the next try */ });
        });
      }
      window.__flushSrcReqQueue = flushSrcReqQueue;
      if (miSrcAddBtn && miSrcAddForm) {
        miSrcAddBtn.addEventListener("click", function () {
          miSrcAddForm.hidden = !miSrcAddForm.hidden;
          if (!miSrcAddForm.hidden && miSrcAddInput) miSrcAddInput.focus();
        });
      }
      if (miSrcAddGo && miSrcAddInput) {
        miSrcAddGo.addEventListener("click", function () {
          var url = (miSrcAddInput.value || "").trim();
          if (!url || url.indexOf("facebook.com") === -1) {
            showToast("সঠিক Facebook লিংক দিন");
            return;
          }
          var queued = function () {
            srcReqQueueAdd(url);
            miSrcAddInput.value = "";
            miSrcAddForm.hidden = true;
            if (miSrcAddNote) {
              miSrcAddNote.hidden = false;
              miSrcAddNote.textContent = "এখন পাঠানো যায়নি — লিংকটি এই ডিভাইসে রাখা হলো, পরে আবার পাঠানো হবে";
            }
            showToast("লিংকটি রাখা হয়েছে — পরে পাঠানো হবে");
          };
          if (!fb || !fb.isOwner || !fb.fns || !fb.fns.addDoc) { queued(); return; }
          sendSrcRequest(url).then(function () {
            miSrcAddInput.value = "";
            miSrcAddForm.hidden = true;
            if (miSrcAddNote) {
              miSrcAddNote.hidden = false;
              miSrcAddNote.textContent = "পাঠানো হয়েছে — Mini যাচাই করে সোর্সটি যোগ করে দেবে";
                          }
            showToast("সোর্সের অনুরোধ পাঠানো হয়েছে");
          }).catch(function (e) {
            console.warn("sourceRequests লেখা যায়নি:", e);
            queued();
          });
        });
      }
      buildSrcList();
      if (miSrcBtn && miSrcPop) {
        miSrcBtn.addEventListener("click", function () {
          var open = miSrcPop.hidden;
          miSrcPop.hidden = !open;
          miSrcBtn.setAttribute("aria-expanded", open ? "true" : "false");
          miSrcBtn.classList.toggle("on", open);
          if (open) { buildSrcList(); flushSrcReqQueue(); }
        });
      }
      // Batch -61: the লাইভ উদাহরণ AI switch (see the
      // aiExamplesOn note at the top of this file). The switch
      // reflects the persisted state; flipping it persists the
      // choice, starts/stops the Firestore example sync (when
      // Firebase is ready) and — when turning ON — sends the
      // requests that queued on this device while it was off.
      var miAiSwitch = document.getElementById("miAiSwitch");
      function syncAiSwitch() {
        if (miAiSwitch) miAiSwitch.setAttribute("aria-checked", aiExamplesOn ? "true" : "false");
        // Batch -86: the section status reads "চলমান" while
        // the automatic example work is active (exActive > 0).
        var aiStatus = document.getElementById("miAiStatus");
        if (aiStatus) aiStatus.textContent = exActive > 0 ? "চলমান" : "";
      }
      // Batch -66: the Firebase userState listener calls this
      // when the switch state arrives from another device.
      window.__syncAiSwitchUI = syncAiSwitch;
      // Batch -86: the same refresh drives the "চলমান" status.
      window.__syncExActiveUI = syncAiSwitch;
      function flushPendingExampleRequests() {
        updEntries.forEach(function (e) {
          if (!e.builtTs) sendExampleRequest(e.key, e.match || "");
        });
      }
      window.__flushPendingExampleRequests = flushPendingExampleRequests;
      if (miAiSwitch) {
        syncAiSwitch();
        miAiSwitch.addEventListener("click", function () {
          aiExamplesOn = !aiExamplesOn;
          try { window.localStorage.setItem(EXAMPLES_AI_KEY, aiExamplesOn ? "1" : "0"); } catch (e) {}
          // Batch -86: a manual flip drives the same exActive
          // flag the উদাহরণ button sets — on stamps the
          // moment, off clears it — so the status line and
          // Mini's gate always agree with the switch.
          exActive = aiExamplesOn ? Date.now() : 0;
          saveExActiveLocal();
          syncAiSwitch();
          if (window.__saveExActivePref) window.__saveExActivePref(exActive);
          else if (window.__saveExamplesAiPref) window.__saveExamplesAiPref(aiExamplesOn);
          if (window.__setExamplesAiSync) window.__setExamplesAiSync(aiExamplesOn);
          if (aiExamplesOn) flushPendingExampleRequests();
          showToast(aiExamplesOn ? "লাইভ উদাহরণ AI সিঙ্ক চালু হয়েছে" : "লাইভ উদাহরণ AI সিঙ্ক বন্ধ — অনুরোধ এই ডিভাইসেই থাকবে");
        });
      }
      buildSrcList();
      // Batch -65: the categories live in the home page's chip
      // row (#chips in the heading row — buildChips above is
      // unchanged); status / ★ প্রিয় selection lives in the
      // header status dropdown. goHome's reset touches state
      // only — no menu control ids are involved any more.
      // ---------- Theme: automatic from the system setting, with a
      // session-only manual override from the toggle in front of the
      // menu icon. On load the system preference (prefers-color-scheme)
      // decides (applied before first paint by the script in <head>);
      // while the page stays open, a system theme change updates the
      // page immediately via the matchMedia change listener — unless
      // the toggle was used, in which case that override holds only
      // until the next reload, when the automatic system theme returns.
      // Nothing is saved: the old library-theme store no longer
      // decides the theme. The toggle icon always follows the current
      // theme (sun in light, crescent moon in dark) via the CSS rules
      // keyed on [data-theme]. ----------
      var themeToggleBtn = document.getElementById("themeToggleBtn");
      var themeMedia = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
      var themeOverride = null; // "dark" | "light" | null (null = follow system)
      // Any previously saved toggle choice ("ai-lib-theme") is cleared
      // on load: the theme always follows the system setting by
      // default, and the toggle is a session-only override — the same
      // behaviour as the Muse page.
      try { window.localStorage.removeItem("ai-lib-theme"); } catch (e) {}
      function systemTheme() {
        return (themeMedia && themeMedia.matches) ? "dark" : "light";
      }
      function effectiveTheme() {
        return themeOverride || systemTheme();
      }
      function applyTheme() {
        document.documentElement.setAttribute("data-theme", effectiveTheme());
        syncThemeToggle();
        // A preview card's roadmap scheme depends on the theme
        // (Option 1 in light, sample 4 in dark) — re-apply it so
        // an open sheet switches scheme with the theme change.
        applyRoadmapColors();
      }
      function syncThemeToggle() {
        var dark = effectiveTheme() === "dark";
        themeToggleBtn.setAttribute("aria-label", dark ? "লাইট মোড চালু করুন" : "ডার্ক মোড চালু করুন");
        themeToggleBtn.setAttribute("aria-pressed", dark ? "true" : "false");
      }
      themeToggleBtn.addEventListener("click", function () {
        themeOverride = effectiveTheme() === "dark" ? "light" : "dark";
        applyTheme();
      });
      if (themeMedia) {
        var onSystemThemeChange = function () {
          // Follow the system live, unless this session has a manual
          // override from the toggle.
          if (!themeOverride) applyTheme();
        else syncThemeToggle();
        };
        if (typeof themeMedia.addEventListener === "function") {
          themeMedia.addEventListener("change", onSystemThemeChange);
        } else if (typeof themeMedia.addListener === "function") {
          themeMedia.addListener(onSystemThemeChange);
        }
      }
      applyTheme();

      // ---------- Menu popup: the profile-photo button beside the
      // heading opens it; outside click, × or Escape closes ----------
      // Menu idea 1 (user's pick, 2026-12-01): the three tabs are
      // gone — ONE panel holds everything in a single scroll:
      // the account card, দেখা, অবস্থা, ক্যাটাগরি, সোর্স, উদাহরণ and রিসেট
      // at the very bottom. Nothing hides behind a tab any more,
      // so there is no tab state and no sheet-height pinning: the
      // sheet is capped by its max-height and the panel's .inner
      // scrolls (see styles.css).
      var masterOverlay = document.getElementById("masterOverlay");
      var masterOpenBtn = document.getElementById("masterOpenBtn");
      var miScroll = masterOverlay.querySelector(".mi-sheet .inner");
      function openMaster() {
        masterOverlay.classList.add("open");
        // Batch -65: every fresh menu open starts with the
        // সোর্স dropdown closed; a public viewer's আমার লিস্ট
        // re-renders so it shows their latest marks.
        if (miSrcPop) miSrcPop.hidden = true;
        renderMyList();
        if (miSrcBtn) { miSrcBtn.setAttribute("aria-expanded", "false"); miSrcBtn.classList.remove("on"); }
        lockScroll();
        document.getElementById("closeMaster").focus();
      }
      function closeMaster() {
        if (!masterOverlay.classList.contains("open")) return;
        masterOverlay.classList.remove("open");
        // Forget any half-finished double-tap pair, so the tap that
        // closed the menu can never pair with a tap on the next one.
        if (typeof resetMasterTapState === "function") resetMasterTapState();
        unlockScroll();
        masterOpenBtn.focus();
      }
      // Return path for a card opened from the উদাহরণ section
      // (user's rule, 2026-11-30): closeSheet calls this when its
      // sheetReturn marker is set — the menu reopens through the
      // same openMaster path as a normal open and the panel is
      // scrolled back to where the reader left it.
      function reopenMenuAtUpdates(scrollTop) {
        openMaster();
        if (miScroll) miScroll.scrollTop = scrollTop || 0;
      }
      masterOpenBtn.addEventListener("click", openMaster);
      document.getElementById("closeMaster").addEventListener("click", closeMaster);
      masterOverlay.addEventListener("click", function (e) {
        if (e.target !== masterOverlay) return;
        // A backdrop tap on the (dimmed) heading's spot = Home,
        // not just close (see clickOnHeadingArea).
        if (clickOnHeadingArea(e)) { goHome(); return; }
        closeSheet();
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape") closeMaster();
      });
      // Menu popup: double-tap / double-click to close as well — the
      // same shared gesture, tolerances and interactive exclusion as
      // the detail sheet (see setupDoubleTapToClose). The menu's
      // controls (the account buttons, the গ্যালারি/বোর্ড buttons, the ★ favourite
      // toggle, the status segments, the category chips, the reset
      // button) are all buttons or links, so the shared exclusion
      // keeps double-taps on them from closing the panel; the ×
      // button, a backdrop tap and Escape keep working as before.
      var resetMasterTapState = setupDoubleTapToClose(masterOverlay, closeMaster);

      // ---------- Updates tab entries: click goes to the example ----------
      // Every entry names its card in data-card-id and its step
      // in data-step-match. Clicking one closes the menu first,
      // then opens that card's detail view and scrolls inside
      // it to that step's example, shown in place (user's final
      // rule, 2026-11-30 — no lightbox, no separate image view).
      // The listener is delegated to the list itself, so entries
      // added live at request time are covered by exactly the
      // same behaviour, with no rebinding.
      var updListDelegate = updListEl();
      if (updListDelegate) updListDelegate.addEventListener("click", function (ev) {
        // Swipe-to-delete comes first: a click that merely ends
        // a swipe drag is not a tap; a tap on the revealed
        // Delete button deletes the entry; a tap on an entry
        // that sits swiped open just closes it again.
        if (updSuppressClick) { updSuppressClick = false; return; }
        var delBtn = ev.target && ev.target.closest ? ev.target.closest(".upd-del") : null;
        if (delBtn && updListDelegate.contains(delBtn)) {
          var wrap0 = delBtn.closest ? delBtn.closest(".upd-swipe") : null;
          var item0 = wrap0 ? wrap0.querySelector(".upd-item") : null;
          if (item0) deleteUpdateEntry(item0);
          return;
        }
        var el = ev.target && ev.target.closest ? ev.target.closest(".upd-item[data-card-id]") : null;
        if (!el || !updListDelegate.contains(el)) return;
        var wrap1 = el.closest ? el.closest(".upd-swipe") : null;
        if (wrap1 && wrap1.classList.contains("open")) { wrap1.classList.remove("open"); return; }
        {
          var id = +el.getAttribute("data-card-id");
          var match = el.getAttribute("data-step-match") || "";
          // Mark the return before leaving: closing this card
          // must land back HERE — menu open, panel scrolled to
          // this same spot — not on the gallery (see
          // sheetReturn in closeSheet).
          sheetReturn = { scrollTop: miScroll ? miScroll.scrollTop : 0 };
          closeMaster();
          openSheet(id);
          // If the card did not actually open, drop the marker
          // so the next gallery-opened card is unaffected.
          if (!overlay.classList.contains("open")) sheetReturn = null;
          if (!match) return;
          var sp = document.getElementById("sheetPrompt");
          if (!sp) return;
          var secs = sp.querySelectorAll(".step-sec");
          for (var i = 0; i < secs.length; i++) {
            var h = secs[i].querySelector("h4");
            if (!h || h.textContent.indexOf(match) === -1) continue;
            var slot = secs[i].querySelector(".example-slot");
            if (!slot) return;
            // Only the TARGET step's example stays open
            // (navigation fix, 2026-12-02): every OTHER step
            // whose BUILT example is currently shown is closed
            // through its own উদাহরণ button — the canonical
            // toggle, so the shown-store, the button label and
                      // aria-pressed all stay consistent. A step whose
            // button lacks .has-example has no built example
            // (its slot, when visible at all, holds a pending
            // request note) and is NEVER pressed here: pressing
            // it would cancel that step's request.
            for (var j = 0; j < secs.length; j++) {
              if (j === i) continue;
              var oSlot = secs[j].querySelector(".example-slot");
              if (!oSlot || oSlot.hidden) continue;
              var oEb = secs[j].querySelector('button[aria-label="এই ধাপের উদাহরণ"]');
              if (oEb && oEb.classList.contains("has-example")) oEb.click();
            }
            // The example must be SHOWN when the reader
            // arrives: if its slot is still hidden, press that
            // step's own উদাহরণ button — but ONLY when the
            // button provably toggles a BUILT example
            // (.has-example, the same check the loop above
            // uses). Batch -38: this press used to fire for ANY
            // hidden slot, so on a device where the step's
            // example was deleted (undoneBuilt is per-device)
            // or its record otherwise diverged, a plain
            // navigation tap landed in toggleExample's request
            // branch and sent a brand-new request — the
            // "অনুরোধ পাঠানো হয়েছে" toast and a countdown
            // restarting from full — for an example that
            // already existed. A step without a built example
            // is simply scrolled to, never pressed: opening a
            // card or an entry can never send a request. (A
            // pending step's slot is already open on its
            // request note, so it is not pressed either — the
            // scroll below lands on the note, as intended.)
            if (slot.hidden) {
              var eb = secs[i].querySelector('button[aria-label="এই ধাপের উদাহরণ"]');
              if (eb && eb.classList.contains("has-example")) eb.click();
            }
            // That programmatic button press lands on the
            // sheet's double-tap detector as an interactive
            // press — reset the detector to a clean slate, so a
            // double-tap on this card closes it exactly like on
            // a gallery-opened card and returns to this tab.
            if (window.__resetSheetTapState) window.__resetSheetTapState();
            var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            // Scroll to the target slot — then scroll AGAIN,
            // instantly, the moment its image actually arrives.
            // The first scroll is computed while the image may
            // still be loading, and an example image reserves
            // no height until it lands (.example-slot img is
            // height:auto with no aspect-ratio), so anything
            // still settling above the slot can leave the
            // smooth scroll resting short of the target — the
            // live bug where the প্রম্পট ৫ entry stopped on
            // প্রম্পট ৩'s example (2026-12-02). The arrival
            // scroll lands exactly on the image.
            var scrollToSlot = function (instant) {
              slot.scrollIntoView({ block: "center", behavior: instant || reduceMotion ? "auto" : "smooth" });
            };
            window.requestAnimationFrame(function () { scrollToSlot(false); });
            var tImg = slot.querySelector("img");
            if (tImg && !tImg.complete) {
              var onArrive = function () { scrollToSlot(true); };
              tImg.addEventListener("load", onArrive);
              tImg.addEventListener("error", onArrive);
            }
            return;
          }
        }
      });

      // ---------- Top bar: hide on scroll down, show on scroll up ----------
      var topbar = document.getElementById("topbar");
      var lastScrollY = window.scrollY || 0;
      var scrollTicking = false;
      function updateTopbar() {
        scrollTicking = false;
        if (scrollLockCount > 0) return; // menu/sheet open: page is locked in place
        var y = window.scrollY || 0;
        if (y <= 4) {
          topbar.classList.remove("bar-hidden");
        } else if (y > lastScrollY + 4 && y > topbar.offsetHeight + 24) {
          topbar.classList.add("bar-hidden");
        } else if (y < lastScrollY - 4) {
          topbar.classList.remove("bar-hidden");
        }
        lastScrollY = y;
      }
      window.addEventListener("scroll", function () {
        if (!scrollTicking) {
          scrollTicking = true;
          window.requestAnimationFrame(updateTopbar);
        }
      }, { passive: true });

      // ---------- Heading = Home ----------
      // Clicking the "AI লাইব্রেরি ✨" heading always returns to the
      // very top (Home), from wherever the user is: an open card
      // detail closes, an open menu closes, the board view returns
      // to the gallery (Home) view, the page smooth-scrolls to the
      // top — and every filter goes back to its default (category
      // সব, status নতুন, ★ প্রিয় off), exactly like the menu's
      // রিসেট button. (User's decision, 2026-12-01: Home means the
      // full default view from ANY state — an earlier rule that
      // left the filters untouched was superseded after the user
      // tested live and could not get Home from a filtered view.)
      var homeHeading = document.getElementById("homeHeading");
      // While the menu or a card detail is open, the heading
      // sits UNDER the overlay's backdrop — a tap on the
      // heading's visible (dimmed) spot lands on the backdrop,
      // not on the heading, so it only closed the overlay and
      // goHome never ran (fix, 2026-12-01). The overlays'
      // backdrop handlers below ask this helper first: a
      // backdrop tap inside the heading's on-screen rectangle
      // means Home. Where a sheet physically covers the heading
      // (the near-fullscreen menu on a phone), the tap lands on
      // the sheet itself and this cannot apply — the heading's
      // rectangle is off-screen/hidden then anyway (a hidden,
      // translated-away top bar reports a rect no tap can hit).
      function clickOnHeadingArea(e) {
        if (!homeHeading || typeof e.clientX !== "number") return false;
        var r = homeHeading.getBoundingClientRect();
        if (!r.width || r.bottom <= 0 || r.top >= window.innerHeight) return false;
        return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      }
      function goHome() {
        // Home always lands on the gallery: drop any pending
        // return-to-Updates marker and the saved scroll position
        // before closing the sheet, so the close cannot reopen
        // the menu or restore the old scroll over Home's own
        // scroll to the top.
        sheetReturn = null;
        sheetScrollY = null;
        closeSheet();
        closeMaster();
        // Batch -62 revision 3 (user's item 4): Home must be
        // reachable from ANY state — the profile popup too.
        // closeProfile is a module-level function declared
        // further down this file (hoisted; clicks happen after
        // the whole module has run), so this is safe.
        if (typeof closeProfile === "function") closeProfile();
        // Full Home: every filter back to its default.
        // Category chips are rebuilt on সব, the status goes
        // back to the DEFAULT list — নতুন লিস্ট (batch -65;
        // batch -62's "all" default is superseded), ★ প্রিয়
        // goes off, and the list re-renders.
        state.cat = "সব";
        state.status = "নতুন";
        state.favOnly = false;
        state.src = "সব";
        state.view = "gallery";
        // Batch -68: Home also leaves the public অ্যাকাউন্ট
        // panel — the tab bar falls back to হোম.
        pubAcctOpen = false;
        syncStatusSeg();
        buildChips();
        buildSrcList();
        render();
        topbar.classList.remove("bar-hidden");
        var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      }
      homeHeading.addEventListener("click", goHome);
      homeHeading.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); goHome(); }
      });
      // Batch -62 revision 3: the profile popup's backdrop
      // handler lives at module level, outside this closure,
      // so it cannot call clickOnHeadingArea / goHome directly.
      // It asks this hook first — the same rule the detail and
      // menu overlays' backdrop handlers apply above: a
      // backdrop tap on the (dimmed) heading's spot = Home.
      // (Same window-hook pattern as __fetchCardExampleState.)
      window.__aiLibHeadingTap = function (e) {
        if (!clickOnHeadingArea(e)) return false;
        goHome();
        return true;
      };

      // Batch -65: a public viewer's local marks (made while
      // signed out, or mirrored from their viewerState doc)
      // apply before the first paint of the gallery.
      applyViewerMarks();
      buildChips();
      render();
      checkExampleRequestsDone();

// ---------- Sync items from Firestore userState ----------
function syncItemsFromState() {
  ITEMS.forEach(function (it) {
    var st = stateOf(it);
    it.status = st.status;
    if (st.favourite) favs[it.id] = true; else delete favs[it.id];
    it.example = st.myExample || it.origExample || undefined;
  });
  if (window.__applyExampleRequests) {
    var reqMap = {};
    ITEMS.forEach(function (it) {
      var s = userState[String(it.id)] || {};
      if (s.exampleRequestKeys && s.exampleRequestKeys.length) reqMap[it.id] = s.exampleRequestKeys;
    });
    window.__applyExampleRequests(reqMap);
  }
  // Deleted built examples (batch -38): the per-card
  // `undoneExamples` arrays in userState fold into this
  // device's undone store, so a delete made on any device
  // applies here too — before the completion check below,
  // whose built matching already honours the undone store.
  if (window.__applyUndoneExamples) {
    var undoneMap = {};
    ITEMS.forEach(function (it) {
      var s = userState[String(it.id)] || {};
      if (s.undoneExamples && s.undoneExamples.length) undoneMap[it.id] = s.undoneExamples;
    });
    window.__applyUndoneExamples(undoneMap);
  }
  // Deleted cards (batch -39): userState documents carrying
  // `deletedCard: true` fold into this device's deleted set,
  // so a card deleted from inside its detail view on any
  // device disappears here too — home, board, counts and its
  // লাইভ উদাহরণ entries, all of it.
  if (window.__applyDeletedCards) {
    var delIds = [];
    ITEMS.forEach(function (it) {
      var s = userState[String(it.id)] || {};
      if (s.deletedCard) delIds.push(it.id);
    });
    window.__applyDeletedCards(delIds);
  }
  // প্রোফাইল (batch -42): userState-এর `__profile__` ডকুমেন্টটা
  // এই ডিভাইসের লোকাল প্রোফাইলে ভাঁজ হয় (নতুন updatedAt জেতে)।
  if (window.__applyProfileFromState) window.__applyProfileFromState();
  // Fresh state may carry a just-added example for a pending
  // request — run the completion check (toast fires once).
  if (window.__checkExampleRequestsDone) window.__checkExampleRequestsDone();
  // The আপডেট tab mirrors the request store — after the cloud
  // copy is folded in, re-sync its entries (idempotent).
  if (window.__syncUpdateEntries) window.__syncUpdateEntries();
}

// ---------- Firebase (ঐচ্ছিক স্তর — ব্যর্থ হলে static মোড) ----------
var signInBtn = document.getElementById('signInBtn');
var signOutBtn = document.getElementById('signOutBtn');
// Account display (menu idea 1, 2026-12-01): the top bar's menu
// button IS the profile photo, and the full account card (photo,
// name, email, sign-in / sign-out) lives at the top of the menu
// panel — the heading row carries no separate auth area any more.
var menuAvatarImg = document.getElementById('menuAvatarImg');
var menuAvatarFallback = document.getElementById('menuAvatarFallback');
var menuAcctAvatar = document.getElementById('menuAcctAvatar');
var menuAcctName = document.getElementById('menuAcctName');
var menuAcctEmail = document.getElementById('menuAcctEmail');
var AVATAR_SILHOUETTE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 12a4.2 4.2 0 1 0-4.2-4.2A4.2 4.2 0 0 0 12 12zm0 2.1c-3.5 0-8.4 1.8-8.4 5.4v2.7h16.8v-2.7c0-3.6-4.9-5.4-8.4-5.4z"/></svg>';
var authAvatarUser = null;
function avatarInitial(user) {
  var label = user ? (user.displayName || user.email || '') : '';
  return label ? label.charAt(0).toUpperCase() : '';
}
function syncAuthUI(user) {
  authAvatarUser = user || null;
  signInBtn.hidden = !!user;
  signOutBtn.hidden = !user;
  // প্রোফাইল (batch -42): মেনুর হেডারে নাম/ছবি প্রোফাইল থেকেই
  // আসে — প্রোফাইলে ছবি/নাম থাকলে সেটাই, না থাকলে Google-এরটা।
  // Batch -65: the saved প্রোফাইল (photo/name) belongs to the
  // OWNER. A public viewer sees their own Google photo/name —
  // never the owner's profile.
  var prof = (fb && fb.isOwner) ? getProfile() : emptyProfile();
  var photo = prof.photo || (user && user.photoURL ? user.photoURL : '');
  var initial = prof.name ? prof.name.charAt(0).toUpperCase() : avatarInitial(user);
  var btn = document.getElementById('masterOpenBtn');
  // Top-bar avatar button: the Google photo when there is one,
  // else the account initial on brand blue (signed in), else
  // the default grey silhouette (signed out).
  if (photo) {
    menuAvatarImg.src = photo;
    menuAvatarImg.hidden = false;
    menuAvatarFallback.hidden = true;
    if (btn) btn.classList.remove('avatar-letter');
  } else {
    menuAvatarImg.hidden = true;
    menuAvatarImg.removeAttribute('src');
    menuAvatarFallback.hidden = false;
    menuAvatarFallback.innerHTML = initial || AVATAR_SILHOUETTE;
    if (btn) btn.classList.toggle('avatar-letter', !!initial);
  }
  // The menu's account card mirrors the same state.
  menuAcctAvatar.innerHTML = '';
  menuAcctAvatar.classList.remove('has-photo', 'is-letter');
  if (photo) {
    var im = document.createElement('img');
    im.alt = '';
    im.src = photo;
    menuAcctAvatar.appendChild(im);
    menuAcctAvatar.classList.add('has-photo');
  } else if (initial) {
    menuAcctAvatar.textContent = initial;
    menuAcctAvatar.classList.add('is-letter');
  } else {
    menuAcctAvatar.innerHTML = AVATAR_SILHOUETTE;
  }
  if (prof.name) {
    menuAcctName.textContent = prof.name;
    menuAcctEmail.textContent = user ? (user.email || '') : '';
  } else if (user) {
    menuAcctName.textContent = user.displayName || user.email || '';
    // With a display name the email gets its own line; without
    // one the name line already IS the email, so no duplicate.
    menuAcctEmail.textContent = user.displayName ? (user.email || '') : '';
  } else {
    menuAcctName.textContent = 'সাইন ইন করা নেই';
    menuAcctEmail.textContent = '';
  }
  applyViewerModeUI();
}

// Batch -65 (Part B): one place decides which menu sections
// and header controls each audience sees. Owner: সোর্স +
// লাইভ উদাহরণ sections, প্রোফাইল সাজান hint, no header
// sign-in button while signed in. Public viewer (signed in
// or out): আমার লিস্ট section instead, NO লাইভ উদাহরণ, NO
// সোর্স, NO profile editing; a small সাইন ইন button sits in
// the header while signed out, and the avatar carries the
// viewer's own photo while signed in (syncAuthUI above).
function applyViewerModeUI() {
  var owner = canEdit();
  var liveSec = document.getElementById('miLiveSec');
  if (liveSec) liveSec.hidden = !owner;
  var srcSec = document.getElementById('miSrcSec');
  if (srcSec) srcSec.hidden = !owner;
  var mySec = document.getElementById('miMyListSec');
  if (mySec) mySec.hidden = owner;
  var hint = document.querySelector('.mi-acct-hint');
  if (hint) hint.style.display = owner ? '' : 'none';
  var headBtn = document.getElementById('headSignInBtn');
  if (headBtn) headBtn.hidden = !!(fb && fb.user);
  document.body.classList.toggle('is-owner', owner);
  document.body.classList.toggle('is-public', !owner);
}
if (menuAvatarImg) menuAvatarImg.addEventListener('error', function () {
  // A photo URL that fails to load falls back to the initial /
  // silhouette instead of leaving a broken-image hole.
  menuAvatarImg.hidden = true;
  menuAvatarImg.removeAttribute('src');
  menuAvatarFallback.hidden = false;
  var initial = avatarInitial(authAvatarUser);
  menuAvatarFallback.innerHTML = initial || AVATAR_SILHOUETTE;
  var btn = document.getElementById('masterOpenBtn');
  if (btn) btn.classList.toggle('avatar-letter', !!initial);
});

// ================= প্রোফাইল (batch -42, 2026-12-02) =================
// মেনুর অ্যাকাউন্ট কার্ডে ক্লিক করলে পপ-আপ খোলে — সেখানে
// মালিক নিজের পার্সোনাল তথ্য একবার সাজিয়ে রাখেন। তথ্য থাকে
// লোকাল store `library-profile-v1`-এ, আর owner সাইন-ইনে
// Firestore userState-এর `__profile__` ডকুমেন্টে সিঙ্ক হয়
// (বিদ্যমান per-card প্যাটার্নের মতোই, শুধু doc id-টা স্থির)।
// ==== PROFILE LOGIC START ====
var PROFILE_STORE_KEY = "library-profile-v1";
var PROFILE_FIELDS = ["name", "role", "brand", "niche", "bio", "link", "tone"];
var profileCache = null;
function emptyProfile() {
  return { name: "", role: "", brand: "", niche: "", bio: "", link: "", tone: "", photo: "", updatedAt: 0 };
}
function cleanProfile(raw) {
  var p = emptyProfile();
  if (!raw || typeof raw !== "object") return p;
  PROFILE_FIELDS.forEach(function (k) { if (typeof raw[k] === "string") p[k] = raw[k]; });
  if (typeof raw.photo === "string") p.photo = raw.photo;
  if (typeof raw.updatedAt === "number" && isFinite(raw.updatedAt)) p.updatedAt = raw.updatedAt;
  return p;
}
function getProfile() {
  if (!profileCache) profileCache = cleanProfile(loadStore(PROFILE_STORE_KEY));
  return profileCache;
}
function saveProfileLocal(p) {
  profileCache = cleanProfile(p);
  saveStore(PROFILE_STORE_KEY, profileCache);
  return profileCache;
}
// chatRequests ডকুমেন্টের সঙ্গে যাওয়া snapshot — শুধু ভরা
// ফিল্ডগুলোই, যাতে Mini উদাহরণ বানানোর সময় এই তথ্য ব্যবহার
// করতে পারে। ছবি থাকলে সেটাও যায় (reference হিসেবে)।
function profileSnapshot() {
  var p = getProfile();
  var s = {};
  PROFILE_FIELDS.forEach(function (k) { if (p[k]) s[k] = p[k]; });
  if (p.photo) s.photo = p.photo;
  return s;
}
var PROFILE_PLACEHOLDERS = [
  ["name", ["[নাম]", "[NAME]", "[আপনার নাম]", "{name}"]],
  ["brand", ["[ব্র্যান্ড]", "[BRAND]", "[ব্র্যান্ডের নাম]", "[পেজের নাম]", "[ব্যবসার নাম]", "{brand}"]],
  ["niche", ["[আপনার নিশ]", "[নিশ]", "[NICHE]", "{niche}"]],
  ["role", ["[পেশা]", "[আপনার পেশা]", "{role}"]],
  ["bio", ["[বায়ো]", "[পরিচিতি]", "{bio}"]],
  ["link", ["[লিংক]", "[ওয়েবসাইট]", "{link}"]],
  ["tone", ["[টোন]", "[স্টাইল]", "{tone}"]]
];
// প্রম্পট কপির সময় placeholder-এ প্রোফাইলের মান বসে;
// প্রোফাইলে মান না থাকলে placeholder যেমন আছে তেমনই থাকে।
function applyProfilePlaceholders(text) {
  if (typeof text !== "string" || !text) return { text: text, changed: false };
  var p = getProfile();
  var out = text, changed = false;
  PROFILE_PLACEHOLDERS.forEach(function (pair) {
    var val = p[pair[0]];
    if (!val) return;
    pair[1].forEach(function (ph) {
      if (out.indexOf(ph) !== -1) { out = out.split(ph).join(val); changed = true; }
    });
  });
  return { text: out, changed: changed };
}
// ক্লাউড বনাম লোকাল: যার updatedAt নতুন সে জেতে। ক্লাউড
// পুরনো বা সমান হলে null — কিছুই বদলায় না।
function profileFromCloud(local, cloudRaw) {
  if (!cloudRaw || typeof cloudRaw !== "object") return null;
  var cloud = cleanProfile(cloudRaw);
  if (!(cloud.updatedAt > ((local && local.updatedAt) || 0))) return null;
  return cloud;
}
// প্রোফাইল একদম ফাঁকা কিনা (কোনো ফিল্ডও ভরা নয়, ছবিও নেই)।
function profileIsEmpty(p) {
  if (!p) return true;
  if (p.photo) return false;
  for (var i = 0; i < PROFILE_FIELDS.length; i++) { if (p[PROFILE_FIELDS[i]]) return false; }
  return true;
}
// Batch -52 (2026-12-02): প্রোফাইল সিঙ্ক এখন দুইমুখী। আগে
// শুধু ক্লাউড → লোকাল হতো, আর লোকাল → ক্লাউড হতো শুধু সেভ
// বোতাম চাপার মুহূর্তে — Firebase/owner তৈরি না থাকলে সেই
// push চুপচাপ হারিয়ে যেত (ব্যবহারকারীর মোবাইলে সাজানো
// প্রোফাইল ক্লাউডে পৌঁছায়ইনি, userState-এ __profile__ ডকই
// ছিল না)। এখন প্রতিবার userState লোড/স্ন্যাপশটে দুই দিকই
// মেলানো হয়: ক্লাউড নতুন হলে লোকালে নামে; লোকাল ভরা ও
// নতুন হলে (বা ক্লাউড ডক না থাকলে) ক্লাউডে ওঠে। ফাঁকা
// লোকাল কখনো ভরা ক্লাউডের ওপর চাপে না, আর ফাঁকা লোকাল
// ভরা ক্লাউডকে নামতেও আটকায় না।
window.__applyProfileFromState = function () {
  var local = getProfile();
  var doc = userState["profile"];
  var cloud = (doc && doc.profile) ? cleanProfile(doc.profile) : null;
  if (cloud && !profileIsEmpty(cloud)) {
    var merged = profileFromCloud(local, cloud);
    if (merged || profileIsEmpty(local)) {
      saveProfileLocal(merged || cloud);
      if (typeof refreshProfileUI === "function") refreshProfileUI();
      return;
    }
  }
  if (!profileIsEmpty(local) && (!cloud || profileIsEmpty(cloud) || (local.updatedAt || 0) > (cloud.updatedAt || 0))) {
    persistProfile();
  }
};
// ==== PROFILE LOGIC END ====

function persistProfile() {
  if (!fb || !fb.isOwner) return;
  var f = fb.fns;
  f.setDoc(f.doc(fb.db, "userState", "profile"),
    { profile: Object.assign({}, getProfile()), updatedAt: f.serverTimestamp() }, { merge: true })
    .catch(function (e) { console.warn("প্রোফাইল সেভ হয়নি:", e); });
}
function refreshProfileUI() { syncAuthUI(authAvatarUser); }

// ---------- প্রোফাইল পপ-আপ (শুধু মেনু থেকেই খোলে) ----------
var profileOverlay = document.getElementById("profileOverlay");
var profileFileEl = document.getElementById("profileFile");
var profilePhotoDraft = null; // null = অপরিবর্তিত, dataURL = নতুন ছবি (ছবি সরানোর বাটন নেই — user's note, 2026-12-02)
var PROFILE_INPUTS = { name: "pfName", role: "pfRole", brand: "pfBrand", niche: "pfNiche", bio: "pfBio", link: "pfLink", tone: "pfTone" };
function renderProfilePhotoPreview() {
  var box = document.getElementById("profilePhotoPreview");
  var p = getProfile();
  var photo = profilePhotoDraft !== null ? profilePhotoDraft : p.photo;
  box.innerHTML = "";
  box.classList.remove("is-letter");
  if (photo) {
    var im = document.createElement("img");
    im.alt = "";
    im.src = photo;
    box.appendChild(im);
  } else if (p.name) {
    box.textContent = p.name.charAt(0).toUpperCase();
    box.classList.add("is-letter");
  } else {
    box.innerHTML = AVATAR_SILHOUETTE;
  }
}
function fillProfileForm() {
  var p = getProfile();
  profilePhotoDraft = null;
  PROFILE_FIELDS.forEach(function (k) {
    document.getElementById(PROFILE_INPUTS[k]).value = p[k] || "";
  });
  renderProfilePhotoPreview();
}
function openProfile() {
  if (!profileOverlay) return;
  // Batch -65: প্রোফাইল সাজান is owner-only — a public
  // viewer's account card never opens the editor.
  if (!canEdit()) return;
  fillProfileForm();
  profileOverlay.classList.add("open");
}
function closeProfile() {
  if (profileOverlay) profileOverlay.classList.remove("open");
}
[menuAcctAvatar, document.getElementById("menuAcctMain")].forEach(function (el) {
  if (!el) return;
  el.addEventListener("click", openProfile);
  el.addEventListener("keydown", function (e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openProfile(); }
  });
});
document.getElementById("closeProfile").addEventListener("click", closeProfile);
document.getElementById("profileCancel").addEventListener("click", closeProfile);
profileOverlay.addEventListener("click", function (e) {
  if (e.target !== profileOverlay) return;
  // Batch -62 revision 3: a backdrop tap on the (dimmed)
  // heading's spot = Home, not just close — the same rule as
  // the detail and menu overlays (goHome closes this popup
  // too, via its closeProfile call).
  if (window.__aiLibHeadingTap && window.__aiLibHeadingTap(e)) return;
    closeProfile();
});
document.addEventListener("keydown", function (e) {
  // Capture phase: প্রোফাইল খোলা থাকলে Escape শুধু প্রোফাইলই
  // বন্ধ করবে — পেছনের মেনুটা নয়।
  if (e.key === "Escape" && profileOverlay.classList.contains("open")) {
    e.stopPropagation();
    closeProfile();
  }
}, true);
document.getElementById("profilePhotoBtn").addEventListener("click", function () { profileFileEl.click(); });
profileFileEl.addEventListener("change", function () {
  var file = profileFileEl.files && profileFileEl.files[0];
  profileFileEl.value = "";
  if (!file) return;
  var url = URL.createObjectURL(file);
  var img = new Image();
  img.onload = function () {
    URL.revokeObjectURL(url);
    profilePhotoDraft = downscaleImage(img, 256, 0.82);
    renderProfilePhotoPreview();
  };
  img.onerror = function () {
    URL.revokeObjectURL(url);
    showToast("ছবিটা পড়া যায়নি — আরেকটা ছবি বেছে নাও");
  };
  img.src = url;
});
document.getElementById("profileSave").addEventListener("click", function () {
  var prev = getProfile();
  var next = { updatedAt: Date.now(), photo: profilePhotoDraft !== null ? profilePhotoDraft : prev.photo };
  PROFILE_FIELDS.forEach(function (k) {
    next[k] = document.getElementById(PROFILE_INPUTS[k]).value.trim();
  });
  saveProfileLocal(next);
  persistProfile();
  refreshProfileUI();
  closeProfile();
  showToast("প্রোফাইল সেভ হয়েছে");
});
// পেজ লোডে (Firebase ছাড়াও) মেনুর হেডারে প্রোফাইলের
// নাম/ছবি দেখানোর জন্য একবার রেন্ডার।
refreshProfileUI();

function initFirebase() {
  import('./firebase-config.js').then(function (cfg) {
    var firebaseConfig = cfg.firebaseConfig;
    return Promise.all([
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js'),
      import('https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js')
    ]).then(function (mods) {
      var appMod = mods[0], authMod = mods[1], fsMod = mods[2];
      var app = appMod.initializeApp(firebaseConfig);
      var auth = authMod.getAuth(app);
      var db = fsMod.getFirestore(app);
      fb = {
        auth: auth, db: db, user: null, isOwner: false,
        fns: {
          doc: fsMod.doc, setDoc: fsMod.setDoc, addDoc: fsMod.addDoc,
          updateDoc: fsMod.updateDoc,
          collection: fsMod.collection, getDocs: fsMod.getDocs,
          serverTimestamp: fsMod.serverTimestamp
        }
      };
      // Batch -65: the header's small সাইন ইন button (public
      // home) runs the exact same sign-in as the menu's icon.
      var startSignIn = function () {
        var provider = new authMod.GoogleAuthProvider();
        // No account chooser (user's decision, 2026-12-02): sign-in
        // uses the browser/phone's default Google account
        // automatically, with no selection step — simpler. The
        // signed-in email still shows in the menu afterwards. The
        // same provider object feeds both popup and redirect.
        authMod.signInWithPopup(auth, provider)
          .catch(function (e) {
            // হোম-স্ক্রিন (standalone) মোডে পপআপ ব্লক হয় — তখন পুরো
            // পেজের redirect সাইন ইনে যাও, যাতে আইকন থেকেও সাইন ইন হয়।
            console.warn('পপআপ সাইন ইন হয়নি, redirect চেষ্টা:', e);
            authMod.signInWithRedirect(auth, provider)
              .catch(function (e2) { console.warn('সাইন ইন হয়নি:', e2); showToast('সাইন ইন হয়নি — আবার চেষ্টা করুন।'); });
          });
      };
      signInBtn.addEventListener('click', startSignIn);
      var headSignInBtnEl = document.getElementById('headSignInBtn');
      if (headSignInBtnEl) headSignInBtnEl.addEventListener('click', startSignIn);
      // সাইন আউট (batch -50, ব্যবহারকারী, 2026-12-02): আইকনে
      // ক্লিক করলেই সঙ্গে সঙ্গে সাইন আউট নয় — আগে কার্ড-ডিলিটের
      // মতো একই চেহারার হ্যাঁ/না নিশ্চিতকরণ আসবে, শুধু হ্যাঁ
      // চাপলেই সাইন আউট হবে। নিজের আলাদা ওভারলে (একই
      // .confirm-* ক্লাস), স্ক্রল-লকের ওপর নির্ভর নেই — নিচের
      // মেনু নিজের অবস্থা নিজেই ধরে রাখে।
      var signOutConfirmEl = null;
      var signOutConfirmTimer = null;
      function hideSignOutConfirm() {
        if (!signOutConfirmEl || signOutConfirmEl.hidden || signOutConfirmEl._closing) return;
        signOutConfirmEl._closing = true;
        signOutConfirmEl.classList.add('confirm-closing');
        signOutConfirmTimer = setTimeout(function () {
          signOutConfirmTimer = null;
          if (!signOutConfirmEl) return;
          signOutConfirmEl._closing = false;
          signOutConfirmEl.classList.remove('confirm-closing');
          signOutConfirmEl.hidden = true;
        }, 160);
      }
      function askSignOut() {
        if (!signOutConfirmEl) {
          signOutConfirmEl = document.createElement('div');
          signOutConfirmEl.className = 'confirm-overlay';
          signOutConfirmEl.innerHTML =
            '<div class="confirm-box" role="alertdialog" aria-modal="true" aria-label="সাইন আউট নিশ্চিত করুন">' +
              '<p class="confirm-title">সাইন আউট করবেন?</p>' +
              '<p class="confirm-sub">সাইন আউট করলে আবার সাইন ইন করে ঢুকতে হবে।</p>' +
              '<div class="confirm-row">' +
                '<button type="button" class="confirm-btn confirm-no">না</button>' +
                '<button type="button" class="confirm-btn confirm-yes">হ্যাঁ</button>' +
              '</div>' +
            '</div>';
          document.body.appendChild(signOutConfirmEl);
          signOutConfirmEl.addEventListener('click', function (ev) { if (ev.target === signOutConfirmEl) hideSignOutConfirm(); });
          signOutConfirmEl.querySelector('.confirm-no').addEventListener('click', hideSignOutConfirm);
          signOutConfirmEl.querySelector('.confirm-yes').addEventListener('click', function () {
            hideSignOutConfirm();
            authMod.signOut(auth);
          });
        }
        if (signOutConfirmTimer) { clearTimeout(signOutConfirmTimer); signOutConfirmTimer = null; }
        signOutConfirmEl._closing = false;
        signOutConfirmEl.classList.remove('confirm-closing');
        signOutConfirmEl.hidden = false;
      }
      signOutBtn.addEventListener('click', askSignOut);
      // লাইভ সিঙ্কের (batch -43) listener unsubscribe হ্যান্ডল —
      // auth বদলালে পুরনো listener বন্ধ করে নতুন বসে।
      var unsubUserState = null;
      var unsubExampleReqs = null;
      var unsubViewerState = null;
      authMod.onAuthStateChanged(auth, function (user) {
        fb.user = user;
        fb.isOwner = !!(user && user.email === OWNER_EMAIL);
        syncAuthUI(user);
        // Batch -72 (2026-12-07, user's order): flush queued
        // source-request links as soon as the owner is signed
        // in — not only when the সোর্স popover opens — so a
        // link pasted while quota/offline blocked the send
        // goes out by itself once sign-in is ready. The flush
        // itself no-ops for non-owners.
        if (window.__flushSrcReqQueue) window.__flushSrcReqQueue();
        userState = {};
        if (unsubUserState) { try { unsubUserState(); } catch (e) {} unsubUserState = null; }
        if (unsubExampleReqs) { try { unsubExampleReqs(); } catch (e) {} unsubExampleReqs = null; }
        if (unsubViewerState) { try { unsubViewerState(); } catch (e) {} unsubViewerState = null; }
        var done = function () {
          syncItemsFromState();
          // Batch -65: a public viewer's own marks re-apply
          // AFTER the owner-state fold above (with userState
          // empty it resets items to their data defaults —
          // exactly the viewer's starting point).
          if (!fb.isOwner && window.__applyViewerMarks) window.__applyViewerMarks();
          render();
          if (window.__renderMyList) window.__renderMyList();
          if (currentItem && overlay.classList.contains('open')) openSheet(currentItem.id);
          if (user && !fb.isOwner) showToast('আপনি পাবলিক ভিউতে আছেন — কার্ডে নিজের লিস্টের চিহ্ন দিতে পারবেন।');
        };
        if (fb.isOwner) {
          // লাইভ সিঙ্ক (batch -43, ব্যবহারকারী 2026-12-02): একই
          // ইমেইলে সব ডিভাইসে একই অবস্থা — userState (★ প্রিয়,
          // কার্ডের অবস্থা ইত্যাদি) আর exampleRequests এখন শুধু
          // পেজ খোলার সময় একবার পড়ে থেমে থাকে না; লাইভ
          // listener-এ থাকে, তাই অন্য ডিভাইসে বদল এলেই এখানে
          // রিফ্রেশ ছাড়াই আপডেট হয়। নিজের ডিভাইসের লেখার
          // প্রতিধ্বনি (একই তথ্য ফিরে আসা) signature মিলিয়ে
          // বাদ দেওয়া হয়, যাতে অযথা re-render না হয়।
          // onSnapshot না পাওয়া গেলে আগের একবার-পড়া পথই ফলব্যাক।
          var stateSig = function (map) {
            var keys = Object.keys(map).sort();
            var parts = [];
            for (var i = 0; i < keys.length; i++) {
              var d = map[keys[i]] || {};
              var fields = {};
              for (var k in d) { if (k !== 'updatedAt') fields[k] = d[k]; }
              parts.push(keys[i] + '=' + JSON.stringify(fields));
            }
            return parts.join('|');
          };
          var stateSnapSeen = false;
          var applyUserStateSnap = function (snap) {
            var fresh = {};
            snap.forEach(function (d) { fresh[d.id] = d.data(); });
            var changed = stateSig(fresh) !== stateSig(userState);
            userState = fresh;
            // Batch -66 (2026-12-04, user's order): the লাইভ
            // উদাহরণ AI switch state syncs across the owner's
            // devices through the userState "settings" doc. A
            // different value here came from another device —
            // adopt it silently (no toast): local store, switch
            // UI and the example sync all follow.
            var stDoc = fresh['settings'];
            if (stDoc && typeof stDoc.examplesAi === 'boolean' && stDoc.examplesAi !== aiExamplesOn) {
              aiExamplesOn = stDoc.examplesAi;
              try { window.localStorage.setItem(EXAMPLES_AI_KEY, aiExamplesOn ? "1" : "0"); } catch (e) {}
              if (window.__syncAiSwitchUI) window.__syncAiSwitchUI();
              if (window.__setExamplesAiSync) window.__setExamplesAiSync(aiExamplesOn);
              if (aiExamplesOn && window.__flushPendingExampleRequests) window.__flushPendingExampleRequests();
            }
            // Batch -86 (2026-12-08, user's order): the
            // automatic example-work flag (exActive) syncs
            // through the same "settings" doc — a press on
            // another device, or Mini's auto-off once no work
            // is pending, arrives here and is adopted silently
            // (local store + status line follow).
            if (stDoc && typeof stDoc.exActive === 'number' && stDoc.exActive !== exActive) {
              exActive = stDoc.exActive;
              saveExActiveLocal();
              if (window.__syncExActiveUI) window.__syncExActiveUI();
            }
            // Batch -71 (2026-12-07, user's order): the
            // per-source collection toggles sync through the
            // same "settings" doc. A different srcToggles map
            // here came from another device — adopt it
            // silently (no toast): local store and list UI
            // follow.
            if (stDoc && stDoc.srcToggles && typeof stDoc.srcToggles === 'object') {
              var incToggles = {};
              Object.keys(stDoc.srcToggles).forEach(function (k) {
                var v = Number(stDoc.srcToggles[k] || 0);
                if (v > 0) incToggles[k] = v;
              });
              var curToggles = {};
              Object.keys(srcToggles).forEach(function (k) {
                var v = Number(srcToggles[k] || 0);
                if (v > 0) curToggles[k] = v;
              });
              if (JSON.stringify(incToggles) !== JSON.stringify(curToggles)) {
                srcToggles = incToggles;
                saveSrcTogglesLocal();
                if (window.__syncSrcTogglesUI) window.__syncSrcTogglesUI();
              }
            }
            // Batch -74 (2026-12-07, user's order): the grant
            // amount (srcAmount) and the per-source live
            // progress (srcQuota) sync through the same
            // settings doc — adopt silently like the toggles,
            // so the status line counts up/down on the
            // owner's open page as cards land.
            if (stDoc && typeof stDoc.srcAmount === 'number' && SRC_AMOUNTS.indexOf(stDoc.srcAmount) !== -1 && stDoc.srcAmount !== srcAmount) {
              srcAmount = stDoc.srcAmount;
              saveSrcAmountLocal();
              if (window.__syncSrcTogglesUI) window.__syncSrcTogglesUI();
            }
            if (stDoc && stDoc.srcQuota && typeof stDoc.srcQuota === 'object') {
              var incQuota = {};
              Object.keys(stDoc.srcQuota).forEach(function (k) {
                var qv = stDoc.srcQuota[k];
                if (qv && typeof qv === 'object' && Number(qv.target) > 0) {
                  incQuota[k] = { target: Number(qv.target), done: Number(qv.done) || 0 };
                }
              });
              if (JSON.stringify(incQuota) !== JSON.stringify(srcQuota)) {
                srcQuota = incQuota;
                if (window.__syncSrcTogglesUI) window.__syncSrcTogglesUI();
              }
            }
            // Batch -75 (2026-12-07, user's order): the honest
            // per-source counts (srcStats) sync through the
            // same settings doc — adopt silently like the
            // toggles/quota so the counts line and the বাদ
            // review list stay current on the open page.
            if (stDoc && stDoc.srcStats && typeof stDoc.srcStats === 'object') {
              var incStats = {};
              Object.keys(stDoc.srcStats).forEach(function (k) {
                var sv = stDoc.srcStats[k];
                if (!sv || typeof sv !== 'object') return;
                var sk = [];
                if (Array.isArray(sv.skipped)) {
                  sv.skipped.forEach(function (e) {
                    if (e && typeof e === 'object') sk.push({ d: String(e.d || ''), t: String(e.t || ''), why: String(e.why || ''), url: String(e.url || '') });
                  });
                }
                incStats[k] = { reviewed: Number(sv.reviewed) || 0, taken: Number(sv.taken) || 0, skipped: sk.slice(0, 60) };
              });
              if (JSON.stringify(incStats) !== JSON.stringify(srcStats)) {
                srcStats = incStats;
                if (window.__syncSrcTogglesUI) window.__syncSrcTogglesUI();
              }
            }
            // Batch -77 (2026-12-07, user's order): the
            // discarded-post list (srcDiscarded) syncs
            // through the same settings doc — adopt silently
            // like srcStats, so every owner device (and
            // Mini's checks) shares the same throw-away set.
            if (stDoc && Array.isArray(stDoc.srcDiscarded)) {
              var incDisc = [];
              stDoc.srcDiscarded.forEach(function (u) {
                var su = String(u || '');
                if (su && incDisc.indexOf(su) === -1) incDisc.push(su);
              });
              if (JSON.stringify(incDisc) !== JSON.stringify(srcDiscarded)) {
                srcDiscarded = incDisc;
              }
            }
            if (!stateSnapSeen || changed) { stateSnapSeen = true; done(); }
          };
          // Example requests in Firestore: documents Mini has
          // marked "done" go to the completion check, documents
          // still "pending" are adopted (batch -36) — a request
          // made on another device gets its pending entry +
          // countdown on this one too — and documents another
          // device CANCELLED clear that device's adopted record
          // here (batch -38). Fully defensive — until the
          // exampleRequests rule is published this read simply
          // fails and nothing changes.
          // Batch -56 (2026-12-03): the live listener below now
          // hears ONLY pending documents, so the done map can no
          // longer be rebuilt from every snapshot. Done documents
          // arrive through the per-card filtered read
          // (__fetchCardExampleState) and are MERGED here --
          // newest moment per key wins -- and the merged map is
          // what __setFsDoneRequests receives, so a pending-only
          // snapshot never wipes done state learned earlier.
          var fsDoneMerged = {};
          var applyExampleRequestsSnap = function (snap, scopedCardId) {
            var doneMap = {};
            var pendingList = [];
            var cancelledList = [];
            snap.forEach(function (d) {
              var v = d.data();
              if (!v || !v.cardId) return;
              var key = String(v.cardId) + ':' + (v.promptKey || '');
              if (v.status === 'done') {
                // Batch -40: keep the document's own request
                // moment (newest wins) — the completion check
                // only lets a done document complete a local
                // request from the same moment, so a stale done
                // document from a step's first build can never
                // clear a later deliberate re-request.
                var dts = 0;
                try { dts = v.requestedAt && v.requestedAt.toMillis ? v.requestedAt.toMillis() : 0; } catch (e) {}
                if (!(key in doneMap) || dts > doneMap[key]) doneMap[key] = dts;
                              } else if (v.status === 'cancelled') {
                cancelledList.push({ key: key, docId: d.id });
              } else if (v.status === 'pending') {
                var ts = 0;
                try { ts = v.requestedAt && v.requestedAt.toMillis ? v.requestedAt.toMillis() : 0; } catch (e) {}
                pendingList.push({ key: key, docId: d.id, heading: v.heading || '', ts: ts });
              }
            });
            // Cross-device cancels clear FIRST (batch -38), so a
            // record whose document was cancelled elsewhere is
            // gone before adoption/completion look at the set.
            if (window.__clearFsCancelledRequests) window.__clearFsCancelledRequests(cancelledList);
            // Adoption runs next, so the completion check below
            // sees the full request set (an adopted request whose
            // example already exists clears through the usual
            // path, marking its document "done").
            if (window.__adoptFsPendingRequests) window.__adoptFsPendingRequests(pendingList);
            // Batch -56: merge this snapshot's done documents
            // into the shared done map (never replace it from a
            // partial snapshot), then hand the merged map over.
            var fsDoneTouched = false;
            Object.keys(doneMap).forEach(function (dk) {
              if (!(dk in fsDoneMerged) || doneMap[dk] > fsDoneMerged[dk]) { fsDoneMerged[dk] = doneMap[dk]; fsDoneTouched = true; }
            });
            if ((fsDoneTouched || scopedCardId != null) && window.__setFsDoneRequests) window.__setFsDoneRequests(fsDoneMerged);
            // Ghost sweep LAST (batch -52): with the live
            // pending set now known, local records that are in
            // no live pending document and past their countdown
            // are ghosts — cleared so every device's লাইভ
            // উদাহরণ counts agree.
            // Batch -56: the ghost sweep only runs for the
            // UNSCOPED snapshot (the live pending listener),
            // whose pending set is complete. A card-scoped read
            // sees only that card's documents -- sweeping from
            // it would mistake every other card's live record
            // for a ghost.
            if (!scopedCardId && window.__sweepGhostRequests) {
              var livePending = {};
              pendingList.forEach(function (p) { livePending[p.key] = true; });
              window.__sweepGhostRequests(livePending);
            }
          };
          // Batch -56 (2026-12-03): the exampleRequests live
          // listener now subscribes ONLY to pending documents
          // (status == "pending") -- the board's live part
          // (requested/running states) needs nothing else, and
          // the 100+ done/cancelled documents are no longer
          // re-read on every connect or change, which is what
          // drained the Firestore read quota. Completed entries
          // still come from BUILT_STEP_EXAMPLES plus the done
          // map (ensureDoneEntries), and a card's own
          // done/cancelled state is refreshed by the filtered
          // per-card read below whenever its sheet opens.
          var cardExampleFetchAt = {};
          window.__fetchCardExampleState = function (cardId) {
            // Batch -61: AI switch OFF — no example-related
            // Firestore reads at all.
            if (!aiExamplesOn) return;
            if (!fb || !fb.isOwner || !fsMod.query || !fsMod.where || !fsMod.getDocs) return;
            var cid = String(cardId);
            var nowMs = Date.now();
            if (cardExampleFetchAt[cid] && nowMs - cardExampleFetchAt[cid] < 30000) return;
            cardExampleFetchAt[cid] = nowMs;
            var cardQuery = fsMod.query(fsMod.collection(db, 'exampleRequests'), fsMod.where('cardId', '==', cid));
            fsMod.getDocs(cardQuery).then(function (snap) { applyExampleRequestsSnap(snap, cid); }).catch(function () { /* ignore */ });
          };
          var examplePendingQuery = function () {
            if (fsMod.query && fsMod.where) {
              return fsMod.query(fsMod.collection(db, 'exampleRequests'), fsMod.where('status', '==', 'pending'));
            }
            return fsMod.collection(db, 'exampleRequests');
          };
          if (fsMod.onSnapshot) {
            unsubUserState = fsMod.onSnapshot(fsMod.collection(db, 'userState'), applyUserStateSnap, function (e) { console.warn('userState লাইভ সিঙ্ক হয়নি:', e); done(); });
          } else {
            fsMod.getDocs(fsMod.collection(db, 'userState')).then(applyUserStateSnap).catch(function (e) { console.warn('userState পড়া যায়নি:', e); done(); });
          }
          // Batch -61 (user's order, 2026-12-04): the
          // exampleRequests sync is behind the লাইভ উদাহরণ AI
          // switch (aiExamplesOn, default OFF). While OFF there
          // is no exampleRequests listener and no one-shot
          // example read; the menu switch starts/stops the sync
          // through window.__setExamplesAiSync. The userState
          // sync above is NOT gated.
          var startExampleSync = function () {
            if (unsubExampleReqs) return;
            if (fsMod.onSnapshot) {
              unsubExampleReqs = fsMod.onSnapshot(examplePendingQuery(), applyExampleRequestsSnap, function () { /* collection rule not published yet — ignore */ });
            } else {
              fsMod.getDocs(examplePendingQuery()).then(function (snap) { applyExampleRequestsSnap(snap); }).catch(function () { /* ignore */ });
            }
          };
          // Batch -66: persist the AI switch state to the
          // userState "settings" doc so every device signed in
          // with the owner's account shares it.
          window.__saveExamplesAiPref = function (on) {
            if (!fb || !fb.isOwner || !fsMod.setDoc || !fsMod.doc) return;
            fsMod.setDoc(fsMod.doc(db, 'userState', 'settings'),
              { examplesAi: !!on, updatedAt: fsMod.serverTimestamp ? fsMod.serverTimestamp() : null },
              { merge: true }).catch(function () { /* ignore */ });
          };
          // Batch -86: persist the automatic example-work
          // flag (exActive, epoch ms; 0 = off) to the same
          // "settings" doc, together with the examplesAi
          // boolean it drives, so Mini's per-minute gate and
          // every owner device read one consistent state.
          window.__saveExActivePref = function (ts) {
            if (!fb || !fb.isOwner || !fsMod.setDoc || !fsMod.doc) return;
            var v = Number(ts || 0) || 0;
            fsMod.setDoc(fsMod.doc(db, 'userState', 'settings'),
              { exActive: v, examplesAi: v > 0, updatedAt: fsMod.serverTimestamp ? fsMod.serverTimestamp() : null },
              { merge: true }).catch(function () { /* ignore */ });
          };
          // Batch -71: persist the per-source collection
          // toggles to the same userState "settings" doc so
          // every device signed in with the owner's account
          // shares them (Mini's checks read the same field).
          // Batch -74: the same save also carries the grant
          // amount (srcAmount) and the per-source session
          // quota (srcQuota) so every owner device — and
          // Mini's checks — share them.
          // Batch -75: this is a merge-write naming only its
          // own fields, so srcStats (written by Mini's
          // collection runs) is never clobbered by this save.
          window.__saveSrcToggles = function () {
            if (!fb || !fb.isOwner || !fsMod.setDoc || !fsMod.doc) return;
            var cleanToggles = {};
            Object.keys(srcToggles).forEach(function (k) { cleanToggles[k] = Number(srcToggles[k] || 0); });
            var cleanQuota = {};
            Object.keys(srcQuota).forEach(function (k) {
              var qv = srcQuota[k];
              if (qv && Number(qv.target) > 0) cleanQuota[k] = { target: Number(qv.target), done: Number(qv.done) || 0 };
            });
            fsMod.setDoc(fsMod.doc(db, 'userState', 'settings'),
              { srcToggles: cleanToggles, srcAmount: srcAmount, srcQuota: cleanQuota, updatedAt: fsMod.serverTimestamp ? fsMod.serverTimestamp() : null },
              { merge: true }).catch(function () { /* ignore */ });
          };
          // Batch -77: persist a review-list discard — the
          // source's updated srcStats entry plus the whole
          // srcDiscarded list — to the same settings doc.
          // A merge-write naming only these fields, so the
          // toggles/quota/amount (and other sources' stats)
          // are never clobbered. The promise is returned so
          // the caller can restore the entry on failure.
          window.__saveSrcDiscard = function (key) {
            if (!fb || !fb.isOwner || !fsMod.setDoc || !fsMod.doc) return Promise.reject(new Error('firebase-not-ready'));
            var statsPatch = {};
            if (key && srcStats[key]) statsPatch[key] = srcStats[key];
            return fsMod.setDoc(fsMod.doc(db, 'userState', 'settings'),
              { srcStats: statsPatch, srcDiscarded: srcDiscarded.slice(), updatedAt: fsMod.serverTimestamp ? fsMod.serverTimestamp() : null },
              { merge: true });
          };
          window.__setExamplesAiSync = function (on) {
            if (on) { startExampleSync(); return; }
            if (unsubExampleReqs) { try { unsubExampleReqs(); } catch (e) {} unsubExampleReqs = null; }
          };
          if (aiExamplesOn) startExampleSync();
        } else if (user) {
          // Batch -65 (Part B): a signed-in public viewer —
          // subscribe ONLY to their own viewerState doc (id =
          // their email). No userState read, no exampleRequests
          // read or write: built examples are static site data.
          var applyViewerSnap = function (snap) {
            var data = null;
            try { data = snap && snap.data ? snap.data() : null; } catch (e) {}
            if (window.__setViewerMarksFromCloud) window.__setViewerMarksFromCloud(data);
            done();
          };
          if (fsMod.onSnapshot) {
            unsubViewerState = fsMod.onSnapshot(fsMod.doc(db, 'viewerState', user.email), applyViewerSnap, function () { done(); });
          } else if (fsMod.getDoc) {
            fsMod.getDoc(fsMod.doc(db, 'viewerState', user.email)).then(applyViewerSnap).catch(function () { done(); });
          } else {
            done();
          }
        } else {
          done();
        }
      });
    });
  }).catch(function (e) {
    console.warn('Firebase চালু হয়নি — static মোডে চলছে:', e);
    fb = null;
    signInBtn.disabled = true;
    var headBtnOff = document.getElementById('headSignInBtn');
    if (headBtnOff) { headBtnOff.disabled = true; headBtnOff.title = 'সাইন ইন এখন অফলাইন'; }
    // আইকন বাটন (batch -42): লেখা বসালে আইকন মুছে যেত — অবস্থাটা
    // tooltip/aria-label-এ জানানো হয়।
    signInBtn.title = 'সাইন ইন এখন অফলাইন';
    signInBtn.setAttribute('aria-label', 'সাইন ইন এখন অফলাইন');
  });
}
initFirebase();

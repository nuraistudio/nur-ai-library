# AI লাইব্রেরি ✨ — আসল ওয়েবসাইট

Facebook-এর ৩টা প্রোফাইল (Nasir Uddin Shamim, Ashib AI & Web Academy, Md Asaduzzaman)
থেকে সংগ্রহ করা AI পোস্টের লাইব্রেরি — আসল (static + Firebase) সংস্করণ।
পরিকল্পনা ও সিদ্ধান্ত: `BUILD-BRIEF.md`।

## গঠন

| ফাইল | কাজ |
|------|-----|
| `index.html` | মূল পেজ — header, গ্যালারি/বোর্ড, ফিল্টার + মূল উৎস মেনু, ডিটেইল ভিউ |
| `styles.css` | ডার্ক/লাইট থিমসহ পুরো ডিজাইন (আর্টিফ্যাক্টের লুক অনুসরণ করে) |
| `app.js` | রেন্ডার, ফিল্টার, ডিটেইল, Firebase Auth + userState |
| `cards-data.js` | ১৮টি launch কার্ডের static ডেটা (`launch-18.json` থেকে তৈরি; লেখা অপরিবর্তিত) |
| `assets-launch/` | ১৮টি কার্ডের কভার/AI থাম্বনেইল ছবি (repo-তেই থাকে, Firebase Storage নয়) |
| `firebase-config.js` | Firebase web config (public মান — গোপন নয়; নিরাপত্তা rules দিয়ে) |
| `firestore.rules` | Firestore rules — **Console-এ হাতে বসাতে হবে** (নিচে দেখুন) |
| `import.html` | মালিক সাইন ইন করে `cards` collection-এ ১৮ কার্ড seed করার পেজ (key লাগে না) |
| `import-to-firestore.mjs` | বিকল্প Node import (service-account key লাগে — key কখনো commit নয়) |
| `launch-18.json` / `firestore-seed-cards.json` / `cards-all.json` | extraction-এর সোর্স ডেটা (reference) |

কোনো build step নেই — ফাইলগুলো যেমন আছে তেমনই static hosting-এ চলবে।

## ডেটা কীভাবে ভাগ করা

- **কার্ডের কনটেন্ট** → static (`cards-data.js`)। Firestore না চললেও সাইট পুরো দেখা যাবে।
- **মালিকের নিজের ডাটা** (অবস্থা, ★, নিজের উদাহরণ, cover পছন্দ) → Firestore `userState`
  collection (doc id = কার্ডের নম্বর)। শুধু মালিক (nurmohammod346@gmail.com, Google
  sign-in) পড়তে/লিখতে পারবেন — অন্য অ্যাকাউন্টে সাইন ইন করলে শুধু দেখা যাবে।
- **থাম্বনেইলের অনুরোধ** (ডিটেইলে ✨ ম্যাজিক) → Firestore `thumbRequests`
  (`{cardId, requestedAt, done:false}`) + `userState.thumbRequest`। Mini পড়ে
  নতুন থাম্বনেইল বানিয়ে repo-তে বসিয়ে দেবে। লোকাল AI থাম্ব একাধিক থাকলে ম্যাজিক
  পরেরটায় cycle করে; আসল ছবিতে ফিরতে ↩ রিস্টোর।
- থিম/ভিউ/ফিল্টার পছন্দ → ব্রাউজারের localStorage (ডিভাইসভিত্তিক)।

## লোকালে চালানো

```bash
cd ai-library-website
python3 -m http.server 8000
# ব্রাউজারে: http://localhost:8000
```

## Deploy (GitHub → Vercel)

1. **GitHub:** এই ফোল্ডারটা নতুন repo-তে push (অ্যাকাউন্ট: personal `nuraistudio`)।
   `service-account.json` কখনোই push হবে না (`.gitignore`-এ আছে)।
2. **Vercel:** repo import → Framework Preset: **Other** (build command নেই,
   output directory = repo root) → Deploy। লক্ষ্য ঠিকানা: `nur-ai-library.vercel.app`
   (নাম খালি না থাকলে project নাম `nur-ai-library` রাখলেও অন্য suffix আসতে পারে)।
3. **Firebase Console-এ একবারের কাজ (মালিকের 346 অ্যাকাউন্টে):**
   - Authentication → Sign-in method → **Google চালু** করতে হবে (না হলে সাইন ইন কাজ করবে না)।
   - Authentication → Settings → Authorized domains-এ live ডোমেইন
     (`nur-ai-library.vercel.app`) যোগ করতে হবে।
   - Firestore Database → Rules-এ এই repo-র `firestore.rules` হুবহু বসিয়ে Publish।
4. **(ঐচ্ছিক) cards seed:** live সাইটে `/import.html` খুলে মালিক সাইন ইন →
   "১৮টি কার্ড import করুন"। সাইট চালাতে এটা বাধ্যতামূলক নয় (কনটেন্ট static)।
5. **যাচাই:** মোবাইলে লিংক খোলা → কার্ড দেখা যায়; মালিক সাইন ইন করে অবস্থা/★
   বদলে reload → বদল টিকে থাকে; অন্য ডিভাইসেও একই অবস্থা দেখা যায়।

## নতুন কার্ড যোগ করা (পরের ধাপ)

`launch-18.json`-এর আকারে নতুন কার্ডের ডেটা বানিয়ে `cards-data.js`-এ যোগ +
ছবি `assets-launch/`-এ রেখে push — Vercel নিজে থেকে redeploy করবে।
বাকি ৫০টি কার্ড (৬৮ পর্যন্ত) ধাপে ধাপে এভাবেই আসবে।

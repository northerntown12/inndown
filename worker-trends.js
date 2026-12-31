// =========================================================
// 지금 뜨는 검색어 Worker (2026-11-29)
// Google 트렌드 "실시간 인기" RSS를 받아서 검색어만 골라 JSON으로 돌려줘요.
// - 한국: 주소 그대로 (한국어 홈) / 미국: 주소 끝에 ?geo=US (영문 홈, 2026-11-29 추가)
// - 뉴스 기사 제목·사진(RSS 안의 ht:news_item, ht:picture)은 언론사 저작물이라 버려요.
// - 금지어가 들어간 검색어는 빼요 (아래 BLOCK_WORDS에 더하면 돼요).
// - 10분 캐시: 구글에는 10분에 한 번만 물어봐요 (2026-11-29 30분→10분).
// - 방문자 브라우저 대신 이 Worker가 구글에 접속하므로 방문자 정보는 구글로 가지 않아요.
// - 보관함(KV, 2026-12-02): 마지막으로 받은 목록을 KV "TRENDS_KV"에 넣어 둬요. 캐시가 지워지거나
//   구글이 막아도 이걸 보여 줘서 검색어 줄이 사라지지 않아요. KV를 연결 안 했으면 예전처럼 작동해요.
// - /music?geo=US = 영문 홈용 미국(동부 시각 기준, 12월엔 영어 캐롤, 1월부터 미국 순위). 2026-12-03
// - 12월엔 /music이 "오늘의 캐롤"(2026-12-03, 6시간마다 순서 바뀜 [12-05 19시 12→6시간], 1월 1일부터 원래대로).
// - 오늘의 유튜브 음악(2026-12-02): 주소 끝 /music → 유튜브 한국 인기 음악 동영상 30개 (홈 music.js가 씀).
//   순위 곡마다 공식 뮤직비디오를 찾아 붙임. 한국 시각 자정마다 새로. 유튜브 API 키는 Worker 비밀 값 YT_API_KEY (Settings → Variables and Secrets).
// - 네이버 뉴스(2026-12-20): 주소 끝 /news?q=검색어 → 네이버 뉴스 검색 5개. 비밀 값 NAVER_ID·NAVER_SECRET (아래 handleNews 설명)
// - 일본(2026-12-06): 주소 끝 ?geo=JP → 일본 검색어. 검색어마다 한글 번역 "ko"를 붙여요.
//   한국 목록에는 영어 번역 "en"을 붙여요 (영문 홈이 씀). 번역은 Cloudflare Workers AI —
//   Worker 설정(Settings → Bindings)에서 Workers AI를 이름 "AI"로 연결해야 해요. 연결 안 했으면 번역 없이 원문만.
//   같은 검색어 번역은 30일 기억해서 새 검색어만 번역해요 (무료 하루 10,000 뉴런 안에서 충분).
// Cloudflare에 새 Worker를 만들고 이 내용을 통째로 붙여넣은 뒤 Deploy.
// =========================================================

// 나라: 주소 끝 ?geo=US 이면 미국, ?geo=JP 이면 일본, 없거나 KR이면 한국
const GEOS = ["KR", "US", "JP"];
// 차례로 시도할 주소 (앞에서 막히면 다음 주소)
function rssUrls(geo) {
  const list = [
    "https://trends.google.com/trending/rss?geo=" + geo,
    "https://trends.google.com/trends/trendingsearches/daily/rss?geo=" + geo,
  ];
  if (geo === "KR") list.splice(1, 0, "https://trends.google.co.kr/trending/rss?geo=KR");
  return list;
}
const BROWSER_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept": "application/rss+xml, application/xml;q=0.9, text/xml;q=0.8, */*;q=0.5",
  "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.6",
};

const ALLOWED_ORIGINS = [
  "https://wowezbox.com",
  "https://www.wowezbox.com",
  "https://northerntown12.github.io",
];

const FRESH_SECONDS = 600;    // 10분이 지나면 새로 받기 (2026-11-29 30분→10분)
const KEEP_SECONDS = 86400;   // 받은 목록은 24시간 보관 (새로 받기 실패하면 이걸 보여 줌)
const FAIL_SECONDS = 600;     // 실패하면 10분 동안은 구글에 다시 안 물어봄
const MAX_ITEMS = 10;         // 홈에 보여 줄 개수
const KV_SAVE_SECONDS = 540;  // 보관함(KV)에는 9분에 한 번까지만 새로 저장 (무료 쓰기 하루 1,000번 아끼기)
const KV_KEEP_SECONDS = 7 * 86400;   // 보관함 목록은 7일 지나면 저절로 지워짐

// 보관함(KV) 읽기·쓰기 — 연결 안 됐거나 오류면 조용히 넘어가요
async function kvGet(env, geo) {
  try { return env.TRENDS_KV ? await env.TRENDS_KV.get("list-" + geo, "json") : null; } catch (e) { return null; }
}
async function kvPut(env, geo, data) {
  try { if (env.TRENDS_KV) await env.TRENDS_KV.put("list-" + geo, JSON.stringify(data), { expirationTtl: KV_KEEP_SECONDS }); } catch (e) { /* 무시 */ }
}
function ageOf(d) { return d && d.updated ? (Date.now() - Date.parse(d.updated)) / 1000 : Infinity; }

// 이 낱말이 들어간 검색어는 홈에 안 보여요 (사고·사망·범죄·성인·도박 등)
const BLOCK_WORDS = [
  "사망", "숨져", "숨진", "별세", "부고", "빈소", "발인", "장례", "유족", "시신",
  "사고", "참사", "추락", "화재", "폭발", "붕괴", "침몰", "실종",
  "살인", "살해", "피살", "흉기", "폭행", "학대", "납치", "테러", "총격",
  "성폭", "성범죄", "성추행", "성희롱", "몰카", "불법촬영", "음란", "야동", "19금", "노출",
  "마약", "투약", "자살", "극단적", "자해",
  "구속", "체포", "기소", "영장", "음주운전", "뺑소니",
  "도박", "토토", "카지노", "바카라", "슬롯",
  "섹스", "porn", "sex", "nude",
];
// 미국 목록용 영어 금지어 (낱말 단위로 비교: "dead"는 막지만 "Deadpool"은 안 막음)
const BLOCK_WORDS_EN = [
  "dies", "died", "dead", "death", "deaths", "obituary", "funeral", "passed away", "killed", "killing",
  "shooting", "shot", "shooter", "gunman", "stabbing", "murder", "murdered", "homicide", "massacre",
  "crash", "accident", "explosion", "fire", "wildfire", "missing", "kidnapped", "kidnapping",
  "arrest", "arrested", "charged", "indicted", "sentenced", "mugshot", "jail", "prison",
  "rape", "assault", "abuse", "abused", "molest", "suicide", "overdose", "fentanyl",
  "porn", "nude", "nudes", "naked", "sex", "sexual", "onlyfans", "leaked", "leak",
  "casino", "gambling", "betting", "lottery",
];
// 일본 목록용 금지어 (2026-12-06, 들어 있으면 뺌)
const BLOCK_WORDS_JA = [
  "死亡", "死去", "逝去", "訃報", "急死", "遺体", "葬儀", "亡くな",
  "事故", "事件", "火災", "爆発", "墜落", "倒壊", "行方不明",
  "殺人", "殺害", "刺殺", "刺され", "暴行", "虐待", "誘拐", "テロ", "銃撃", "発砲",
  "逮捕", "容疑", "起訴", "送検", "判決", "飲酒運転", "ひき逃げ",
  "性的", "性犯罪", "盗撮", "痴漢", "わいせつ", "猥褻", "アダルト", "AV女優",
  "自殺", "自死", "薬物", "覚醒剤", "大麻", "麻薬",
  "賭博", "カジノ", "パチンコ", "パチスロ", "スロット",
];

function corsHeaders(origin) {
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
}

function reply(obj, status, origin) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=600" },
      corsHeaders(origin)
    ),
  });
}

function decode(s) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&")
    .trim();
}

// "20,000+", "2K+", "100만+" 같은 검색량 표기를 숫자로
function trafficNum(t) {
  if (!t) return 0;
  const m = String(t).replace(/,/g, "").match(/([\d.]+)\s*([KkMm만천]?)/);
  if (!m) return 0;
  let n = parseFloat(m[1]);
  const u = m[2];
  if (u === "K" || u === "k" || u === "천") n *= 1000;
  if (u === "M" || u === "m") n *= 1000000;
  if (u === "만") n *= 10000;
  return n;
}

function blocked(q) {
  const low = q.toLowerCase();
  if (BLOCK_WORDS.some((w) => low.includes(w.toLowerCase()))) return true;
  if (BLOCK_WORDS_JA.some((w) => q.includes(w))) return true;
  return BLOCK_WORDS_EN.some((w) => new RegExp("(^|[^a-z])" + w + "([^a-z]|$)").test(low));
}

function parseRss(xml) {
  const items = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const body = m[1].replace(/<ht:news_item>[\s\S]*?<\/ht:news_item>/g, "");   // 기사 부분은 버림
    const title = (body.match(/<title>([\s\S]*?)<\/title>/) || [])[1];
    if (!title) continue;
    const q = decode(title);
    if (!q || q.length > 40 || blocked(q)) continue;
    const traffic = decode((body.match(/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/) || [])[1] || "");
    items.push({ q, traffic, n: trafficNum(traffic), i: items.length });
  }
  // 검색량이 많은 순, 같으면 RSS 순서
  items.sort((a, b) => b.n - a.n || a.i - b.i);
  const seen = new Set();
  const out = [];
  for (const it of items) {
    const key = it.q.replace(/\s+/g, "").toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ q: it.q, traffic: it.traffic });
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

// 구글에 물어보기: 주소를 차례로, 막히면(429 등) 구글 첫 화면에서 쿠키를 받아 한 번 더
async function fetchTrends(geo, log) {
  let cookie = "";
  const lang = geo === "US" ? { "Accept-Language": "en-US,en;q=0.9" } : geo === "JP" ? { "Accept-Language": "ja-JP,ja;q=0.9,en;q=0.5" } : {};
  for (let round = 0; round < 2; round++) {
    for (const u of rssUrls(geo)) {
      try {
        const h = Object.assign({}, BROWSER_HEADERS, lang, cookie ? { Cookie: cookie } : {});
        const up = await fetch(u, { headers: h, redirect: "follow" });
        const text = await up.text();
        const items = up.ok ? parseRss(text) : [];
        log.push({ url: u, cookie: !!cookie, status: up.status, items: items.length });
        if (items.length) return items;
      } catch (e) {
        log.push({ url: u, cookie: !!cookie, error: String(e) });
      }
    }
    if (round === 0) {
      try {
        const home = await fetch("https://trends.google.com/trending?geo=" + geo, { headers: Object.assign({}, BROWSER_HEADERS, lang), redirect: "manual" });
        const sc = home.headers.get("Set-Cookie") || "";
        const m = sc.match(/(NID=[^;]+)/);
        cookie = m ? m[1] : "";
        log.push({ cookieStep: home.status, gotCookie: !!cookie });
        if (!cookie) break;
      } catch (e) { log.push({ cookieStep: "error " + e }); break; }
    }
  }
  return null;
}

// ---------- 검색어 번역 (2026-12-06, Cloudflare Workers AI) ----------
// 일본·미국 검색어 → 한글("ko"), 한국 검색어 → 영어("en"). 먼저 대화형 AI에게 10개를 한 번에 맡기고,
// 못 하면 번역 전용 모델(m2m100)로 하나씩. 번역한 검색어는 30일 기억 (같은 검색어는 다시 번역 안 함)
const TR_CFG = {
  JP: { field: "ko", from: "ja", to: "ko", fromName: "japanese", toName: "korean", fromLabel: "Japanese", toLabel: "Korean",
        need: /[぀-ヿ㐀-鿿]/,                // 가나·한자가 있을 때만 번역
        ok: (t) => /[가-힣]/.test(t) && !/[぀-ヿ㐀-鿿ｦ-ﾟ]/.test(t),   // 한글이 있고 가나·한자가 하나도 안 남아야 통과 (12-06 15시)
        hint: "The output must be written entirely in Hangul (plus numbers/English letters) - never leave any kanji or kana. " +
              "Person names: write the Japanese pronunciation in Hangul, never the Korean reading of the kanji (大谷翔平 → 오타니 쇼헤이, 久間田琳加 → 구마타 린카, 秋篠宮 → 아키시노노미야); if unsure, give your best Japanese reading. " +
              "Sports teams: the name Korean media use (G大阪 → 감바 오사카, 横浜FM → 요코하마 F. 마리노스, 読売ジャイアンツ → 요미우리 자이언츠); 対 → 대. " +
              "Kanji words: translate by meaning, usually the matching Sino-Korean word (遭難 → 조난, 天気 → 날씨, 福袋 → 후쿠부쿠로(복주머니)). " +
              "Honorifics like さん can be dropped or written as 씨. Keep numbers, scores and English words as they are." },
  // 2026-12-12: 미국 검색어 → 한글("ko") (한국어 홈의 미국 목록이 씀. 영문 홈은 안 씀)
  US: { field: "ko", from: "en", to: "ko", fromName: "english", toName: "korean", fromLabel: "English", toLabel: "Korean",
        need: /[A-Za-z]/,
        ok: (t) => /[가-힣]/.test(t),
        hint: "Write the result in Hangul the way Korean news sites write it. " +
              "Person names: the usual Korean spelling (Taylor Swift → 테일러 스위프트, LeBron James → 르브론 제임스). " +
              "Sports teams and leagues: the name Korean media use (Lakers vs Celtics → 레이커스 대 셀틱스, Dallas Cowboys → 댈러스 카우보이스); vs → 대. " +
              "Keep well-known abbreviations as they are (NFL, NBA, MLB, UFC, NASA, FBI). " +
              "Common words: translate by meaning (weather → 날씨, powerball → 파워볼). Keep numbers and scores as they are." },
  KR: { field: "en", from: "ko", to: "en", fromName: "korean", toName: "english", fromLabel: "Korean", toLabel: "English",
        need: /[가-힣]/,
        ok: (t) => !/[가-힣]/.test(t) && /[A-Za-z]/.test(t),
        hint: "Write Korean person names in their usual romanization (e.g. 손흥민 → Son Heung-min). " +
              "Keep TV channel and brand names in their usual spelling (tvN, KBS). Keep numbers and English words as they are." },
};
// 12-06 15시: 실제로 llama-3.3-70b만 답함 (gemma-4는 빈 답, qwen3는 2026-11-20 서비스 종료) → llama 먼저
const TR_MODELS = ["@cf/meta/llama-3.3-70b-instruct-fp8-fast", "@cf/google/gemma-4-26b-a4b-it"];   // 앞에서부터 시도
const TR_KEEP_SECONDS = 30 * 86400;
// 12-06 15시: AI가 틀리게 읽은 이름은 여기에 직접 적으면 늘 이걸 써요 (원문: 번역). 일본 → 한글
const TR_FIX = {
  JP: {
    "秋篠宮": "아키시노노미야",
    "竹田恒泰": "다케다 쓰네야스",
  },
  KR: {},
  US: {},
};
function trKey(c, q) { return new Request("https://trends-cache.local/tr-v2/" + c.from + "-" + c.to + "/" + encodeURIComponent(q)); }
function aiText(r) {
  if (!r) return "";
  if (typeof r === "string") return r;
  if (typeof r.response === "string" && r.response) return r.response;
  if (r.result) return aiText(r.result);
  if (typeof r.output_text === "string") return r.output_text;
  if (Array.isArray(r.output)) return r.output.map((o) => (o.content || []).map((x) => x.text || "").join("")).join("");
  if (r.response && typeof r.response === "object") return JSON.stringify(r.response);
  const ch = r.choices && r.choices[0];
  return ch ? ((ch.message && ch.message.content) || ch.text || "") : "";
}
function cleanTr(t) {
  return String(t || "").replace(/<think>[\s\S]*?<\/think>/g, "").replace(/^["'「『\s]+|["'」』\s]+$/g, "").replace(/\s+/g, " ").trim();
}
async function trBatch(env, c, terms, log) {
  const sys = "You translate trending search terms from " + c.fromLabel + " into " + c.toLabel + ", the way a news site in that language would write them. " +
    c.hint + " Reply with ONLY a JSON array of " + terms.length + " strings, one translation per term, in the same order. No notes.";
  for (const model of TR_MODELS) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: "system", content: sys }, { role: "user", content: JSON.stringify(terms) + (model.includes("qwen") ? " /no_think" : "") }], max_tokens: 800, temperature: 0.1 });
      const txt = cleanTr(aiText(r));
      const a = txt.indexOf("["), b = txt.lastIndexOf("]");
      const arr = a >= 0 && b > a ? JSON.parse(txt.slice(a, b + 1)) : null;
      if (Array.isArray(arr) && arr.length === terms.length) { log.push({ tr: model, n: terms.length }); return arr.map((x) => cleanTr(x)); }
      log.push({ tr: model, bad: txt.slice(0, 120), keys: r && typeof r === "object" ? Object.keys(r).join(",") : typeof r });
    } catch (e) { log.push({ tr: model, error: String(e).slice(0, 120) }); }
  }
  return null;
}
async function trOne(env, c, q, log) {
  for (const langs of [[c.from, c.to], [c.fromName, c.toName]]) {   // 언어 표기 두 가지로 시도
    try {
      const r = await env.AI.run("@cf/meta/m2m100-1.2b", { text: q, source_lang: langs[0], target_lang: langs[1] });
      const t = cleanTr(r && r.translated_text);
      if (t && t !== q) return t;
    } catch (e) { log.push({ tr: "m2m100", error: String(e).slice(0, 120) }); }
  }
  return "";
}
// items의 검색어마다 번역을 붙여요 (c.field). AI가 연결 안 됐으면 아무것도 안 함
async function addTranslations(env, geo, items, log) {
  const c = TR_CFG[geo];
  if (!c || !items || !items.length) return false;
  if (!env.AI) { log.push({ tr: "AI 연결 없음 (Settings → Bindings → Workers AI, 이름 AI)" }); return false; }
  const cache = caches.default;
  const need = [];
  for (const it of items) {
    if (!c.need.test(it.q)) continue;                       // 번역할 글자가 없음 (이미 영어 등)
    const fix = (TR_FIX[geo] || {})[it.q.trim()];
    if (fix) { it[c.field] = fix; continue; }               // 직접 적어 둔 번역이 먼저
    const hit = await cache.match(trKey(c, it.q));
    if (hit) { const t = await hit.text(); if (t) { it[c.field] = t; continue; } }
    need.push(it);
  }
  if (need.length) {
    const got = await trBatch(env, c, need.map((it) => it.q), log);
    for (let k = 0; k < need.length; k++) {
      let t = got && got[k];
      if (!t || !c.ok(t) || t.length > 80) {   // 12-06 15시: 통과 못 하면 그 검색어만 AI에게 한 번 더, 그래도 안 되면 번역 전용 모델
        const one = await trBatch(env, c, [need[k].q], log);
        t = one && one[0];
        if (!t || !c.ok(t) || t.length > 80) t = await trOne(env, c, need[k].q, log);
      }
      if (t && c.ok(t) && t.length <= 80) {
        need[k][c.field] = t;
        await cache.put(trKey(c, need[k].q), new Response(t, { headers: { "Cache-Control": "public, max-age=" + TR_KEEP_SECONDS } }));
      }
    }
  }
  return true;
}
// 12-06 15시: 보관해 둔 목록을 내보낼 때도 TR_FIX를 덮어써요 (AI 안 씀, 표에 줄을 더하면 바로 반영)
function applyFix(geo, d) {
  const c = TR_CFG[geo], fx = TR_FIX[geo];
  if (!c || !fx || !d || !d.items) return d;
  if (!d.items.some((it) => fx[it.q.trim()] && it[c.field] !== fx[it.q.trim()])) return d;
  const out = Object.assign({}, d, { items: d.items.map((it) => fx[it.q.trim()] ? Object.assign({}, it, { [c.field]: fx[it.q.trim()] }) : it) });
  return out;
}
// 보관해 둔 목록에 번역이 빠져 있으면 (AI를 나중에 연결한 경우 등) 지금 붙여요
function missingTr(geo, d) {
  const c = TR_CFG[geo];
  return !!(c && d && d.items && d.items.some((it) => c.need.test(it.q) && !it[c.field]));
}

// ---------- 오늘의 유튜브 음악 (/music) ----------
// 2026-12-02 19시: 유튜브 한국 음악 인기 순위(30곡, 대부분 "○○ - Topic" 음원)를 받고,
//   곡마다 유튜브 검색으로 공식 뮤직비디오를 찾아 붙여요. 못 찾은 곡은 빼요.
//   하루 한 번, 한국 시각 자정이 지나 처음 들어온 사람 때 새로 받아요 (그동안은 어제 목록을 보여 주며 뒤에서 받음).
//   사용량: 순위 1점 + 검색(새 곡만) × 100점 + 확인 1점. 19:2x부터 "곡 → MV" 짝을 KV에 7일 기억해서
//   새로 순위에 오른 곡만 검색 (첫날만 약 2,800점, 그 뒤엔 보통 하루 300~1,000점). 무료 하루 10,000점
const MUSIC_FAIL_SECONDS = 1800;          // 실패하면 30분 동안 다시 안 물어봄
const MUSIC_LOCK_SECONDS = 300;           // 새로 받는 중이면 5분 동안 또 시작하지 않음
const MUSIC_MAX = 30;
const MV_KEEP_MS = 14 * 86400 * 1000;     // 찾은 MV 짝 기억 14일 (12-23: 7일 → 14일, 검색 아끼기)
// 12-23: 유튜브 검색은 하루 100번 한도 (오늘의 유튜브와 같이 씀) → 1월 1일 캐롤이 순위로 바뀔 때 한꺼번에 찾지 않게
const MV_SEARCH_MAX = 10;                 // 하루 순위를 만들 때 새로 찾는 곡은 10곡까지 (나머지는 다음 날)
const MV_WARM_DAY = 24, MV_WARM_MAX = 4;  // 12월 24~31일엔 하루 4곡씩 미리 찾아 둠
const MV_MISS_MS = 2 * 86400 * 1000;      // 못 찾은 곡은 2일 뒤 다시 검색
const DAY_LOCK_MS = 15 * 60 * 1000;       // 오늘 받기 시작했으면 15분 동안 다른 지역 서버는 또 안 받음
const KST_MS = 9 * 3600 * 1000;
// 12-03 17:3x: 영문 홈은 ?geo=US → 미국 (날짜·자정은 미국 동부 시각 UTC-5 기준, 12월엔 영어 캐롤, 1월부터 미국 순위)
const GEO_CFG = {
  KR: { geo: "KR", off: KST_MS, lang: "ko", sfx: "" },
  US: { geo: "US", off: -5 * 3600 * 1000, lang: "en", sfx: "-US" },
};
function kstDay(iso, off) { const t = iso ? Date.parse(iso) : Date.now(); return isNaN(t) ? "" : new Date(t + (off == null ? KST_MS : off)).toISOString().slice(0, 10); }
function isToday(d, off) { return !!(d && d.updated && kstDay(d.updated, off) === kstDay(null, off)); }
const COVER_RE = /(^|[^a-z])(cover|reaction|karaoke|instrumental|inst\.?|lyrics?|teaser|playlist|shorts|fancam|1\s*hour)([^a-z]|$)|커버|가사|직캠|교차\s*편집|1시간|노래방|리액션|티저|모음|making|behind|메이킹|비하인드|퀵뮤비/i;
// 그림이 안 움직이는 영상 (음원 공개용) — 19:1x 실제 결과에 "Official Audio"가 섞여서 뺌
const STATIC_RE = /(^|[^a-z])(official\s*audio|audio|visuali[sz]er|lyric\s*video)([^a-z]|$)/i;
const MV_RE = /(^|[^a-z])(m\/?v|official|music video)([^a-z]|$)|뮤직비디오|뮤비/i;
// 가수 공식·소속사·방송 음악 채널 (이름에 들어 있으면 점수 +)
const LABEL_RE = /vevo|atlantic|republic ?records|interscope|columbia|rca ?records|capitol|def ?jam|island ?records|epic ?records|big machine|top dawg|xl recordings|hybe|smtown|jyp|danal|stone ?music|seoul ?music|loen|flex ?m|mystic|warner|sony ?music|universal|music ?& ?new|yg ?entertainment|1thek|stone music|genie|mnet|kq ?ent|starship|kakao|the ?black ?label|cube|pledis|fnc|woollim|ist ?ent|rbw|antenna|wake ?one|big ?hit|sbs|kbs|mbc|m2|dingo|its live|killing voice/i;
function normAll(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9가-힣]/g, ""); }   // 괄호 안도 그대로 (영상 제목용)
function norm(s) { return String(s || "").toLowerCase().replace(/\(.*?\)|\[.*?\]|feat\.?.*$/g, "").replace(/[^a-z0-9가-힣]/g, ""); }
function isoSec(d) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || "");
  return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0;
}
function playableKR(v, region) {
  region = region || "KR";
  const st = v.status || {}, cd = v.contentDetails || {};
  if (st.privacyStatus !== "public" || st.embeddable === false) return false;            // 퍼가기 막힘
  if (cd.contentRating && cd.contentRating.ytRating === "ytAgeRestricted") return false;   // 연령 제한
  const rr = cd.regionRestriction;
  if (rr && ((rr.blocked || []).includes(region) || (rr.allowed && !rr.allowed.includes(region)))) return false;
  const sec = isoSec(cd.duration);
  return sec >= 60 && sec <= 900;                                                         // 1~15분 (쇼츠·1시간 모음 빼기)
}
async function ytGet(path, key, log, tag) {
  const r = await fetch("https://www.googleapis.com/youtube/v3/" + path + "&key=" + encodeURIComponent(key), { headers: { "Referer": "https://wowezbox.com/" } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) log.push({ step: tag, status: r.status, error: j.error ? (j.error.message || "").slice(0, 160) : "" });
  return r.ok ? j : null;
}
// 검색 결과 중 공식 뮤직비디오다운 것 고르기
function bestMv(results, artist, song) {
  const a = norm(artist), s = norm(song);
  let best = null, bestScore = 0;
  for (const it of results || []) {
    const sn = it.snippet || {}, id = it.id && it.id.videoId;
    if (!id) continue;
    const t = decode(sn.title || ""), ch = decode(sn.channelTitle || ""), nt = normAll(t), nc = norm(ch);
    if (COVER_RE.test(t) || STATIC_RE.test(t) || / - Topic$/i.test(ch)) continue;
    // 곡 제목이 들어 있어야 함 — 19:1x: 영상 제목의 괄호 안 영어 제목("손님 (The Guest)")도 보도록 normAll
    const s2 = normAll(song);
    if (!s || !(nt.includes(s) || (s2 && nt.includes(s2)))) continue;
    const own = !!(a && nc && (nc.includes(a) || a.includes(nc)));        // 가수 본인 채널
    const label = LABEL_RE.test(ch);                                       // 소속사·방송 채널
    if (!own && !label) continue;                                          // 19:1x: 공식이 아닌 채널(다시 올린 영상 등)은 안 씀
    let score = 3;
    if (own) score += 4;
    if (a && nt.includes(a)) score += 2;
    if (label) score += 3;
    if (MV_RE.test(t)) score += 3;
    if (/live|라이브|stage|무대|performance/i.test(t)) score += 1;
    if (score > bestScore) { best = { id, title: t, channel: ch }; bestScore = score; }
  }
  return bestScore >= 8 ? best : null;   // 가수·소속사 채널이거나 MV 표시가 있어야 통과
}
async function buildMusic(key, log, env, g, warm) {   // warm: 12월 말 미리 찾기 (짝만 저장)
  g = g || GEO_CFG.KR;
  const MAP_KEY = "mvmap-" + g.geo;
  let map = {};
  try { map = (env && env.TRENDS_KV && await env.TRENDS_KV.get(MAP_KEY, "json")) || {}; } catch (e) { map = {}; }
  const now = Date.now();
  const oldPair = {};   // 12-26: 14일이 지났어도(28일까지) 오늘 검색 몫이 모자라면 예전 짝을 그대로 씀 → 곡 수가 갑자기 줄지 않게
  if (warm !== true) for (const k in map) { const m = map[k]; if (!m || now - m.at > (m.id ? MV_KEEP_MS : MV_MISS_MS)) { if (m && m.id && now - m.at < 2 * MV_KEEP_MS) oldPair[k] = m; delete map[k]; } }   // 오래된 짝 지우기
  const chart = await ytGet("videos?part=snippet,status,contentDetails&chart=mostPopular&videoCategoryId=10&regionCode=" + g.geo + "&hl=" + g.lang + "&maxResults=50", key, log, "chart");
  if (!chart || !chart.items) return null;
  log.push({ step: "chart", got: chart.items.length });
  const tracks = chart.items.map((v, i) => {
    const sn = v.snippet || {};
    const ch = sn.channelTitle || "";
    return { rank: i + 1, v, song: (sn.localized && sn.localized.title) || sn.title || "", artist: ch.replace(/ - Topic$/i, ""), topic: / - Topic$/i.test(ch) };
  }).filter((t) => t.song && !blocked(t.song) && !COVER_RE.test(t.song)).slice(0, MUSIC_MAX);
  // Topic(음원)은 뮤직비디오 검색, 아닌 것은 그대로 (동시에 6개씩)
  const found = new Array(tracks.length).fill(null);
  let next = 0, searches = 0, reused = 0, later = 0;
  async function worker() {
    while (next < tracks.length) {
      const k = next++, t = tracks[k];
      if (!t.topic) { found[k] = { id: t.v.id, title: t.song, channel: t.v.snippet.channelTitle || "", direct: true }; continue; }
      const mk = norm(t.artist) + "|" + normAll(t.song);
      if (map[mk]) { reused++; found[k] = map[mk].id ? { id: map[mk].id, title: map[mk].title, channel: map[mk].channel } : null; continue; }   // 기억해 둔 짝
      if (searches >= (typeof warm === "number" ? warm : warm ? MV_WARM_MAX : MV_SEARCH_MAX)) { later++; const o = oldPair[mk]; if (o) { map[mk] = o; found[k] = { id: o.id, title: o.title, channel: o.channel }; } continue; }
      searches++;
      const q = t.artist + " " + t.song + " MV";
      const sr = await ytGet("search?part=snippet&type=video&videoEmbeddable=true&regionCode=" + g.geo + "&relevanceLanguage=" + g.lang + "&maxResults=6&q=" + encodeURIComponent(q), key, log, "search");
      if (sr) {
        found[k] = bestMv(sr.items, t.artist, t.song);
        map[mk] = found[k] ? { id: found[k].id, title: found[k].title, channel: found[k].channel, at: now } : { id: "", at: now };
      }
      if (sr && !found[k]) log.push({ miss: t.rank + ". " + t.artist + " - " + t.song, saw: (sr.items || []).slice(0, 3).map((x) => decode((x.snippet || {}).title || "") + " / " + decode((x.snippet || {}).channelTitle || "")) });
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  // 찾은 영상들이 실제로 틀 수 있는지 한 번에 확인 (1점)
  const cand = [];
  tracks.forEach((t, k) => { if (found[k]) cand.push({ rank: t.rank, song: t.song, artist: t.artist, mv: found[k] }); });
  if (!cand.length) return null;
  const ids = [...new Set(cand.map((c) => c.mv.id))].slice(0, 50).join(",");
  const chk = await ytGet("videos?part=status,contentDetails&id=" + ids, key, log, "check");
  const ok = new Set(((chk && chk.items) || []).filter((v) => playableKR(v, g.geo)).map((v) => v.id));
  const seen = new Set();
  const items = [];
  for (const c of cand) {
    if (!ok.has(c.mv.id) || seen.has(c.mv.id)) continue;
    seen.add(c.mv.id);
    items.push({ id: c.mv.id, title: c.mv.title, channel: c.mv.channel, rank: c.rank, song: c.song, artist: c.artist });
  }
  for (const k in map) { if (map[k].id && !ok.has(map[k].id) && ids.split(",").includes(map[k].id)) delete map[k]; }   // 틀 수 없게 된 영상은 잊기
  try { if (env && env.TRENDS_KV) await env.TRENDS_KV.put(MAP_KEY, JSON.stringify(map), { expirationTtl: KV_KEEP_SECONDS }); } catch (e) { /* 무시 */ }
  log.push({ step: "done", searches, reused, later, matched: cand.length, playable: items.length });
  return items.length ? items : null;
}
// ---------- 12월: 오늘의 캐롤 (/music가 12월엔 이걸 돌려줌) ----------
// 2026-12-03: 공식 캐롤 차트는 없어서, 유튜브 검색(조회수 순)으로 공식 채널의 캐롤 뮤직비디오 약 60곡 모음을 만들고
//   (12-16: 일주일에 두 번(3.5일마다) 새로 — 올해 새 캐롤이 빨리 들어오게, 한 번에 약 600점), 한국 시각 0·6·12·18시마다 맨 위 곡이 바뀌게 순서를 돌림(점수 안 듦). (12-05 19시: 12시간 → 6시간)
//   12월 26일부터는 아래 "기간별 30곡"으로 바뀜.
const CAROL_POOL_MAX = 60;
const CAROL_REFRESH_MS = 3.5 * 86400 * 1000;    // 곡 모음은 일주일에 두 번 새로 (12-16 17:3x: 7일 → 3.5일, 사용자 "새 캐롤 빨리")
const CAROL_STEP = 7;
// 1번 곡 고정 (한국 시각 12월 며칠 → 그날 하루 종일 1번, 다른 날은 6시간마다 1번이 바뀜). 고정을 끄려면 CAROL_PINS = {}
//   12-03 16:58 사용자: 오늘(3일)은 Pentatonix "Carol of the Bells", 크리스마스이브(24일)는 Wham! "Last Christmas"
const CAROL_PINS = {
  3: { id: "WSUFzC6_fp8", title: "Pentatonix - Carol of the Bells (Official Video)", channel: "PentatonixVEVO", song: "Pentatonix - Carol of the Bells", artist: "" },
  24: { id: "E8gmARGvPlI", title: "Wham! - Last Christmas (Official Video)", channel: "WhamVEVO", song: "Wham! - Last Christmas", artist: "" },
};                           // 6시간마다 맨 위 곡을 7칸씩 건너뜀 (곡 수와 서로소가 되게 맞춤 → 곡 수만큼 겹치지 않음)
const CAROL_HOURS = 6;       // 몇 시간마다 순서를 바꿀지 (12-05 19시: 12 → 6). 24를 나누는 수로
const CAROL_RE = /christmas|xmas|x-mas|carol|santa|jingle|mistletoe|holiday|navidad|silent night|holy night|winter wonderland|let it snow|sleigh ride|rudolph|frosty the snowman|drummer boy|고요한 밤|크리스마스|캐롤|캐럴|산타|징글/i;
function isCarolSeason(off) { return new Date(Date.now() + (off == null ? KST_MS : off)).getUTCMonth() === 11; }   // 12월(한국 시각, 미국은 동부 시각)
function carolSlot(off) { const d = new Date(Date.now() + (off == null ? KST_MS : off)); return (d.getUTCDate() - 1) * (24 / CAROL_HOURS) + Math.floor(d.getUTCHours() / CAROL_HOURS); }
function gcd(a, b) { while (b) { const t = a % b; a = b; b = t; } return a; }
function cleanTitle(t) {
  return String(t || "").replace(/\s*[\(\[\|｜]\s*(official|offical|m\/?v|music video|video|lyric|audio|4k|hd|visuali[sz]er)[^\)\]\|｜]*[\)\]]?/ig, "")
    .replace(/\s*(official\s*(music\s*)?video|\bM\/?V\b)\s*$/i, "").replace(/\s{2,}/g, " ").trim();
}
/* 12-03 17:5x 캐롤 목록 다듬기 (사용자 "그래"): 장난·어린이·찬양 채널, 리믹스·무대·특별 클립·커버 빼고, 같은 노래 다른 판은 하나만.
   이미 받아 둔 모음에도 내보낼 때 바로 걸러서 유튜브 사용량 안 늘어남 */
const CAROL_BAD_TITLE = /crazy frog|remix|pudding mix|\bmix\)|sped ?up|slowed|stage video|special clip|live clip|performance video|dance practice|원곡|찬양|worship|lyric|가사|kids|for children|동요/i;
const CAROL_BAD_CH = /^christmas music$|qstudio|like ?nastya|kids|baby|nursery|cocomelon|pinkfong|super simple|little ?baby|church|worship|찬양|교회|네리네|nerine/i;
function carolOk(it) { return !!it && !CAROL_BAD_TITLE.test(it.title || "") && !CAROL_BAD_CH.test(it.channel || ""); }
function carolKey(it) { return normAll(cleanTitle(it.title || "").replace(/\([^)]*\)|\[[^\]]*\]|\|.*$/g, "")).slice(0, 40); }
function officialCh(ch, title) {
  const nc = norm(ch);
  if (/vevo/i.test(ch) || LABEL_RE.test(ch) || /official|records|music|entertainment|ent\.?$/i.test(ch)) return true;
  return !!(nc && nc.length >= 3 && normAll(title).includes(nc));   // 가수 본인 채널 (제목에 채널 이름)
}
async function buildCarolPool(key, log, g) {
  g = g || GEO_CFG.KR;
  const year = new Date(Date.now() + g.off).getUTCFullYear();
  const Q = g.geo === "US" ? [   // 미국: 영어 캐롤만
    { q: "Christmas song official music video", lang: "en" },
    { q: "Christmas official video", lang: "en" },
    { q: "classic Christmas songs official video", lang: "en" },
    { q: "Christmas carol official video", lang: "en" },
    { q: "Christmas song " + year + " official video", lang: "en", after: year + "-09-01T00:00:00Z" },
    { q: "new Christmas song " + year + " official music video", lang: "en", after: year + "-09-01T00:00:00Z" },
  ] : [
    { q: "크리스마스 캐롤 MV", lang: "ko" },
    { q: "캐롤 뮤직비디오", lang: "ko" },
    { q: "Christmas song official music video", lang: "en" },
    { q: "Christmas official video", lang: "en" },
    { q: "Christmas song " + year + " official MV", lang: "en", after: year + "-09-01T00:00:00Z" },
    { q: "크리스마스 " + year + " MV", lang: "ko", after: year + "-09-01T00:00:00Z" },
  ];
  const cand = new Map();
  for (const x of Q) {
    const sr = await ytGet("search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&regionCode=" + g.geo + "&order=viewCount&maxResults=50" +
      "&relevanceLanguage=" + x.lang + (x.after ? "&publishedAfter=" + encodeURIComponent(x.after) : "") + "&q=" + encodeURIComponent(x.q), key, log, "carol-search");
    let got = 0;
    for (const it of (sr && sr.items) || []) {
      const id = it.id && it.id.videoId, sn = it.snippet || {};
      if (!id || cand.has(id)) continue;
      const t = decode(sn.title || ""), ch = decode(sn.channelTitle || "");
      if (!CAROL_RE.test(t) || COVER_RE.test(t) || STATIC_RE.test(t) || / - Topic$/i.test(ch) || blocked(t)) continue;
      if (!officialCh(ch, t) || !carolOk({ title: t, channel: ch })) continue;
      cand.set(id, { id, title: t, channel: ch, fresh: !!x.after });
      got++;
    }
    log.push({ step: "carol-search", q: x.q, kept: got });
  }
  // 틀 수 있는지·길이·조회수 확인 (50개씩 1점)
  const ids = [...cand.keys()];
  const ok = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chk = await ytGet("videos?part=status,contentDetails,statistics&id=" + ids.slice(i, i + 50).join(","), key, log, "carol-check");
    for (const v of (chk && chk.items) || []) if (playableKR(v, g.geo)) ok.push({ v, c: cand.get(v.id) });
  }
  ok.sort((a, b) => (+(b.v.statistics || {}).viewCount || 0) - (+(a.v.statistics || {}).viewCount || 0));
  // 같은 노래 다른 영상(같은 제목) 하나만, 올해 새 곡은 앞쪽 10곡 안에 몇 개 섞이게
  const seen = new Set(), items = [], fresh = [];
  for (const { c } of ok) {
    const k = carolKey(c);
    if (seen.has(k)) continue;
    seen.add(k);
    const row = { id: c.id, title: c.title, channel: c.channel, song: cleanTitle(c.title), artist: "" };
    (c.fresh ? fresh : items).push(row);
  }
  const pool = [];
  while ((items.length || fresh.length) && pool.length < CAROL_POOL_MAX) {   // 인기 캐롤 3곡마다 새 곡 1곡
    for (let j = 0; j < 3 && items.length && pool.length < CAROL_POOL_MAX; j++) pool.push(items.shift());
    if (fresh.length && pool.length < CAROL_POOL_MAX) pool.push(fresh.shift());
  }
  log.push({ step: "carol-done", candidates: cand.size, playable: ok.length, pool: pool.length });
  return pool.length >= 10 ? pool : null;
}
async function handleCarol(env, ctx, origin, debug, g, raw) {   // raw: 연말 섞은 목록에서 쓸 캐롤 모음만 돌려줌
  g = g || GEO_CFG.KR;
  const KV_KEY = g.geo === "KR" ? "carol-pool-v1" : "carol-pool-" + g.geo + "-v1";
  let pool = null;
  try { pool = env.TRENDS_KV ? await env.TRENDS_KV.get(KV_KEY, "json") : null; } catch (e) { pool = null; }
  const log = [];
  const stale = !pool || !pool.items || Date.now() - pool.at > CAROL_REFRESH_MS;
  if (debug || stale) {
    const cache = caches.default;
    const failKey = new Request("https://trends-cache.local/carol-v1-fail" + g.sfx);
    const lockKey = new Request("https://trends-cache.local/carol-v1-lock" + g.sfx);
    const key = env.YT_API_KEY;
    const build = async () => {
      const items = key ? await buildCarolPool(key, log, g) : null;
      if (!items) { await cache.put(failKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + MUSIC_FAIL_SECONDS } })); return null; }
      const p = { at: Date.now(), items };
      try { if (env.TRENDS_KV) await env.TRENDS_KV.put(KV_KEY, JSON.stringify(p), { expirationTtl: 30 * 86400 }); } catch (e) { /* 무시 */ }
      return p;
    };
    if (debug || !pool) {
      if (!debug && await cache.match(failKey)) return reply({ error: "waiting after failure", items: [] }, 503, origin);
      const p = await build();
      if (p) pool = p;
    } else if (!(await cache.match(lockKey)) && !(await cache.match(failKey))) {   // 오래된 모음은 바로 쓰고 뒤에서 새로
      await cache.put(lockKey, new Response("1", { headers: { "Cache-Control": "public, max-age=600" } }));
      ctx.waitUntil(build());
    }
  }
  if (!pool || !pool.items || !pool.items.length) return null;   // 캐롤 못 만들면 원래 순위로
  // 같은 노래는 하나만 — 원래 판(제목의 괄호 설명이 짧은 쪽)을 남기고 자리는 먼저 나온 곳
  const bestK = new Map(), orderK = [];
  const extra = (it) => (cleanTitle(it.title || "").match(/\([^)]*\)|\[[^\]]*\]/g) || []).join("").length;
  for (const it of pool.items) {
    if (!carolOk(it)) continue;
    const k = carolKey(it);
    if (!bestK.has(k)) { bestK.set(k, it); orderK.push(k); }
    else if (extra(it) < extra(bestK.get(k))) bestK.set(k, it);
  }
  const clean = orderK.map((k) => bestK.get(k));
  const P = clean.length >= 10 ? clean : pool.items;   // 너무 줄면 그대로
  if (raw) return P;
  const n = P.length, slot = carolSlot(g.off);
  let step = CAROL_STEP; while (n > 1 && gcd(step, n) !== 1) step++;   // 곡 수가 7의 배수여도 겹치지 않게
  const start = (slot * step) % n;
  const pin = CAROL_PINS[new Date(Date.now() + g.off).getUTCDate()] || null;   // 미국은 동부 시각 날짜
  const items = pin ? [pin] : [];
  for (let i = 0; i < n && items.length < MUSIC_MAX; i++) {
    const it = P[(start + i) % n];
    if (pin && it.id === pin.id) continue;   // 고정곡은 한 번만
    items.push(it);
  }
  const d = new Date(Date.now() + g.off);
  const data = { updated: new Date().toISOString(), day: kstDay(null, g.off), half: d.getUTCHours() >= 12 ? "pm" : "am", part: Math.floor(d.getUTCHours() / CAROL_HOURS), mode: "carol", source: "YouTube", geo: g.geo, items };
  return reply(debug ? Object.assign({ log, poolSize: n, poolAt: new Date(pool.at).toISOString(), slot, start }, data) : data, 200, origin);
}

// ---------- 기간별 30곡 (12-26 23:1x 사용자) ----------
//   12월 26~31일: 캐롤 10 + 송년·새해 노래 10 + 유튜브 인기곡 10
//   1월 1~3일:    신년 노래 15 + 유튜브 인기곡 15
//   1월 4일부터:  유튜브 인기곡만 (12월 1~25일은 예전처럼 캐롤만)
// - 목록은 모두 일주일에 두 번(3.5일마다) 새로 받아 KV yearend-pool-<나라>-v1 에 둠. 순서는 0·6·12·18시마다 바뀜 (점수 안 듦). 날짜는 한국 시각, 영문 홈은 미국 동부 시각
// - 캐롤은 위 캐롤 모음 그대로. 송년·신년 노래 = 직접 고른 곡 + 검색 2번. 인기곡 = 유튜브 음악 순위 + 뮤직비디오 새 검색 8번까지
const PHASES = { mix: [10, 10, 10], newyear: [0, 15, 15], pop: [0, 0, 30] };   // [캐롤, 송년·신년, 인기곡]
const MIX_POP_SEARCH = 8;
const YEAR_AULD_MAX = 5;        // 올드 랭 사인은 여러 가수 것 중 5곡까지
// 직접 고른 노래 (모두 공식 채널 영상, 12-26 확인). 못 트는 것은 받을 때 저절로 빠짐
const YEAR_SEEDS = {
  KR: ["Aop6YF1Xqqg", "3Uo0JAUWijM", "RnBGzPTA47Q", "QoLGyujSc2k", "6lMlGDZ5xBo", "2Q9G6R2hKIQ", "fOf5Vn4u_yM", "49HfFYsh43Y", "jeYCyCaK_5k", "gFcSfqYqHs4", "O0StKlRHVeE", "kLONU6lf7GA", "2fAG2yv-o5A", "vnS_jn2uibs", "kmZ2VHSkVYY", "_i5fBY3a5Q0", "6SwiSpudKWI", "sMFnqj6aFwY", "3GwjfUFyY6M", "oHRNrgDIJfo", "rDaij6_UU44"],
  US: ["Aop6YF1Xqqg", "3Uo0JAUWijM", "6lMlGDZ5xBo", "jeYCyCaK_5k", "oHRNrgDIJfo", "gFcSfqYqHs4", "kmZ2VHSkVYY", "_i5fBY3a5Q0", "2fAG2yv-o5A", "KQetemT1sWc", "9jK-NcRmVcw", "3GwjfUFyY6M", "sMFnqj6aFwY", "QGJuMBdaqIw", "rDaij6_UU44", "yZsVpr_wW6Q"],
};
// 송년에만: 12월 32일, 이젠 안녕, Same Old Lang Syne, What Are You Doing New Year's Eve 둘
const YEAR_END_ONLY = ["RnBGzPTA47Q", "fOf5Vn4u_yM", "kmZ2VHSkVYY", "rDaij6_UU44", "yZsVpr_wW6Q"];
// 신년에만 (새해 첫 곡으로 많이 듣는 희망 노래): 꽃길만 걷게 해줄게, 시작, 한 페이지가 될 수 있게, 소원을 말해봐, Feeling Good, Here Comes The Sun, Firework
const YEAR_NEW_ONLY = ["49HfFYsh43Y", "O0StKlRHVeE", "vnS_jn2uibs", "6SwiSpudKWI", "oHRNrgDIJfo", "KQetemT1sWc", "QGJuMBdaqIw"];
// 12-28 12:15 사용자: 보니 엠은 12월 31일 정오~자정(한국 홈은 한국 시각, 영어 홈은 미국 동부 시각)에 1위
// 기간을 정해 꼭 넣는 곡 (12-26 23:43 사용자). from~top = 이 사이에 1위(from이 없으면 지금부터), until = 이때까지 30곡 안(자리는 6시간마다 바뀜). 지나면 저절로 빠짐
const PICKS = [
  { id: "LVz7hZgVzv8", title: "Boney M - Auld Lang Syne", channel: "elnoi2", song: "Boney M - Auld Lang Syne", artist: "", kind: "year",
    KR: { from: "2026-12-31T12:00:00+09:00", top: "2027-01-01T00:00:00+09:00", until: "2027-01-01T00:00:00+09:00" },
    US: { from: "2026-12-31T12:00:00-05:00", top: "2027-01-01T00:00:00-05:00", until: "2027-01-01T00:00:00-05:00" } },
];
const YEAR_RE = /auld lang syne|new year|올드 ?랭 ?사인|석별의 정|새해|송년|해피 ?뉴 ?이어|12월 32일/i;
const YEAR_BAD_RE = /chinese|lunar|설날|\bcny\b|\btet\b|tết|songkran|countdown|medley|메들리|dj ?mix|nonstop|人|新年|नया|nouvel an/i;
function musicPhase(off) {
  const d = new Date(Date.now() + off), m = d.getUTCMonth(), day = d.getUTCDate();
  if (m === 11) return day >= 26 ? "mix" : "carol";
  return m === 0 && day <= 3 ? "newyear" : "pop";
}
async function buildYear(key, log, g) {
  const ids = YEAR_SEEDS[g.geo].slice(), okCh = new Set(ids);
  const Q = g.geo === "US" ? [{ q: "Happy New Year song official music video", lang: "en" }, { q: "Auld Lang Syne official video", lang: "en" }]
                           : [{ q: "새해 노래 MV", lang: "ko" }, { q: "Happy New Year song official music video", lang: "en" }];
  for (const x of Q) {
    const sr = await ytGet("search?part=snippet&type=video&videoEmbeddable=true&videoCategoryId=10&regionCode=" + g.geo + "&order=viewCount&maxResults=25" +
      "&relevanceLanguage=" + x.lang + "&q=" + encodeURIComponent(x.q), key, log, "year-search");
    let got = 0;
    for (const it of (sr && sr.items) || []) {
      const id = it.id && it.id.videoId, sn = it.snippet || {};
      if (!id || ids.includes(id)) continue;
      const t = decode(sn.title || ""), ch = decode(sn.channelTitle || "");
      if (!YEAR_RE.test(t) || YEAR_BAD_RE.test(t) || CAROL_RE.test(t) || COVER_RE.test(t) || STATIC_RE.test(t) || / - Topic$/i.test(ch) || blocked(t)) continue;
      if (!/vevo/i.test(ch) && !LABEL_RE.test(ch)) continue;                    // 이름만 "music"인 채널이 많아서 VEVO·소속사 채널만
      if (!carolOk({ title: t, channel: ch }) || got >= 5) continue;
      ids.push(id); got++;
    }
    log.push({ step: "year-search", q: x.q, kept: got });
  }
  const chk = await ytGet("videos?part=snippet,status,contentDetails&id=" + ids.slice(0, 50).join(","), key, log, "year-check");
  const by = new Map(((chk && chk.items) || []).map((v) => [v.id, v]));
  const seen = new Set(), out = [];
  let auld = 0;
  for (const id of ids) {
    const v = by.get(id);
    if (!v || !playableKR(v, g.geo)) { if (okCh.has(id)) log.push({ step: "year-skip", id }); continue; }
    const title = decode(v.snippet.title || ""), it = { id, title, channel: decode(v.snippet.channelTitle || ""), song: cleanTitle(title), artist: "", kind: "year" };
    const k = carolKey(it), al = /auld lang syne/i.test(title);
    if (seen.has(k) || (al && auld >= YEAR_AULD_MAX)) continue;
    seen.add(k); if (al) auld++;
    out.push(it);
  }
  log.push({ step: "year-done", pool: out.length });
  return out.length ? out : null;
}
async function handleMix(env, ctx, origin, debug, g, phase) {
  const KV_KEY = "yearend-pool-" + g.geo + "-v1", cache = caches.default, log = [];
  const failKey = new Request("https://trends-cache.local/yearend-v1-fail" + g.sfx), lockKey = new Request("https://trends-cache.local/yearend-v1-lock" + g.sfx);
  let pool = null;
  try { pool = env.TRENDS_KV ? await env.TRENDS_KV.get(KV_KEY, "json") : null; } catch (e) { pool = null; }
  const mark = (k, sec) => cache.put(k, new Response("1", { headers: { "Cache-Control": "public, max-age=" + sec } }));
  const build = async () => {
    if (!env.YT_API_KEY) return null;
    const needYear = phase !== "pop";
    const year = needYear ? await buildYear(env.YT_API_KEY, log, g) : null;
    let pop = await buildMusic(env.YT_API_KEY, log, env, g, MIX_POP_SEARCH);
    if (pop) pop = pop.filter((it) => !CAROL_RE.test(it.title + " " + (it.song || "")) && !YEAR_RE.test(it.title)).map((it) => Object.assign({}, it, { kind: "pop" }));
    const p = { at: Date.now(), year: year || (pool && pool.year) || [], pop: pop && pop.length ? pop : (pool && pool.pop) || [] };
    const part = !pop || (needYear && !year);
    if (part) await mark(failKey, MUSIC_FAIL_SECONDS);
    if (!p.pop.length && (!needYear || !p.year.length)) return null;
    if (part) p.at = Date.now() - CAROL_REFRESH_MS + 6 * 3600 * 1000;   // 하나라도 못 받았으면 6시간 뒤 다시
    try { if (env.TRENDS_KV) await env.TRENDS_KV.put(KV_KEY, JSON.stringify(p), { expirationTtl: 30 * 86400 }); } catch (e) { /* 무시 */ }
    return p;
  };
  if (debug || !pool) {
    if (debug || (!(await cache.match(failKey)) && !(await cache.match(lockKey)))) { await mark(lockKey, 60); const p = await build(); if (p) pool = p; }
  } else if (Date.now() - pool.at > CAROL_REFRESH_MS && !(await cache.match(lockKey)) && !(await cache.match(failKey))) {
    await mark(lockKey, 600);
    ctx.waitUntil(build());
  }
  if (!pool) return null;                                             // 못 만들면 예전 방식(12월은 캐롤, 그 밖엔 하루 한 번 받는 순위)
  let carol = phase === "mix" ? await handleCarol(env, ctx, origin, false, g, true) : [];
  carol = Array.isArray(carol) ? carol.map((it) => Object.assign({}, it, { kind: "carol" })) : [];
  const d = new Date(Date.now() + g.off), slot = carolSlot(g.off), used = new Set();
  const turn = (list) => {                                            // 6시간마다 시작 자리를 옮김
    const n = list.length; if (!n) return [];
    let step = CAROL_STEP; while (n > 1 && gcd(step, n) !== 1) step++;
    return list.map((_, i) => list[(slot * step + i) % n]);
  };
  const skip = phase === "newyear" ? YEAR_END_ONLY : YEAR_NEW_ONLY;
  const year = phase === "pop" ? [] : pool.year.filter((it) => !skip.includes(it.id));
  const pop = pool.pop.filter((it) => !CAROL_RE.test(it.title + " " + (it.song || "")));   // 12-26 23:36: 캐롤(Silent Night 등)은 인기곡 자리에서 뺌 (받아 둔 목록에도 바로)
  const G = [turn(carol), turn(year), turn(pop)], quota = PHASES[phase], items = [], cnt = [0, 0, 0];
  const take = (k) => { while (G[k].length) { const it = G[k].shift(); if (!used.has(it.id)) { used.add(it.id); items.push(it); cnt[k]++; return true; } } return false; };
  const kinds = [0, 1, 2].filter((k) => quota[k]);
  for (let r = 0; r < quota[2]; r++) for (let j = 0; j < kinds.length; j++) { const k = kinds[((phase === "newyear" ? 0 : slot) + j) % kinds.length]; if (r < quota[k]) take(k); }   // 번갈아 넣고, 맨 위 곡의 종류도 6시간마다 바뀜 (12-28: 1월 1~3일은 1위가 늘 신년 노래)
  for (let more = true; more && items.length < MUSIC_MAX;) { more = false; for (const k of [2, 1, 0]) if (items.length < MUSIC_MAX && take(k)) more = true; }   // 모자란 묶음은 다른 묶음으로 채움
  if (!items.length) return null;
  for (const p of PICKS) {
    const w = p[g.geo], now = Date.now();
    if (!w || now >= Date.parse(w.until)) continue;
    let cut = items.findIndex((it) => it.id === p.id);                // 이미 있으면 자리만 옮기고, 없으면 같은 묶음의 맨 끝 곡과 바꿈
    if (cut < 0 && items.length >= MUSIC_MAX) { for (cut = items.length - 1; cut > 0 && items[cut].kind !== p.kind; cut--); }
    if (cut >= 0) items.splice(cut, 1);
    const at = w.top && now < Date.parse(w.top) && (!w.from || now >= Date.parse(w.from)) ? 0 : Math.min(items.length, 1 + (slot * CAROL_STEP) % 29);
    items.splice(at, 0, { id: p.id, title: p.title, channel: p.channel, song: p.song, artist: p.artist, kind: p.kind });
  }
  const data = { updated: new Date().toISOString(), day: kstDay(null, g.off), part: Math.floor(d.getUTCHours() / CAROL_HOURS), mode: phase, source: "YouTube", geo: g.geo, items };
  return reply(debug ? Object.assign({ log, count: { carol: cnt[0], year: cnt[1], pop: cnt[2] }, pools: { carol: carol.length, year: year.length, pop: pool.pop.length }, poolAt: new Date(pool.at).toISOString(), slot }, data) : data, 200, origin);
}

// 12월 24~31일: 1월 순위에 쓸 뮤직비디오를 하루 몇 곡씩 미리 찾아 둠 (하루 한 번, 뒤에서)
async function warmMusic(env, g) {
  const now = new Date(Date.now() + g.off);
  if (now.getUTCMonth() !== 11 || now.getUTCDate() < MV_WARM_DAY || !env.YT_API_KEY || !env.TRENDS_KV) return;
  const day = kstDay(null, g.off), cache = caches.default, KV_KEY = "music-warm-" + g.geo;
  const ck = new Request("https://trends-cache.local/music-warm" + g.sfx + "-" + day);
  if (await cache.match(ck)) return;
  await cache.put(ck, new Response("1", { headers: { "Cache-Control": "public, max-age=86400" } }));
  try {
    const w = await env.TRENDS_KV.get(KV_KEY, "json");
    if (w && w.day === day) return;
    await env.TRENDS_KV.put(KV_KEY, JSON.stringify({ day, at: Date.now() }), { expirationTtl: 2 * 86400 });
    const log = [];
    await buildMusic(env.YT_API_KEY, log, env, g, true);
    await env.TRENDS_KV.put(KV_KEY, JSON.stringify({ day, at: Date.now(), done: log.filter((x) => x.step === "done" || x.error).slice(-3) }), { expirationTtl: 2 * 86400 });
  } catch (e) { /* 무시 — 다음 날 다시 */ }
}

async function handleMusic(env, ctx, origin, debug, geo) {
  const g = GEO_CFG[geo] || GEO_CFG.KR;
  const phase = musicPhase(g.off);
  if (phase !== "carol") {      // 12-26: 기간별 30곡 (위 PHASES)
    const m = await handleMix(env, ctx, origin, debug, g, phase);
    if (m) { if (!debug) ctx.waitUntil(warmMusic(env, g)); return m; }
  }
  if (isCarolSeason(g.off)) {   // 12월: 오늘의 캐롤 (못 만들면 아래 원래 순위)
    if (!debug) ctx.waitUntil(warmMusic(env, g));
    const r = await handleCarol(env, ctx, origin, debug, g);
    if (r) return r;
  }
  const cache = caches.default;
  const dataKey = new Request("https://trends-cache.local/music-kr-v4" + g.sfx);
  const failKey = new Request("https://trends-cache.local/music-kr-v4-fail" + g.sfx);
  const lockKey = new Request("https://trends-cache.local/music-kr-v4-lock" + g.sfx);
  const KV_KEY = "music-" + g.geo + "-v4";
  let stored = null;
  const hit = await cache.match(dataKey);
  if (hit) { try { stored = await hit.json(); } catch (e) { stored = null; } }
  if (!isToday(stored, g.off)) {
    let kv = null;
    try { kv = env.TRENDS_KV ? await env.TRENDS_KV.get(KV_KEY, "json") : null; } catch (e) { kv = null; }
    if (kv && (!stored || Date.parse(kv.updated) > Date.parse(stored.updated))) stored = kv;
  }
  const putCache = (d) => ctx.waitUntil(cache.put(dataKey, new Response(JSON.stringify(d), {
    headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + KEEP_SECONDS },
  })));
  if (!debug && isToday(stored, g.off)) { if (!hit) putCache(stored); return reply(stored, 200, origin); }

  const key = env.YT_API_KEY;
  async function refresh(log) {
    const items = key ? await buildMusic(key, log, env, g) : null;
    if (!key) log.push({ error: "YT_API_KEY 비밀 값이 없어요" });
    if (!items) { await cache.put(failKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + MUSIC_FAIL_SECONDS } })); return null; }
    const data = { updated: new Date().toISOString(), day: kstDay(null, g.off), source: "YouTube", geo: g.geo, items };
    await cache.put(dataKey, new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + KEEP_SECONDS } }));
    try { if (env.TRENDS_KV) await env.TRENDS_KV.put(KV_KEY, JSON.stringify(data), { expirationTtl: KV_KEEP_SECONDS }); } catch (e) { /* 무시 */ }
    return data;
  }
  if (debug) {
    const log = [];
    const data = await refresh(log);
    return reply(Object.assign({ log, kv: env.TRENDS_KV ? "connected" : "not connected", key: key ? "set" : "missing" }, data || { items: [] }), data ? 200 : 502, origin);
  }
  if (await cache.match(failKey)) return stored ? reply(stored, 200, origin) : reply({ error: "waiting after failure", items: [] }, 503, origin);
  if (stored) {
    // 어제 목록을 바로 보여 주고, 오늘 목록은 뒤에서 받기 (한 번만)
    if (!(await cache.match(lockKey))) {
      await cache.put(lockKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + MUSIC_LOCK_SECONDS } }));
      // 여러 지역 서버가 자정에 동시에 받지 않게 KV에도 "오늘 받는 중" 표시 (15분)
      let lk = null;
      try { lk = env.TRENDS_KV ? await env.TRENDS_KV.get("music-" + g.geo + "-lock", "json") : null; } catch (e) { lk = null; }
      if (!(lk && lk.day === kstDay(null, g.off) && Date.now() - lk.at < DAY_LOCK_MS)) {
        try { if (env.TRENDS_KV) await env.TRENDS_KV.put("music-" + g.geo + "-lock", JSON.stringify({ day: kstDay(null, g.off), at: Date.now() }), { expirationTtl: 86400 }); } catch (e) { /* 무시 */ }
        ctx.waitUntil(refresh([]));
      }
    }
    return reply(stored, 200, origin);
  }
  const data = await refresh([]);
  return data ? reply(data, 200, origin) : reply({ error: "youtube refused", items: [] }, 502, origin);
}

// =========================================================
// 2026-12-20: 급상승 검색어 → 네이버 뉴스 검색 (NAVER API HUB)
// - 주소 /news?q=검색어 → 그 검색어의 네이버 뉴스 검색 결과 5개 (제목·요약·원문 링크·시각)
// - /news?ping=1 → 키가 넣어져 있는지만 ({news:true/false}, 네이버에는 묻지 않음). 홈이 이걸 보고 상자를 켬
// - 키: Worker 비밀 값 NAVER_ID (Client ID), NAVER_SECRET (Client Secret) — Settings → Variables and Secrets
// - 아무 검색어나 받지 않고, 지금 한국 급상승 목록에 있는 검색어만 (하루 25,000회 한도를 남이 쓰지 못하게)
// - 같은 검색어는 10분 동안 저장해 두고 나눠 씀 (네이버 약관: 서버 보관 최대 21일 → 10분이면 충분히 짧음)
// - 네이버 약관: 검색 결과는 가공하지 않고, 순서 그대로, 다른 내용과 섞지 않고 보여 줌 (홈의 상자도 그렇게 만듦)
// =========================================================
const NEWS_API = "https://naverapihub.apigw.ntruss.com/search/v1/news";
const NEWS_KEEP_SECONDS = 600;     // 같은 검색어 10분 저장
const NEWS_FAIL_SECONDS = 120;     // 실패하면 2분 동안 다시 묻지 않음
const NEWS_COUNT = 5;

function newsNorm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
function newsText(s) {
  return String(s || "")
    .replace(/<\/?b>/gi, "")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); })
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
}
function newsHost(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } }
function newsReply(obj, status, origin, maxAge) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: Object.assign(
      { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + (maxAge == null ? NEWS_KEEP_SECONDS : maxAge) },
      corsHeaders(origin)
    ),
  });
}
// 지금 한국 급상승 목록 — 2026-12-21: 캐시 목록과 보관함(KV) 목록을 **합쳐서** 허용
// (예전엔 캐시가 3시간 안이면 캐시만 봤음 → 구글이 막혀 홈은 KV의 더 새 목록을 보여 주는데
//  뉴스는 캐시의 옛 목록으로 검사해서 "not in trending list"(403)가 나던 것)
async function newsAllowedList(env) {
  const lists = [];
  try { const hit = await caches.default.match(new Request("https://trends-cache.local/kr-v2")); if (hit) { const d = await hit.json(); if (d && Array.isArray(d.items)) lists.push(d.items); } } catch (e) { /* 무시 */ }
  const kv = await kvGet(env, "KR");
  if (kv && Array.isArray(kv.items)) lists.push(kv.items);
  return lists.length ? [].concat.apply([], lists) : null;
}
async function handleNews(request, env, ctx, origin, params, debug) {
  const ready = !!(env.NAVER_ID && env.NAVER_SECRET);
  if (params.has("ping")) return newsReply({ kind: "news-ping", news: ready }, 200, origin, debug ? 0 : 600);
  const q = (params.get("q") || "").trim().slice(0, 60);
  if (!q) return newsReply({ kind: "news", error: "no query", items: [] }, 400, origin, 0);
  if (!ready) return newsReply({ kind: "news", error: "naver key missing (NAVER_ID, NAVER_SECRET)", items: [] }, 503, origin, 60);

  const list = await newsAllowedList(env);
  if (list && !list.some(function (it) { return it && newsNorm(it.q) === newsNorm(q); })) {
    return newsReply({ kind: "news", error: "not in trending list", items: [] }, 403, origin, 60);
  }

  const cache = caches.default;
  const key = new Request("https://trends-cache.local/news-v2/" + encodeURIComponent(newsNorm(q)));
  const failKey = new Request("https://trends-cache.local/news-v2-fail/" + encodeURIComponent(newsNorm(q)));
  if (!debug) {
    const hit = await cache.match(key);
    if (hit) return newsReply(await hit.json(), 200, origin);
    if (await cache.match(failKey)) return newsReply({ kind: "news", q, error: "waiting after failure", items: [] }, 503, origin, 30);
  }

  const url = NEWS_API + "?query=" + encodeURIComponent(q) + "&display=" + NEWS_COUNT + "&start=1&sort=date"   // 12-20 00:5x: 관련도순은 몇 년 전 기사가 섞여서 최신순 (네이버 순서 그대로);
  let status = 0, body = null, err = "";
  try {
    const r = await fetch(url, {
      headers: { "X-NCP-APIGW-API-KEY-ID": env.NAVER_ID, "X-NCP-APIGW-API-KEY": env.NAVER_SECRET, "Accept": "application/json" },
      signal: AbortSignal.timeout(8000),
    });
    status = r.status;
    const t = await r.text();
    try { body = JSON.parse(t); } catch (e) { err = t.slice(0, 300); }
  } catch (e) { err = String(e && e.message || e); }

  if (status === 200 && body && Array.isArray(body.items)) {
    const data = {
      kind: "news", q, updated: new Date().toISOString(), source: "NAVER",
      items: body.items.slice(0, NEWS_COUNT).map(function (it) {
        const link = it.link || it.originallink || "";
        return {
          title: newsText(it.title),
          desc: newsText(it.description),
          link,
          host: newsHost(it.originallink || it.link),
          date: it.pubDate ? new Date(it.pubDate).toISOString() : "",
        };
      }).filter(function (it) { return it.title && /^https?:\/\//.test(it.link); }),
    };
    ctx.waitUntil(cache.put(key, new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + NEWS_KEEP_SECONDS } })));
    return newsReply(debug ? Object.assign({ debug: { status, total: body.total } }, data) : data, 200, origin, debug ? 0 : NEWS_KEEP_SECONDS);
  }
  ctx.waitUntil(cache.put(failKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + NEWS_FAIL_SECONDS } })));
  return newsReply({ kind: "news", q, error: "naver refused", items: [], debug: debug ? { status, body: body || err } : undefined }, 502, origin, 0);
}

export default {
  // 12-06 15시: ?debug 응답은 브라우저가 10분 기억하던 것 → 기억 안 하게 (no-store)
  async fetch(request, env, ctx) {
    const res = await handle(request, env, ctx);
    if (new URL(request.url).searchParams.has("debug")) { try { res.headers.set("Cache-Control", "no-store"); } catch (e) { /* 무시 */ } }
    return res;
  },
};
// ===== 2026-12-21 오늘의 유튜브 (/youtube?cat=pop|ent|game|sports|news|travel|camp, 영문 홈 &geo=US) =====
// - 인기·분야: videos?chart=mostPopular&videoCategoryId= (1점). 분야 인기 목록이 없거나 적으면 검색으로 보충
// - 차박(camp)은 분야가 없어 검색(100점) → 최근 2주, 조회수순
// - 하루 두 번(그 나라 시각 07시·19시) 새로 (한국 뉴스 3시간마다, 한국 15개 탭은 2026-12-31부터 6시간마다 — every). 캐시 + 보관함(KV) "yt-<geo>-<cat>"(같은 칸이면 다시 안 받음)
// - AI로 만든 영상 빼기: status.containsSyntheticMedia(올린 사람이 "변경·합성 콘텐츠" 표시) + 제목·태그·설명 낱말
// - 퍼가기 막힘·연령 제한·그 나라 차단·라이브·3분 이하(쇼츠 포함) 빼기
const YT_CATS = {
  // show: 그 나라에서 몇 위까지 (없으면 YT_SHOW=30). 12-23 08:28 사용자: 인기·게임·여행·요리·일상은 한국 50위, 17:14 영어도 인기·게임·스포츠·과학·지식·일상 50위 (youtube.js SHOW50도 같이)
  pop:    { show: { KR: 50, US: 50 }, rev: 2, cid: "" },
  // 12-24 07:30 사용자: 한국 기간 줄이기 (08:02 영어도: 예능·차박·반려동물·운동·스포츠·자동차·여행·음식 1주, Learn·Daily vlogs 2주) — 예능·차박·반려동물·운동·과학 1주, 지식 2주. keep = 모자랄 때 바로 전 목록에서 며칠 된 영상까지 뒤에 채울지
  ent:    { show: { KR: 50, US: 50 }, days: { KR: 7, US: 7 }, keep: { KR: 14, US: 14 }, rev: 4, cid: "",
            // 12-26 02:56 사용자: 영어는 토크쇼·SNL만 나와 Comedy와 비슷했음 → 오디션·퀴즈쇼·연예 소식·스타 인터뷰 채널에서 (검색 0번). 최근 7일 먼저, 모자라면 14일. 한 채널 3개, 50위. SNL·콩트는 Comedy에, 정치 풍자는 뺌
            searchOnly: true, perCh: { KR: 3, US: 3 }, trust: { KR: true, US: true },
            chans: { KR: [   // 12-26 03:25 사용자: 한국 예능도 정해 둔 채널에서 (검색 0번). 코미디 클립(크큭티비)·옛날 방송 모음(깔깔티비·옛날티비·빽능·오분순삭)은 뺌. 콩트·개그는 코미디 탭에
              // 방송 예능: 유 퀴즈 온 더 튜브, 디글, tvN D ENT, 스브스 예능맛집, 런닝맨, MBCentertainment, 놀면 뭐하니?, 나혼자산다 STUDIO, 라디오스타, 엠뚜루마뚜루(MBC), JTBC Entertainment, 아는형님, KBS Entertain, 1박 2일, 슈퍼맨이 돌아왔다, 촌장엔터테인먼트TV(나는 SOLO), ENA, play 채널A
              "UC920m3pMPH45qztdhppZhwA", "UCWYzc_p0GgfCepIWDHGFmEg", "UCsRIHt5FkbGc6cQtCxt-ufA", "UCnx4Fi4cmkLGDiFfZ311wWw", "UCaKod3X1Tn4c7Ci0iUKcvzQ", "UCiBr0bK06imaMbLc8sAEz0A", "UCx6jsZ02B4K3SECUrkgPyzg", "UCYt4Sto4vj6JMMDnEaUB6Iw", "UCExLc_PM3kDogai56jyZEtg", "UCiwQRG2sCcfjKkgxMEdJGPg", "UCFL1sCAksD6_7JIZwwHcwjQ", "UCOHM2N1YQdb-cHWxJxwBMLQ", "UCK1sVuXaDvJeNwl9noN5nOA", "UC8jn6wsEWH9Edynop6DYX8g", "UCHI--ogXohWxjI0MecO-xUA", "UCIfadKo7fcwSfgARMTz7xzA", "UCAP8OK0GHFbnL5OkY3j04Xw", "UCaZS_XwAu1yBMNoQDD1mR7g",
              // 유튜브 예능: 뜬뜬(핑계고), 채널십오야, MMTG 문명특급, 워크맨, 와썹맨, TEO 테오(살롱드립), 스튜디오 수제(또간집), 김종국, 요정재형, 할명수, 인생84, 집대성, 비보티비
              "UCDNvRZRgvkBTUkQzFoT_8rA", "UCQ2O-iftmnlfrBuNsUUTofQ", "UCUyfkq9e9ZfPzxOW5WQ9rzQ", "UCwx6n_4OcLgzAGdty0RWCoA", "UCYgUhR7EGKauFXgJS0pckGg", "UC-uIpGINZDL-VIHQQzJW8jw", "UC4ZA57iJrf73bJlApKFeLRw", "UCoe-0EVDJnjlSoPK8ygcGwQ", "UCN5XdqTDRbyjXPF5NXUqWdA", "UCmbGE7Y2ov7pTBuUrkXgtTQ", "UC1Rz7a_DWtsE9cQwSyElE0Q", "UC64aGo-8uz1dndBAB3VtL2w", "UCReO0narAXjFs59KFqqtE8g"],
              US: [
              // 오디션·경연·퀴즈쇼: America's Got Talent, The Voice, Dancing With The Stars, Survivor, Hell's Kitchen, Shark Tank Global, Family Feud, Jeopardy!, Wheel of Fortune, America's Funniest Home Videos
              "UCT2X19JJaJGUN7mrYuImANQ", "UCpdK1NLHxEUGXc1gq2NxkTw", "UCLOIoa2aEGcM-z1hJx4vy4w", "UCVW1RiWXTQL-G-3KcoRy-_g", "UCt1fxPc6KaOeMxdhtUcEEEA", "UCREgA-BmOocJ9Is_bZV6aJQ", "UCt8jfvd9skBAOT6XJwc_mJg", "UCnxxhf9PSA3VJ4Q80pWJoow", "UCeo7caZ6hsO7CQuDZ8AywEQ", "UC_zEzzq54Rm0iy7lmmZbCIg",
              // 연예 소식: Entertainment Tonight, Extra, People, The Hollywood Reporter, Billboard
              "UCdtXPiqI2cLorKaPrfpKc4g", "UCVr-TwiGNnveWyOouIyz2fQ", "UCGbQJy-531_5vfphay-rChQ", "UCZ8Sxmkweh65HetaZfR8YuA", "UCsVcseUYbYjldc-XgcsiEbg",
              // 토크쇼: Jennifer Hudson Show, The Drew Barrymore Show, TheEllenShow, The Tonight Show(지미 팰런)
              "UCNgN5oEI2PyODSM6ZijidCg", "UCWIj8e2_-uK1m886ADSYO6g", "UCp0hYYBW6IMayGgR-WeoCvQ", "UC8-Th83bH_thdKZDJCrn88g",
              // 스타 인터뷰·놀이: Vanity Fair, Vogue, ELLE, Harper's BAZAAR, Esquire, BuzzFeed Celeb, WIRED, First We Feast(Hot Ones), Complex
              "UCIsbLox_y9dCIMLd8tdC6qg", "UCRXiA3h1no_PFkb1JCP0yMA", "UCV8Do0nwSrYP7lwPBS4LWpw", "UCzsF1ghKHeif7AmTNlRYAzQ", "UCLPVHOw25Eu8CCKTxL5TgCA", "UCPRUgAl_MV9PajsrG_BmT9w", "UCftwRNsjfRo08xYE31tkiyw", "UCPD_bxCRGpmmeQcbe2kpPaA", "UCE_--R1P5-kfBzHTca0dsnw"] },
            // 정치, 체포·범죄, 선정적인 말·욕설, 예고편, 몇 시간짜리 이어 보기 빼기
            badUS: /\b(?:trump|melania|biden|vance|kamala|obama|maga|gop|president(?:ial|s)?|elections?|congress|senat(?:e|or)s?|republicans?|democrats?|white\s*house|politic\w*|immigration|epstein|putin|gaza|israel|supreme\s+court)\b|\b(?:arrest(?:s|ed)?|dwi|dui|mugshot|murder(?:s|ed|er)?|killed|shooting|stabb\w+|rap(?:e|ed|ist)|sexual\s+(?:assault|abuse)|suicide|overdose|lawsuit|trial)\b|\bsex(?:y|ual|ually)?\b|\bnud(?:e|es|ity)\b|\bnaked\b|porn|strippers?|onlyfans|orgasm|\bpenis|vagina|\bboobs?\b|f[*u][*c]k|\bsh[*i]t|\bbitch|\btrailer\b|sneak\s+peek|full\s+broadcast|marathon|\b\d+\s*hours?\s+of\b|24\/7/i,
            bad: /대통령|국회|탄핵|선거|정당|민주당|국민의\s*힘|윤석열|이재명|한동훈|김건희|[1-9]9\s*금|섹스|야동|폭행|외도|불륜|성추행|살인|예고편|티저|실시간\s*스트리밍|KBS\s*(?:9\d|0\d|1\d|2[0-4])\d{4}\s*방송/ },
  game:   { show: { KR: 50, US: 50 }, rev: 2, cid: "20", q: { KR: "게임", US: "gaming" } },
  sports: { days: { US: 7 }, keep: { US: 14 }, show: { US: 50 }, cid: "17", minSec: 60, noShorts: true, rev: 3,   // 12-23 07:28 사용자: 스포츠만 1분 이상이면 됨(공식 채널만은 그대로), 제목·태그에 #shorts 있으면 뺌
            q: { KR: "스포츠 하이라이트", US: "sports highlights" },
            // 12-23 17:14 사용자: 미국은 미식축구 최대 15개·농구 최대 12개, 나머지 종목은 한도 없음. 50개가 안 차면 넘친 것을 맨 뒤에 붙임
            more: { US: ["Premier League highlights", "NHL highlights", "UFC highlights"] },
            kinds: { US: [
              { n: 15, re: /\bnfl\b|college\s+football|\bcfp\b|super\s*bowl|touchdown|quarterback|(?:sunday|monday|thursday)\s+night\s+football|\b(?:patriots|steelers|packers|cowboys|philadelphia\s+eagles|49ers|ravens|bengals|seahawks|broncos|vikings|chiefs|buffalo\s+bills|chargers|raiders|texans|colts|jaguars|buccaneers|commanders)\b/i },
              { n: 12, re: /\bw?nba\b|basketball|march\s+madness|\b(?:lakers|celtics|warriors|knicks|mavericks|76ers|nuggets|timberwolves|cavaliers|bucks|lebron|wembanyama)\b/i },
            ] } },
  // 12-24 07:30 사용자 "뉴스는 업데이트가 생명": 한국은 공식 뉴스 채널 12곳의 새 영상 목록만(검색 한도 안 씀), 최근 24시간 조회수순(모자라면 48시간까지 뒤에), 3시간마다, 한 채널 4개, 옛 뉴스로 안 채움
  //   채널을 더하면 한 번 요청이 50번을 넘지 않는지 볼 것 (채널 × 2쪽 + 자세히 22번 이하)
  news:   { rev: 2, cid: "25", q: { KR: "뉴스", US: "news" }, searchOnly: true, noSearch: { KR: true, US: true }, hours: { KR: [24, 48], US: [24, 48] }, every: { KR: 3, US: 3 }, perCh: { KR: 4, US: 4 }, minViews: { KR: 1000, US: 5000 },
            chans: { KR: [
              // KBS News, MBCNEWS, SBS 뉴스, JTBC News, YTN, 연합뉴스TV
              "UCcQTRi69dsVYHN3exePtZ1A", "UCF4Wxdo3inmxP-Y59wXDsFw", "UCkinYTS9IHqOEwR1Sze2JTw", "UCsU-I-vHLiaMfV_ceaYz5rQ", "UChlgI3UHCOnwUGzWzbJ3H5w", "UCTHCOPwqNfZ0uiKOvFyhGwg",
              // 연합뉴스, 채널A News, 뉴스TVCHOSUN, MBN News, OBS뉴스, EBS뉴스
              "UCj3_t5p4L4aFsvdW3uHjnnw", "UCfq4V1DAuaojnr2ryvWNysw", "UCWlV3Lz_55UaX4JsMj-z__Q", "UCG9aFJTZ-lMCHAiO1KJsirg", "UComhAmtkBwTPF_PvwN8Gc6w", "UCN3RfsR18gsH8PLI6R6PYSQ"],
              US: [   // 12-24 08:02 영어 사이트도 같은 방식
              // ABC News, NBC News, CBS News, CNN, Fox News, PBS NewsHour
              "UCBi2mrWuNuyYy4gbM6fU18Q", "UCeY0bbntWzzVIaj2z3QigXg", "UC8p1vwvWtl6T73JiExfWs1g", "UCupvZG-5ko_eiXAupbDfxWw", "UCXIJgqnII2ZOINSWNOGFThA", "UC6ZFN9Tx6xh-skXCuRHCDpQ",
              // Associated Press, Reuters, BBC News, MS NOW, NewsNation, USA TODAY
              "UC52X5wxOL_s5yw0dQk7NtgA", "UChqUTb7kYRX8-EiaN3XFrSQ", "UC16niRr50-MSBwiO3YDb3RA", "UCaXkIU1QidjPwiAYu6GcHjg", "UCCjG8NtOig0USdrT5D1FpxQ", "UCP6HGa63sBC7-KHtkme-p-g"] } },
  travel: { days: { US: 7 }, keep: { US: 14 }, show: { KR: 50 }, rev: 4, split: "trip", cid: "19", q: { KR: "여행 브이로그", US: "travel vlog" },
            // 12-24 19:02 사용자: 제목에 "브이로그"가 없는 인기 여행 영상(예: 몽골 어묵 장사 602만회)이 빠져서 → "해외여행 브이로그" 대신 유튜브 여행 분야(19) 안에서 "여행"을 조회수순으로. 20분 넘는 것만(길이를 안 정하면 쇼츠가 자리를 다 차지함)
            more: { KR: [{ q: "여행", d: "long", cid: "19" }, "국내여행 브이로그"], US: ["road trip vlog", "national park", "things to do in", "travel guide"] },
            searchOnly: { US: true } },   // 18:06: 미국 여행 분야 인기 목록은 인도 영상이 대부분이라 검색만
  camp:   { days: { KR: 7, US: 7 }, keep: { KR: 14, US: 14 }, rev: 2, cid: "",   q: { KR: "차박", US: "car camping" }, searchOnly: true, more: { KR: ["차박 캠핑", "캠핑카 여행"], US: ["van life", "truck camping"] } },
  // 12-21 17:36 추가: 요리·먹방(검색 두 가지 섞음), 반려동물, 과학·기술(AI를 다룬 영상은 됨 — AI로 만든 것만 뺌)
  food:   { days: { US: 7 }, keep: { US: 14 }, show: { KR: 50 }, rev: 2, cid: "",   q: { KR: "요리 레시피", US: "cooking recipe" }, searchOnly: true, more: { KR: ["집밥 요리"], US: ["easy dinner recipe", "street food"] },
            bad: /\btoca\b|roblox|minecraft|fortnite|gameplay|animation|cartoon|\btoon\b|로블록스|마인크래프트/i,
            // 18:04: 미국은 제목+채널에 음식 말이 있어야 (KR은 거르지 않음)
            need: { US: /\b(?:food|foods|cook|cooks|cooking|cooked|recipes?|kitchen|chef|eat|eats|eating|mukbang|asmr|meal|meals|dinner|lunch|breakfast|brunch|bake|baking|baked|bread|cake|cookies?|dessert|snack|pizza|burger|pasta|noodles?|ramen|rice|soup|stew|steak|bbq|grill|grilled|chicken|beef|pork|lamb|fish|seafood|shrimp|crab|lobster|sushi|tacos?|sandwich|salad|fries|curry|spicy|sauce|tasty|delicious|taste|restaurant|diner|buffet|street\s+food|chocolate|coffee|tea|smoothie|kfc|mcdonald'?s|popeyes|chipotle|wendy'?s|panipuri|malatang?|dumplings?|eggs?|cheese|bacon|vegan)\b/i } },
  // 12-21 17:49: 인기 목록이 적어서 검색으로 채움, 분양·판매 가게 영상은 뺌(bad)
  pets:   { days: { KR: 7, US: 7 }, keep: { KR: 14, US: 14 }, rev: 2, cid: "15", q: { KR: "강아지 고양이", US: "dogs cats" },
            more: { KR: ["강아지 브이로그", "고양이 브이로그", "반려견 훈련"], US: ["dog vlog", "cat vlog", "dog training"] },
            bad: /분양|입양\s*가능|판매|펫\s*샵|펫\s*하우스|꼬물이|켄넬|브리더|for\s+sale|breeder|puppy\s*shop|pet\s*house|adopt\s+(?:a|this)\s+(?:puppy|kitten)/i,
            // 12-21 17:55: 제목에 동물 말이 있어야 (분야 목록에 성형·알바 브이로그가 섞여서), 미국은 영어 영상만
            need: { KR: /강아지|댕댕|멍멍|반려|유기견|퍼피|고양이|냥|집사|햄스터|토끼|앵무|펫|동물|진돗개|말티즈|푸들|리트리버|시바|포메|비숑|웰시|허스키|dog|cat|puppy|kitten/i,
                    US: /\b(?:dogs?|cats?|pupp(?:y|ies)|kittens?|kitty|pets?|husky|retriever|labrador|corgi|poodle|bulldog|beagle|shepherd|rescue|vet|hamster|bunny|rabbit|parrot|bird|animals?)\b/i } },
  tech:   { days: { KR: 7 }, keep: { KR: 14 }, show: { US: 50 }, rev: 2, cid: "28", notCh: { KR: ["UCA_hgsFzmynpv1zkvA5A7jA"] },   // 12-22 17:51: 지식인사이드는 지식·교양 탭에만 → 여기선 빼고 다음 영상으로 채움
            q: { KR: "IT 리뷰", US: "tech review" }, more: { KR: ["스마트폰 리뷰"], US: ["smartphone review"] } },
  // 12-22 09:30 추가: 지식·교양(정치 이야기는 뺌, AI 주제는 됨), 자동차, 운동·건강(의료 주장 영상은 뺌)
  // 17:1x: 미국 "explained"는 영화 결말 해설만 나와서 TED·다큐로, 한국은 검색어를 강의·강연 쪽으로
  learn:  { show: { US: 50 }, cid: "27", rev: 6, searchOnly: true, days: { KR: 14, US: 14 }, keep: { KR: 30, US: 30 }, perCh: { KR: 3 },
            badCh: /뉴스공장|겸손은\s*힘들다/,   // 12-24 07:30 사용자: 정치 채널이라 지식 탭에서 뺌
            // 12-22 17:43 사용자: 지식인사이드(구독 426만 공식 채널) 최신 영상을 조회수·순위와 상관없이 늘 → 18:59 지식인사이드 2개 + 어썸코리아(132만) 1개 → 12-23 07:49 달란트투자(160만, @talentinvestment 인증 채널) 1개 → 07:57 이강민의 잡지사(39만, @zapzisa 인증 채널) 1개
            pin: { KR: [{ ch: "UCA_hgsFzmynpv1zkvA5A7jA", n: 2 }, { ch: "UC1PqFAlePcXy419VNXVOqCA", n: 1 }, { ch: "UC9HNi_aAXBgpI2zhibOAfAA", n: 1 }, { ch: "UCBM86JVoHLqg9irpR2XKvGw", n: 1, own: true,   // own: 제목의 "풀버전"은 그 채널이 직접 올린 전체판이라 괜찮음
              // 12-23 07:52 사용자: 이 채널은 군사·국제 정세 영상 OK → 탭의 bad(북한·트럼프·푸틴도 뺌) 대신 아래 것만 봄: 국내 정치·선거, 급등주
              bad: /선거|대선|총선|국회|여당|야당|여야|민주당|국민의\s*힘|정당(?![한하화성])|탄핵|좌파|우파|윤석열|이재명|한동훈|김건희|조국\s*(?:대표|전\s*장관)|대통령실|시국|집회|전한길|한준호|급등주|레버리지/ }] }, q: { KR: "강연", US: "TED talk" },   // 17:2x: 지식 영상은 최근 30일
            // 영화(1)·음악(10)·스포츠(17)·게임(20)·코미디(23)·오락(24) 분야는 뺌
            notCid: { KR: ["10", "17", "20"], US: ["1", "10", "17", "20", "23", "24"] },
            more: { KR: ["인문학 강의", "경제 강의", "역사 강의", "과학 이야기", "교수 인터뷰"], US: ["history documentary", "science explained", "economics explained", "lecture"] },
            bad: /정치|선거|대선|총선|대통령|국회|여당|야당|민주당|국민의\s*힘|정당|탄핵|좌파|우파|진보|보수|윤석열|이재명|한동훈|조국|김건희|트럼프|바이든|해리스|시진핑|푸틴|김정은|김주애|정상\s*회담|북한|election|president|congress|senate|democrats?|republicans?|liberal|conservative|trump|biden|harris|maga|\bgop\b|putin|xi\s*jinping|kim\s*jong|white\s*house|politic|avengers|marvel|\bdc\b|movie|film|trailer|ending|spoiler|episode|season\s*\d|game|minecraft|fortnite|영화|드라마|결말|예고편|게임|시국|집회|애국|전한길|한길뉴스|한준호|마켓\s*일타강사|사주(?!\s*경계)|운세|육효|명리|정미년|병오년|개운|타로|신점|신광섭|급등주|레버리지|mbn\s*골드|ending\s+explained|post[-\s]?credits?|\btrailer\b|easter\s+eggs?|\bmarvel\b|\bavengers?\b|doomsday|\bmovies?\b|\bseason\s+\d|\blore\b|\bexposed\b|jimmy\s+kimmel/i },
  autos:  { days: { US: 7 }, keep: { US: 14 }, rev: 1, cid: "2",  q: { KR: "신차 리뷰", US: "car review" }, more: { KR: ["시승기", "자동차 리뷰"], US: ["new car review", "test drive"] } },
  // 12-23 08:49: 영화·드라마 (12-24 19:55부터 영어 사이트도). 정해 둔 채널의 최신 영상 목록만 봄 → 검색 한도(하루 100번) 안 씀.
  //   공식 채널 + 유명 리뷰 채널. 최근 30일, 한 채널 3개까지, 조회수순 50위. 몰아보기·결말 포함·요약본·성인물 제목은 뺌. 채널을 더하거나 빼려면 chans만 (40곳 넘기지 말 것 — Cloudflare 한 번 요청 50번 한도)
  movie:  { show: { KR: 50, US: 50 }, rev: 2, cid: "", searchOnly: true, days: 30, perCh: { KR: 3, US: 3 },
            chans: { KR: [
              // 공식: tvN DRAMA, KBS Drama, SBS 스브스 Drama, MBCdrama, JTBC Drama, 넷플릭스, 디즈니+, 티빙, 쿠팡플레이, ENA, 잇츠뉴(NEW), 롯데엔터, CJ ENM Movie, 마블코리아
              "UC9w-h_ciMmX64TcLRcb1xPg", "UChpjIaEgwtDZtmWEkzFulSA", "UC6erIDuvbOaAO-OT5rB2Xew", "UC7lb15P-Hux7A5gBuhCxtuQ", "UCkbJc8jMcTXwhtmN5VMwfXg", "UCiEEF51uRAeZeCo8CJFhGWw", "UCtdz9LWNNQKUg4Xpma_40Ug",
              "UCNIiH_4ArJNd_cDZApZ7AFg", "UCjn-VbcIkAeXQKCmLJV8YwQ", "UCw0ZKmxFBc9donV317twWeA", "UC2-VHbcGqGxNRUv0YIekMkA", "UCC2F35lZ0drUeMJOATXde2g", "UCRV0Gb4i99Aj9UiqCE8xlvw", "UCSB5FOwUVnAhGo_o99IhxYA",
              // 리뷰: 지무비, 김시선, 고몽, 엘플릭스, 드림텔러, 무비띵크, 기묘한 케이지, 천재이승국, B tv 이동진의 파이아키아, 삐맨, 발없는새, 거의없다
              "UCaHGOzOyeYzLQeKsVkfLEGA", "UC79hJz6y1EEiIkwfHOuWC4w", "UCpcft4FJXgUjnxWoQYsl7Ug", "UC6GOiYQCor5ki4IHDfFg-ug", "UCpCiIDf9UrfRqte55FHWlYQ", "UCKBzr20577Xcn0LJoRVES_A", "UCPpfTHg0QAHH4WqKZuLzimg",
              "UCu3BjLd03jxTVHXTPqZ77iQ", "UCuKKkBSGK4e9fuaquWXorJg", "UCxlv4aOnrRTXMRSL8bVJqEw", "UCiOWYRzOTiUYi9pJ-kscIKw", "UCKFakQUa9S6TXO15xjYA1Eg"],
              US: [   // 12-24 19:55 사용자: 영어 사이트에도 (Movies & TV). 26곳 모두 유튜브 인증 채널로 확인, 최근 30일, 한 채널 3개까지
              // 공식: Netflix, Still Watching Netflix, Prime Video, Apple TV, HBO Max, Disney Plus, Paramount Plus, Marvel, Star Wars, DC, Universal, A24
              "UCWOA1ZGywLbqmigxE4Qlvuw", "UCGie8GMlUo3kBKIopdvumVQ", "UCQJWtTnAHhEG5w4uN0udnUQ", "UC1Myj674wRVXB9I4c6Hm5zA", "UCx-KWLTKlB83hDI6UKECtJQ", "UCIrgJInjLS2BhlHOMDW7v0g",
              "UCrRttZIypNTA1Mrfwo745Sg", "UCvC4D8onUfXzvjTOM-dBfEA", "UCZGYJFUizSax-yElQaFDp5Q", "UCiifkYAs_bq1pt_zbNAzYGg", "UCq0OueAsdxH6b8nyAspwViw", "UCuPivVjnfNo4mb3Oog_frZg",
              // 인터뷰: IMDb, Variety, Entertainment Weekly, CinemaBlend
              "UC_vz6SvmIkYs1_H3Wv2SKlg", "UCgRQHK8Ttr1j9xCEpCAlgbQ", "UClWCQNaggkMW7SDtS3BkEBg", "UCq-O4Sq5kfgFgJN2jcgo8hw",
              // 리뷰·해설: Screen Junkies, New Rockstars, ScreenCrush, Jeremy Jahns, RedLetterMedia, Dan Murrell, CinemaSins, Cinema Therapy, StudioBinder, Nerdstalgic
              "UCOpcACMWblDls9Z6GERVi1A", "UC7yRILFFJ2QZCykymr8LPwA", "UCgMJGv4cQl8-q71AyFeFmtg", "UC7v3-2K1N84V67IF-WTRG-Q", "UCrTNhL_yO3tPTdQ5XgmmWjA", "UCbiOAho0h23IMInURiESx1w",
              "UCYUQQgogVeQY8cMQamhHJcg", "UCCYX4s1DCn51Hpf1peHS30Q", "UCUFoQUaVRt3MVFxqwPUMLCQ", "UCXjmz8dFzRJZrZY8eFiXNUQ"] },
            // 영어만: 결말·스포일러, 영화·회차 전체, 음악·긴 배경음악, 게임, 성인물 제목 빼기 ("no spoilers"·"spoiler-free"는 됨)
            badUS: /\bending\b|\b\d+\s*hours?\b|lo-?fi\b|ambience|yule\s+log|\bgta\b|fortnite|games?\s+(?:creator|trailer)|gameplay|(?<!no\s)(?<!non[-\s])(?<!without\s)\bspoilers?\b(?![-\s]*free)|post[-\s]?credits?|full\s+(?:movie|film|episodes?|season)|behind\s+the\s+song|music\s+video|official\s+audio|lyrics?\b|\bsex(?:y|ual)?\b|\bnude|\bnudity\b|erotic|uncensored/i,
            bad: /대탈출|압축\s*감상|몰아\s*보기|정주행|결말\s*(?:까지|포함)|풀\s*버전|전편|요약본|총정리본|멤버십|[1-9]9\s*금|ㅅ\s*생활|섹스|섹시|노출|정사|베드신|성학대|성폭|성추행|\bNBA\b|\bKBO\b|축구|야구|농구|뮤지컬|\bMV\b|저스트\s*메이크업|\bSNL\b|full\s*(?:movie|episodes?)/i },
  // 12-26 사용자: 영어 사이트에만 코미디·집 꾸미기 탭. 영화처럼 정해 둔 채널의 최신 영상 목록만 봄 → 검색(하루 100번 한도) 0번.
  //   모두 유튜브 인증 채널(12-26 번호 확인), 한 채널 3개까지, 조회수순 50위. 한 탭 40곳 넘기지 말 것
  comedy: { show: { KR: 50, US: 50 }, rev: 5, cid: "", searchOnly: true, days: 14, keep: { KR: 30, US: 30 }, perCh: { KR: 3, US: 3 }, minViews: { KR: 10000 }, noKids: true,
            chans: { KR: [   // 12-26 03:16 사용자: 한국 코미디 탭. 예능 탭(방송사)과 다르게 유튜브 코미디 채널 위주. 어린이용(흔한남매·급식왕)은 뺌
              // 숏박스, 너덜트, 피식대학, 빠더너스, 스낵타운, 별놈들, 킥서비스, 싱글벙글, 꼰대희, 보물섬, 엔조이커플, 사내뷰공업
              "UC1B6SalAoiJD7eHfMUA9QrA", "UCXEKwWflysXu312NmIP_dlw", "UCGX5sP4ehBkihHwt5bs5wvg", "UC5xLohcPE65Y-U62X6snmRQ", "UClgQvJio7ylGa9kV9b7VzLQ", "UCXTQWsvCnuKxqnbBFMYhrSA", "UC1x03ziDHPct2xTikLyfMDA", "UC7_CFRfhIj-fSk3patOQOaw", "UCSc2DcSzzjHgBn8Hg0KG7PA", "UC9ZLv1m7QDLv991X1-p50AA", "UCj-durTg1W7uWsB8oq0u7kA", "UCeS6R89S32mSOxTNoEqrN7g",
              // 밈고리즘, 메타코미디클럽, 하이픽션, 총몇명, 쉬케치, 개그콘서트(KBS), 띱, 짧은대본, 강유미, 랄랄, 뷰티풀너드, 곽범, 우낌표(김원훈·조진세), 나몰라패밀리
              "UCuTUS8srsUXdP1eh6hAV8JA", "UC-OcDPFxfY9Hhdf5P9zq7-A", "UC6IqHw1J10LWb-Qos5Xs0Nw", "UCRuSxVu4iqTK5kCh90ntAgA", "UCQeG4Ahxq-OGgvfuEDn7wcg", "UCzT7nHtzVqwiarTH8sqHaJA", "UCaxbXRPhdHPXjM-e-F00LVA", "UChgOgRNxrtCcVARDQT_c-Zg", "UCPZ4e8BQEM-BlepSeZUESSw", "UCEX1cZB5TL7jyKejXdTXCKA", "UCe9f9MVu4WVCA3tVWtgSswA", "UCcH36KhOcLXwWEZNdRZcJSA", "UCvpvxehqmA95v9Q5RS6B_DQ", "UC0QKPVkRkvgupomhEYK1Uhw"],
              US: [
              // 쇼: Saturday Night Live, Team Coco(코난), Comedy Central, Studio C, Whose Line Is It Anyway?, The Carol Burnett Show, Mr Bean (Family Feud는 12-26 Entertainment로 옮김)
              "UCqFzWxSCi39LnW1JKFR3efg", "UCi7GJNg51C3jgmYTUwqoUXA", "UCUsN5ZwHx2kILm84-jPDeXw", "UCsZXuHKonP9utl5q2hFCkgA", "UCKg_ZFByYTINckLG76cjUEg", "UCry6nxAo2tfVyO6lEboiU3w", "UCkAGrHCLFmlK3H2kd6isipg",
              // 시트콤: The Office, Parks and Recreation, Friends, Comedy Bites
              "UCa90xqK2odw1KV5wHU9WRhg", "UC084FSD0cO4ZOS5SonULRCQ", "UCijVIIfFzspulKc7yWA2Qhg", "UCGfUuxBzB8E30XjCjOvji2w",
              // 스탠드업: Comedy Central Stand-Up, Dry Bar Comedy, Just For Laughs, Gabriel Iglesias, Jeff Dunham, Jim Gaffigan
              "UCtw7q4SyOeoCwM1i_3x8lDg", "UCvlVuntLjdURVD3b3Hx7kxw", "UCqq3PZwp8Ob8_jN0esCunIw", "UCUxc0iEpV8wZV4WLOui0RwQ", "UC0NaWwWghJD37rMK2AYDidg", "UCNhLt0Z5VL_9dcR27wnbQhA",
              // 유튜브 코미디: Smosh, Good Mythical Morning, Ryan George, Julie Nolke, Viva La Dirt League, Dropout
              "UCY30JRSgfhYXA6i6xX1erWg", "UC4PooiX37Pld1T8J5SYT-SQ", "UCh9IfI45mmk59eDvSWtuuhQ", "UCy0Pr5u-MwGXXzp_GDd4m_g", "UCchBatdUMZoMfJ3rIzgV84g", "UCPDXXXJj9nax0fr0Wfc048g"] },
            bad: /대통령|국회|탄핵|선거|정당|민주당|국민의\s*힘|윤석열|이재명|한동훈|김건희|[1-9]9\s*금|섹스|섹시|야동|노출|가슴\s*(?:크|수술)|성인\s*(?:용품|방송)|원나잇|시[발팔]|씨[발팔]|ㅅㅂ|병신|ㅂㅅ|좆|예고편|티저|실시간|LIVE\s*방송/,
            // 정치, 어른용 농담 제목, 노래 무대, 예고편·공지, 영화 전체, 몇 시간짜리 이어 보기 빼기. 12-26 01:28: SNL 첫 코너 "Cold Open"(대부분 정치 풍자)과 욕설 제목도 뺌. 01:31: SNL 뉴스 풍자 코너 "Weekend Update"도 뺌
            badUS: /\b(?:trump|biden|vance|kamala|obama|maga|gop|president(?:ial|s)?|election|congress|senat(?:e|or)s?|republicans?|democrats?|white\s*house|politic\w*|immigration|epstein|putin|gaza|israel|supreme\s+court)\b|cold\s+open\b.*\bsnl\b|\bweekend\s+update\b|\bbitch(?:es|y|ing)?\b|\bass\s*holes?\b|bull\s*sh[*i]t|\bmotherf|\bpussy\b|\bsluts?\b|\bwhores?\b|\bsex(?:y|ual|ually)?\b|\bnud(?:e|ity)\b|\bnaked\b|porn|strippers?|strip\s+club|dirty\s+talk|orgasm|\bpenis|vagina|\bboobs?\b|erotic|onlyfans|red\s+light\s+district|uncensored|f[*u][*c]k|\bsh[*i]t|\(live\)|music\s+video|official\s+(?:audio|trailer|teaser)|\btrailer\b|special\s+message|full\s+(?:movie|film)|marathon|\b\d+\s*hours?\b|24\/7/i },
  diy:    { show: { KR: 50, US: 50 }, rev: 2, cid: "", searchOnly: true, days: { KR: 14, US: 30 }, keep: { KR: 30 }, perCh: { KR: 5, US: 3 }, minViews: { KR: 10000, US: 10000 }, noKids: true,
            chans: { KR: [   // 12-26 03:16 사용자: 한국 "집·살림" 탭. 한 채널 5개까지. 건강 효능을 내세우거나 자극적인 제목 위주인 채널은 안 넣음
              // 집 구경·꾸미기: 굥하우스, 오늘의집, 유부남, 자취남, 소비요정의 도시탐구, 아울디자인, 로그디자인, 인테리어SHOW, 하미마미, 슛뚜, 온도, 해그린달
              "UCGYSjK_0mAg_ZQPl7lhCfgA", "UCBKtitA1RwY7F32rCniV1dA", "UCDBr5TfaSHWVnifL2uy2bEw", "UCtYHCl8yhhvpWfcvdA_sCVg", "UC0R4eTVtz0QXyfPJ8SYMaZQ", "UC1BwAZtv9MpqzR7WLXhm3pQ", "UCQpMAZGfjCGAKdBEboo_-Pg", "UCrfiD6ArN-EjVwlp_X2RYJg", "UCy0229ISL-677SAuK_1In_A", "UCdM-fLpO0Nv67NLDofSl9yA", "UCSn90DAxCF3yRs6mFK0-8TA", "UCazay-C-shtEEUO78ObKGJg",
              // 정리·살림·생활용품: 정리마켓, 정리왕, 정희숙의 똑똑한 정리, 살림맨, 살림연구소 오클, 블루밍나나, 코코보라
              "UCo-_fR_rfERWOGdVQDbr_Og", "UCmErD4mBSQUUIxHFB8RTJLA", "UC1a0JQT7R4uHIQYKNaJOVcw", "UC7jL5tY32fARwuQf8y3lyXg", "UCB9a8WTj8xN-Kg9t0x9Zr-g", "UCwfipXEUgyhWaTNVYzp-gJA", "UCl7MKZHz017uFK_gFrgD0sw"],
              US: [
              // 집 고치기: This Old House, See Jane Drill, Home RenoVision DIY, Essential Craftsman, Stud Pack, Perkins Builder Brothers, Matt Risinger, Everyday Home Repairs, Lowe's, Project Farm(공구 비교)
              "UCUtWNBWbFL9We-cdXkiAuJA", "UCraGaDLfWec67xl9FEPndtw", "UCnorhjQR4zJkT7AVNhu395Q", "UCzr30osBdTmuFUS8IfXtXmg", "UCjG94SagJZoyPggcBhUdFCA", "UCKwM-7sO1_Tw9EmYhKfpBBw", "UCFCTrfb1JUJjs3Im8OZDtBw", "UCw1V3VC3xAzL66X4VwqaKlg", "UCqd2hbtE2N9fb0D2nTrLT1w", "UC2rzsm1Qi6N1X-wuOg_p0Ng",
              // 목공·만들기: Steve Ramsey, DIY Creators, I Like To Make Stuff, Bourbon Moth, Fix This Build That
              "UCBB7sYb14uBtk8UqSQYc9-w", "UChKlSK39lLg8eZHIX0iVzLA", "UC6x7GwJxuoABSosgVXDYtTw", "UCQ_bmgSrYsQS0LboA_tZpEw", "UCHYSw4XKO_q1GaChw5pxa-w",
              // 집 꾸미기: HGTV, Alexandra Gater, The Sorry Girls, Lone Fox, Kristen McGowan, XO MaCenna, Liz Fenwick DIY, House & Home, Apartment Therapy, Never Too Small
              "UCBiuljj5uaUVHbnTAzfvutg", "UCrh9tOpAY2-Ev5pRssXq2Wg", "UCSJWlswfVUgyVliZaEFoaBw", "UCtwzsvzRCfPddq2gPlgKW1w", "UC1dveoCg6eLJcy8q3l6u5Sg", "UCXkbaLJq7IxOfR2ITAinsOQ", "UCntvPlLI7oY_xap7_piH5UA", "UCq6H4g9eVY9WxoboCFd0iRA", "UCY04Nk2nZkUkT4hqf_7suZA", "UC_zQ777U6YTyatP3P1wi3xw",
              // 정리·정원: Clean My Space, Epic Gardening, Garden Answer
              "UCGozdt7Wbd15k7dWhvlmLUw", "UCSbyncU597LMwb3HhnAI_4w", "UC_kg1A_YPAa66hZWq7VPg7Q"] },
            bad: /약효|효능|암\s*(?:예방|환자|치료)|당뇨|혈당|혈압|한의사|의사가|약사가|다이어트|공구\s*(?:오픈|진행|마감)|공동\s*구매|할인\s*코드|최저가\s*링크|분양|급매|매물|대통령|정치|선거|투자\s*(?:수익|비법)|19\s*금/,
            badUS: /membership|giveaway|official\s+trailer|marathon|\b\d+\s*hours?\b|24\/7|full\s+(?:movie|film)|\bsex(?:y|ual)?\b|\bnude\b/i },
  // 12-23 08:11: 일상 브이로그 (17:10부터 영어 사이트도). 인기 목록은 3분 이하가 대부분이라 검색만, 처음부터 4분 넘는 것만 찾음(dur). 최근 30일, 한 채널 2개까지
  daily:  { show: { KR: 50, US: 50 }, rev: 5, split: "home", cid: "",   q: { KR: "일상 브이로그", US: "day in my life vlog" }, searchOnly: true, days: { KR: 30, US: 14 }, keep: { US: 30 }, dur: "medium", perCh: { KR: 2, US: 2 }, noKids: true,
            more: { KR: [{ q: "일상 브이로그", d: "long" }, "자취 브이로그", "시골 일상 브이로그"], US: ["living alone vlog", "productive week vlog"] },
            notCid: { KR: ["10", "17", "20", "25"], US: ["10", "17", "20", "25"] },   // 음악(아이돌)·스포츠·게임·뉴스 분야는 뺌
            // 아이돌·소속사 채널은 뺌 (채널 이름으로 — 분야가 음악이 아닌 것도 있어서)
            badCh: /(?:^|[^a-z0-9])(?:ive|nmixx|enhypen|hearts2hearts|aespa|itzy|twice|le\s*sserafim|illit|newjeans|njz|babymonster|blackpink|bts|bangtantv|seventeen|txt|tomorrow\s*x\s*together|stray\s*kids|nct(?:\s*(?:127|dream|wish))?|wayv|riize|zerobaseone|zb1|boynextdoor|tws|treasure|ateez|the\s*boyz|red\s*velvet|(?:g\)?)?i-?dle|kiss\s*of\s*life|stayc|fromis[_ ]?9|oh\s*my\s*girl|viviz|kep1er|triples|meovv|izna|katseye|plave|cortis|allday\s*project|exo|shinee|monsta\s*x|day6|xdinary\s*heroes|qwer|baby\s*dont\s*cry|kiiikiii|smtown|jyp|hybe|starship|yg|cube)(?:[^a-z0-9]|$)|엔하이픈|아이브|엔믹스|에스파|르세라핌|세븐틴|방탄|프로미스나인|스트레이\s*키즈|투모로우바이투게더/i,
            need: { KR: /브이로그|부이로그|v\s*-?log|일상|자취|직장인|시골|산골|주부|살림|집밥|하루|퇴근|출근|육아|신혼|귀촌|귀농|독립|이사|혼자\s*사는|한국\s*며느리/i,
                    US: /\bvlogs?\b|vlogmas|\bdays?\s+in\s+(?:my|the|our|a)\s+li(?:fe|ves)|\bin\s+my\s+life\b|\bdaily\s+life\b|\broutine\b|\bliving\s+alone\b|\breset\b|\bweek\s+in\b|\bget(?:ting)?\s+ready\b|\bgrwm\b|\bspend(?:ing)?\s+(?:the|a)\s+(?:day|morning|week)|\blife\s+in\b|\bdiaries\b/i },
            bad: /수술|시술|눈밑지|지방\s*(?:흡입|재배치|이식)|보톡스|필러|쌍수|쌍꺼풀|직캠|컴백|음방|막방|빌보드|(?:ive|mixx|en|아이돌)[\s-]*log\b|콘서트|엔터테인먼트|\bofficial\b|공식\s*채널|그룹\s*$|주식회사|채용|공채|북한|탈북|대통령|정치|선거|국회|트럼프|섹시|노출|19\s*금|룩북|유흥|번따|꼬시|카지노|토토|코인|급등주|성형|다이어트\s*약|\b(?:gta|vice\s*city|roblox|minecraft|sims|billionaires?|millionaires?|lamborghini|ferrari|cricket|shaadi|banget|sanggar|travel|trip|cruise|van\s*life|surgery|onlyfans|prison)\b/i },   // 영어 낱말은 17:10 추가: 게임·재벌/슈퍼카·크리켓·인도/인도네시아 말·여행(여행 탭에 있음)
  // 12-26 02:32 사용자: 영어 사이트에 영국인이 좋아하는 탭 두 개 (British 1 = TV·방송, British 2 = 자동차·요리·역사·유튜버). 합쳐서 100개.
  //   정해 둔 영국 채널의 최신 영상만(검색 0번), 최근 14일 먼저 → 모자라면 30일 안의 것을 뒤에. 모두 유튜브 인증 채널(12-26 확인). 한 탭 40곳 넘기지 말 것
  brit1:  { show: { US: 50 }, rev: 1, cid: "", searchOnly: true, days: 14, keep: { US: 30 }, perCh: { US: 5 }, minViews: { US: 10000 }, noKids: true,
            chans: { US: [
              // 오디션·예능: Britain's Got Talent, The Voice UK, I'm A Celebrity, Taskmaster, Channel 4 Entertainment, Channel 4, The Chase
              "UCUtZaxDF3hD5VK4xRYFBePQ", "UCOlLivh3_AfkjDFy5X7EL5Q", "UCcjQhy2dG8IMkBDDtegv23g", "UCT5C7yaO3RVuOgwP8JVAujQ", "UCz1hQ68G3XPVYEBoFDgSjcQ", "UCiZ47iCEOmqsyZU_6XP9ekg", "UClKja9ekrODGTkPTEIOsk_w",
              // BBC: BBC, BBC Studios, BBC Comedy Greats, Doctor Who, The Repair Shop, BBC Radio 1, BBC Radio 2
              "UCCj956IF62FbT7Gouszaj9w", "UC2ccm1GajfSujz7T18d7cKA", "UC7foTxErVJKorAitAcJuqDA", "UCcOkA2Xmk1valTOWSyKyp4g", "UCLzG5rApQkTvO4JnBksPNaQ", "UC-FQUIVQ-bZiefzBiQAa8Fw", "UCYw-R4_yue3aGJu1xDO6cog",
              // 아침 방송·요리 경연·왕실: This Morning, Loose Women, The Great British Bake Off, The Royal Family
              "UChFsYLqPUyLiZnfRog6wiZA", "UChJfh0Y4ycfMbf2SHQzRasg", "UCI9vDgYX8vXBgRPGfYv6GTQ", "UCTkC3Jt91QkqNAE4FGWkEIQ"] } },
  brit2:  { show: { US: 50 }, rev: 1, cid: "", searchOnly: true, days: 14, keep: { US: 30 }, perCh: { US: 4 }, minViews: { US: 10000 }, noKids: true,
            chans: { US: [
              // 자동차: Top Gear, carwow, DRIVETRIBE, The Grand Tour, Mat Armstrong
              "UCjOl2AUblVmg2rA_cRgZkFg", "UCUhFaUpnq31m6TNX2VKVSVA", "UChiwLDIBJrV5SxqdixMHmQA", "UCZ1Sc5xjWpUnp_o_lUTkvgQ", "UCcLYOTz3ct6_lk9iLToxxAw",
              // 요리: Gordon Ramsay, Jamie Oliver, Sorted Food
              "UCIEv3lZ_tNXHzL3ox-_uUGQ", "UCpSgg_ECBj25s9moCDfSTsA", "UCfyehHM_eo4g5JUyWmms2LA",
              // 자연·역사: BBC Earth, Time Team Official, History Hit, Absolute History, The Hoof GP(농장)
              "UCwmZiChSryoWQCZMIQezgTg", "UCDvcavTI2xgfXZdF9MaPKIQ", "UCZwU2G-KVl-P-O-B35chZOQ", "UCr5qeBG9g7bGtMGyHG2GzbQ", "UCo4S-ThBT3KDDHAMvKw2SQg",
              // 유튜버: Tom Scott, Numberphile, Mrwhosetheboss, Max Fosh, GeoWizard, Sidemen, JOLLY, Calfreezy
              "UCBa659QWEk1AI4Tg--mrJ2A", "UCoxcjq-8xIDTYp3uz647V5A", "UCMiJRAwDNSNzuYeN2uWa0pA", "UCb31gOY6OD8ES0zP8M0GhAw", "UCW5OrUZ4SeUYkUg1XqcjFYA", "UCDogdKl7t7NHzQ95aEwkdMw", "UCOgGAfSUy5LvEyVS_LF5kdw", "UC9-3c4LzdzT_HvW3Xuti9wg"] } },
  // 12-26 03:16 사용자: 한국 다큐 탭 (한국만). 방송사·다큐 전문 공식 채널, 최근 7일 먼저 → 모자라면 14일, 한 채널 4개, 50위. 정치·강력 범죄 위주 프로그램(PD수첩·그것이 알고싶다·시사기획 창)은 안 넣음
  docu:   { show: { KR: 50 }, rev: 1, cid: "", searchOnly: true, days: 7, keep: { KR: 14 }, perCh: { KR: 4 }, minViews: { KR: 10000 }, noKids: true,
            chans: { KR: [
              // EBS 다큐, EBS 세계테마기행, EBS 극한직업, EBS 지식채널e, KBS 다큐, KBS 추적60분, KBS 히스토리, KBS HUMAN 뭉클티비(인간극장·이웃집 찰스), KBS 트래블(걸어서 세계속으로)
              "UCFCtZJTuJhE18k8IXwmXTYQ", "UCbeZPOz8uaHstEIbkqBOnGg", "UC7OPpm1HecRakm7r5Nyqagg", "UCL44YGs2BXxtM4GZRH-wnrQ", "UC4LW3sOslC14Vn5bcoNUBkg", "UCy-6oZwPwrR_W-zYnqLD8dg", "UCjPqSbyqm5IZEoXu7I-KPag", "UC6wiUwl7dPhZOAM92lGgKPg", "UCFw4M1BJYYdN1YtS8SzlDzg",
              // MBC 플레이그라운드(MBC 다큐), MBN 나는 자연인이다, OBS 휴먼다큐, KNN 다큐, YTN 사이언스, 디스커버리 코리아, 내셔널지오그래픽 코리아, 직업의모든것, 씨리얼
              "UCVHf2Ne1-jZwlvYgTcfL7jw", "UCLtOnhCSyMjJHVrHu8C0niQ", "UCKL-Ry40Rc5_HOSVUCN_aCg", "UC-yXiz_NghwJ6o1wF6kkuig", "UCZdBJIbJz0P9xyFipgOj1fA", "UCI6bxkc4WHwIHLis1Hg2jTw", "UCPECLB_-7T4WukChKqhjv8g", "UCIueALBHAyPPU7e7C2zVYRQ", "UCqRHncabshHQm_8t2SuMUrA"] },
            bad: /대통령|탄핵|국회|선거|대선|총선|정당|민주당|국민의\s*힘|윤석열|이재명|한동훈|김건희|트럼프|김정은|북한|살인|살해|시신|토막|성폭|성범죄|성추행|성매매|강간|마약|자살|극단적\s*선택|아동\s*학대|[1-9]9\s*금|예고|실시간|\[?LIVE\]?|금요일\s*밤|암\s*(?:완치|극복)|당뇨|혈당|뱃살|다이어트/ },
  // 2026-12-31 18:31 사용자: 한국 패션·뷰티, 낚시 탭 (한국만). 유튜브 인증 채널만, 검색 0번. 최근 14일 먼저 → 모자라면 30일, 한 채널 4개, 조회수 1만 이상, 50위, 3일 안 새 영상 먼저, 하루 4번
  style:  { show: { KR: 50, US: 50 }, rev: 1, cid: "", searchOnly: true, noSearch: { KR: true, US: true }, days: 14, keep: { KR: 30, US: 30 }, perCh: { KR: 4, US: 4 }, minViews: { KR: 10000, US: 10000 }, every: { KR: 6, US: 6 }, tier: { KR: 30000, US: 30000 }, noKids: true,
            chans: { KR: [
              // 핏더사이즈, 앨리스펑크, 클래씨(시계·향수), 깡스타일리스트, 티벳동생, 피로, 인보라, 뽐니, 호호시, 소살, 레오제이, 헤어개꿀팁진리뷰, 이리유, 지안씨, 최종시안, 정샘물, 헤메코, 민스코, 다나옷, 유트루, 후니언, 제이미포유, 데이지, 썅마이웨이, 톡신, 먼지나방, 마롱, 율럽
              "UCKWv0ScT6PpZcpg7ivUVWLA", "UCcRTcy_GuofiJLPLMlVcGxw", "UCJCNS4-1Bff7H2fzuUCZzig", "UC8a6z7i9qypp9PqJ_0HhBrw", "UCHjEdCXNYyvgWWcCZVTxWHA", "UCm_cIsy6qyCvcicuTTPQ-Fg",
              "UCUrCIBJ3ScRAOLgPElscZqA", "UCmPkZXhVfyLLWyHQM-l_KqA", "UCTdMHmzV9J5gihbNrnuqEvA", "UCPkgjWwYOiMKqNJpwdA8lPA", "UCnFFOjljp1_sacTz7PfIIyg", "UCGO7J5-rgdSGytw-_snIvCw",
              "UCRFh2MoRiD-whPn0QuOzMFQ", "UCOrOHFBWXwInC1-nycKzX-g", "UC_1ETgrcrLjHOP0YJmkWLVQ", "UCtCpkkzNnYixE9GEJVaCI8g", "UC9SxIMTbO5pf97hCV0Ta1PQ", "UCTQGAYPtbnCEfW9IGx65kiw",
              "UCjx3OgGnLRVSMe1zLdA6kTw", "UCH2mJnztSdNh8ADp2KmtUMQ", "UC3ZQbE9FKR8TwHYqTNcIXQQ", "UClJNgnMWzvEzJuLcpH7m4vQ", "UCIREieh5LH-N-jmZO27U7gA", "UCiNznBSpLElEuerXYcwKyZA",
              "UCHa6h8DGLYkAljbskQbIXHw", "UCHUkpUuH7O3U7eIx93tMUwA", "UCDaYQyEp5BEbSo_gGUlFRaw", "UCKXwn02pIft9_e8Xuy71JqQ"], US: [
              // 12-31 18:41 영어 "Style & Beauty": Tamara Kalinic, Emily Noel, Robert Welsh, alpha m., Real Men Real Style, Rose Anvil(신발), Teddy Baldassarre(시계), Vogue, Dominique Sachse, Hyram, Allie Glines, Shea Whitney, Emma Hill, James Welsh, Alyssa Beltempo, Kelly G, Tati, Wayne Goss, Lisa Eldridge, Smitha Deepak, Brad Mondo(머리), Hindash, The Style Insider, Gentleman's Gazette, Charlotte Tilbury, HauteLeMode, HotandFlashy, Allure, Drew Joiner, Tim Dessaint, Jackie Aina, Lab Muffin
              "UCwLnjNtJw8Tsa2tAJW7-nnQ", "UCtC8m_F7jX2fGOQ3_nomg4g", "UC2GUcyD6KYjmU_ofQtPTSSA", "UC1KbedtKa3d5dleFR6OjQMg", "UCmRfQHc3U4fV1-i8Ry1HmtA", "UCId9g4zlQ9BOn6fLKIt1Y0A",
              "UCLGp7H4XuzA9TLJ0L4PUx8w", "UCRXiA3h1no_PFkb1JCP0yMA", "UCXrsVPFsk-66NTaoGMXoPFQ", "UC2sYit3cZ2CuD_8FHYH7O_Q", "UCLF42C7y73FKA8ye_5Nn-Kw", "UCU0k21RR-k7Zxil6KMs5nsw",
              "UCYUE4U_lp7YPIB0iXxnTjbw", "UCPP291gN79qI1QZY1znOscg", "UCU8ssMY0rZQtCgWVwQNpmUA", "UCtaVEzJD90lyxwumMzwOQzQ", "UC4qk9TtGhBKCkoWz5qGJcGg", "UCCvoAe__WFYMNAEN-C-CtYA",
              "UCFghPtzFcmyDiID1ASMA4Dg", "UCWrIczmOFMmQ2wxWZpvKrPQ", "UCoc_XJPj6YLMQDWtPDQcDtA", "UCs7hbbgJFer2AcKtwAV5Bwg", "UCcjVGHwHYVOkuvNEX2UH11Q", "UCEgoThiTZG6wbTVA6B1Ksaw",
              "UCi0o9irT_KUpHmACT2VLiwg", "UCoEj4uRzynPXEEegNqMnJVw", "UCU9rHRAeSzi--j1jkXQ47RA", "UCb0tMboxhHE8Jx6-nhJmRPw", "UCc0-cA0mThWPk7_PGjT8oFA", "UCfJrdVVcWZMHLC--a4ovLLQ",
              "UCzJIliq68IHSn-Kwgjeg2AQ", "UCg6P323bLV4zMSWFqFhvWMg"] },
            // 영어에서 빼는 제목: 약·시술, 어른용·욕설, 연애, 정치, 패션과 상관없는 이야기
            badUS: /\b(?:supplements?|ozempic|wegovy|mounjaro|testosterone|steroids?|weight\s*loss|surgery|botox|fillers?|pheromones?|heart\s+attack|cancer|dating|sexy|sex|lingerie|bikini|giveaway|life\s+update|vlog|small\s+talk|habits|trump|biden|elections?|politic\w*)\b|\bnot\s+ok(?:ay)?\b|need\s+to\s+(?:say|tell\s+you)|women\s+love|try[\s-]?on\s+haul|(?:s|f|b)\*{2,}|fuck|shit|bitch/i,
            // 빼는 제목: 자기 물건 팔기(마켓·공구·할인), 시술·살 빼는 약, 어른용, 패션과 상관없는 브이로그·여행
            bad: /마켓|공구(?!함)|공동\s*구매|최저가|[0-9]+\s*%\s*할인|문신|시술|성형|리프팅|위고비|마운자로|살\s*(?:빼|빠지)|다이어트|오선생|반려\s*가전|[1-9]9\s*금|🔞|연애|여우들|비키니|란제리|룩북|허리케인|싸가지|vlog|브이로그|Q\s*&\s*A|여행(?!\s*(?:룩|코디|가방|파우치|용|템))/i },
  fish:   { show: { KR: 50 }, rev: 1, cid: "", searchOnly: true, noSearch: { KR: true, US: true }, days: 14, keep: { KR: 30 }, perCh: { KR: 4 }, minViews: { KR: 10000 }, every: { KR: 6 }, tier: { KR: 30000 }, noKids: true,
            chans: { KR: [
              // 채니아빠, 마초TV, 헌터퐝, 해루남, 한탄강 청년어부, 가다구TV, 힛뜨TV, 낚시한끼, 국가대표 쩔템, 까망형, 다이와, 정겨운성빈TV, 진석기시대, Grrr(용왕의 아들), 박과장TV, 리얼깽TV, 신또라이프, 앵쩡TV, FTV 한국낚시채널, 바다중독자, 설튜브, 팀쎈언니, 박선비TV, 명랑가족, jayho
              "UCWBOdz_uv16__-Pqha0Pbtg", "UCg16fV-BKHHxnK_6eaDDtDw", "UCoPTIaKWLi3vtImEQrx32Ew", "UCzxiJCVB4rqEBdqSS5N_HmQ", "UC_DMKLY4IR0aJ8EQQsL2LjA", "UC-PJRyxH8Js4rJi4V5XBAzQ",
              "UCE2kNR6hsy-FZz1KjwDipvQ", "UCp_C581U_7UwfVbW5STKLxg", "UCzQyugvPXLhvWZLes68cZjA", "UCYjb5_anWgGBskzPJV9ulLA", "UCNQS5w1Ww0IpD12lm3DwFRg", "UC-O-tLPzFMYIIuY8uoWVzvg",
              "UC12YJZLancDKojjbRunyhZA", "UCGrAnVVgQY66l9XHIzPxQEw", "UCIqW8l5ZaaYV2DWDGeaPSSg", "UCdkCZUpTKqkjm1lXHeP8hnw", "UCftUQAI02qFl_0mVBBJbrTg", "UCQ_2Uzf0pXNBPkEaoNgvmUg",
              "UCwSVFgykq2a4JpvJ9eiKU5A", "UCyEpopZt3K2z_mwcB7C3avg", "UCwaKj1D0aU0p8gzG8hm6p4w", "UC60GSAcz1yeQ7JuM96UTPug", "UCdl3KxjB3-dH-bkNVImQZOA", "UCaVHpz3yy3PZLj59qiv4jBw",
              "UCs-d9SS9pggIGLFVNCQJvow"] },
            bad: /고양이|길냥|솜뭉치|모기|정화조|구독자\s*모임|구독자분들과|CG\s*Movie|비키니|부동산|군수|시장님|의원|먹방|예고|실시간|\bLIVE\b/i },
  fit:    { show: { US: 50 }, days: { KR: 7, US: 14 }, keep: { KR: 14, US: 30 }, rev: 3, cid: "",   q: { KR: "홈트레이닝" }, searchOnly: true, noSearch: { US: true }, perCh: { US: 3 }, minViews: { US: 10000 },
            // 12-26 02:19 사용자: 영어는 검색 대신 정해 둔 운동 채널의 최신 영상만(검색 0번), 여러 운동을 고루. 최근 14일 먼저, 모자라면 30일 안의 것을 뒤에. 한 채널 3개, 50위. 한국은 그대로
            chans: { US: [
              // 홈트레이닝: growwithjo, MadFit, Pamela Reif, growingannanas, Sydney Cummings Houdyshell, BodyFit By Amy, The Body Coach TV, emkfit, Lucy Wyndham-Read, Juice & Toya, nourishmovelove, MrandMrsMuscle, TIFF x DAN
              "UCZUUZFex6AaIU4QTopFudYA", "UCpQ34afVgk8cRQBjSJ1xuJQ", "UChVRfsT_ASBZk10o0An7Ucg", "UCsLF0qPTpkYKq81HsjgzhwQ", "UCVQJZE_on7It_pEv6tn-jdA", "UCA9k6Z3B9ywXmwKh-zpBwfw", "UCAxW1XT0iEJo0TYlRfn6rYQ", "UC-pne1Uv8YkXZ3lbele30aA", "UCag7XoiJLutjBTsM0tAzUzg", "UCwrXi5ZknKThspJc-Gai04g", "UCIiI9tAbgvSPPL_50gefFtw", "UCi_J6WNj99ro-9cPZOUrf8Q", "UCXtE168z7GAxYKAIHFOgm8w",
              // 근력: ATHLEAN-X, Jeff Nippard, Jeremy Ethier, Renaissance Periodization, FitnessFAQs, Strength Side, Squat University
              "UCe0TLA0EsQbE-MjuHXevj2A", "UC68TLK0mAEzUyHx5x5k-S1Q", "UCERm5yFZ1SptUEU4wZ2vJvw", "UCfQgsKhHjSyRLOp9mnffqVg", "UC1CVzH-XVr3E-kTT6D8hhfg", "UC9BNGVGr_lvbn3d23ckuVOA", "UCyPYQTT20IgzVw92LDvtClw",
              // 요가·필라테스: Yoga With Adriene, Yoga with Kassandra, Yoga With Bird, Charlie Follows, Move With Nicole
              "UCFKE7WVJfvaHW5q283SxchA", "UCX32D3gKXENrhOXdZjWWtMA", "UCxYVPua6HC46HzgT8IIn3vg", "UC5HdAapbvqWN65GIqpWWL3Q", "UCEbbyBuyQiHpKiOMj9GFhVw",
              // 달리기·걷기: The Running Channel, Ben Parkes, Walk at Home
              "UCX7dV4OPDSutwMUauSD5AAA", "UCZPqG0yh_xPm2AyLjffbDvw", "UCVl6ZdslZz2Zj-34bMJFPbg",
              // 스트레칭·통증·어르신: Bob & Brad, Improved Health, Senior Fitness With Meredith, Yes2Next
              "UCmTe0LsfEbpkDpgrxKAWbRA", "UCSMPWn95qPnq-Z1wm8M8c1A", "UC2BaKQ5vqal9yaC-VbpD5ZQ", "UC6HvC1sJJKWL-zVJgBub7Vw"] },
            // 영어: 며칠 만에 몇 kg 같은 지나친 살빼기, 근육 약물, 신발 고르기, 예고·공지, 선정적인 제목 빼기
            badUS: /\b(?:lose|lost|losing|drop|burn)\b.{0,40}\b(?:lbs?|pounds?|kgs?|kilos?|fat|weight|inches)\b.{0,30}\b(?:in|within)\s+(?:just\s+|only\s+)?(?:\d+|one|two|a)\s*-?\s*(?:days?|weeks?|nights?)|\b\d+\s*(?:lbs?|pounds|kgs?)\s+in\s+(?:\d+|one|two|a)\s*(?:days?|weeks?)|\bovernight\b|steroids?|\bsarms?\b|\bpeptides?\b|\btrt\b|testosterone|\btren\b|ozempic|wegovy|mounjaro|semaglutide|tirzepatide|retatrutide|\bglp-?1|\b(?:running|gym|training)?\s*shoes?\b|sneakers?\b|giveaway|membership|official\s+trailer|\bsex(?:y|ual)?\b|\bboobs?\b|\bnude\b/i,
            more: { KR: ["스트레칭 루틴", "러닝 초보", "근력 운동"] },
            noKids: true,   // 12-22 17:2x: 어린이용(유튜브의 아동용 표시)·어린이 운동 영상 빼기
            bad: /치료|완치|고친다|낫는|(?<![가-힣])암(?![가-힣])|암\s*(?:환자|극복|예방|투병|수술|진단)|당뇨|고혈압|혈당|보조제|영양제|한약|다이어트\s*약|약\s*없이|의사가\s*말하는|cure[sd]?\b|supplements?|diabetes|cancer|blood\s*sugar|weight\s*loss\s*pill|\bkids?\b|children|toddlers?|preschool|어린이|유아|키즈|nursery|\bgymnast|\bflyer\b|\bcheer|contortion|\bsplits\b|masha|키\s*크는|초등|reborns?\b|silicone|brightening|skin\s*care/i },   // 17:1x: 어린이 요가 영상 빼기
};
// 12-26 04:11 사용자: 한국 7개 탭(뉴스 빼고 30위이던 것)을 50위로 — 정해 둔 채널(chans, 검색 0번) + 명단에 없는 새 채널의 인기 영상 최대 10개(mix, 하루 검색 1번씩).
//   days일 안의 것 먼저 → 모자라면 keep일 안의 것을 뒤에. 한 채널 3개, 새 채널은 1개씩. mix: q 검색어(|는 또는), d 길이(medium 4~20분, long 20분 넘는 것), min 최소 조회수, need 제목에 있어야 할 말, bad 빼는 말
//   스포츠: 정해 둔 채널은 공식 채널만, 새 채널은 경기를 다시 올린 것으로 보이면 뺌. 지식·교양의 늘 넣는 채널(pin)은 위 그대로. 채널을 더하거나 빼려면 chans만 (한 탭 35곳 넘기지 말 것)
const YT_KO50 = {
  // 차박: 노텐션, 흥나는캠핑, 취미로 요리하는 남자, 쑈따리, 오느레, 덕선캠핑, 나그네 캠프, 이브이하우스, 명랑가족, 빅바디, 차사랑캠프, 러블리쏭, 케이수환, 허당Grace씨, 선발대원, 박가오리, 숑구리, 블루지니, 캠핑수아, 레니온, 울트라TV, 리랑온에어, 캠핑한끼, 은하캠핑, 혼캠으니, 마규리
  camp: { days: 14, keep: 30, mix: { q: "차박|캠핑카|캠핑", d: "long", n: 10, min: 30000, need: /차박|캠핑|캠퍼|노지|백패킹|글램핑/i },
    chans: ["UCcXqeNT6yWn3Kg6RjhvSWvQ", "UCfKbIhhXkOHQR1UYRXrQ_fg", "UCyozK5OFN5lDrwim5wqQnLA", "UCLaSjyJOedN2kONlILF_1Jw", "UCqNx7eyxZMv21sYvMQ56Z5A", "UClt1MZR0ctpcQyGmJTN2HtA", "UCSzx5LlDzDi-deYP3O5ENRA", "UCO4g5npQwpIBhN2wpUdXcfw", "UCaVHpz3yy3PZLj59qiv4jBw", "UCqJF60_Dzg5e1YDmtUIgeSA", "UC-1ZGF_QZq4IzPecUcdcyQg", "UCHIpw-AaRv9RBHi8uFWSDug", "UCax32GiDgtKq8MX2E71pAbQ", "UCAzG1WM0JPFrd_0mC3c2E3g", "UCSstxd5-a8ZVBcj3NcW_8gw", "UC_Ggg-eRcagaALtG2j8g-fQ", "UC2M_WXGu8bSsGwyxhfX7AOA", "UCyZcWJsLQKAizKN3jXOZOAw", "UCU32542eoibdWPPKVQqB7mQ", "UCUURqlkZ6lKSGIloXr9ewHw", "UCVdMEXU3GY8jnDdEwu2rOqw", "UCeyU98dnBQ18KdThUqSvBtA", "UCkGr7BCJ8plP-Jhy4kSfP8w", "UC223G1Qi7_WWZqN6gtxCtSw", "UCbzzN5kLhbZKRciattazTDA", "UCLTmvKSGdCx8WdG-ROiRAkA"] },
  // 반려동물: 그루밍데이, 산골짜기동물칭구, 개냥이와 산골이야기, EBS 세나개x고부해, 언더월드, 읏디, 오양이, 쿠룽이, 보더콜리 와드, 김라꿍, 커피고양이, 복숭이랑, 여름이, 마리라이프, 재리, 크집사(크림히어로즈), haha ha, 김메주와 고양이들, SBS TV동물농장, 강형욱의 보듬TV, 설채현의 놀로와, 시바견 곰이탱이여우, 미야옹철의 냥냥펀치, 22똥괭이네, 소녀의행성, 슬하우스, 미유펫
  pets: { days: 14, keep: 30, mix: { q: "강아지|고양이", d: "medium", n: 10, min: 100000, need: /강아지|댕댕|반려|유기견|퍼피|고양이|냥|집사|햄스터|앵무|말티즈|푸들|리트리버|시바|포메|비숑|웰시|허스키|진돗개|동물/i, bad: /이어\s*부르기|이자카야|노래|커버|식당|맛집|분양|해부|뇌를|과학자/i },
    chans: ["UCUw1C3Jn6RTS9pR899ufATQ", "UCFRtL4GPsBsvAoJF0gnSOBA", "UC5WohLiM6o2AUXuDq5yHkXQ", "UCFcqNiSjbOpnYCTCACZ7bhQ", "UCRWxH4fGhuNsh0klWnDbt0w", "UCw_hMpIIuv_NPs-ZZXTsv_Q", "UC9VWKN3wuvpEQgEaoc3_ldg", "UCfwY2OAJ9SqjkSgRXvW_iJA", "UCqGJk_l1JFFMeYd803OHaYg", "UCbkd0MfbqxPkwshj8sPbENw", "UCZEhT2jr9XA8H7nH7QlkFMA", "UCcGpyg_FQyeLW4AGCpH8HWA", "UCGBcb5qOOwesl-4fv8SQf0w", "UCFpn_gNhm-ydKWGhRqCxLNw", "UC8Rx9shoN4GLARyEnCyqQ9A", "UCkuA_gDjISfGgbdp02BUwyQ", "UCOp66Vup07X0YziXaaxqs2A", "UCCb6W2FU1L7j9mw14YK-9yg", "UC22go5LdQEw-iDuxFb4C0hw", "UCee1MvXr6E8qC_d2WEYTU5g", "UCX3QAQPW30ZPpj39LJjJ_3g", "UCX2laRqGQhqoChYmlaUgOiw", "UC69l_rtlCQ7M4Mz2RCS80BA", "UCYaBl0gtXV_3sHW4bQjq0hA", "UC-IYpdOqjkER7B6cnChwlhA", "UCSeq4IxbUJbMG75t7z8xbSA", "UCWODLvNzoTBS5-owdqCv3nw"] },
  // 스포츠: 쿠팡플레이 스포츠, SPOTV, KBO, KOVO 배구, tvN SPORTS, TVING SPORTS, 스브스스포츠, MBC Sports+, 올스, KBS N SPORTS, JTBC GOLF, SBS Golf, KLPGA, 여농티비(WKBL), 한화, LG, KIA, 롯데, 두산, 삼성, SSG
  sports: { days: 7, keep: 14, mix: { q: "축구|야구|배구|농구|골프", d: "medium", n: 10, min: 100000, need: /축구|야구|배구|농구|골프|테니스|배드민턴|탁구|복싱|격투|UFC|올림픽|월드컵|손흥민|이강인|김민재|오타니|김연경|안세영|KBO|K리그|EPL|프리미어리그|챔스|투수|타자|골키퍼/i, bad: /하이라이트|H\/L|멀티\s*골|(?:골|득점)\s*(?:폭발|장면)|골때녀|트롯|초비상|망쳐|박항서|환골탈태|태국|베트남|풀\s*경기|전반전|후반전|중계|다시\s*보기|모든\s*골|골\s*모음|배팅|베팅|토토|분석\s*픽/i },
    chans: ["UCnBht7BrOx-A328KFXgysqQ", "UCtm_QoN2SIxwCE-59shX7Qg", "UCoVz66yWHzVsXAFG8WhJK9g", "UC-QIqPAffXGJVgy_tnn145w", "UCtybqqaTj6Nx74Azdz1KrsA", "UC8JtQf77wqhVpOQ8Cze8JjA", "UCk4XjBsDuzItvsuVGiDdKqQ", "UCMkrtzkegsLZJ1s6H7S0eKw", "UCDIB1DOwPPe58M2fHPyVVDA", "UCdkrHEDb1xT3gts9lct12Ug", "UChJ1aZwVkgWAUZqYGYDOWgg", "UC12XQWcIlaavjjbhh6EeMJw", "UCn3TW9VeWA0471tlQCiHkbA", "UCLyyt15iUOMUQovmJVde1Zg", "UCdq4Ji3772xudYRUatdzRrg", "UCL6QZZxb-HR4hCh_eFAnQWA", "UCKp8knO8a6tSI1oaLjfd9XA", "UCAZQZdSY5_YrziMPqXi-Zfw", "UCsebzRfMhwYfjeBIxNX1brg", "UCMWAku3a3h65QpLm63Jf2pw", "UCt8iRtgjVqm5rJHNl1TUojg"] },
  // 과학·기술: 잇섭, 테크몽, UNDERkg, 주연, 최마태, 엔지니어TV, 뻘짓연구소, 티노, 알뷰, 안될공학, 방구석 리뷰룸, 조코딩, 과학드림, 리뷰엉이, 지식보관소, 긱블, 민티저, 퀘이사존, 신성조, 귀곰, 우주먼지, 과학을보다, 안될과학, 사물궁이, 에스오디, 오목교 전자상가, 눈쟁이, 고나고, 허수아비
  tech: { days: 7, keep: 14, mix: { q: "과학|스마트폰|컴퓨터|노트북|우주", d: "medium", n: 10, min: 100000, need: /과학|우주|스마트폰|아이폰|갤럭시|컴퓨터|노트북|그래픽카드|로봇|반도체|AI|인공지능|코딩|개발자|가전|엔비디아|애플|배터리|양자|물리|화학|블랙홀|NASA|이어폰|태블릿/i, bad: /주가|주식|매수|매도|급등|종목|투자|부동산|게임|이명|혈관|무릎|노인|시니어/i },
    chans: ["UCdUcjkyZtf-1WJyPPiETF1g", "UCFX6adXoyQKxft933NB3rmA", "UC_0oo0GPlDUU88ubLDnJkSQ", "UCB11SAf7WSN4GrCquKoOHrw", "UCVIZWeFmvOhCjJy4tZqertw", "UCnvCYORRLMYMQNhrlBILdCg", "UCMYJw-gH6-_LNQzhqfYgDbg", "UCWELVAfgzwhHVkQGdlcuIwg", "UCoSDm6n22lp_0KbaAPubWSw", "UCeN2YeJcBCRJoXgzF_OU3qw", "UCZTjbqrV3s1zIWfEqliBhYA", "UCQNE2JmbasNYbjGAcuBiRRg", "UCIk1-yPCTnFuzfgu4gyfWqw", "UCrBpV_pG2kyMMEHCMTNzjAQ", "UC1Do3xw9OuUk7FQuPTmSVOw", "UCp94pzrtA5wPyZazbDq0CXA", "UCtXUm3ABtdm_oK2LZ-Xcnhw", "UC17_4RLogNieDO33smNlcWw", "UCNCZoEdHHuF76DZ78IBJvlQ", "UCiTGSmGgJtKTcjEvDk_zRhw", "UCcJsCcWlSPDC5dFNRqVxy_A", "UCXb5Jph9hkZ2Q48QyBealyA", "UCMc4EmuDxnHPc6pgGW-QWvQ", "UC7F6UDq3gykPZHWRhrj_BDw", "UCSPMRoAphbObUYeDaX367Fg", "UCCQPdv4o4ywVZQkAMOlvFbw", "UCJiv3w22pf4Cgpwxo70MbhQ", "UC_pjuSgLRvGFAsita_Dvsiw", "UCyoqIWgyiQmxYiNP_l7KlyQ"] },
  // 지식·교양: 세바시, 김창옥TV, 김미경TV, 이익주는 역사, 인문학 브런치, 보다 BODA, 역사를 보다, 슈카월드, 사피엔스 스튜디오, 조승연의 탐구생활, 최재천의 아마존, 책과삶, 하와이 대저택, 스터디언, 너진똑, 충코의 철학, 지식 브런치, 함께하는 세계사, 언더스탠딩, 셜록현준, 14F, 교양만두, 소비더머니, 티타임즈TV, EO
  learn: { days: 7, keep: 14, mix: { q: "역사|인문학|심리학|철학|세계사", d: "medium", n: 10, min: 200000, need: /역사|철학|심리|인문|세계사|한국사|조선|고려|신라|백제|고구려|강연|강의|지식|문명|제국|로마|교수/i, bad: /주가|주식|증시|재테크|투자|랠리|금리|국채|환율|노조|매수|매도|급등|종목|코인|비트코인|부동산\s*(?:폭락|폭등)|이명|혈관|무릎|노후|시니어|사연|썰/i },
    chans: ["UCgheNMc3gGHLsT-RISdCzDQ", "UCwzJw3PLEcSAPrO4g86iswg", "UCnaGfDaiM-pM1l-SXYpq37Q", "UC1u8CrhFa4eHTLgyv3LkE1Q", "UCke0s4-Iatj-PO5ZhDXW0ug", "UCoCvTlU0KpNYwnMIgs7MPrA", "UCWzTOKxY6zLP0ah1E_89SZg", "UCsJ6RuBiTVWRX156FVbeaGg", "UC-9RQCJ0gS_Kgt7J0SVrE8w", "UCvW8norVMTLt7QN-s2pS4Bw", "UCLcfz3EIgDw01VtRLZmrxDQ", "UCgUaqrLRGLL-dHislR1e2TA", "UCO-e0J-Qsilkv_4tBa3LyYw", "UCtfGLmp6xMwvPoYpI-A5Kdg", "UCA4ZUofyfHIk-qXlAQQV5Hg", "UCUV9bHklegmYbdt091TNvjA", "UCcYk_KPZZMLv_bcaSAWSSxA", "UCdop7AYwvReE6jK7M69MA2A", "UCIUni4ScRp4mqPXsxy62L5w", "UC7uDyFIqExDnfXAIZqumFrQ", "UCLKuglhGlMmDteQKoniENIQ", "UC1-lwASmWqqU1V_WLNIRALw", "UCjHn_Os5NoCXZyoXzuKth9w", "UCelFN6fJ6OY6v8pbc_SLiXA", "UCQ2DWm5Md16Dc3xRwwhVE7Q"] },
  // 자동차: 오토뷰, 앗차가와, 카카오토TV 허프로, 김한용의 MOCAR, 우파푸른하늘, 중고차파괴자, 미디어오토, 비피디, 정비딜러 영범이, 차미남, 턱 미디어, 노보스인더스트리, 굳맨TV, 모트라인, 연못구름, 엔카티비, 신사용, 더파크, 픽플러스, 오토기어, 자동차읽어주는남자, 무빙워터, 한우카, 숏카
  autos: { days: 7, keep: 14, mix: { q: "자동차|시승기|신차|중고차", d: "medium", n: 10, min: 50000, need: /자동차|차량|시승|신차|중고차|전기차|SUV|그랜저|쏘나타|아반떼|카니발|쏘렌토|싼타페|팰리세이드|BMW|벤츠|아우디|테슬라|제네시스|포르쉐|정비|세단|하이브리드|현대차|기아/i, bad: /1호선|지하철|열차|전동차|배우|렌트카|한문철|사망|블랙박스|음주\s*운전|주가|주식|급발진/i },
    chans: ["UCfcgDLazgMa1L92Kl3r9ZAA", "UCu8vJYXzPbpG50NTZ6zTEqg", "UCYZc_AIieAbxeC_hWysO7mQ", "UCd5CdYxogKBwvv1xyuxhvZA", "UCFUpTxU3nlGed-suY-FjjxA", "UCPbxBhcZMq8NMq0EuXxGuAQ", "UCT29dZNPg6exiMyMrVLL0fg", "UCrOl7IuctoHW0iW-Gozj4EQ", "UCrn6tcc31fUAKwx4i9nQN0A", "UCr1QM8ej1x8c3kPLmiPgKtg", "UCOyG6qQKintCQXLWMQnDXmA", "UC9Amgn24YSvlyzKWynKZh-w", "UCBSCnp2PbNQ9hBkNfS5vp8Q", "UCMTZqwCdw9Nynw9BkCgfeRQ", "UC-QNLjGvjEdwqtl3VtcuqgQ", "UCCn4PlzHhh26q8lOL4-MO7Q", "UC6QJowhz8WHwkKr1KeN7FWg", "UChO8Bz0JvDfareLOg3w1-jg", "UCvJnb0ty7RpquJKouRBeEzQ", "UCsjzJWuBnPyA8-tj9pEDwXg", "UC4_AL-HBcYBjCTyNnMw0DOw", "UCY0gKpXFzg_Db399xEv0Ojw", "UCxhreKkTyYLcKsQDwQagAdw", "UCGgA9NT6lstrsrv8fGBJ-tA"] },
  // 운동·건강: 급진적 과부하, 오늘의 머슬한입, 제로범TV, 이도황, 말왕TV, 성철봉, 임피티, 조준, 핏블리, 빅씨스, 힙으뜸, 김종국, 비타민신지니, 다노언니 제시, 소미핏, 에일린, 서리요가, 이지은 다이어트, 권혁, 마라닉TV, 션과 함께, 정선근 TV, 자세요정
  fit: { days: 14, keep: 30, mix: { q: "홈트레이닝|헬스|스트레칭|필라테스|러닝", d: "medium", n: 10, min: 50000, need: /홈트|헬스|스트레칭|(?:근력|유산소|전신|상체|하체|맨몸|아침|저녁)\s*운동|운동\s*(?:루틴|방법|순서|자세|영상|기구|피티|PT)|근육|근력|스쿼트|플랭크|필라테스|요가|러닝|달리기|하체|복근|어깨|걷기|체력/i, bad: /의사|한의사|약사|암|치매|형부|처제|시누|이혼|불륜|월\s*\d+\s*(?:번|벌)|혈관|혈압|당뇨|이명|명의|노인\s*사망|며칠\s*만에|[0-9]+\s*일\s*만에\s*-?\s*[0-9]+\s*kg/i },
    chans: ["UC25Jrhs_3PFabl1jsgRMWSw", "UCt1IY1PhDixsM_DE8-ffrSw", "UC_gEHC1mWLFuhOLAJRMWhHA", "UCHqfBzODSC2BV4I5W_Sn4Cg", "UCYJDUekoQz0-bo8al1diLWQ", "UCcn3BZE-StqAt7ICai-mUDQ", "UCDunp3yW9Yp6cWcOv3wn-cg", "UCrc9P_BBKjNDYr2TUdosfKQ", "UC3hRpIQ4x5niJDwjajQSVPg", "UCfDkQiPchwM0F2SkHWl5JYQ", "UC4yq3FWEWqMvFNFBsV3gbKQ", "UCoe-0EVDJnjlSoPK8ygcGwQ", "UC9trbyGOOjJmMea3w6c-e2A", "UCxM_KJ601hwrOpjVC07iMVQ", "UC2WZ-lHHSOI81g2Jp4BpsWA", "UCKmEDAD5k5KFMcY5wvGIeGQ", "UCmOaOFwxOXfZLgZPFhjT_1Q", "UCKEspD9kts44sG5E80kQcjQ", "UCMY_lKUu8yGZaVsu_9lPIGg", "UCx_2bXULZciQY76UoDhIntA", "UCvzGYMVP5h9CTV8LdtEQUww", "UCfwHnETOc2DrYnBDPjxzKSA", "UCR1TcyHWcDgR2rL-LQdx2ow"] },
};
// 새 채널 영상에서 늘 빼는 말: 정치, 사건·범죄, 어른용, 낚시성 제목·해외 반응, 실시간
const YT_MIX_BAD = /민주보좌관|민심\s*추적|김혜경|대통령|국회|탄핵|선거|정당|민주당|국민의\s*힘|윤석열|이재명|한동훈|김건희|트럼프|북한|김정은|시진핑|살인|살해|시신|성폭|성범죄|성추행|마약|자살|[1-9]9\s*금|섹스|섹시|야동|노출|해외\s*반응|일본\s*반응|중국\s*반응|외신|국뽕|속보|경악|발칵|실시간|\bLIVE\b|뉴스|NEWS|시사|국방TV|한판승부|서정욱|노조|시위|집회|학생\s*운동|모금|예고편|드라마|영화\s*리뷰|결말/i;
for (const k in YT_KO50) {   // 한국 것만 바꾸고 미국 것은 그대로
  const c = YT_CATS[k], v = YT_KO50[k];
  const put = (name, val) => { const o = c[name]; c[name] = Object.assign({}, o && typeof o === "object" ? o : o !== undefined ? { KR: o, US: o } : {}, { KR: val }); };
  put("show", 50); put("days", v.days); put("keep", v.keep); put("chans", v.chans); put("mix", v.mix); put("perCh", 3); put("minViews", 10000);
  put("searchOnly", true); put("noSearch", true); put("trust", true);
  c.rev = (c.rev || 0) + 2;   // 04:4x 새 채널 거르기 다듬음
}
// ===== 2026-12-31 08:26 사용자: 한국 15개 탭 — 새 영상 먼저, 하루 네 번, 먹방 빼고 "요리·맛집", 새로 넣는 채널은 공식·인증 채널만 =====
//   순서(tier): 3일 안에 올라온 영상(조회수 tier 이상) → 7일 안 → 그 밖 → 오래된 것(old). 묶음 안에서는 총 조회수순 (예전: 총 조회수순만)
//     ⚠ "하루 늘어난 조회수"처럼 새 숫자를 만들어 순서를 정하지 않음 — YouTube API 정책 III.E.4.h (새 지표 만들기 금지)
//   every: 6시간마다 = 7·13·19·1시 (예전: 07·19시 두 번). 인기·게임은 하루 두 번, 뉴스는 3시간마다 그대로. 영어 사이트는 그대로
//   요리·여행·일상: 검색 대신 정해 둔 채널(검색 0번), 최근 14일 먼저 → 모자라면 30일, 한 채널 3개, 조회수 1만 이상. 채널은 한 탭 35곳까지만(요청 50번 한도)
const YT_KO1231 = {
  // 요리·맛집: 육식맨, 만원요리 최씨남매, 마법소년 김셰프, 텐 Ten, 정호영의 오늘도 요리, 김대석 셰프TV, 정육왕, 자취요리신, 딸을 위한 레시피, 야미보이, 맛있겠다 Yummy, 우리집오늘의요리, 쿠킹트리, 셰프호윤, 곰쓰 쉬운 베이킹, 자도르, 공격수셰프, 셰프이원일, 1분요리 뚝딱이형, 성시경(먹을텐데), 심방골주부, 수빙수tv, 푸드킹덤, 영자씨의 부엌, 엄마의손맛, 요리왕비룡, 맛있는 녀석들, 이태리 파브리, 매일맛나, 우리의식탁, 손맛할머니, 영국남자
  food: ["UC0VR2v4TZeGcOrZHnmwbU_Q", "UCrn5CaT8RoeFGpWJdmO4OwA", "UCgwho5LJTUFaZsLmXnt1Mlw", "UC-IfewS80QpiZ1FApsmzvQw", "UCWyjY6ykM58LO5ipzRgIzGA", "UC1g9JaEVLOFGhH8hpaK--Jg",
    "UC1oXmhvYHVI2bApphh3IzuQ", "UCC9pQY_uaBSa0WOpMNJHbEQ", "UC37fRkl_iIjDAr9pf0FFzGA", "UCiiV8stcewhoCNyiErr7GtA", "UCQA89gPDjJ-1M1o9bwdGF-g", "UCA2Aoj5nHJcBukGWLMccK7Q",
    "UCtby6rJtBGgUm-2oD_E7bzw", "UC0x63Jy1Sy63grrf_Pq0WEg", "UCrJ0RPeCjQcwvJJHtpKHHAA", "UCh7eZRa60GaY719mThEuakQ", "UC2IIBYSTMSvJaK2UJzCC06g", "UCDkgqnnsqu3yZFlyoF1J-3g",
    "UC0htUSwcxfSGNfK_5Q28JkA", "UCl23-Cci_SMqyGXE1T_LYUg", "UCMXFSqYCTcB4iIJLwUJaBrQ", "UCIUfR-2qcpWqgAIfZJXOLWA", "UC4BfinFCS1o6t1tAsl0RVWQ", "UC2gasvQVxOdRht9ykwhxwjw",
    "UCKrhyP3raTJQ38m-US2uMjg", "UCcNUpInQt1tI3JC_oTPQ20w", "UCsOW9TPy2TKkqCchUHL04Fg", "UCza_sEjIhb1yhvVZEdEl6gA", "UCFiYPUhUzLKoi-cZ0AwpjLA", "UCStb6xqP228XXUykrrY-_CQ",
    "UCM8I0fLEuue4wvyk19EVBwA", "UCg-p3lQIqmhh7gHpyaOmOiQ"],
  // 여행: 곽튜브, 꾸준, 상가의 안녕히살아보기, 폭간트, 노마드션, 마인드씨피알, 여행가 제이, 박엥겍, 나강, 레온 트래블, 송숲, 채코제, 진짜하늬, 대노, 한란, 찬고리, 정세월드, 유랑쓰, 삭휘, 손놈, 산타는 JSun, 웅진 고웨이, 우석구석, 안수지의 여행의 발견, 3분여행, 빠니보틀, 원지의하루, 캡틴따거, 희철리즘, 또 떠나는 남자, 서재로36, 잰잰바리, 산 속에 백만송희, 센님
  travel: ["UClRNDVO8093rmRTtLe4GEPw", "UCxgeEPgtd5Aw7HgoEUXCauA", "UC69z_1ZtKQjG5fa-_sKBBfg", "UCszldUWUiNaoDoiEZP7uWgA", "UCfCOEG2kjX_x4KAdWX-YUcA", "UCiZ-lRcGWAPRTZE1G88gTqQ",
    "UCxU8QX7IRRIW0VLuoWWoxbw", "UCg--FZ6wRtwu3f-8uRLCfOg", "UCisYbbOKLN32oQ-lLJcBabA", "UCiV-CHAWj80mFAOQNTeFPPg", "UC2CjODHrJfDAoiT6zoNndYQ", "UCaoqDZPllYXLAH_5OBRLLrw",
    "UCtkO3Stab5a1ujE1dObRKrQ", "UCKRATzeBzRTT6Y1VTHo_Fsw", "UCjcPokLGcFNZfzkQtY6m7Wg", "UCPyAhZQuHbEVlyX6LfBun4A", "UCcjMv4XvmxMJVVb9VmnCk_w", "UCnVEtY_GfM7meN1-pyl7E7A",
    "UC8odT0sUbYikh39OSoarmVg", "UC1OA0PWgSL3boEj-bkbnj1A", "UCjygT0zzx9LVABLqfiDnCYQ", "UC45m6W8hWEHheoncfd55nuA", "UCE9Xhg7ouxgk3o0gwUeStrg", "UCV8LP6-H0jouKE8a1AHwm-w",
    "UCeSwwoKsA7l3DXlhly0U67g", "UCNhofiqfw5nl-NeDJkXtPvw", "UC9gxOp_-R78phMHmv2bW_sg", "UCt_7uH4Igz0T_K3Qzbs1Wig", "UCwjMQYL9vgbqGzxYW6dVhTw", "UCldwUablgk8KPcFPQlKnB-w",
    "UCf-k_BU6RbS42L7MJXzovaA", "UCSxhYq6K0mxF24SmMGeNNQA", "UCwc5yW-HBQrYnkPEI8kRl8w", "UCd1Wpsy9DpP521nPlRLq0PA"],
  // 일상: 걍밍경, 다나나, 오눅, 박막례 할머니, 리쥬라이크, 밉지않은 관종언니, 빵먹다살찐떡, 더브라이언, 프응TV, 국가비, 꼬꼬PD가족, 동갑내기영농일기, 이과장, 백지영, 소유기, 홍쓴TV, 동네친구 강나미, 리틀타네, 순자엄마, 주라의 독일로그, 꿀주부, 오르막길, 유유타이거, 마님파이브, 로하, 미셸, 옆집 부부 서현철 정재은, 미란이네 알렉스, 뉴시가, 라오스 오지마을 한국인, 우유커플, 시골쥐의 도시생활, 피글로그, 어또니, 조은fine
  daily: ["UCfqVrM2cvwxG3-EvxbsN0KQ", "UC4MfUqhvA1LxpxE-67sJGbw", "UC3qZ64dp-kyHwCygqZdTp1w", "UCN8CPzwkYiDVLZlgD4JQgJQ", "UCYDyvqaGX6WxH77N04sj6mg", "UCtkRVaUSpkuhqdKv39oBXKA",
    "UCx-cKLK2mSsstFZGFjbCraA", "UCOe9T7ymLLB16IROjlXT3yQ", "UCLJNGmEfcuugzEjLyZ6mKKw", "UC47HAkQ6oZ-Hf5SVBGdvP6g", "UCfugxK22rRKUWMtgYNTvzog", "UChCSSA1AojT_Cj3MH6-aGcg",
    "UCtfriFvIe5gIe8wRWb8UTMg", "UCIn1p2ZbhOo8fyZp1S60uGg", "UCs29NQY8SdvtjhxYxvy3Grg", "UC2E-9AQ-kwOFlvvXLfY6V8Q", "UCrAhzG4rf642oTUCpdyo5Vw", "UC9rKYV3KAFMkPc6Ft8YejzA",
    "UC2tbZfs11e-5MND58_jfDCA", "UCY0pZFBagHDdQ3LeUzb9IdA", "UCg_xrQ9KMN7wL4moBwuxZWw", "UCGloQUvVcQ5UNMcpmyhkW_Q", "UCa3XfT_AccZCELBLC913oEg", "UC_JsleTUh1GzJp8yruqThUQ",
    "UCrRn4Vat9iyUGtl6jPjG3IA", "UCh1RA2hhqVwzvgkB3FT8ZJQ", "UCQavsbwU3krkbprqMtXpnvg", "UC1EKX3hoSaLePbyhg8ooovQ", "UC8W1G6KxaibtDVlSjztBDKg", "UCHhHthKmdBnpB5uwSW6h18g",
    "UCVgmjMddxHEF5VE3MUY_P0g", "UCimq5GQ-7Cg9VmV0q0KOY3A", "UCwdZgECLGRyHszZemaxgXJA", "UCR_uEayWNkzxak_Dx0K-F3w", "UCZN8KXIefDEhkuK8KRgAqhA"],
  // 집·살림에 더함: 가전주부, 알마공방, 검은별 공작소, 식물집사독일카씨, 텃밭연구소, 인테리언니 백예진, 천재소녀 KitchenStory
  diy: ["UC5aNQ65ADb02zEJxzb_zmYQ", "UCpQJe5sDpeSPmBCXeDXD0ew", "UCe3WAJnByFbaJ78TcFDe2cg", "UCdyEK5ImzxZl0Bbnqwq-MzQ", "UCwXUNmolwUE8K1Gy5WKYq1A", "UCAvMbWfQGpK05wUDP0dukRw",
    "UCYPD-uRGTj9gvz5Ng_Uyfaw"],
  // 차박에 더함: 뚝지, 도토리TV, 오지브로, 조조캠핑, 기쟁니캠핑, 토리 캠핑, 민지영TV, 사랑애
  camp: ["UCRZA4WlfUNWRUEW7oA81ZvQ", "UCWlwaqMam9GueCmnwT1VYDA", "UCBceEfaJXaaBeBT-uttLzkA", "UCw5X6yzXwIcaSzJAQsL69Ug", "UCrvFGTw3NYCRyzYWAnf7UmQ", "UCcGJn-y2HfUmt6fZFyC-oWw",
    "UC5UK2NKBrhi_Szk2J7QVUmQ", "UCQjvIEhwboMIE1IPSVIQv1A"],
  // 코미디에 더함: 김해준, 웃기시네, 웃소, 유병재, 조재원, 엄지렐라, 계그우먼들, 이용진 유튜브, 파뿌리
  comedy: ["UCPwGQuQiIqvUTfa_OKZL7qQ", "UCdlr0rVI5wXFAKifpPm6JPA", "UCmzMtXrJgfCqA0rfhz8_P4A", "UCHw9p667e9l0qoYfY8calaA", "UC2o_y872S6YvaO1K8EYnoxg", "UCLXafJ8yYXeUN_eHai-6Pgw",
    "UCTeZRYQqm3F31FhqbFNGERw", "UC9z71YRH2n8fT7cLB1YS5iA", "UClzB2iZ5jPoTNz0S-QU6Wiw"],
  // 반려동물에 더함: 말하는동물원 뿌빠TV, K-아빠 이강태, 비마이펫, 속삭이는몽자, 고양이탐정, MochaMilk, 윤샘의 마이펫상담소
  pets: ["UCZ7doeBcNloN5tJySQtcQCQ", "UCVvPi6vztLioOiuEg5JYavw", "UClljZ2pw3YZFVGq6EQgJVyQ", "UCzjDgV-G8_J-iRbkYktqyGQ", "UC0zVOxvxiFlvelR59C_sUzQ", "UCnjyiWHGEyww-p8QYSftx2A",
    "UCckoQzWfBa5l3EK9AcCpAhw"],
  // 운동·건강에 더함: Allblanc TV, 제이제이살롱드핏, 요가소년, 한스, 이상대 중년홈트, 빵느, 엄마TV, SKK 스트레칭&발레, 지니코치
  fit: ["UCq7bR6RxqqOx8cptc1-0AVQ", "UCUsfRCHj5U1wAJEJiQpPLPw", "UCkTRKCuFrRiXQm_gMG1uDvg", "UCNIam-lUt69PyGWFDRYUuzA", "UCokhKITywla4LgvmkjAHhVQ", "UCRrZ5RYIalHLiHq5ftzxM6A",
    "UC_WKnI3SagAHx3Z0ApjTo3Q", "UC0Aokpe77xgbhZ-d3PV-Qaw", "UCQqEWSmdf0970sOmG4GIHbw"]
};
{
  const kr = (c, name, val) => { const o = c[name]; c[name] = Object.assign({}, o && typeof o === "object" ? o : o !== undefined ? { KR: o, US: o } : {}, { KR: val }); };
  for (const k of ["food", "travel", "daily"]) {
    const c = YT_CATS[k];
    kr(c, "chans", YT_KO1231[k]); kr(c, "searchOnly", true); kr(c, "noSearch", true); kr(c, "days", 14); kr(c, "keep", 30); kr(c, "perCh", 3); kr(c, "minViews", 10000);
  }
  delete YT_CATS.travel.split;   // 정해 둔 여행 채널이라 제목에 여행 말이 없어도 됨 (일상 탭은 여행 영상을 계속 뺌)
  for (const k of ["diy", "camp", "comedy", "pets", "fit"]) kr(YT_CATS[k], "chans", YT_CATS[k].chans.KR.concat(YT_KO1231[k]));
  for (const k of ["ent", "travel", "camp", "sports", "food", "pets", "tech", "learn", "autos", "fit", "daily", "movie", "comedy", "diy", "docu"]) {
    const c = YT_CATS[k];
    kr(c, "every", 6); kr(c, "tier", k === "daily" ? 10000 : 30000);
    c.rev = (c.rev || 0) + 1;
  }
  // 한국 요리·맛집: 먹방, 노래, 병이 낫는다는 말 빼기 / 여행: 어른용·범죄 빼기
  YT_CATS.food.badKR = /먹방|mukbang|먹\s*방송|리얼\s*사운드|eating\s*(?:sound|show)|\basmr\b|푸파|푸드\s*파이|폭식|부를텐데|노래|live\s*clip|\bMV\b|\d+회\s*예고|염증|통증|당뇨|혈당|고혈압|혈압|혈관|(?<![가-힣])암(?![가-힣])|암\s*(?:환자|극복|예방|세포)|치매|완치|명약|병원도|의사가|한의사|약사가|다이어트\s*약|대통령|국회|정치|탄핵/i;
  YT_CATS.daily.badKR = /먹방|mukbang|메들리/i;
  YT_CATS.fit.badKR = /마인크래프트|서바이벌|경쟁전|게임|필름\s*찢/i;   // 운동 채널이 올린 게임·영화 이야기
  YT_CATS.camp.badKR = /(?:성|ㅅ)\s*폭력|성폭|성추행|살인|시신/i;
  YT_CATS.travel.badKR = /유흥|성매매|매춘|마약|밤\s*문화|헌팅|란제리|비키니|섹시|섹스|성\s*전환|[1-9]9\s*금|대통령|국회|탄핵|선거/i;
}
// British 두 탭에서 빼는 제목: 정치, 범죄·학대, 선정적인 말·욕설, 예고편, 몇 시간짜리 이어 보기
// 12-26 19:40 사용자: 영어 사이트 "Canada" 탭 = 캐나다 채널의 영상만, 조회수순 50개 (19:29의 캐나다 인기 목록은 50개 중 28개가 미국 Trending과 겹쳐서 바꿈). 검색 0번
//   최근 14일 먼저 → 모자라면 30일, 한 채널 4개, 조회수 1만 이상. 채널은 34곳까지만(목록 34 + 자세히 16 = 요청 50번 한도). from: 미국·캐나다 두 나라에서 다 볼 수 있는 것만
YT_CATS.canada = { show: { US: 50 }, rev: 2, cid: "", from: "CA", fr: true, searchOnly: true, noSearch: { US: true, KR: true }, days: 14, keep: { US: 30 }, perCh: { US: 4 }, minViews: { US: 10000 }, noKids: true,
  chans: { US: [
    // 방송: CBC, CBC Comedy, CBC Docs, Dragons' Den, Citytv, Canada's Got Talent, Just For Laughs, Just For Laughs Gags, Etalk, Sportsnet, TSN, BarDown, The Weather Network, TVO Docs
    "UC5ujvySyX2svDmsle_--dpA", "UC5YhuszBwBRv783fd5hAHaQ", "UCsEbwT3FHpAey6prlu7tNhw", "UCKhnO0d-3wMFc1xx5zQWdcg", "UC3fAY1SwSXZUOzLECoXhthA",
    "UCOtR7QEHj32VrfbvhKr9FlA", "UCqq3PZwp8Ob8_jN0esCunIw", "UCpsSadsgX_Qk9i6i_bJoUwQ", "UCBwCGrxCEdbAGO-QCrQzS4A", "UCVhibwHk4WKw4leUt6JfRLg",
    "UC--i2rV5NCxiEIPefr3l-zQ", "UCYH-aMSBmy7jdcoJyqFmS5A", "UClQK9j4uUAnrZamq1_FhtcQ", "UCerKNh8xgFXstLdgVlikaxQ",
    // 유튜버: Linus Tech Tips, Hacksmith, Unbox Therapy, AsapSCIENCE, Typical Gamer, WatchMojo, Ryan George, Pitch Meeting, You Suck At Cooking, The Icing Artist, Glen And Friends Cooking, DownieLive, Steve Wallis, My Self Reliance, Throttle House, TheStraightPipes, Jeff Nippard, Will Tennyson, Kurtis Conner, RMTransit
    "UCXuqSBlHAE6Xw-yeJA0Tunw", "UCjgpFI5dU-D1-kh9H1muoxQ", "UCsTcErHg8oDvUnTzoqsYeNw", "UCC552Sd-3nyi_tk2BudLUzA", "UC2wKfjlioOCLP4xQMOWNcgg",
    "UCaWd5_7JhbQBe4dknZhsHJg", "UCh9IfI45mmk59eDvSWtuuhQ", "UC9Kq-yEt1iYsbUzNOoIRK0g", "UCekQr9znsk2vWxBo3YiLq2w", "UC500_29hTGKAj6GBmSoMiBw",
    "UCsU15yvILBmnHPeAf4SFVaQ", "UCvjJzc-UcTv2P5LR6NGP2lg", "UCSnqXeK94-iNmwqGO__eJ5g", "UCIMXKin1fXXCeq2UJePJEog", "UCyXiDU5qjfOPxgOPeFWGwKw",
    "UC86SBFIAgnYL3ll2ZDgmsuA", "UC68TLK0mAEzUyHx5x5k-S1Q", "UCB2wtYpfbCpYDc5TeTwuqFA", "UC7zsxKqd5MicTf4VhS9Y74g", "UCf4iKXL_SJQ5d0qsKkboRRQ"] } };
YT_CATS.canada.badUS = YT_CATS.brit1.badUS = YT_CATS.brit2.badUS = /\b(?:trump|biden|putin|epstein|gaza|israel|trudeau|carney|poilievre|parti\s+qu[eé]b[eé]cois|starmer|farage|sunak|badenoch|reform\s+uk|labour|tor(?:y|ies)|brexit|prime\s+minister|parliament|downing\s+street|elections?|politic\w*|immigration|migrants?)\b|\b(?:murder(?:s|ed|er|ers)?|killers?|rap(?:e|ed|ist)|paedophile|pedophile|suicide|terrorists?|domestic\s+abuse|sexual\s+abuse)\b|\bsex(?:y|ual|ually)?\b|\bnud(?:e|es|ity)\b|\bnaked\b|porn|strippers?|strip\s+club|onlyfans|erotic|orgasm|\bpenis|vagina|\bboobs?\b|f[*u][*c]k|\bsh[*i]t|\bbitch|\bwank|\btrailer\b|coming\s+soon|marathon|\b\d+\s*hours?\s+of\b|24\/7/i;
YT_CATS.travel.badCh = YT_CATS.daily.badCh;   // 12-23 08:34: 여행 탭에서도 아이돌·소속사 채널은 뺌
// ===== 2026-12-31 17:11 사용자: 영어 사이트도 한국어와 똑같이 — 새 영상 먼저(tier), 6시간마다(미국 동부 7·13·19·1시), 먹방 빼기, 인증 채널 =====
//   음식·여행·일상·캠핑·반려동물·자동차: 검색 대신 정해 둔 인증 채널(14일 → 30일, 1만 이상), 50위까지 (예전 30위, 일상은 50위). 채널은 한 탭 35곳까지만
//   스포츠·과학·지식은 받는 곳 그대로(같은 검색은 하루 한 번만 해서 자주 받아도 검색 횟수는 안 늘어남). 인기·게임·뉴스는 그대로
const YT_US1231 = {
  // Nick DiGiovanni, Joshua Weissman, Best Ever Food Review Show, More Best Ever Food Review Show, Max the Meat Guy, Sous Vide Everything, Mythical Kitchen, Mark Wiens, Guga, Guga Foods, Allrecipes, Bon Appétit, Andy Cooks, Gary Eats, Harrison Webb, The Food Ranger, Strictly Dumpling, Meat Church BBQ, Danny vs Food, Eater, NYT Cooking, Chef Jean-Pierre, America's Test Kitchen, Bradley on a Budget, Tasty, Vincenzo's Plate, BBQ Pit Boys, Kosmo's Q, Food Network, Ballistic BBQ, The Try Guys
  food: ["UCMyOj6fhvKFMjxUCp3b_3gA", "UChBEbMKI1eCcejTtmI32UEw", "UCcAd5Np7fO8SeejB1FVKcYw", "UCXw1ddyrUmib3zmCmvSI1ow", "UC_pT_Iz6XjuM-eMTlXghdfw", "UCpFuaxD-0PKLolFR3gWhrMw",
    "UCXGR70CkW_pXb8n52LzCCRw", "UCyEd6QBSgat5kkC6svyjudA", "UCnB5HTIi44wDBD56KeT2hNA", "UCfE5Cz44GlZVyoaYTHJbuZw", "UC4tAgeVdaNB5vD_mBoxg50w", "UCbpMy0Fg74eXXkvxJrtEn3w",
    "UCqNkn5PNeSqbQTAR5RP-L-Q", "UC0NBsFubVfkZNnj37i-8dBA", "UCDFwzav9y6jSFwZDr5EPHuA", "UCiAq_SU0ED1C6vWFMnw8Ekg", "UCXOKEdfOFxsHO_-Su3K8SHg", "UCPjkdaqksNWgA63aZfQ2bAQ",
    "UCIc6NI9aacIzAdFdiA322Kw", "UCRzPUBhXUZHclB7B5bURFXw", "UC1rIOwTqDuWkFj87HZYRFOg", "UCLGNeElk4sNgzUrZr0c9krA", "UCxAS_aK7sS2x_bqnlJHDSHw", "UC4_aeHO9Et1h3rEpQAtMAPw",
    "UCJFp8uSYCjXOMnkUyb3CQ3Q", "UCcsSowAamCLJv-xeF9geXoA", "UCjrL1ugI6xGqQ7VEyV6aRAg", "UCKM58KE553jfeyhc4MawHVQ", "UC8Y-jrV8oR3s2Ix4viDkZtA", "UCxqg1-LTxBXZBPp39SE_Kjw",
    "UCpi8TJfiA4lKGkaXs__YdBA"],
  // Drew Binsky, Trek Trendy, Simon Wilson, Kara and Nate, Itchy Boots, Solo Solo Travel, Emma Cruises, Sailing La Vagabonde, Kuga's Travel, Hannah Ricketts, Simply Aviation, Solo Travel Japan, Josh Cahill, Lord Spoda, Backpacker Ben, Nonstop Dan, Cruise With Ben and David, The Endless Adventure, Wingin' It!, The Bucket List Family, Jack Aynsley, DFBGuide, Karl Watson, Luxury Travel Expert, Simply Railway, Daily Drop, JoJo's World, Rick Steves' Europe, Abroad in Japan, Ryan Walker, Motorcycle Adventures
  travel: ["UC0Ize0RLIbGdH5x4wI45G-A", "UC50xPFPma-nCS5GZpAFukpQ", "UCQCrKxBj5Id79syQEsY2Qxg", "UC4ijq8Cg-8zQKx8OH12dUSw", "UCEIs9nkveW9WmYtsOcJBwTg", "UCtKSBH_lkYBMtTf4QS8YDAQ",
    "UCu4C8c3h9SKdkxnOwIAiHeA", "UCZdQjaSoLjIzFnWsDQOv4ww", "UCDa5_HJ3qPkDtbRmdlqBD3g", "UCwn6xfCxYdajIejf7O-kMIw", "UCEF-9XhkdyFY0hMRUkmxXfQ", "UC-CWBoT-r7VijIr8YZTtzxA",
    "UCJmkopWuQxI9U0NQaOcl68Q", "UC_bOcLgDdfE1whPDIwx3M_g", "UC7McxlM5qJVjqLBRYcHyylg", "UCrLe85KbtkqnnSnIVc-KLjA", "UCGh9zg0zvyF3GqHeR4WR3Xg", "UCEDrRCC0qRtPd5-sSa1hajw",
    "UCzuKzSNb8hGV9DsqIBUb79w", "UCuAHfJyWROB4XRReS43EWUw", "UCe4gm8VLGL8BLvv_bgiN04g", "UCnpWedLQdHpZqhgTLdB9Yyg", "UCoH34ICdyyRO9C88UJOEvow", "UCYxsXxbjJO1YYa9yQ3lKC8w",
    "UCSs7KkoAH1hZ08mUIndnRZQ", "UCneNuMawbfqgXCew2EdZMcQ", "UCkUZ2zbi-NvTM2fLKC8xeEA", "UCchgIh8Tc4sTmBfnMQ5pDdg", "UCHL9bfHTxCMi-7vfxQ-AYtg", "UCOYMhBR9_wKh-zkXPQ8W1cw",
    "UC0NfCCms5KosfsdbYQunFEQ"],
  // Michelle Choi, Erika Diane, Sydney Serena, Yoora Jung, Mother The Mountain Farm, Life of Tom, Homesteading with the Zimmermans, Hannah's Happy Home, Scandish Home, Grace's Room, Rose & Anzai, RemLife, AlishaMarieVlogs, Hayley LeBlanc, Jenn Im, Kelsey Kreppel, Jules LeBlanc, Brooklyn and Bailey, Thehella, adriana noriega, Ballerina Farm, Justin Rhodes, Forever Family Vlogs, Life in Japan, Dougherty Dozen, Country Life, International Couple, millie liao, Our Cottage Life
  daily: ["UCqJODva8CJ_JTbi5ssC2L-g", "UCiU62OZdeYaOWzryECkxROA", "UCWI1AJmkMm_sbTX_Ps8gQAw", "UCeGUqJFEuNCiECPrHMup3tg", "UC11-LdZRubZwoVid03rJv6A", "UCFYs3KYHDPoZfwGv0A4sYGQ",
    "UCvoLCarfMRzuq-dLXeuohuw", "UC1STjuGMAzbdmv0YRyAkl1w", "UCai8DYzqppNo4ifXC-DvebA", "UCPT67XCadQ8UO_Jl8lLzm8Q", "UCsVKn32MwIVd9cPa6Yo1ztg", "UCXLnGIevWGWK2dPDcvM5-CA",
    "UCF1Q_zp3Eh3nuEHvMbdKkqg", "UCXv4jJtbY_3w9Ppd_WYn1yA", "UCgWfS_47YPVbKx5EK4FLm4A", "UCZym84-cGUKAf1T2isIIXvw", "UCuQ9PbS08dQJNWfwjQE-Fnw", "UC6QWhGQqf0YDYdRb0n6ojWw",
    "UCn7DhCaSofxl9dVC985Tp-g", "UC7chA7fkFm_rD9vt3_RgnjQ", "UCFPHQpoMgjUSoiQskdJeT_A", "UCOSGEokQQcdAVFuL_Aq8dlg", "UCCavka0AbNklF4cqfaiwqEA", "UC5UZv9eYDlE4YJviQmWroJw",
    "UCWaDeMpczr21BN6YFnxcZEA", "UCB_ywKcrsT89DV6Kf5GQ65Q", "UCUX1V5UNWP1RUkhLewe77ZQ", "UCP1ethGXE7MD8B9MuVJ35ew", "UCRWHI6_4O4M8T-HV1aGZWQw"],
  // Kirin Camp, RYUCAMP, All The Gear, Botanik Bushcraft, Wargeh Bushcraft, Barely Camping, Mav, Trent The Traveler, Ovens Rocky Mountain Bushcraft, Bushcraft improvisation, Nikki Delventhal, Wild RV Life, Truck House Life, yoyo camp, Hari Kristiyanto, Dan Becker, Serkan Bilgin, TheOutdoorGearReview, Carolyn's RV Life, thruhikers, Expedition Overland, New Jersey Outdoor Adventures, Scarlet & Seth
  camp: ["UC4zNtKX3XTplYQWNFPorvXQ", "UC4VoaWbC9pYxGCawDknpSXQ", "UCSwl4SnA68L8iDfj5gBf-yA", "UCn1Phyl0KQc3fa6TZBZXkFg", "UCDPur85jcUFEiy-NH-vnr_w", "UCws7Cb7VJ78PszZiBoGOC8Q",
    "UCL_BZpt0J9Kqwy6YPWr30ow", "UCLGOiIudM7bGHXM652Pat7w", "UC4jxd-47X7mnekLfxbsAuew", "UCI9zpG0EGiiMLmaHtQxeyYw", "UC0Xuyhv0xzZVYqkd_2oEh9A", "UC54BGutpqXAFs-KVkiSlqrA",
    "UCyfg9nFSHL82SWVWN3YUe2w", "UC3M_fgqX8UcUtt9MLyS9xdw", "UCMHhIP41HdTlt9Mwk7ztnhQ", "UCq0VNPiFtr3ihDewjtkZXBQ", "UCd8lL43X487ab1Buh5D6xmw", "UCpmbA7yNOl7aTj_ffkaWWag",
    "UCfqr5I-0RKK8Ha1PeKi0_ig", "UCr42E8wfWx1H9RMw8g7Lg_A", "UCiyiTqpss-ihtLHz-juFxIQ", "UCZ4P6JaFzImeSWPAr3gGGCQ", "UCZiRzGOlxC_flHL_rL-KuOg"],
  // Snake Discovery, Clint's Reptiles, KeepingFishSimple, This is Bailey, MD Fish Tanks, Dog Rescue Shelter Serbia, Harlow Luna White, The Dodo, North Yuki Husky, Gone to the Snow Dogs, American Standard Dog Training, milperthusky, The Dog House, Fish For Thought, Tom Davis, Brian Barczyk, Wickens Wicked Reptiles, K'eyush, Rescue Vet
  pets: ["UCnIrLy19cFV50Eai8Xj-ArA", "UCH18915fTE6yZzKrqdea8RQ", "UC0NNhBi_BtmQEqepooFeteQ", "UCWTgK00SCKKNgpbsAgqzUxw", "UC3uQXzXSPspf2LoGdtYGiHw", "UC0JH7Pdkk7JNZtCXd2YjP9g",
    "UCkwXupRgX4zOyqMHKRIBOww", "UCINb0wqPz-A0dV9nARjJlOQ", "UCI4kRDlYe8OAZyfUFzVBFrA", "UCKTaE3ie9ZyTSQnBrAUzDYg", "UCsNwY5081s0_yMizGdflaHQ", "UCrdt0afUIkvx_afZV4CUiHg",
    "UCBzXy4haMRl-YOhXe-YPxWA", "UC7FGRFoYxaTk5CTQ4WTtJOg", "UC-TFajjG5CMAmUrJG1ONtKQ", "UC4zS1wbO81p59CxKL7CQAcA", "UC19hUEoB8Txu5E28tkg4PQA", "UC_9EXcw4PlVlaklxx12cDqA",
    "UCTuuxnIdKylqYhhNAcCJ8qA"],
  // BigTime, WD Detailing, Matt's Off Road Recovery, Donut, Officially Gassed, Doug DeMuro, Real Mechanic Stuff, Hagerty, The Detail Geek, Royalty Auto Service, Edmunds, Rainman Ray's Repairs, High Peak Autos, Vermijl, Electrifying, The Fast Lane Truck, Autogefühl, Cars & Bids, Tino Car Care, Regular Car Reviews, MotorTrend, Out of Spec Reviews, TFLoffroad, MyClassicCarTV, Driven Car Reviews, Visual Car Reviews, Supercar Ron
  autos: ["UCxpbaAGBv4zrRJx_AjGdVLA", "UCfP224f7wOyuEtoTh80cNkQ", "UCwdVOry0oNF9WIe_3uCfz9Q", "UCL6JmiMXKoXS6bpP1D3bk8g", "UCd-uUDcz6syV0f2fR3l0u8w", "UCsqjHFMB_JYTaEnf_vmTNqg",
    "UC_I2tZMUZTs6z6przhH32hA", "UCLgEVx4mzk3T3mzgbKG54Eg", "UCAQHQEO4QpI5dXtr3vLoFCg", "UCbcbQxSJiu0KYMPoIq88aRA", "UCF8e8zKZ_yk7cL9DvvWGSEw", "UC7qMMY6UJHpNakTDMz6vVXQ",
    "UCbWncaJZ7ynkv28k1wlpFsw", "UCAt9-UrxTZqF2vbsp1A9UEA", "UC29JbxEwr7q5bP7ANJMSqAg", "UCO-85LYfB61OP4SRAgpfncw", "UCG0__4AhnoCWRH7TPO0PQyg", "UCG72WbiCvdB6JKU-3YRP8Kg",
    "UCASZsmTeVdYZiPm3omEImbQ", "UCo1pShh6dtg-T_ZZkgi_JDQ", "UCsAegdhiYLEoaFGuJFVrqFQ", "UCVRZKu68-4tQIk7_3CJ_wKA", "UCDYoRaOBygvmVdRqne0XG2A", "UC2ggrxKhqgTRx7We9vjQRCQ",
    "UC1IgG6xenmhLqJmUsyPfP7g", "UCJuTm2f-4QHF-W34sDA0ddg", "UCBHP0ELb5dgg2B3zlmB6QgA"],
  // Living Big In A Tiny House, Belgrave Villa Renovation, Clutterbug, Caroline Winkler, Mr. Kate, Nick Lewis, Reynard Lowell
  diy: ["UCoNTMWgGuXtGPLv9UeJZwBw", "UCKUIPcAsg6zlG_qCMucq3AA", "UC_ldgDzMaFzAEHEnIjSlWoA", "UC8JOgFXp-I3YV6dsKqqQdUw", "UCDVPcEbVLQgLZX0Rt6jo34A", "UCnjhet_jt-oijILXoOzCZjg",
    "UC7dR3zb454qbmuzTR2_ABhQ"]
};
{
  const us = (c, name, val) => { const o = c[name]; c[name] = Object.assign({}, o && typeof o === "object" ? o : o !== undefined ? { KR: o, US: o } : {}, { US: val }); };
  for (const k of ["food", "travel", "daily", "camp", "pets", "autos"]) {
    const c = YT_CATS[k];
    us(c, "chans", YT_US1231[k]); us(c, "searchOnly", true); us(c, "noSearch", true); us(c, "days", 14); us(c, "keep", 30);
    us(c, "perCh", k === "pets" ? 4 : 3); us(c, "minViews", 10000); us(c, "show", 50);
  }
  us(YT_CATS.diy, "chans", YT_CATS.diy.chans.US.concat(YT_US1231.diy));
  for (const k of ["ent", "travel", "camp", "sports", "food", "pets", "tech", "learn", "autos", "fit", "daily", "movie", "comedy", "diy", "canada", "brit1", "brit2"]) {
    const c = YT_CATS[k];
    us(c, "every", 6); us(c, "tier", k === "daily" ? 10000 : 30000);
    c.rev = (c.rev || 0) + 1;
  }
  // 음식: 먹방·병이 낫는다는 말 / 여행: 정치·범죄·선정적인 말 / 일상: 게임·선정적인 말
  YT_CATS.food.badUS = /mukbang|\basmr\b|eating\s+(?:show|sounds?)|\b(?:cures?|cured|diabetes|cancer|blood\s+(?:sugar|pressure)|detox|weight\s+loss)\b|f[*u][*c]k|\bsex/i;
  YT_CATS.travel.badUS = YT_CATS.brit1.badUS;
  YT_CATS.daily.badUS = /\broblox\b|minecraft|fortnite|\bgta\b|gameplay|among\s+us|mukbang|\bsex(?:y|ual)?\b|\bkiss(?:ed|ing)?\b|\bprank|f[*u][*c]k|\bsh[*i]t\b|pregnancy\s+test|trump|biden/i;
}
// 12-23 08:39 사용자: 여행·일상 브이로그에 같은 영상이 안 나오게 (한국) — 여행 말이 있으면 여행에만, 없는 일상·브이로그는 일상에만
const YT_TRIP = /여행(?!\s*가기\s*전)|\d+\s*박|출장|배낭|호캉스/;
const YT_TRIP_CITY = /오사카|도쿄|교토|후쿠오카|삿포로|오키나와|대마도|이시가키|제주도|홍콩|타이베이|방콕|다낭|나트랑|호찌민|호치민|하노이|싱가포르|시드니|(?<![가-힣])파리(?![가-힣])|런던|뉴욕|상하이|하와이|푸꾸옥|치앙마이|마카오/;
const YT_LIVING = /일상|주부|살이|며느리|이민|새댁/;   // 그 도시에 사는 사람 이야기는 일상
function ytTrip(s) { return YT_TRIP.test(s) || (YT_TRIP_CITY.test(s) && !YT_LIVING.test(s)); }
const YT_SHOW = 30, YT_THIN = 20, YT_VER = 10, YT_FAIL_SEC = 600, YT_MIN_SEC = 180;   // 3분(180초) 이하 영상은 뺌 (YT_CATS에 minSec 있으면 그 초 이상)
// 분야 하나만 규칙이 바뀌면 그 분야의 rev만 올림 → 그 탭만 새로 받음 (YT_VER는 모든 탭)
function ytVer(cat) { const r = (YT_CATS[cat] || {}).rev; return r ? YT_VER + "." + r : YT_VER; }
const YT_SHORTS = /#\s*shorts?(?![a-z])|#\s*쇼츠|^\s*(?:shorts?|쇼츠)\s*$/i;
// 제목·태그: AI 이야기 자체도 뺌 / 설명: 만들 때 AI를 썼다는 말만 봄 (설명엔 상관없는 AI 낱말이 흔해서)
const YT_AI_TITLE = /(^|[^a-z0-9])a\.?i([^a-z0-9]|$)|인공\s*지능|생성형|챗\s*gpt|chat\s*gpt|gpt-?\d|미드저니|midjourney|(^|[^a-z])sora([^a-z]|$)|suno|딥페이크|deep\s*fake|stable\s*diffusion|runway\s*(gen|ml)|kling|hailuo|(^|[^a-z])veo\s*\d|ai\s*(커버|노래|영상|그림|아트|이미지|생성|배우|아이돌|가수|더빙)|ai[-\s]?generated|generated\s+(by|with)\s+ai|made\s+(by|with)\s+ai/i;
const YT_AI_DESC = /ai[-\s]?generated|generated\s+(by|with|using)\s+ai|made\s+(by|with|using)\s+ai|created\s+(by|with|using)\s+ai|ai\s*로\s*(만든|제작|생성)|인공\s*지능\s*으로\s*(만든|제작|생성)|생성형\s*ai|midjourney|미드저니|(^|[^a-z])sora([^a-z]|$)|suno\s*ai|stable\s*diffusion|runway\s*(gen|ml)|kling\s*ai|hailuo|(^|[^a-z])veo\s*\d|text[-\s]to[-\s]video|deep\s*fake|딥페이크/i;
// 12-21 17:04 사용자: 예능·스포츠·뉴스는 방송사·언론사·리그 등 공식 채널 영상만 (재업로드·개인 논평 채널 빼기)
// 채널 이름으로 판단 (API가 인증 배지를 안 알려 줘서). 영문은 낱말 경계로, 한글은 들어 있으면
const YT_OFFICIAL = {
  KR: {
    news: ["kbs", "mbc", "sbs", "jtbc", "ytn", "mbn", "채널a", "channel a", "tv조선", "tvchosun", "tv chosun", "연합뉴스", "yonhap", "obs", "cbs", "ebs", "뉴스1", "뉴시스", "newsis", "한겨레", "조선일보", "중앙일보", "동아일보", "경향", "한국일보", "국민일보", "서울신문", "세계일보", "문화일보", "매일경제", "한국경제", "한경", "머니투데이", "헤럴드", "이데일리", "아시아경제", "kbc", "knn", "tjb", "jtv", "g1", "kctv", "jibs", "cjb", "ubc", "tbc"],
    ent: ["kbs", "mbc", "sbs", "jtbc", "tvn", "ena", "mnet", "뜬뜬", "ddeunddeun", "채널십오야", "채널a", "channel a", "mbn", "tv조선", "tvchosun", "tv chosun", "ebs", "netflix", "넷플릭스", "tving", "티빙", "쿠팡플레이", "coupang play", "disney", "디즈니", "wavve", "웨이브", "디글", "diggle", "스브스", "엠뚜루마뚜루", "14f", "오분순삭", "문명특급", "달라스튜디오", "sbs entertainment", "kbs entertain", "kbs world"],
    sports: ["kbo", "k리그", "k league", "kleague", "kbl", "wkbl", "kovo", "spotv", "tvn sports", "쿠팡플레이 스포츠", "coupang play sports", "kbs sports", "kbsn", "mbc sports", "mbc스포츠", "sbs sports", "sbs스포츠", "jtbc golf", "jtbc sports", "kpga", "klpga", "ib스포츠", "ibsports", "ufc", "nba", "mlb", "nfl", "nhl", "fifa", "uefa", "premier league", "bundesliga", "laliga", "serie a", "대한축구협회", "kfa", "olympics", "올림픽", "wbc", "atp", "wta", "pga tour", "lpga", "formula 1"],
  },
  US: {
    news: ["cbs", "nbc", "abc", "cnn", "fox news", "fox", "msnbc", "ms now", "pbs", "npr", "reuters", "associated press", "ap", "bloomberg", "cnbc", "wall street journal", "wsj", "new york times", "washington post", "usa today", "the guardian", "guardian news", "bbc", "sky news", "al jazeera", "c-span", "newsnation", "good morning america", "60 minutes", "today", "abc news", "nbc news", "cbs news", "fox business", "time", "vox", "the hill", "politico", "forbes", "wpxi", "kare", "wfaa", "khou"],
    ent: ["nbc", "abc", "cbs", "fox", "hbo", "netflix", "disney", "hulu", "prime video", "amazon mgm", "paramount", "peacock", "apple tv", "warner bros", "universal pictures", "sony pictures", "marvel", "pixar", "lucasfilm", "dreamworks", "a24", "lionsgate", "saturday night live", "snl", "the tonight show", "late show", "jimmy kimmel", "late night", "comedy central", "mtv", "bravo", "e! entertainment", "the voice", "american idol", "amc", "fx", "nbc entertainment", "cbs entertainment"],
    sports: ["espn", "nfl", "nba", "wnba", "mlb", "nhl", "mls", "ncaa", "ufc", "wwe", "pga tour", "lpga", "fox sports", "cbs sports", "nbc sports", "tnt sports", "golf channel", "fifa", "uefa", "premier league", "olympics", "nascar", "formula 1", "f1", "atp", "wta", "tennis channel", "dazn", "top rank", "big ten", "sec network", "acc digital network", "house of highlights"],
  },
};
function ytOfficial(cat, region, channel) {
  const list = (YT_OFFICIAL[region] || {})[cat];
  if (!list) return true;   // 그 밖 분야는 거르지 않음
  const c = " " + String(channel || "").toLowerCase().replace(/\s+/g, " ") + " ";
  // 한국 채널은 "MBCNEWS", "KBSEntertain"처럼 붙여 쓰는 경우가 많아 영문 낱말은 앞쪽 경계만 봄
  const tail = region === "KR" ? "" : "([^a-z0-9]|$)";
  return list.some((w) => /[a-z0-9]/.test(w)
    ? new RegExp("(^|[^a-z0-9])" + w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + tail).test(c)
    : c.includes(w));
}
// 12-21 18:12: 공식 채널만 거르지 않는 탭(인기·여행·차박·게임·요리·반려동물·과학)에서
// 방송·영화·중계를 다시 올린 것으로 보이는 영상 빼기. 공식 채널(예능·스포츠·뉴스 목록)이면 그대로 둠
const YT_REUPLOAD_HARD = /다시\s*보기|풀\s*버전|full\s*ver(?:sion)?|몰아\s*보기|정주행|무편집|무삭제|재방송|full\s*episodes?|full\s*movie|full\s*film|full\s*match|full\s*game|full\s*fight|full\s*race|경기\s*전체|전체\s*경기/i;
const YT_REUPLOAD_SOFT = /extended\s*highlights|highlights|하이라이트|replay|레전드\s*모음/i;
const YT_BROADCASTER = /(?:^|[^a-z0-9])(?:sbs|kbs|mbc|jtbc|tvn|mnet|ebs|tv조선|mbn|채널a|ytn|ocn|jtbc|spotv|kbo|k리그|nbc|cbs|abc|fox|espn|hbo|netflix|disney|nfl|nba|mlb|nhl|ufc|wwe|fifa|uefa|premier\s*league)(?:[^a-z0-9]|$)/i;   // \"○○TV\" 같은 개인 채널이 많아서 tv·방송 같은 일반 낱말은 안 넣음
function ytOfficialAny(region, channel) {
  return ["ent", "sports", "news"].some((c) => (YT_OFFICIAL[region] || {})[c] && ytOfficial(c, region, channel));
}
// 새 채널 것: 방송·경기를 다시 올린 것으로 보이면 뺌 (분야와 상관없이)
function ytCopied(v) {
  const t = (v.snippet || {}).title || "", ch = (v.snippet || {}).channelTitle || "";
  return YT_REUPLOAD_HARD.test(t) || YT_REUPLOAD_HARD.test(ch) || YT_REUPLOAD_SOFT.test(t) || YT_BROADCASTER.test(ch.toLowerCase());
}
function ytReupload(cat, region, v) {
  if ((YT_OFFICIAL[region] || {})[cat]) return "";   // 예능·스포츠·뉴스는 이미 공식 채널만
  const sn = v.snippet || {}, ch = sn.channelTitle || "";
  // 다시보기·풀버전·full movie 같은 말은 채널이 어디든 뺌 (공식 채널 이름을 흉내 낸 채널도 있어서)
  if (YT_REUPLOAD_HARD.test(sn.title || "") || YT_REUPLOAD_HARD.test(ch)) return "title";
  if (ytOfficialAny(region, ch)) return "";   // 하이라이트는 공식 채널 것이면 둠
  if (YT_REUPLOAD_SOFT.test(sn.title || "")) return "title";
  if (YT_BROADCASTER.test(ch.toLowerCase())) return "channel";
  return "";
}
// 과학·기술 탭: AI "주제"는 괜찮고, AI로 "만든" 것만 뺌 (12-21 17:36 사용자)
const YT_AI_GEN = "(?:ai|인공\\s*지능|미드\\s*저니|midjourney|sora|소라|suno|수노|udio|runway|런웨이|stable\\s*diffusion|스테이블\\s*디퓨전|dall-?e|달리|kling|클링|veo|하이퍼클로바|nijijourney)";
const YT_AI_MADE = new RegExp(
  YT_AI_GEN + "\\s*(?:가|이|로|으로|를\\s*이용해|를\\s*써서|로\\s*만든)?\\s*(?:만든|만들어\\s*본|그린|부른|제작|생성|작곡|그려\\s*본)" +
  "|ai\\s*(?:커버|노래|가수|아이돌|배우|더빙|음성\\s*합성|아트|그림|음악|작곡|애니|영화|단편|cover|song|songs|music|art|singer|animation|movie|short\\s*film|voice\\s*over)" +
  "|(?:ai|machine)[-\\s]?generated|(?:generated|made|created|drawn|sung|animated)\\s+(?:by|with|using|in)\\s+" + YT_AI_GEN +
  "|딥\\s*페이크|deep\\s*fake", "i");
function ytIsAI(v, cat) {
  const st = v.status || {}, sn = v.snippet || {};
  if (st.containsSyntheticMedia === true) return "synthetic";
  if (cat === "tech" || cat === "learn" || cat === "movie" || cat === "docu") {   // 과학·기술, 지식·교양, 영화·드라마: AI를 다룬 영상은 됨, AI로 만든 것만 뺌
    if (YT_AI_MADE.test(sn.title || "") || (sn.tags || []).some((t) => YT_AI_MADE.test(t)) || YT_AI_MADE.test(sn.description || "")) return "made";
    return "";
  }
  if (YT_AI_TITLE.test(sn.title || "")) return "title";
  if ((sn.tags || []).some((t) => YT_AI_TITLE.test(t))) return "tag";
  if (YT_AI_DESC.test(sn.description || "")) return "desc";
  return "";
}
function ytOk(v, region, cat) {
  const st = v.status || {}, cd = v.contentDetails || {};
  if (st.privacyStatus !== "public" || st.embeddable === false) return false;
  if (cd.contentRating && cd.contentRating.ytRating === "ytAgeRestricted") return false;
  const rr = cd.regionRestriction;
  if (rr && ((rr.blocked || []).includes(region) || (rr.allowed && !rr.allowed.includes(region)))) return false;
  if ((v.snippet || {}).liveBroadcastContent === "live" || (v.snippet || {}).liveBroadcastContent === "upcoming") return false;
  const cfg = YT_CATS[cat] || {};
  if (cfg.noShorts && [(v.snippet || {}).title || ""].concat((v.snippet || {}).tags || []).some((t) => YT_SHORTS.test(t))) return false;
  if (cfg.minSec) return isoSec(cd.duration) >= cfg.minSec;
  return isoSec(cd.duration) > YT_MIN_SEC;   // 12-21 16:55 사용자: 3분 이하는 모두 빼기 (쇼츠는 3분까지라서)
}
// 그 나라 시각 07시·19시마다 바뀌는 칸 번호
function ytSlot(off) { return Math.floor((Date.now() + off - 7 * 3600 * 1000) / (12 * 3600 * 1000)); }
// 분야·나라에 every가 있으면 그 시간마다 (한국 뉴스 3시간: 7·10·13·16·19·22·1·4시)
function ytSlotOf(cat, g) { const h = ((YT_CATS[cat] || {}).every || {})[g.geo]; return h ? Math.floor((Date.now() + g.off - 7 * 3600 * 1000) / (h * 3600 * 1000)) : ytSlot(g.off); }
const YT_NONLATIN = /[^\u0000-\u024F\u2000-\u2BFF\u3000-\u303F\uFE00-\uFE0F\uFF01-\uFF5E\u{1F000}-\u{1FAFF}]/u;
const YT_HINGLISH = /(?<![\w'’-])(?:ki|ke|ka|ko|ne|hai|hain|hogi|hoga|karwa|karo|kiya|kar\s+di|wala|wali|bhai|sath|saath|nahi|bhi|aur|mein|apna|apni|bahut|accha|yaar|dekho|dekhe|pehli|sabse|krdi|kardi|krna|karna|hamari|hamara|hamare|gaari|gaadi|hogai|hogaya|boht|bohot|mushkil|mili|mila|mja|maja|agya|aagye|aagaya|kya|hum|tum|yeh|woh|ghar|wapas)(?![\w'’-])/i;
function ytItem(v) {
  const sn = v.snippet || {}, th = sn.thumbnails || {};
  return {
    id: v.id, title: sn.title || "", channel: sn.channelTitle || "",
    views: +((v.statistics || {}).viewCount || 0), published: sn.publishedAt || "",
    duration: (v.contentDetails || {}).duration || "",
    thumb: (th.medium || th.high || th.default || {}).url || "",
  };
}
// 12-22 09:45: 유튜브 "검색 하루 횟수" 한도(Search Queries per day)에 걸림 → 같은 검색은 하루(20시간) 동안 KV에 기억해 다시 씀
//   (07·19시 두 번, 다시 받기, debug로 불러도 검색은 하루 한 번) — 날짜 기준도 그날 0시로 맞춰 주소가 하루 내내 같게
async function ytSearchIds(env, url, key, log, tag) {
  const kk = "yts-" + ytHash(url);
  try { const c = env && env.TRENDS_KV ? await env.TRENDS_KV.get(kk, "json") : null; if (c && Array.isArray(c.ids)) { log.push({ step: tag, cached: c.ids.length }); return c.ids; } } catch (e) { /* 무시 */ }
  const s = await ytGet(url, key, log, tag);
  if (!s) return [];
  const ids = (s.items || []).map((it) => it.id && it.id.videoId).filter(Boolean);
  try { if (env && env.TRENDS_KV) await env.TRENDS_KV.put(kk, JSON.stringify({ ids, at: Date.now() }), { expirationTtl: 24 * 3600 }); } catch (e) { /* 무시 */ }
  return ids;
}
// 12-22 17:2x: 날짜는 유튜브 한도가 다시 차는 시각(한국 17시 = UTC 08시)에 바뀌게 → 한도 하루에 같은 검색은 한 번만
function ytAfter(days) { const d = new Date(Date.now() - 8 * 3600 * 1000 - days * 86400 * 1000); d.setUTCHours(0, 0, 0, 0); return d.toISOString(); }
// 검색으로 채운 영상은 조회수가 너무 적으면 뺌 (지식·교양에 조회수 299회가 섞여서)
const YT_MIN_VIEWS = { KR: 5000, US: 20000 };

async function ytBuild(cat, g, key, log, env, prev) {   // prev = 바로 전 목록(영상들)
  const cfg = YT_CATS[cat], region = g.geo, SHOW = (cfg.show || {})[region] || YT_SHOW;
  const DAYS = (typeof cfg.days === "object" ? cfg.days[region] : cfg.days) || 14, KEEP = (cfg.keep || {})[region] || 0, HOURS = (cfg.hours || {})[region] || null;
  const minViews = (cfg.minViews || {})[region] || YT_MIN_VIEWS[region] || 5000;
  const ageH = (v) => (Date.now() - Date.parse((v.snippet || {}).publishedAt || 0)) / 3600000;
  const parts = "part=snippet,contentDetails,statistics,status";
  const hl = "&hl=" + g.lang;
  let pool = [];
  // 12-22 17:38: 한 채널에서 최대 몇 개까지만 (perCh) — 한국 지식·교양이 경제 채널 하나로 쏠려서
  const per = (cfg.perCh || {})[region] || 0;
  const capCh = (arr) => { if (!per) return arr; const n = {}; return arr.filter((v) => { const c = (v.snippet || {}).channelId || (v.snippet || {}).channelTitle || ""; n[c] = (n[c] || 0) + 1; return n[c] <= per; }); };
  // 종목마다 최대 몇 개 (kinds) — [한도 안, 넘친 것]
  const kinds = (cfg.kinds || {})[region] || [];
  const splitKinds = (arr) => {
    if (!kinds.length) return [arr, []];
    const n = kinds.map(() => 0), inn = [], over = [];
    for (const v of arr) {
      const s = ((v.snippet || {}).title || "") + " " + ((v.snippet || {}).channelTitle || ""), i = kinds.findIndex((k) => k.re.test(s));
      if (i >= 0 && n[i] >= kinds[i].n) over.push(v); else { if (i >= 0) n[i]++; inn.push(v); }
    }
    return [inn, over];
  };
  const room50 = (arr) => splitKinds(capCh(arr))[0].length;   // 한도 안에 드는 것이 몇 개인지
  const chanSet = new Set((cfg.chans || {})[region] || []);
  let curPin = null;   // 지금 고르는 고정 채널(pin)의 따로 정한 규칙
  const take = (arr, tag) => {
    for (const v of arr || []) {
      if (pool.some((x) => x.id === v.id)) continue;
      if (!ytOk(v, region, cat) || (cfg.from && !ytOk(v, cfg.from, cat))) { log.push({ skip: v.id, why: "not playable", tag }); continue; }
      if (tag !== "chart" && tag !== "pin" && +((v.statistics || {}).viewCount || 0) < minViews) { log.push({ skip: v.id, why: "few views", views: +((v.statistics || {}).viewCount || 0) }); continue; }
      if (tag === "chart" && KEEP && ageH(v) > DAYS * 24) { log.push({ skip: v.id, why: "older than " + DAYS + "d" }); continue; }   // 인기 목록 것도 정한 기간 안만
      if (!(cfg.trust || {})[region] && !ytOfficial(cat, region, (v.snippet || {}).channelTitle)) { log.push({ skip: v.id, why: "not official", ch: (v.snippet || {}).channelTitle }); continue; }
      // 12-21 17:59: 미국 탭은 힌디어를 로마자로 쓴 제목(Hinglish) 빼기
      if (region === "US" && YT_HINGLISH.test((v.snippet || {}).title || "")) { log.push({ skip: v.id, why: "hinglish", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      // 18:0x: 미국 탭은 모두 영어 영상만 (일본어·한국어·타밀어 제목, 영어 아닌 음성 언어 빼기)
      if (region === "US") {
        const t = (v.snippet || {}).title || "", al = ((v.snippet || {}).defaultAudioLanguage || "").toLowerCase();
        if (YT_NONLATIN.test(t) || (al && !al.startsWith("en") && al !== "zxx" && !(cfg.fr && al.startsWith("fr")))) { log.push({ skip: v.id, why: "not english", title: t.slice(0, 60), al }); continue; }
      }
      if (cfg.need && tag !== "chan" && !(tag === "old" && chanSet.has((v.snippet || {}).channelId))) {   // 정해 둔 채널 것은 제목에 분야 말이 없어도 됨
        const t = ((v.snippet || {}).title || ""), tc = t + " " + ((v.snippet || {}).channelTitle || "");
        const lang = ((v.snippet || {}).defaultAudioLanguage || (v.snippet || {}).defaultLanguage || "").toLowerCase();
        if ((cfg.need[region] && !cfg.need[region].test(tc)) ||
            false) {
          log.push({ skip: v.id, why: "off-topic", title: t.slice(0, 60) }); continue;
        }
      }
      const bad = curPin && curPin.bad ? curPin.bad : cfg.bad;   // 고정 채널에 따로 정한 bad가 있으면 그것만
      if (bad && bad.test(((v.snippet || {}).title || "") + " " + ((v.snippet || {}).channelTitle || ""))) { log.push({ skip: v.id, why: "bad", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      if (cfg.badUS && region === "US" && cfg.badUS.test((v.snippet || {}).title || "")) { log.push({ skip: v.id, why: "bad", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      if (cfg.badKR && region === "KR" && cfg.badKR.test(((v.snippet || {}).title || "") + " " + ((v.snippet || {}).channelTitle || ""))) { log.push({ skip: v.id, why: "bad", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }   // 2026-12-31 한국 요리·맛집, 여행
      if (cfg.split && region === "KR") {
        const tc = ((v.snippet || {}).title || "") + " " + ((v.snippet || {}).channelTitle || ""), trip = ytTrip(tc);
        if (cfg.split === "home" ? trip : (!trip && YT_CATS.daily.need.KR.test(tc))) { log.push({ skip: v.id, why: "other tab", title: tc.slice(0, 60) }); continue; }
      }
      if (cfg.badCh && cfg.badCh.test((v.snippet || {}).channelTitle || "")) { log.push({ skip: v.id, why: "bad channel", ch: (v.snippet || {}).channelTitle }); continue; }
      if (((cfg.notCh || {})[region] || []).includes((v.snippet || {}).channelId)) { log.push({ skip: v.id, why: "other tab", ch: (v.snippet || {}).channelTitle }); continue; }
      if (((cfg.notCid || {})[region] || []).includes(String((v.snippet || {}).categoryId || ""))) { log.push({ skip: v.id, why: "other category", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      if (cfg.noKids && (v.status || {}).madeForKids === true) { log.push({ skip: v.id, why: "for kids", title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      const re = tag === "mix" ? (ytCopied(v) ? "copy" : "") : (cfg.chans || {})[region] || (curPin && curPin.own) ? "" : ytReupload(cat, region, v);
      if (re) { log.push({ skip: v.id, why: "reupload:" + re, ch: (v.snippet || {}).channelTitle, title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      const ai = ytIsAI(v, cat);
      if (ai) { log.push({ skip: v.id, why: "ai:" + ai, title: ((v.snippet || {}).title || "").slice(0, 60) }); continue; }
      v.__from = tag; pool.push(v);
    }
  };
  const chans = (cfg.chans || {})[region] || [];
  if (chans.length && HOURS) {   // 한국 뉴스: 채널마다 최신 긴 영상 100개까지 → 24시간 안(모자라면 48시간까지)
    const since = Date.now() - HOURS[1] * 3600000, found = new Map(), F = "&fields=" + encodeURIComponent("nextPageToken,items/contentDetails");
    const page = async (c, tok) => {
      const pl = await ytGet("playlistItems?part=contentDetails&maxResults=50&playlistId=UULF" + c.slice(2) + F + (tok ? "&pageToken=" + tok : ""), key, log, "chan-" + c).catch(() => null);
      let oldest = Infinity;
      for (const it of (pl || {}).items || []) { const d = it.contentDetails || {}, t = Date.parse(d.videoPublishedAt || 0); if (!d.videoId || !t) continue; oldest = Math.min(oldest, t); if (t >= since) found.set(d.videoId, t); }
      return pl ? { next: oldest > Date.now() - HOURS[0] * 3600000 ? pl.nextPageToken || "" : "" } : null;
    };
    const first = await Promise.all(chans.map((c) => page(c, "")));
    await Promise.all(first.map((r, i) => r && r.next ? page(chans[i], r.next) : null));
    for (const it of prev || []) { const t = Date.parse(it.published || 0); if (t >= since) found.set(it.id, Infinity); }   // 바로 전 목록에서 아직 기간 안인 것 (새 영상이 많아 100개 밖으로 밀렸을 수 있어서)
    const ids = [...found].sort((a, b) => b[1] - a[1]).map((x) => x[0]), packs = [];
    for (let i = 0; i < ids.length && packs.length < 22; i += 50) packs.push(ids.slice(i, i + 50));
    // 설명·태그는 안 받음 (영상이 많아 가볍게)
    const f2 = "&fields=" + encodeURIComponent("items(id,snippet(title,channelId,channelTitle,publishedAt,liveBroadcastContent,categoryId,thumbnails/medium/url),contentDetails(duration,regionRestriction,contentRating),statistics/viewCount,status(privacyStatus,embeddable,containsSyntheticMedia,madeForKids))");
    const ds = await Promise.all(packs.map((p) => ytGet("videos?" + parts + "&id=" + p.join(",") + hl + f2, key, log, "details-chan").catch(() => null)));
    ds.forEach((d) => take(((d || {}).items || []).filter((v) => isoSec((v.contentDetails || {}).duration) > YT_MIN_SEC && chans.includes((v.snippet || {}).channelId)), "chan"));
    pool = pool.filter((v) => ageH(v) <= HOURS[1]);
    pool.forEach((v) => { if (ageH(v) > HOURS[0]) v.__from = "old"; });
    log.push({ step: "chans-" + cat, channels: chans.length, listed: first.filter(Boolean).length, got: ids.length, kept: pool.length, in24h: pool.filter((v) => v.__from !== "old").length });
  } else if (chans.length) {   // 정해 둔 채널의 긴 영상 목록(UULF, 채널마다 1점) → 최근 것만 모아 한꺼번에 자세히(50개에 1점)
    const since = Date.now() - (KEEP || DAYS) * 86400 * 1000, ids = [];
    const lists = await Promise.all(chans.map((c) => ytGet("playlistItems?part=contentDetails&maxResults=30&playlistId=UULF" + c.slice(2), key, log, "chan-" + c).catch(() => null)));
    lists.forEach((pl) => { for (const it of (pl || {}).items || []) { const d = it.contentDetails || {}; if (d.videoId && Date.parse(d.videoPublishedAt || 0) >= since) ids.push(d.videoId); } });
    const packs = []; for (let i = 0; i < ids.length && packs.length < 16; i += 50) packs.push(ids.slice(i, i + 50));
    const ds = await Promise.all(packs.map((p) => ytGet("videos?" + parts + "&id=" + p.join(",") + hl, key, log, "details-chan").catch(() => null)));
    ds.forEach((d) => take((d || {}).items, "chan"));
    if (KEEP) pool.forEach((v) => { if (ageH(v) > DAYS * 24) v.__from = "old"; });   // 기간(days)보다 오래된 것은 맨 뒤에
    log.push({ step: "chans-" + cat, channels: chans.length, listed: lists.filter(Boolean).length, got: ids.length, kept: pool.length });
  }
  if (!(cfg.searchOnly === true || (cfg.searchOnly || {})[region])) {
    // 30위까지 채우려고 인기 목록을 깊이(최대 200개, 쪽마다 1점) 봄 — 다 차면 멈춤
    const pages = 4;
    let tok = "";
    for (let p = 0; p < pages && (kinds.length ? room50(pool) : pool.length) < SHOW + 5; p++) {
      const j = await ytGet("videos?" + parts + "&chart=mostPopular&maxResults=50&regionCode=" + region + hl + (cfg.cid ? "&videoCategoryId=" + cfg.cid : "") + (tok ? "&pageToken=" + tok : ""), key, log, "chart-" + cat);
      if (!j) break;
      log.push({ step: "chart-" + cat, page: p + 1, got: (j.items || []).length });
      take(j.items, "chart");
      tok = j.nextPageToken || "";
      if (!tok) break;
    }
  }
  // 새 채널의 인기 영상(mix): 하루 검색 1번(같은 검색은 하루 동안 기억), 명단에 없는 채널만, 한 채널 1개, 조회수순 n개
  const mix = (cfg.mix || {})[region];
  let mixed = [];
  if (mix) {
    const ids = await ytSearchIds(env, "search?part=snippet&type=video&videoEmbeddable=true&safeSearch=moderate&order=viewCount&videoDuration=" + mix.d + "&maxResults=50&q=" + encodeURIComponent(mix.q) +
      "&regionCode=" + region + "&relevanceLanguage=" + g.lang + "&publishedAfter=" + encodeURIComponent(ytAfter(DAYS)), key, log, "mix-" + cat).catch(() => []);
    const d = ids.length ? await ytGet("videos?" + parts + "&id=" + ids.join(",") + hl, key, log, "details-mix").catch(() => null) : null;
    const pinSet = new Set(((cfg.pin || {})[region] || []).map((x) => x.ch)), seen = new Set(), save = pool;
    const cand = ((d || {}).items || []).filter((v) => {
      const sn = v.snippet || {}, t = sn.title || "", ch = sn.channelId;
      return !chanSet.has(ch) && !pinSet.has(ch) && !save.some((x) => x.id === v.id) && +((v.statistics || {}).viewCount || 0) >= mix.min &&
        /[가-힣]/.test(t) && !/[\u0400-\u04FF\u0600-\u06FF\u0900-\u0E7F]/.test(t + (sn.channelTitle || "")) && mix.need.test(t) && !YT_MIX_BAD.test(t + " " + (sn.channelTitle || "")) && !(mix.bad && mix.bad.test(t + " " + (sn.channelTitle || "")));
    });
    pool = []; take(cand, "mix");
    mixed = pool.sort((a, b) => +b.statistics.viewCount - +a.statistics.viewCount).filter((v) => { const c = v.snippet.channelId; if (seen.has(c)) return false; seen.add(c); return true; }).slice(0, mix.n);
    pool = save;
    log.push({ step: "mix-" + cat, got: ids.length, cand: cand.length, kept: mixed.length });
  }
  const canSearch = !(cfg.noSearch || {})[region];
  if (canSearch && room50(pool) < SHOW && cfg.q) {   // 분야 인기 목록이 없거나 모자라면 검색으로 (최근 2주, 조회수순)
    const after = ytAfter(DAYS);
    const ids = await ytSearchIds(env, "search?part=snippet&type=video&videoEmbeddable=true&safeSearch=moderate&order=viewCount" + (cfg.dur ? "&videoDuration=" + cfg.dur : "") + "&maxResults=50&q=" + encodeURIComponent(cfg.q[region] || cfg.q.KR) +
      "&regionCode=" + region + "&relevanceLanguage=" + g.lang + "&publishedAfter=" + encodeURIComponent(after), key, log, "search-" + cat);
    log.push({ step: "search-" + cat, got: ids.length });
    if (ids.length) {
      const d = await ytGet("videos?" + parts + "&id=" + ids.join(",") + hl, key, log, "details-" + cat);
      if (d) take((d.items || []).sort((a, b) => (+((b.statistics || {}).viewCount || 0)) - (+((a.statistics || {}).viewCount || 0))), "search");
    }
  }
  // 아직 모자라고 방송사별 검색어가 있으면(예능) 하나씩 — 4~20분 영상, 최근 2주, 조회수순 (검색 한 번 100점)
  for (const mq of ((canSearch && (cfg.more || {})[region]) || [])) {   // 글자 또는 { q, d: "long", cid: "19" } (long = 20분 넘는 것, cid = 그 분야 안에서만)
    const q = mq.q || mq, qd = mq.d || "medium";
    if (room50(pool) >= SHOW) break;
    const after = ytAfter(DAYS);
    const ids = await ytSearchIds(env, "search?part=snippet&type=video&videoEmbeddable=true&safeSearch=moderate&order=viewCount&videoDuration=" + qd + (mq.cid ? "&videoCategoryId=" + mq.cid : "") + "&maxResults=50&q=" + encodeURIComponent(q) +
      "&regionCode=" + region + "&relevanceLanguage=" + g.lang + "&publishedAfter=" + encodeURIComponent(after), key, log, "more-" + cat);
    log.push({ step: "more-" + cat, q, got: ids.length });
    if (!ids.length) continue;
    const d = await ytGet("videos?" + parts + "&id=" + ids.join(",") + hl, key, log, "details-more-" + cat);
    if (d) take((d.items || []).sort((a, b) => (+((b.statistics || {}).viewCount || 0)) - (+((a.statistics || {}).viewCount || 0))), "more");
  }
  // 12-24: 기간을 줄여 모자라면 바로 전 목록의 영상(KEEP일 안)을 뒤에 채움 — 자세히 1번(1점)만, 거르기는 똑같이, 조회수도 새로
  if (KEEP && !chans.length && prev && prev.length && room50(pool) < SHOW + 5) {
    const ids = prev.filter((it) => Date.now() - Date.parse(it.published || 0) <= KEEP * 86400000 && !pool.some((v) => v.id === it.id)).map((it) => it.id).slice(0, 50);
    const d = ids.length ? await ytGet("videos?" + parts + "&id=" + ids.join(",") + hl, key, log, "details-old") : null;
    const n0 = pool.length;
    if (d) take(d.items, "old");
    log.push({ step: "old-" + cat, asked: ids.length, fresh: n0, added: pool.length - n0 });
  }
  // 늘 넣는 채널(pin): 그 채널 올린 영상 목록(1점씩, 검색 안 씀)에서 최신 순으로 n개. 3분·정치 등 다른 거르기는 똑같이
  const pins = [];
  for (const pc of ((cfg.pin || {})[region] || [])) {
    // UULF = 긴 영상만 모인 목록, 안 되면 UU = 전체 업로드
    for (const pre of ["UULF", "UU"]) {
      const pl = await ytGet("playlistItems?part=contentDetails&maxResults=50&playlistId=" + pre + pc.ch.slice(2), key, log, "pin-" + pre);
      const ids = ((pl || {}).items || []).map((it) => (it.contentDetails || {}).videoId).filter(Boolean);
      if (!ids.length) continue;
      const d = await ytGet("videos?" + parts + "&id=" + ids.join(",") + hl, key, log, "details-pin");
      const save = pool; pool = [];
      curPin = pc; take((d || {}).items, "pin"); curPin = null;
      const got = pool.sort((a, b) => Date.parse(b.snippet.publishedAt) - Date.parse(a.snippet.publishedAt)).slice(0, pc.n);
      pool = save;
      log.push({ step: "pin", from: pre, got: got.length });
      if (got.length < pc.n && pre === "UULF") continue;
      pins.push(...got);
      break;
    }
  }
  // 인기 목록에서 온 것은 그 순서대로 앞에, 검색으로 보충한 것은 조회수 많은 순으로 뒤에 (방송사별로 몰리지 않게)
  // 전 목록에서 채운 것(old)은 늘 맨 뒤 (그 안에서 조회수순)
  const byViews = (a, b) => (+((b.statistics || {}).viewCount || 0)) - (+((a.statistics || {}).viewCount || 0)), isOld = (v) => v.__from === "old";
  // 2026-12-31 (예전: 총 조회수순만): tier가 있는 탭은 올라온 날짜로 묶음 — 0 = 3일 안(조회수 tier 이상), 1 = 7일 안, 2 = 그 밖, 3 = old. 묶음 안은 byViews
  const tierMin = (cfg.tier || {})[region] || 0;
  const tierOf = (v) => { const d = ageH(v) / 24; return d <= 3 && +((v.statistics || {}).viewCount || 0) >= tierMin ? 0 : d <= 7 ? 1 : isOld(v) ? 3 : 2; };
  const byTier = (a, b) => tierOf(a) - tierOf(b) || byViews(a, b);
  const nChart = pool.filter((v) => v.__from === "chart").length;
  const head = pool.slice(0, nChart), tail = pool.slice(nChart), rest = tierMin ? tail.slice().sort(byTier) : tail.filter((v) => !isOld(v)).sort(byViews).concat(tail.filter(isOld).sort(byViews));
  const parted = splitKinds(capCh(head.concat(rest)));
  if (tierMin && nChart) { const p2 = splitKinds(capCh(pool.slice().sort(byTier))); parted[0] = p2[0]; parted[1] = p2[1]; }   // 2026-12-31 인기 목록에서 온 것도 새 영상 먼저 (미국 스포츠·과학)
  let all = parted[0].concat(parted[1]);
  if (mixed.length) {   // 정해 둔 채널에서 (보여 줄 수 - 새 채널 것)개, 거기에 새 채널 것을 조회수 순서에 맞춰 끼워 넣음. 오래된 것(old)은 그대로 맨 뒤
    const cut = Math.max(0, SHOW - mixed.length), sel = all.slice(0, cut);
    all = tierMin ? sel.concat(mixed).sort(byTier).concat(all.slice(cut)) : sel.filter((v) => !isOld(v)).concat(mixed).sort(byViews).concat(sel.filter(isOld), all.slice(cut));
  }
  if (pins.length && all.length) {   // 30위 안에 꼭 들게 자리를 비워 두고, 조회수 순서에 맞춰 넣음
    const pid = new Set(pins.map((v) => v.id)), pch = new Set(((cfg.pin || {})[region] || []).map((x) => x.ch)),
      other = all.filter((v) => !pid.has(v.id) && !pch.has((v.snippet || {}).channelId)), room = Math.max(0, SHOW - pins.length);
    const sel = other.slice(0, room);
    if (tierMin) return sel.concat(pins).sort(byTier).concat(other.slice(room, room + 5)).map(ytItem);
    return sel.filter((v) => !isOld(v)).concat(pins).sort(byViews).concat(sel.filter(isOld), other.slice(room, room + 5)).map(ytItem);
  }
  return all.slice(0, SHOW + 5).map(ytItem);
}
// 12-22: "빼는 영상 목록" — Cloudflare KV(TRENDS_KV)의 yt-block 칸에 한 줄에 하나씩:
//   영상 번호 11글자(khPGRd0IeEI) 또는 유튜브 주소 통째, 채널 통째는 "channel:채널 이름", # 뒤는 메모
// 보여 줄 때마다 걸러서 바로 빠짐(새 목록 기다릴 필요 없음). 칸이 없거나 비어 있으면 아무것도 안 뺌
let YT_BLOCK_MEM = null, YT_BLOCK_AT = 0;
async function ytBlockList(env) {
  if (YT_BLOCK_MEM && Date.now() - YT_BLOCK_AT < 60000) return YT_BLOCK_MEM;
  let raw = "";
  try { raw = env.TRENDS_KV ? (await env.TRENDS_KV.get("yt-block")) || "" : ""; } catch (e) { raw = ""; }
  const ids = new Set(), chans = new Set();
  for (let line of raw.split(/\r?\n|,/)) {
    line = line.replace(/#.*$/, "").trim();
    if (!line) continue;
    const ch = line.match(/^channel\s*:\s*(.+)$/i);
    if (ch) { chans.add(ch[1].trim().toLowerCase()); continue; }
    const m = line.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/) || line.match(/^([\w-]{11})(?:[&?].*)?$/);
    if (m) ids.add(m[1]);
  }
  YT_BLOCK_MEM = { ids, chans }; YT_BLOCK_AT = Date.now();
  return YT_BLOCK_MEM;
}
function ytApplyBlock(d, bl) {
  if (!d || !Array.isArray(d.items) || (!bl.ids.size && !bl.chans.size)) return d;
  const items = d.items.filter((i) => !bl.ids.has(i.id) && !bl.chans.has(String(i.channel || "").trim().toLowerCase()));
  return items.length === d.items.length ? d : Object.assign({}, d, { items, blocked: d.items.length - items.length });
}

// 12-22: ⭐ 운영자 Picks — Cloudflare KV(TRENDS_KV)의 yt-picks(한국어) / yt-picks-en(영어) 칸에 한 줄에 하나:
//   유튜브 주소 또는 영상 번호, 뒤에 "# 한마디"를 쓰면 영상 아래 "💬 운영자 한마디"로 보임. #로 시작하는 줄은 메모
// 적은 순서 그대로, 재생 가능한(공개·퍼가기 허용·연령 제한 없음) 영상만. 3분·AI 거르기는 안 함(운영자가 직접 고른 것)
function ytParsePicks(raw) {
  const out = [];
  for (const line0 of String(raw || "").split(/\r?\n/)) {
    const line = line0.trim();
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf("#");
    const head = (i >= 0 ? line.slice(0, i) : line).trim(), note = i >= 0 ? line.slice(i + 1).trim().slice(0, 120) : "";
    const m = head.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/) || head.match(/^([\w-]{11})(?:[&?].*)?$/);
    if (m && !out.some((x) => x.id === m[1])) out.push({ id: m[1], note });
  }
  return out.slice(0, 50);
}
function ytHash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); }
/* 2026-12-27 15:06: 운영자 Picks = 유튜브 재생목록. 유튜브에서 "저장"만 누르면 들어가고, 재생목록에서 빼면 빠짐 (약 5~10분)
   - 재생목록 주소: 아래 YT_PICKS_LIST (또는 KV 칸 yt-picks-list / 영어 yt-picks-list-en 이 있으면 그것). 공개 범위는 "일부 공개"나 "공개"여야 읽힘(비공개는 안 됨)
   - 나중에 저장한 영상이 맨 위, 최대 50개. 못 읽거나 비어 있으면 예전처럼 KV yt-picks 목록
   - KV yt-picks 에 "# 한마디"가 적힌 영상이 재생목록에도 있으면 한마디는 그대로 보임 */
const YT_PICKS_LIST = { KR: "PLApkjTxwt30A", US: "" };
function ytListId(s) { s = String(s || "").replace(/#.*$/m, "").trim(); const m = s.match(/[?&]list=([\w-]{10,})/) || s.match(/^([\w-]{12,})$/); return m ? m[1] : ""; }
async function ytPicksFromList(env, ctx, g, key, log, debug) {
  let v = "";
  try { v = env.TRENDS_KV ? (await env.TRENDS_KV.get(g.geo === "US" ? "yt-picks-list-en" : "yt-picks-list")) || "" : ""; } catch (e) { v = ""; }
  const id = ytListId(v) || ytListId(YT_PICKS_LIST[g.geo]);
  if (!id || !key) return null;
  const cache = caches.default, ck = new Request("https://trends-cache.local/yt-plist-" + id), bk = new Request("https://trends-cache.local/yt-plist-last-" + id);
  if (!debug) { const hit = await cache.match(ck); if (hit) { try { return await hit.json(); } catch (e) { /* 새로 */ } } }
  const all = [];
  let tok = "", ok = false;
  for (let p = 0; p < 4; p++) {   // 200개까지 훑어 최근 저장한 50개
    const j = await ytGet("playlistItems?part=snippet&maxResults=50&playlistId=" + id + (tok ? "&pageToken=" + tok : ""), key, log, "picks-list").catch(() => null);
    if (!j) { ok = false; break; }
    ok = true;
    for (const it of j.items || []) { const s = it.snippet || {}, vid = s.resourceId && s.resourceId.videoId; if (vid) all.push({ id: vid, at: Date.parse(s.publishedAt || 0) || 0 }); }
    tok = j.nextPageToken || "";
    if (!tok) break;
  }
  if (!ok) { const last = await cache.match(bk); if (last) { try { return await last.json(); } catch (e) { /* 없음 */ } } return null; }
  const ids = [...new Set(all.sort((a, b) => b.at - a.at).map((x) => x.id))].slice(0, 50);   // 같은 때 저장한 것은 재생목록 순서
  const put = (k, sec) => cache.put(k, new Response(JSON.stringify(ids), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + sec } }));
  ctx.waitUntil(Promise.all([put(ck, 60), put(bk, 7 * 86400)]));
  return ids;
}
async function handleYoutubePicks(env, ctx, origin, debug, g, block) {
  const send = (d, st) => new Response(JSON.stringify(ytApplyBlock(d, block)), { status: st || 200, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + (debug ? 0 : 60) }, corsHeaders(origin)) });
  let raw = "";
  try { raw = env.TRENDS_KV ? (await env.TRENDS_KV.get(g.geo === "US" ? "yt-picks-en" : "yt-picks")) || "" : ""; } catch (e) { raw = ""; }
  const key = env.YT_API_KEY, log = [];
  let picks = ytParsePicks(raw), listed = null;
  try { listed = await ytPicksFromList(env, ctx, g, key, log, debug); } catch (e) { log.push({ error: String(e).slice(0, 160) }); }
  if (listed && listed.length) { const note = {}; for (const p of picks) note[p.id] = p.note; picks = listed.map((id) => ({ id, note: note[id] || "" })); }
  const slot = ytSlot(g.off);
  const base = { kind: "youtube", geo: g.geo, cat: "picks", slot, source: "YouTube" };
  if (!picks.length) return send(Object.assign({ updated: new Date().toISOString(), items: [], empty: true }, base));
  const ck = new Request("https://trends-cache.local/yt-" + g.geo + "-picks-" + ytHash(picks.map((p) => p.id + "#" + p.note).join("\n")));
  const cache = caches.default;
  let stored = null;
  const hit = await cache.match(ck);
  if (hit) { try { stored = await hit.json(); } catch (e) { stored = null; } }
  if (!debug && stored && stored.slot === slot) return send(stored);   // 목록을 고치면 열쇠가 바뀌어 바로 새로 받음
  let j = null;
  if (key) { try { j = await ytGet("videos?part=snippet,contentDetails,statistics,status&id=" + picks.map((p) => p.id).join(",") + "&hl=" + g.lang, key, log, "picks"); } catch (e) { log.push({ error: String(e).slice(0, 160) }); } }
  if (!j) return stored ? send(Object.assign({ stale: true }, stored)) : send(Object.assign({ error: "youtube failed", items: [] }, base, debug ? { log } : {}), 502);
  const byId = {};
  for (const v of j.items || []) byId[v.id] = v;
  const items = [];
  for (const p of picks) {
    const v = byId[p.id];
    if (!v) { log.push({ skip: p.id, why: "없는 영상(지워졌거나 비공개)" }); continue; }
    const st = v.status || {}, cd = v.contentDetails || {}, rr = cd.regionRestriction;
    if (st.privacyStatus !== "public" || st.embeddable === false) { log.push({ skip: p.id, why: "비공개이거나 퍼가기 막힘" }); continue; }
    if (cd.contentRating && cd.contentRating.ytRating === "ytAgeRestricted") { log.push({ skip: p.id, why: "연령 제한" }); continue; }
    if (rr && ((rr.blocked || []).includes(g.geo) || (rr.allowed && !rr.allowed.includes(g.geo)))) { log.push({ skip: p.id, why: "이 나라에서 막힘" }); continue; }
    const it = ytItem(v);
    if (p.note) it.note = p.note;
    items.push(it);
  }
  const data = Object.assign({ updated: new Date().toISOString(), items }, base);
  ctx.waitUntil(cache.put(ck, new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" } })));
  return send(debug ? Object.assign({ log, from: listed && listed.length ? "playlist" : "kv" }, data) : data);
}

// 2026-12-31 내 보관함 (/youtube?ids=번호,번호…&geo=): 방문자가 저장한 영상의 제목·조회수를 새로 받아 줌. 한 번에 50개까지(1점), 같은 묶음은 6시간 기억.
// 볼 수 없게 된 영상(삭제·비공개·퍼가기 막힘·연령 제한·나라 제한)은 gone에. 방문자 것은 아무것도 저장하지 않음
async function handleYoutubeIds(env, ctx, origin, g, raw, block) {
  const send = (d, st, sec) => new Response(JSON.stringify(d), { status: st || 200, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": sec ? "public, max-age=" + sec : "no-store" }, corsHeaders(origin)) });
  const ids = [...new Set(String(raw).split(",").filter((x) => /^[\w-]{11}$/.test(x)))].slice(0, 50).sort();
  if (!ids.length) return send({ error: "no ids", items: [], gone: [] }, 400);
  const out = (d) => {   // 운영자가 막은 영상도 gone으로
    const items = (ytApplyBlock({ items: d.items }, block) || {}).items || [], have = new Set(items.map((x) => x.id));
    return send({ kind: "youtube-ids", geo: g.geo, updated: d.updated, items, gone: ids.filter((x) => !have.has(x)) }, 200, 600);
  };
  const cache = caches.default, ck = new Request("https://trends-cache.local/yt-ids-" + g.geo + "-" + ids.join("."));
  const hit = await cache.match(ck);
  if (hit) { try { return out(await hit.json()); } catch (e) { /* 새로 받음 */ } }
  let j = null;
  try { if (env.YT_API_KEY) j = await ytGet("videos?part=snippet,contentDetails,statistics,status&id=" + ids.join(",") + "&hl=" + g.lang, env.YT_API_KEY, [], "ids"); } catch (e) { j = null; }
  if (!j || !Array.isArray(j.items)) return send({ error: "youtube failed", items: [], gone: [] }, 502);   // 못 받은 것을 "볼 수 없는 영상"으로 잘못 알리지 않게
  const items = j.items.filter((v) => {
    const st = v.status || {}, cd = v.contentDetails || {}, rr = cd.regionRestriction;
    return st.privacyStatus === "public" && st.embeddable !== false && !(cd.contentRating && cd.contentRating.ytRating === "ytAgeRestricted") &&
      !(rr && ((rr.blocked || []).includes(g.geo) || (rr.allowed && !rr.allowed.includes(g.geo))));
  }).map(ytItem);
  const data = { updated: new Date().toISOString(), items };
  ctx.waitUntil(cache.put(ck, new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=21600" } })));
  return out(data);
}

async function handleYoutube(env, ctx, origin, debug, params) {
  const g = (params.get("geo") || "KR").toUpperCase() === "US" ? GEO_CFG.US : GEO_CFG.KR;
  if (params.has("ids")) return handleYoutubeIds(env, ctx, origin, g, params.get("ids"), await ytBlockList(env));   // 2026-12-31 내 보관함
  if (params.get("cat") === "picks") return handleYoutubePicks(env, ctx, origin, debug, g, await ytBlockList(env));
  const cat = YT_CATS[params.get("cat")] ? params.get("cat") : "pop";
  const slot = ytSlotOf(cat, g);
  const cache = caches.default;
  const ck = new Request("https://trends-cache.local/yt-" + g.geo + "-" + cat + "-v3");   // v3: 공식 채널만(예능·스포츠·뉴스), v2: 3분 이하 빼기
  const fk = new Request("https://trends-cache.local/yt-" + g.geo + "-" + cat + "-fail");
  const kvKey = "yt3-" + g.geo + "-" + cat;
  const block = await ytBlockList(env);
  const send = (d, st) => new Response(JSON.stringify(ytApplyBlock(d, block)), { status: st || 200, headers: Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=" + (debug ? 0 : 600) }, corsHeaders(origin)) });
  let stored = null;
  const hit = await cache.match(ck);
  if (hit) { try { stored = await hit.json(); } catch (e) { stored = null; } }
  if (!stored || stored.slot !== slot) {
    let kv = null;
    try { kv = env.TRENDS_KV ? await env.TRENDS_KV.get(kvKey, "json") : null; } catch (e) { kv = null; }
    if (kv && (!stored || kv.slot >= stored.slot)) stored = kv;
  }
  const keep = (d) => ctx.waitUntil(cache.put(ck, new Response(JSON.stringify(d), { headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=86400" } })));
  // 12-22: 20개가 안 차면(검색이 잠깐 실패 등) 그 칸 내내 쓰지 않고 30분마다 다시 받아 봄
  // (한 칸에 최대 3번만 — 유튜브 한도 아끼기)
  const thinOld = (d) => d && d.items && d.items.length < YT_THIN && (d.tries || 0) < 3 && Date.now() - Date.parse(d.updated || 0) > 30 * 60 * 1000;
  if (!debug && stored && stored.slot === slot && stored.ver === ytVer(cat) && !thinOld(stored)) { if (!hit) keep(stored); return send(stored); }
  if (!debug && await cache.match(fk)) return stored ? send(Object.assign({ stale: true }, stored)) : send({ error: "waiting after failure", items: [] }, 503);
  const key = env.YT_API_KEY, log = [];
  let items = null;
  if (!key) log.push({ error: "YT_API_KEY 비밀 값이 없어요" });
  else { try { items = await ytBuild(cat, g, key, log, env, (stored || {}).items); } catch (e) { log.push({ error: String(e).slice(0, 160) }); } }
  const tries = stored && stored.slot === slot && stored.ver === ytVer(cat) ? (stored.tries || 0) + 1 : 0;
  // 17:1x: 새로 받은 게 20개 이상이면 늘 새것으로 (예전엔 개수가 같으면 옛 목록을 남겨 조회수 적은 옛 영상이 계속 보였음)
  if (items && items.length && tries && items.length < YT_THIN && stored.items && stored.items.length >= items.length) {
    // 다시 받아도 더 많지 않으면 예전 목록 그대로, 시도 횟수·시각만 고쳐 30분 뒤에 또
    const again = Object.assign({}, stored, { tries, updated: new Date().toISOString() });
    keep(again);
    try { if (env.TRENDS_KV) ctx.waitUntil(env.TRENDS_KV.put(kvKey, JSON.stringify(again), { expirationTtl: 7 * 86400 })); } catch (e) { /* 무시 */ }
    return send(debug ? Object.assign({ log: log.concat([{ note: "새 목록이 더 많지 않아 그대로", tries }]) }, again) : again);
  }
  if (items && items.length) {
    const data = { kind: "youtube", ver: ytVer(cat), geo: g.geo, cat, slot, updated: new Date().toISOString(), source: "YouTube", items };
    if (tries) data.tries = tries;
    keep(data);
    try { if (env.TRENDS_KV) ctx.waitUntil(env.TRENDS_KV.put(kvKey, JSON.stringify(data), { expirationTtl: 7 * 86400 })); } catch (e) { /* 무시 */ }
    return send(debug ? Object.assign({ log }, data) : data);
  }
  ctx.waitUntil(cache.put(fk, new Response("1", { headers: { "Cache-Control": "public, max-age=" + YT_FAIL_SEC } })));
  if (stored) return send(Object.assign({ stale: true }, debug ? { log } : {}, stored));
  return send({ error: "youtube failed", log: debug ? log : undefined, items: [] }, 502);
}

async function handle(request, env, ctx) {
  {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
    if (request.method !== "GET") return reply({ error: "GET only" }, 405, origin);
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply({ error: "origin not allowed" }, 403, origin);

    const params = new URL(request.url).searchParams;
    const debug = params.has("debug");
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/news") return handleNews(request, env, ctx, origin, params, debug);   // 2026-12-20 네이버 뉴스 검색
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/youtube") return handleYoutube(env, ctx, origin, debug, params);   // 2026-12-21 오늘의 유튜브
    if (new URL(request.url).pathname.replace(/\/+$/, "") === "/music") return handleMusic(env, ctx, origin, debug, (params.get("geo") || "KR").toUpperCase() === "US" ? "US" : "KR");   // 오늘의 유튜브 음악 (영문 홈 ?geo=US)
    const geo = GEOS.includes((params.get("geo") || "KR").toUpperCase()) ? (params.get("geo") || "KR").toUpperCase() : "KR";
    const cache = caches.default;
    const dataKey = new Request("https://trends-cache.local/" + geo.toLowerCase() + "-v2");      // 한국은 예전과 같은 이름 (kr-v2)
    const failKey = new Request("https://trends-cache.local/" + geo.toLowerCase() + "-v2-fail");

    // 보관 중인 목록 (먼저 캐시, 없으면 보관함 KV)
    let stored = null;
    const hit = await cache.match(dataKey);
    if (hit) { try { stored = await hit.json(); } catch (e) { stored = null; } }
    let kv = null, kvRead = false;
    if (!stored || ageOf(stored) >= FRESH_SECONDS) {
      kv = await kvGet(env, geo); kvRead = true;
      if (kv && ageOf(kv) < ageOf(stored)) stored = kv;   // 더 새 것으로
    }
    const putCache = (d) => ctx.waitUntil(cache.put(dataKey, new Response(JSON.stringify(d), {
      headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + KEEP_SECONDS },
    })));
    const age = ageOf(stored);

    if (!debug && stored && age < FRESH_SECONDS) {
      // 번역이 빠진 목록이면 (10분에 한 번만) 번역을 붙여서 보관 — 2026-12-06
      if (env.AI && missingTr(geo, stored)) {
        const tryKey = new Request("https://trends-cache.local/tr-try-" + geo.toLowerCase());
        if (!(await cache.match(tryKey))) {
          await cache.put(tryKey, new Response("1", { headers: { "Cache-Control": "public, max-age=600" } }));
          stored = JSON.parse(JSON.stringify(stored));
          await addTranslations(env, geo, stored.items, []);
          putCache(stored);
          return reply(stored, 200, origin);
        }
      }
      if (!hit || stored === kv) putCache(stored);   // 다른 지역 서버가 KV에 넣어 둔 새 목록 → 이 지역 캐시에도
      return reply(applyFix(geo, stored), 200, origin);
    }
    if (!debug && await cache.match(failKey)) {
      return stored ? reply(applyFix(geo, stored), 200, origin) : reply({ error: "waiting after failure", items: [] }, 503, origin);
    }

    const log = [];
    const items = await fetchTrends(geo, log);
    if (items) {
      await addTranslations(env, geo, items, log);   // 일본 → 한글, 한국 → 영어 (AI 연결했을 때만)
      const data = { updated: new Date().toISOString(), source: "Google Trends", geo, items };
      putCache(data);
      if (!kvRead) kv = await kvGet(env, geo);
      if (!kv || ageOf(kv) >= KV_SAVE_SECONDS) ctx.waitUntil(kvPut(env, geo, data));
      return reply(debug ? Object.assign({ log, kv: env.TRENDS_KV ? "connected" : "not connected", ai: env.AI ? "connected" : "not connected" }, data) : data, 200, origin);
    }

    ctx.waitUntil(cache.put(failKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + FAIL_SECONDS } })));
    if (stored && !debug) return reply(applyFix(geo, stored), 200, origin);   // 예전 목록이라도 보여 주기
    return reply({ error: "google refused", log, kv: env.TRENDS_KV ? "connected" : "not connected", items: stored ? applyFix(geo, stored).items : [] }, 502, origin);
  }
}

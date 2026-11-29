// =========================================================
// 지금 뜨는 검색어 Worker (2026-11-29)
// Google 트렌드 "실시간 인기"(한국) RSS를 받아서 검색어만 골라 JSON으로 돌려줘요.
// - 뉴스 기사 제목·사진(RSS 안의 ht:news_item, ht:picture)은 언론사 저작물이라 버려요.
// - 금지어가 들어간 검색어는 빼요 (아래 BLOCK_WORDS에 더하면 돼요).
// - 30분 캐시: 구글에는 30분에 한 번만 물어봐요.
// - 방문자 브라우저 대신 이 Worker가 구글에 접속하므로 방문자 정보는 구글로 가지 않아요.
// Cloudflare에 새 Worker를 만들고 이 내용을 통째로 붙여넣은 뒤 Deploy.
// =========================================================

// 차례로 시도할 주소 (앞에서 막히면 다음 주소)
const RSS_URLS = [
  "https://trends.google.com/trending/rss?geo=KR",
  "https://trends.google.co.kr/trending/rss?geo=KR",
  "https://trends.google.com/trends/trendingsearches/daily/rss?geo=KR",
];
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

const FRESH_SECONDS = 1800;   // 30분이 지나면 새로 받기
const KEEP_SECONDS = 86400;   // 받은 목록은 24시간 보관 (새로 받기 실패하면 이걸 보여 줌)
const FAIL_SECONDS = 600;     // 실패하면 10분 동안은 구글에 다시 안 물어봄
const MAX_ITEMS = 10;         // 홈에 보여 줄 개수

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
  return BLOCK_WORDS.some((w) => low.includes(w.toLowerCase()));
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
async function fetchTrends(log) {
  let cookie = "";
  for (let round = 0; round < 2; round++) {
    for (const u of RSS_URLS) {
      try {
        const h = Object.assign({}, BROWSER_HEADERS, cookie ? { Cookie: cookie } : {});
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
        const home = await fetch("https://trends.google.com/trending?geo=KR", { headers: BROWSER_HEADERS, redirect: "manual" });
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

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders(origin) });
    if (request.method !== "GET") return reply({ error: "GET only" }, 405, origin);
    if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply({ error: "origin not allowed" }, 403, origin);

    const debug = new URL(request.url).searchParams.has("debug");
    const cache = caches.default;
    const dataKey = new Request("https://trends-cache.local/kr-v2");
    const failKey = new Request("https://trends-cache.local/kr-v2-fail");

    // 보관 중인 목록
    let stored = null;
    const hit = await cache.match(dataKey);
    if (hit) { try { stored = await hit.json(); } catch (e) { stored = null; } }
    const age = stored ? (Date.now() - Date.parse(stored.updated)) / 1000 : Infinity;

    if (!debug && stored && age < FRESH_SECONDS) return reply(stored, 200, origin);
    if (!debug && await cache.match(failKey)) {
      return stored ? reply(stored, 200, origin) : reply({ error: "waiting after failure", items: [] }, 503, origin);
    }

    const log = [];
    const items = await fetchTrends(log);
    if (items) {
      const data = { updated: new Date().toISOString(), source: "Google Trends", items };
      ctx.waitUntil(cache.put(dataKey, new Response(JSON.stringify(data), {
        headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=" + KEEP_SECONDS },
      })));
      return reply(debug ? Object.assign({ log }, data) : data, 200, origin);
    }

    ctx.waitUntil(cache.put(failKey, new Response("1", { headers: { "Cache-Control": "public, max-age=" + FAIL_SECONDS } })));
    if (stored && !debug) return reply(stored, 200, origin);   // 예전 목록이라도 보여 주기
    return reply({ error: "google refused", log, items: stored ? stored.items : [] }, 502, origin);
  },
};

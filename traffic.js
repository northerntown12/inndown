/* =====================================================================
   traffic.js — 홈 날씨 칸 위 [☀️ 날씨 | 🚗 고속도로] 탭 (2026-12-14, 한국어 홈만)
   - 🚗 고속도로: 내비게이션처럼 — 상행·하행을 진행 방향 오른쪽 두 줄로, 흰 테두리 도로 + 교통 상황 색
     (🟢 원활 80km/h↑ · 🟡 서행 40~80 · 🔴 정체 40 미만 · 회색 정보 없음), 고속도로 번호 표지, 주요 도시 이름
   - 지도를 누르거나 [크게 ↗] → 큰 지도 (＋/－·끌어서 이동·마우스 휠), 정체 구간 전체 목록
   - 데이터: 2026-12-28부터 도로 색 = 국가교통정보센터(its.go.kr), 10분마다. 사고·공사·휴게소·기름값 = 한국도로공사(data.ex.co.kr) → Cloudflare Worker(worker-traffic.js)가 받아 둠
     (인증키는 Worker 비밀 변수에만. 이 파일·사이트에는 없음)
   - 지도 바탕: Natural Earth (퍼블릭 도메인, 상업적 이용·수정 허용)
   - 영문 홈에서는 아무것도 하지 않아요 (2026-12-14 사용자 요청)
   - 되돌리려면 index.html의 traffic.js 줄만 빼기
   ===================================================================== */
(function () {
    "use strict";
    if ((document.documentElement.getAttribute("lang") || "").toLowerCase().indexOf("en") === 0) return;   // 영문 홈 제외
    var WORKER = "https://steep-frog-46b3.sumerboy.workers.dev/";   // Cloudflare에 만든 Worker 주소 (2026-12-14 사용자가 만듦)
    var REFRESH = 5 * 60 * 1000;

    var wx = document.getElementById("weather-widget");
    if (!wx) return;
    var square = wx.closest(".square") || wx.parentNode;

    /* ---------- 지도 바탕 (Natural Earth) ---------- */
    var MAP = { W: 297.8, H: 440.0, LON0: 125.95, LAT1: 38.65, K: 100.0, C: 0.80489 };
    var KOR = "M194,3 216,51 239,85 251,97 251,104 254,105 257,114 272,137 276,152 280,158 279,163 284,192 280,203 281,224 277,233 276,245 280,255 276,261 282,266 290,257 293,263 289,271 286,290 281,301 283,305 282,314 279,318 276,312 277,317 274,320 275,330 267,333 266,340 261,349 255,350 256,354 254,356 251,353 247,359 245,357 246,360 242,360 242,351 239,357 237,353 236,357 229,357 228,354 226,357 224,355 221,355 221,351 220,353 215,351 213,344 212,347 215,358 217,359 203,355 204,357 196,360 195,364 204,360 205,365 199,367 201,369 200,376 203,376 200,381 196,381 198,379 192,378 191,375 194,374 192,370 189,374 183,371 182,376 176,376 174,373 169,372 171,357 165,362 166,366 161,367 159,363 156,370 144,369 142,366 142,371 138,374 136,375 132,370 131,374 133,379 137,384 141,381 147,380 144,392 137,392 135,395 136,403 130,399 132,390 128,384 126,376 123,381 114,383 119,385 113,389 116,389 117,395 122,399 124,401 121,401 124,403 125,406 113,406 113,410 120,411 111,418 112,420 110,421 103,410 98,412 99,414 95,411 102,401 100,408 104,407 106,402 104,398 107,394 110,400 113,395 111,391 108,393 104,388 101,396 95,396 85,404 84,411 80,415 80,420 76,420 76,423 69,420 69,408 67,406 65,409 66,413 63,414 65,417 61,420 63,422 60,421 55,425 53,435 46,436 46,431 43,430 46,424 42,422 43,418 42,418 43,414 48,414 45,412 47,409 35,412 32,407 30,408 28,406 30,404 26,401 27,390 30,390 33,395 32,397 34,404 41,407 42,405 39,404 38,400 35,401 34,394 40,394 40,398 47,403 46,400 53,402 54,402 45,393 33,390 41,387 47,390 48,385 55,386 58,384 50,383 51,377 50,375 48,377 48,380 45,387 43,386 43,384 34,386 38,376 36,370 39,367 34,368 33,372 29,371 30,371 28,368 32,368 34,363 30,357 28,356 29,358 27,360 24,353 27,351 29,353 32,349 32,355 37,359 38,363 40,355 34,348 33,341 29,342 34,340 33,339 37,328 41,330 38,326 44,312 56,308 60,312 58,306 45,307 41,305 42,301 52,294 57,286 63,286 67,289 68,286 61,280 68,279 71,276 69,274 63,276 53,276 53,272 46,271 46,268 64,266 74,259 60,265 55,257 56,257 51,252 47,250 44,252 44,249 47,248 53,248 47,243 51,236 45,233 51,230 46,228 44,223 54,218 44,220 43,215 45,212 42,211 41,205 45,205 46,202 43,200 45,198 42,196 42,193 44,193 43,190 39,193 40,201 38,204 34,202 34,195 32,191 30,195 28,195 32,204 28,207 26,193 18,198 17,195 21,192 17,189 15,195 14,189 17,183 19,187 21,187 19,184 23,183 20,183 21,179 19,176 23,175 23,178 26,178 27,169 29,168 30,177 27,185 33,186 30,180 33,181 37,179 34,177 38,173 33,169 34,168 31,166 32,165 40,165 39,169 43,171 42,178 43,181 46,170 51,175 44,165 50,167 45,163 44,160 54,165 55,174 59,166 68,169 67,176 71,174 72,186 71,187 73,190 74,182 77,183 73,178 84,173 84,168 88,166 83,167 82,172 77,172 70,165 77,164 76,155 72,161 65,160 66,153 74,150 74,147 71,149 69,146 59,152 61,149 58,147 62,144 59,143 57,140 66,140 67,143 70,138 74,138 60,132 62,127 58,126 56,129 54,127 55,124 52,121 52,118 56,115 52,114 47,88 57,89 57,98 65,101 59,96 60,82 58,82 58,71 65,67 78,52 82,43 92,36 115,33 123,35 145,32 149,36 168,35 179,29 185,22 188,17 188,7 194,3ZM35,216 39,224 33,224 34,220 32,221 33,218 30,218 29,207 31,205 34,206 35,213 37,216 35,216ZM101,416 104,419 103,422 98,423 94,421 95,418 101,416ZM35,417 32,424 29,423 29,425 21,429 16,429 16,426 12,425 22,412 26,413 24,408 30,412 32,410 35,417ZM149,394 150,403 148,407 144,402 146,398 146,394 149,394ZM171,385 170,395 163,395 160,388 156,394 154,392 151,378 155,373 158,371 160,374 157,378 159,381 162,384 167,383 171,385ZM225,379 223,381 225,386 220,384 218,388 221,391 212,394 215,392 214,388 211,390 210,387 213,386 214,381 208,384 204,378 211,374 217,376 214,370 221,366 220,365 222,362 223,363 224,371 223,377 225,376 225,379ZM45,112 51,116 40,123 33,121 33,118 44,114 45,112ZM44,105 37,105 34,102 38,100 34,92 34,85 37,83 46,88 48,102 44,105ZM66,435 59,435 60,433 56,431 56,426 61,426 66,435Z";
    var PRK = "M190,5 183,25 168,35 149,36 145,32 123,35 115,33 92,36 82,43 65,67 58,71 58,82 52,88 36,76 18,81 16,83 17,92 13,91 9,85 9,78 5,80 1,74 3,83 -2,81 -12,70 -12,66 -24,62 -24,-30 159,-30 182,-8 188,-11 194,-3 194,3 190,5Z";
    function px(lon) { return (lon - MAP.LON0) * MAP.C * MAP.K; }
    function py(lat) { return (MAP.LAT1 - lat) * MAP.K; }

    /* 고속도로 번호 (도로공사 노선코드 → 국가 고속도로 번호). 번호가 확실한 노선만 — 여기 없는 노선은 표지 없이 선만 */
    var ROUTE_NO = { "0010": 1, "0100": 10, "0101": 10, "0105": 105, "0120": 12, "0121": 12, "0140": 14, "0141": 14, "0150": 15, "0160": 16, "0170": 17,
        "0171": 171, "0172": 17, "0173": 17, "0175": 17, "0200": 20, "0201": 20, "0202": 20, "0251": 25, "0252": 25, "0270": 27,
        "0290": 29, "0300": 30, "0301": 30, "0351": 35, "0352": 35, "0370": 37, "0400": 40, "0450": 45, "0500": 50, "0520": 52, "0550": 55,
        "0552": 55, "0600": 60, "0650": 65, "0651": 65, "0652": 65, "0653": 65, "0700": 700, "1000": 100, "1100": 110, "1102": 110,
        "1103": 110, "1200": 120, "1300": 130, "1510": 151, "1710": 171, "1730": 173, "2510": 251, "3000": 300, "4000": 400, "4001": 400,
        "4002": 400, "4003": 400, "4005": 400, "4006": 400, "4007": 400, "4510": 451, "5510": 551, "6000": 600 };   // 2026-12-19: 민자 등 15개 노선 번호 추가, 익산평택 151→17
    /* 작은 지도에서 표지를 붙일 큰 노선 */
    var MAIN = { "0010": 1, "0100": 1, "0150": 1, "0251": 1, "0352": 1, "0351": 1, "0450": 1, "0500": 1, "0550": 1, "0600": 1, "0120": 1, "0300": 1, "0400": 1, "1000": 1 };
    var CITIES = [["서울", 126.978, 37.566, 1], ["인천", 126.705, 37.456, 0], ["춘천", 127.730, 37.881, 0], ["강릉", 128.876, 37.752, 1],
        ["원주", 127.920, 37.342, 0], ["청주", 127.489, 36.642, 0], ["대전", 127.385, 36.351, 1], ["천안", 127.152, 36.815, 0],
        ["전주", 127.148, 35.824, 0], ["광주", 126.852, 35.160, 1], ["목포", 126.392, 34.812, 0], ["대구", 128.601, 35.871, 1],
        ["포항", 129.343, 36.019, 0], ["울산", 129.311, 35.539, 0], ["창원", 128.681, 35.228, 0], ["부산", 129.075, 35.180, 1]];

    var COLOR = { 0: "#a9b0b8", 1: "#20b356", 2: "#ffae00", 3: "#f2362f" };

    var css = [
        /* 2026-12-16: 탭은 날씨 칸 안 오른쪽 위 모서리 (제목 "날씨 정보" 위 빈 줄). 교통상황일 때는 머리줄 [크게] 왼쪽으로 옮겨요 */
        ".wx-tabs { position: absolute; right: 5px; top: 3px; z-index: 6; display: flex; }",
        ".wx-tab { border: 1px solid rgba(255,255,255,.95); background: rgba(255,255,255,.92); color: #1d4f91; font: 800 9.5px/1 'Noto Sans KR', 'Malgun Gothic', sans-serif;",
        "  height: 16px; padding: 0 7px; border-radius: 9px; cursor: pointer; white-space: nowrap; box-shadow: 0 1px 3px rgba(10,40,90,.25); letter-spacing: -0.2px; }",
        ".wx-tab:hover { background: #1d4f91; color: #fff; border-color: #1d4f91; }",
        ".trf-head .wx-tabs { position: static; flex: none; }",
        /* 2026-12-16 (시안 B 채택): 오른쪽 위 모서리 작은 네모 탭 — "전국도로 / 교통상황" 4글자씩 두 줄 */
        ".wx-tabs > .wx-tab:not(.on) { height: auto; padding: 3px 5px; border-radius: 6px; line-height: 1.2; text-align: center; white-space: nowrap; font-size: 9.5px; }",
        ".trf-host .trf-head h3 { font-size: 12.5px; letter-spacing: -0.3px; } .trf-host .trf-car, .trf-host .trf-bigt { display: none; } .trf-host .trf-head { gap: 4px; padding-right: 6px; }",   /* PC 작은 칸: 탭 자리 때문에 제목 조금 작게 */
        ".trf-head .wx-tab { height: auto; padding: 3px 6px; font-size: 10px; border-radius: 6px; background: #fff8e6; color: #8a5a00; border-color: #e6c27a; box-shadow: none; }",
        ".trf-head .wx-tab:hover { background: #f0a500; color: #fff; border-color: #f0a500; }",
        ".trf-panel { position: absolute; inset: 2px; z-index: 5; display: none; flex-direction: column; border-radius: 10px; overflow: hidden;",
        "  background: #fff; border: 1px solid #c3cfdc; color: #22303f; font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; }",
        ".trf-on .trf-panel { display: flex; }",
        ".trf-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px 4px 10px; }",
        ".trf-head h3 { margin: 0; font-size: 13.5px; font-weight: 800; color: #1b2c44; white-space: nowrap; }",
        ".trf-time { font-size: 10px; color: #6a7686; white-space: nowrap; margin-left: auto; }",
        ".trf-big { flex: none; display: inline-flex; align-items: center; justify-content: center; gap: 4px; box-sizing: border-box; min-width: 20px; height: 20px; border: 0; background: #e8eef6; color: #2b4a73; font: 700 10px/1 'Noto Sans KR', 'Malgun Gothic', sans-serif; border-radius: 6px; padding: 0 4px; cursor: pointer; transition: background .15s, color .15s; }",   /* 2027-01-02: 양쪽 화살표 → 한쪽 화살표(↗), 테두리 없는 깔끔한 단추 */
        ".trf-big svg { display: block; width: 12px; height: 12px; }",
        ".trf-big:focus-visible { outline: 2px solid #1d4ed8; outline-offset: 1px; }",
        ".trf-big:hover { background: #2b4a73; color: #fff; }",
        ".trf-body { flex: 1 1 auto; min-height: 0; display: flex; gap: 6px; padding: 0 8px; }",
        ".trf-mapbox { flex: 0 0 auto; height: 100%; border-radius: 8px; overflow: hidden; cursor: zoom-in; background: #cfe5f6; }",
        ".trf-mapbox svg { display: block; width: 100%; height: 100%; }",
        ".trf-side { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 5px; font-size: 11px; padding-top: 1px; }",
        ".trf-legend { display: flex; flex-direction: column; gap: 2px; }",
        ".trf-legend span { display: flex; align-items: center; gap: 5px; white-space: nowrap; }",
        ".trf-legend i { width: 15px; height: 5px; border-radius: 3px; display: inline-block; box-shadow: 0 0 0 1px #fff, 0 0 0 2px #d4dae1; }",
        ".trf-legend b { margin-left: auto; font-weight: 700; color: #3d4b5c; }",
        ".trf-jam-t { font-weight: 800; color: #c62b25; margin-top: 2px; }",
        ".trf-jams { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; overflow: hidden; }",
        ".trf-jams li { line-height: 1.25; word-break: keep-all; }",
        ".trf-jams li b { color: #1b2c44; } .trf-jams li em { font-style: normal; color: #c62b25; font-weight: 700; white-space: nowrap; }",
        ".trf-more { color: #6a7686; font-size: .92em; }",
        ".trf-ok { color: #1e8a49; font-weight: 700; line-height: 1.35; }",
        ".trf-foot { display: flex; justify-content: space-between; gap: 6px; padding: 3px 10px 6px; font-size: 9.5px; color: #6a7686; }",
        ".trf-side { overflow: hidden; } .trf-jam-t { cursor: pointer; }",   /* 2026-12-16: 넘친 글씨가 아래 줄과 겹치지 않게 */
        ".trf-foot > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trf-foot > a { flex: none; white-space: nowrap; }",
        ".trf-foot a { color: inherit; }",
        ".trf-warn { background: #fff5dc; border: 1px solid #f0c75e; color: #7a5200; border-radius: 6px; padding: 3px 6px; font-size: .92em; line-height: 1.35; word-break: keep-all; }",
        ".trf-warn b { color: #5c3d00; }",
        ".trf-warn.trf-off { background: #eef2f6; border-color: #b8c4d2; color: #33475e; } .trf-warn.trf-off b { color: #1b2c44; }",   /* 2026-12-21 점검 중 */
        ".trf-warn .trf-wl { display: none; }",   /* 2026-12-16: PC 작은 칸은 짧은 문장(.trf-ws), 폰은 긴 문장(.trf-wl) */
        ".trf-dlg-s .trf-warn { padding: 7px 9px; font-size: 12.5px; }",
        ".trf-msg { margin: auto; font-size: 12px; color: #6a7686; text-align: center; line-height: 1.5; }",
        /* 번호 표지 · 도시 이름 */
        ".trf-head h3 { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .trf-head .trf-time, .trf-head .trf-big { flex: none; }",
        ".trf-head .trf-time { display: none; } .trf-head h3 { margin-right: auto; }",   /* 2026-12-15: PC 작은 칸은 좁아서 시각은 아래 줄로 */
        ".trf-svg text { font-family: 'Noto Sans KR', 'Malgun Gothic', Arial, sans-serif; }",
        /* 큰 지도 */
        ".trf-modal { position: fixed; inset: 0; z-index: 2147482500; background: rgba(15, 23, 35, .55); display: flex; align-items: center; justify-content: center; padding: 12px; }",
        ".trf-dlg { width: min(1040px, 100%); height: min(880px, 100%); background: #fff; border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 20px 60px rgba(0,0,0,.35); font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif; color: #22303f; }",
        ".trf-dlg-h { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-bottom: 1px solid #e3e8ee; }",
        ".trf-dlg-h h3 { margin: 0; font-size: 17px; font-weight: 800; color: #1b2c44; }",
        ".trf-dlg-h .trf-time { font-size: 12px; }",
        ".trf-x { border: 0; background: #eef2f6; color: #33475e; width: 32px; height: 32px; border-radius: 50%; font-size: 18px; line-height: 1; cursor: pointer; }",
        ".trf-x:hover { background: #33475e; color: #fff; }",
        ".trf-dlg-b { flex: 1 1 auto; min-height: 0; display: flex; }",
        ".trf-view { position: relative; flex: 1 1 auto; min-width: 0; background: #cfe5f6; overflow: hidden; touch-action: none; cursor: grab; }",
        ".trf-view.drag { cursor: grabbing; }",
        ".trf-view svg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }",
        ".trf-zoom { position: absolute; right: 10px; top: 10px; display: flex; flex-direction: column; gap: 4px; z-index: 2; }",
        ".trf-zoom button { width: 34px; height: 34px; border: 1px solid #c3cfdc; background: #fff; color: #2b4a73; border-radius: 8px; font: 800 18px/1 Arial, sans-serif; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,.12); }",
        ".trf-zoom button:hover { background: #2b4a73; color: #fff; }",
        ".trf-zoom .trf-fit { font-size: 12px; }",
        ".trf-hint { position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: #3d4b5c; background: rgba(255,255,255,.85); padding: 3px 8px; border-radius: 6px; }",
        ".trf-dlg-s { flex: 0 0 270px; border-left: 1px solid #e3e8ee; padding: 12px 14px; overflow: auto; font-size: 13px; display: flex; flex-direction: column; gap: 10px; }",
        ".trf-dlg-s .trf-legend { gap: 5px; } .trf-dlg-s .trf-legend i { width: 22px; height: 6px; }",
        ".trf-dlg-s .trf-jams { gap: 6px; overflow: visible; } .trf-dlg-s .trf-jams li { padding: 6px 8px; background: #fff4f3; border-radius: 8px; }",
        ".trf-dir { font-size: 11.5px; color: #5d6a7a; line-height: 1.5; background: #f4f7fb; border-radius: 8px; padding: 7px 9px; }",
        ".trf-dlg-f { padding: 6px 14px; border-top: 1px solid #e3e8ee; font-size: 11px; color: #6a7686; display: flex; justify-content: space-between; gap: 8px; }",
        ".trf-dlg-f a { color: inherit; }",
        "@media (max-width: 760px) {",
        "  .trf-modal { padding: 0; height: 100vh; height: 100dvh; }",   /* 2026-12-15: 폰에서는 큰 지도를 화면 가득 */
        "  .trf-dlg { width: 100%; height: 100%; border-radius: 0; box-shadow: none; } .trf-dlg-b { flex-direction: column; }",
        "  .trf-dlg-h { padding: 8px 10px 8px 14px; } .trf-dlg-h h3 { font-size: 16px; }",
        "  .trf-dlg-s { flex: 0 0 auto; max-height: 30%; border-left: 0; border-top: 1px solid #e3e8ee; font-size: 12.5px; }",
        "  .trf-zoom button { width: 40px; height: 40px; }",
        "  .trf-dlg-f { font-size: 10.5px; padding: 6px 12px calc(6px + env(safe-area-inset-bottom)); } .trf-dlg-f > * { white-space: nowrap; } .trf-long { display: none; }",
        "}",
        /* 2026-12-15: 폰을 가로로 돌렸을 때도 화면 가득 (지도 왼쪽 · 범례 오른쪽, 닫기 버튼 항상 보이게) */
        "@media (hover: none) and (pointer: coarse) and (max-height: 520px) {",
        "  .trf-modal { padding: 0; height: 100vh; height: 100dvh; }",
        "  .trf-dlg { width: 100%; height: 100%; border-radius: 0; box-shadow: none; }",
        "  .trf-dlg-h { padding: 4px 10px 4px 14px; } .trf-dlg-h h3 { font-size: 15px; } .trf-x { width: 34px; height: 34px; }",
        "  .trf-dlg-s { flex: 0 0 230px; font-size: 12px; gap: 6px; padding: 8px 10px; }",
        "  .trf-dlg-f { font-size: 10px; padding: 3px 12px calc(3px + env(safe-area-inset-bottom)); } .trf-dlg-f > * { white-space: nowrap; } .trf-long { display: none; }",
        "  .trf-zoom { top: 6px; } .trf-zoom button { width: 36px; height: 36px; }",
        "}",
        ".trf-zoom .trf-fit { white-space: nowrap; letter-spacing: -0.5px; }",
        /* 폰: 칸 위에 탭 자리 만들기 */
        "@media (max-width: 768px), (hover: none) and (max-width: 1000px) {",
                "  .wx-tab { font-size: 11px; height: 19px; padding: 0 9px; border-radius: 10px; } .wx-tabs > .wx-tab:not(.on) { font-size: 11px; padding: 4px 7px; } .wx-tabs { top: 3px; right: 7px; } .trf-head .wx-tab { font-size: 11.5px; padding: 4px 8px; }",
        "  .trf-head .trf-time { display: inline; } .trf-head h3 { margin-right: 0; } .trf-ftime { display: none; }",
        "  .trf-warn .trf-wl { display: inline; } .trf-warn .trf-ws { display: none; }",
        "  .trf-host .trf-head h3 { font-size: 15px; letter-spacing: 0; } .trf-host .trf-car, .trf-host .trf-bigt { display: inline; } .trf-host .trf-head { gap: 6px; padding-right: 8px; } .trf-head h3 { font-size: 15px; } .trf-time { font-size: 11px; } .trf-side { font-size: 12.5px; } .trf-foot { font-size: 10.5px; } .trf-big { height: 32px; font-size: 13px; padding: 0 9px; gap: 5px; border-radius: 8px; } .trf-big svg { width: 20px; height: 20px; }",
        "}",
        "@media (max-width: 385px) { .trf-host .trf-bigt { display: none; } }",   /* 2027-01-02: 좁은 폰은 화살표만 크게, 제목이 안 잘리게 */
        "@media (max-width: 345px) { .trf-host .trf-car { display: none; } }"
    ].join("\n");
    var st = document.createElement("style");
    st.id = "traffic-css";
    st.textContent = css;
    document.head.appendChild(st);

    if (getComputedStyle(square).position === "static") square.style.position = "relative";
    square.classList.add("trf-host");
    square.style.overflow = "visible";

    var tabs = document.createElement("div");
    tabs.className = "wx-tabs";
    tabs.setAttribute("role", "tablist");
    /* 2026-12-16: 왼쪽 [날씨|고속도로] 탭 두 개 → 날씨 칸 안 오른쪽 위 작은 탭 하나 "🚗 전국도로교통상황".
       누르면 교통상황, 교통상황에서는 머리줄 [크게] 왼쪽의 "☀️ 날씨"(누르면 날씨로) */
    var TAB_TRF = "🚗 전국도로교통상황", TAB_WX = "☀️ 날씨", TAB_TRF_HTML = '전국도로<br>교통상황';
    tabs.innerHTML = '<button type="button" class="wx-tab" aria-pressed="false" data-t="trf" title="전국 고속도로 교통상황 보기">' + TAB_TRF_HTML + '</button>';
    square.appendChild(tabs);

    var panel = document.createElement("div");
    panel.className = "trf-panel";
    panel.setAttribute("role", "tabpanel");
    panel.innerHTML =
        '<div class="trf-head"><h3 title="전국 고속도로 교통상황"><span class="trf-car">🚗 </span>고속도로 교통상황</h3><span class="trf-time"></span><button type="button" class="trf-big" title="큰 지도로 보기" aria-label="큰 지도로 보기"><span class="trf-bigt">크게</span><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 9.5 9.5 2.5M3.9 2.5h5.6v5.6" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>' +
        '<div class="trf-body"><p class="trf-msg">불러오는 중...</p></div>' +
        '<div class="trf-foot"><span><span class="trf-ftime"></span>10분마다 새 정보</span><a class="trf-src" href="https://www.its.go.kr/" target="_blank" rel="noopener noreferrer">출처: 국가교통정보센터</a></div>';
    square.appendChild(panel);

    var timer = null, lateTimer = null, LATE_POLL = 60 * 1000, AGAIN = 8000, againAt = 0, lastData = null, lastAt = 0, retryT = null, retryN = 0, badT = null, badN = 0, seq = 0, flyAt = 0;
    function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

    /* ---------- 지도 그리기 ----------
       sc = 화면 1px 당 지도 단위 배율(지도 단위 × sc = 화면 px). 선 굵기·상하행 간격·표지 크기는 화면 px 기준으로 맞춰요 */
    function roadsSVG(d, sc, big) {
        var off = (big ? 2.1 : 1.15) / sc;            // 상하행 간격 (진행 방향 오른쪽으로)
        var wCol = big ? 2.6 : 1.5, wCase = wCol + (big ? 2 : 1.3);
        var byG = { 0: [], 1: [], 2: [], 3: [] }, all = [];
        (d.s || []).forEach(function (s) {
            var seg = "", G = window.TRAFFIC_GEO, line = G && window.TrafficMap ? window.TrafficMap.lineOf(s) : null;
            if (line && line.length > 2) {
                /* 2026-12-16: 실제 도로 모양(traffic-geo.js) — 점마다 진행 방향 오른쪽으로 살짝 띄워요 */
                var P = line.map(function (q) { return [px(q[0]), py(q[1])]; }), n = P.length;
                P.forEach(function (q, i) {
                    var a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
                    var dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
                    seg += (i ? "L" : "M") + (q[0] - dy / L * off).toFixed(1) + "," + (q[1] + dx / L * off).toFixed(1);
                });
            } else {
                var x1 = px(s[0]), y1 = py(s[1]), x2 = px(s[2]), y2 = py(s[3]);
                var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1;
                var ox = -dy / L * off, oy = dx / L * off;   // 화면(아래로 +y)에서 진행 방향 오른쪽
                seg = "M" + (x1 + ox).toFixed(1) + "," + (y1 + oy).toFixed(1) + "L" + (x2 + ox).toFixed(1) + "," + (y2 + oy).toFixed(1);
            }
            all.push(seg);
            (byG[s[4]] || byG[0]).push(seg);
        });
        var out = '<path d="' + all.join("") + '" fill="none" stroke="#ffffff" stroke-width="' + wCase + '" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
        [0, 1, 2, 3].forEach(function (g) {
            if (byG[g].length) out += '<path d="' + byG[g].join("") + '" fill="none" stroke="' + COLOR[g] + '" stroke-width="' + (g === 3 ? wCol + .5 : wCol) + '" stroke-linecap="round" vector-effect="non-scaling-stroke"/>';
        });
        return out;
    }
    function shield(n, x, y, s) {
        var w = String(n).length >= 3 ? 15 : String(n).length === 2 ? 12.5 : 11;   // 화면 px 기준 너비
        return '<g transform="translate(' + x.toFixed(1) + "," + y.toFixed(1) + ") scale(" + s.toFixed(4) + ')">' +
            '<path d="M' + (-w / 2) + ',-6.5 H' + (w / 2) + ' V3 Q' + (w / 2) + ',7 0,8.5 Q' + (-w / 2) + ',7 ' + (-w / 2) + ',3 Z" fill="#1c4fa3" stroke="#fff" stroke-width="1.1"/>' +
            '<path d="M' + (-w / 2 + .6) + ',-5.9 H' + (w / 2 - .6) + ' V-3.6 H' + (-w / 2 + .6) + ' Z" fill="#e23b32"/>' +
            '<text x="0" y="4.2" text-anchor="middle" font-size="' + (String(n).length >= 3 ? 7 : 8) + '" font-weight="800" fill="#fff" font-family="Arial, sans-serif">' + n + "</text></g>";
    }
    function labelsSVG(d, sc, big) {
        var s = (big ? 1.35 : 0.95) / sc, out = "";
        CITIES.forEach(function (c) {
            if (!big && !c[3]) return;
            var x = px(c[1]), y = py(c[2]), f = big ? 12 : 9;
            out += '<g transform="translate(' + x.toFixed(1) + "," + y.toFixed(1) + ") scale(" + (1 / sc).toFixed(4) + ')">' +
                '<circle r="' + (big ? 3 : 2.2) + '" fill="#fff" stroke="#55606e" stroke-width="1.2"/>' +
                '<text x="' + (big ? 5 : 3.5) + '" y="' + (big ? -4 : -3) + '" font-size="' + f + '" font-weight="700" fill="#3b4350" stroke="#fff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">' + c[0] + "</text></g>";
        });
        var r = d.r || {};
        Object.keys(r).forEach(function (code) {
            var n = ROUTE_NO[code];
            if (!n || (!big && !MAIN[code])) return;
            out += shield(n, px(r[code][1]), py(r[code][2]), s);
        });
        return out;
    }
    function baseSVG() {
        return '<path d="' + PRK + '" fill="#eceae3" stroke="#d6d2c6" stroke-width="1" vector-effect="non-scaling-stroke"/>' +
            '<path d="' + KOR + '" fill="#f7f5ef" stroke="#c9c4b6" stroke-width="1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
    }
    function legendHTML(d) {
        var n = d.n || {};
        return '<div class="trf-legend">' +
            '<span><i style="background:' + COLOR[1] + '"></i>원활<b>' + (n[1] || 0) + "</b></span>" +
            '<span><i style="background:' + COLOR[2] + '"></i>서행<b>' + (n[2] || 0) + "</b></span>" +
            '<span><i style="background:' + COLOR[3] + '"></i>정체<b>' + (n[3] || 0) + "</b></span>" +
            '<span><i style="background:' + COLOR[0] + '"></i>정보 없음<b>' + (n[0] || 0) + "</b></span></div>";
    }
    function jamItem(c) {
        var no = ROUTE_NO[c[3]];
        return "<li><b>" + (no ? no + "번 " : "") + esc(c[0]) + "</b> " + esc(c[1]) + " <em>" + c[2] + "km/h</em></li>";
    }
    /* 2026-12-16: 오늘이 아닌 데이터면 날짜도 (예: 12/15 19:10 기준) */
    function timeText(d) {
        if (!(d && d.t && d.t.length >= 12)) return "";
        var now = new Date(), today = String(now.getFullYear()) + ("0" + (now.getMonth() + 1)).slice(-2) + ("0" + now.getDate()).slice(-2);
        var day = d.t.slice(0, 8) === today ? "" : (+d.t.slice(4, 6)) + "/" + (+d.t.slice(6, 8)) + " ";
        return day + d.t.slice(8, 10) + ":" + d.t.slice(10, 12) + " 기준";
    }
    /* 2026-12-18: 도로공사 기준 시각이 지금보다 20분 넘게 뒤처지면(데이터는 오지만 갱신이 늦음) 몇 분 늦었는지. 아니면 0 */
    var LATE_MIN = 20;
    function lateMin(d) {
        if (!(d && d.t && d.t.length >= 12) || d.stale || d.thin) return 0;
        var t = Date.UTC(+d.t.slice(0, 4), +d.t.slice(4, 6) - 1, +d.t.slice(6, 8), +d.t.slice(8, 10) - 9, +d.t.slice(10, 12));   // 한국 시각
        var m = Math.floor((Date.now() - t) / 60000);
        return m >= LATE_MIN && m < 60 * 24 * 3 ? m : 0;
    }
    function isLate(d) { return !!(d && (d.stale || d.thin || lateMin(d))); }
    /* 2026-12-21: 도로공사 자료가 1시간(OFF_MIN) 넘게 멈추면 옛 정체 색이 헷갈리니까 모든 도로를 회색(정보 없음)으로,
       정체 목록도 비우고 "도로공사 자료 점검 중" 안내만 (d.off). 새 정상 자료가 오면 저절로 원래대로 */
    var OFF_MIN = 60;
    function ageMin(d) {
        if (!(d && d.t && d.t.length >= 12)) return 0;
        var t = Date.UTC(+d.t.slice(0, 4), +d.t.slice(4, 6) - 1, +d.t.slice(6, 8), +d.t.slice(8, 10) - 9, +d.t.slice(10, 12));   // 한국 시각
        return Math.floor((Date.now() - t) / 60000);
    }
    function blankIfDead(d) {
        if (!d || d.off || !d.s) return d;
        if ((d.stale || d.thin || lateMin(d)) && ageMin(d) >= OFF_MIN) {
            d.off = 1;
            d.s = d.s.map(function (x) { var y = x.slice(); y[4] = 0; return y; });
            d.c = [];
            d.n = { 0: d.s.length, 1: 0, 2: 0, 3: 0 };
        }
        return d;
    }
    window.__trafficBlank = blankIfDead;   // 큰 지도(traffic-map.js)도 같은 기준
    function lateText(m) { return m >= 60 ? Math.floor(m / 60) + "시간 " + (m % 60 ? (m % 60) + "분 " : "") : m + "분 "; }
    /* 2026-12-16: 도로공사 데이터가 비정상일 때 안내 (Worker가 stale·thin 표시를 붙여 보내요) */
    /* 2026-12-24 16:35 사용자: 자료가 30분(WARN_MIN) 이상 묵었을 때부터만 안내 문구. 그 전에는 문구 없이 기준 시각만 계속 보여 줌 */
    var WARN_MIN = 30;
    /* 2026-12-28 16:37: 폰에서 다른 앱을 쓰다 돌아오면 아까 받아 둔 옛 자료가 남아 있음 → 새로 받는 1~2초 동안은 "늦어지고 있어요" 대신 "받는 중".
       d.__at = 받은 때, d.__bad = 다시 받기에 실패함(그때는 원래 안내) */
    var OLD_COPY = 6 * 60 * 1000;
    function waiting(d) { return !!(d && d.__at && !d.__bad && Date.now() - d.__at > OLD_COPY); }
    window.__trafficWait = waiting;   // 큰 지도(traffic-map.js)도 같은 기준
    /* 2026-12-28: 국가교통정보센터 자료(src "its")면 안내 글의 이름도 그쪽으로 */
    function warnHTML(d, big) { var h = warnHTML0(d, big); return d.src === "its" ? h.replace(/도로공사/g, "국가교통정보센터") : h; }
    function warnHTML0(d, big) {
        if (waiting(d)) return ageMin(d) < WARN_MIN && !d.off ? "" : '<div class="trf-warn">📡 새 교통 정보를 받는 중이에요</div>';
        if (!d.thin && !d.off && ageMin(d) < WARN_MIN) return "";
        var tm = esc(timeText(d).replace(" 기준", "")), lm = lateMin(d);
        /* 2026-12-24: 받아 오기가 실패한 것(why "net")은 "도로공사 점검 중"이라고 하지 않아요 */
        if (d.why === "net" && (d.off || d.stale)) {
            var cls = '<div class="trf-warn' + (d.off ? " trf-off" : "") + '"';
            return big
                ? cls + '>📡 <b>새 교통 정보를 받아 오지 못하고 있어요.</b><br><b>' + tm + '</b> ' + (d.off ? "이후 정보가 없어 도로를 회색으로 보여 드려요." : "마지막 정보를 보여 드려요.") + ' 다시 받는 중이에요.</div>'
                : cls + ' title="새 교통 정보를 받아 오지 못하고 있어요. 다시 받는 중이에요"><span class="trf-wl">📡 새 교통 정보를 다시 받는 중이에요 · <b>' + tm + '</b> ' + (d.off ? "이후 정보 없음" : "정보") + '</span><span class="trf-ws">📡 다시 받는 중 · <b>' + tm + '</b></span></div>';
        }
        if (d.off) return big
            ? '<div class="trf-warn trf-off">⏱ <b>' + tm + '</b> 이후 도로공사에서 새 정보가 오지 않아 도로를 회색으로 보여 드려요. 정보가 다시 오면 저절로 바뀌어요.</div>'
            : '<div class="trf-warn trf-off" title="' + tm + ' 이후 도로공사에서 새 정보가 오지 않아요. 정보가 다시 오면 저절로 바뀌어요"><span class="trf-wl">⏱ <b>' + tm + '</b> 이후 도로공사에서 새 정보가 오지 않아요</span><span class="trf-ws">⏱ <b>' + tm + '</b> 이후 새 정보 없음</span></div>';
        if (!big) {   /* 2026-12-16: 작은 칸은 짧게 (긴 문장이 범례를 밀어내던 것) */
            if (d.stale) return '<div class="trf-warn" title="도로공사에서 데이터가 오고 있지 않아요. 마지막 정상 정보를 보여 드려요"><span class="trf-wl">⚠️ 도로공사에서 데이터가 오고 있지 않아요 · <b>' + tm + '</b> 정보</span><span class="trf-ws">⚠️ 도로공사 데이터가 오고 있지 않아요 · <b>' + tm + '</b></span></div>';
            if (d.thin) return '<div class="trf-warn" title="도로공사에서 데이터가 오고 있지 않아요. 일부 구간만 보여요. 잠시 뒤 다시 확인해 주세요"><span class="trf-wl">⚠️ 도로공사에서 데이터가 오고 있지 않아요 · 일부만 보여요</span><span class="trf-ws">⚠️ 도로공사 데이터가 오고 있지 않아요 · 일부만</span></div>';
            if (lm) return '<div class="trf-warn" title="도로공사 정보가 ' + lateText(lm) + '늦어지고 있어요. 새 정보가 오면 바로 바뀌어요"><span class="trf-wl">⏱ 도로공사 정보가 늦어지고 있어요 · <b>' + tm + '</b> 정보 (' + lateText(lm) + '전)</span><span class="trf-ws">⏱ 도로공사 정보 지연 · <b>' + tm + '</b> (' + lateText(lm) + '전)</span></div>';
            return "";
        }
        if (d.stale) return '<div class="trf-warn">⚠️ 도로공사에서 데이터가 오고 있지 않아요.<br><b>' + tm + '</b> 마지막 정상 정보를 보여 드려요.</div>';
        if (d.thin) return '<div class="trf-warn">⚠️ 도로공사에서 데이터가 오고 있지 않아요.<br>지금은 일부 구간만 보여요. 잠시 뒤 다시 확인해 주세요.</div>';
        if (lm) return '<div class="trf-warn">⏱ 도로공사 정보가 늦어지고 있어요.<br><b>' + tm + '</b> (' + lateText(lm) + '전) 정보예요. 새 정보가 오면 바로 바뀌어요.</div>';
        return "";
    }

    /* 2026-12-16 19:36: 정체 구간은 우리 지도(도로 선)에 있는 것만 — 같은 노선에서 구간 이름(s[7]→s[8])이 맞거나 한쪽이 맞는 것.
       구간 이름이 없는 예전 데이터면 거르지 않음. 큰 지도(traffic-map.js)도 같은 기준 */
    function onlyMapped(d) {
        if (!d || !d.c || !d.s || d.__cf) return d;
        var S = d.s, named = S.some(function (x) { return x[7]; });
        if (named) {
            var cl = function (n) { return String(n || "").replace(/(IC){2,}$/, "IC"); };
            d.c = d.c.filter(function (c) {
                var a = String(c[1] || "").split("→");
                return S.some(function (x) { return x[5] === c[3] && (cl(x[7]) === cl(a[0]) || cl(x[8]) === cl(a[1])); });
            });
        }
        d.__cf = 1;
        return d;
    }
    /* 2026-12-28 11:14 사용자: 지금 보이는 도로 색이 어느 자료인지 출처 글로 구분 (센터가 멈춰 도로공사 예비 자료로 바뀌면 출처도 바뀜) */
    function setSrc(d) {
        var its = d.src === "its";
        [].forEach.call(document.querySelectorAll(".trf-src"), function (a) {
            a.textContent = "출처: " + (its ? "국가교통정보센터" : "한국도로공사");
            a.href = its ? "https://www.its.go.kr/" : "https://data.ex.co.kr/";
            a.title = "지금 도로 색: " + (its ? "국가교통정보센터" : "한국도로공사") + " · 사고·공사·휴게소: 한국도로공사";
        });
    }
    function render(d) {
        setSrc(d);
        if (window.TRAFFIC_GEO && window.TRAFFIC_GEO.fix) window.TRAFFIC_GEO.fix(d);   // 2026-12-27: 구간 끝 좌표를 실제 자리로(traffic-geo.js)
        onlyMapped(d);
        var body = panel.querySelector(".trf-body");
        panel.querySelector(".trf-time").textContent = timeText(d);
        var ft = panel.querySelector(".trf-ftime"); if (ft) ft.textContent = timeText(d) ? timeText(d) + " · " : "";
        var h = body.clientHeight || 200, w = Math.round(h * MAP.W / MAP.H), sc = h / MAP.H;
        var side = '<div class="trf-side">' + warnHTML(d, false) + legendHTML(d);
        if (d.thin || d.off) { /* 일부만 왔거나(thin) 점검 중(off)이면 정체 목록·"정체 없어요"는 안 보여요 */ }
        else if (d.c && d.c.length) side += '<div class="trf-jam-t">🔴 정체 구간</div><ul class="trf-jams">' + d.c.slice(0, 5).map(jamItem).join("") + "</ul>";
        else side += '<div class="trf-ok">👍 지금 정체 구간이 없어요</div>';
        side += "</div>";
        body.innerHTML =
            '<div class="trf-mapbox" style="width:' + w + 'px" title="눌러서 크게 보기"><svg class="trf-svg" viewBox="0 0 ' + MAP.W + " " + MAP.H + '" role="img" aria-label="전국 고속도로 교통상황 지도">' +
            baseSVG() + roadsSVG(d, sc, false) + labelsSVG(d, sc, false) + "</svg></div>" + side;
        trimList();
    }
    /* 칸이 작으면(폰 등) 넘치는 정체 줄은 빼고 "외 n곳"으로
       2026-12-16: 실제 위치(아래 끝)로 재서 넘치는 줄을 빼요 — 예전엔 마지막 줄이 아래 출처 줄과 겹쳐 보였음 */
    function trimList() {
        var sd = panel.querySelector(".trf-side"), ul = panel.querySelector(".trf-jams"), tt = panel.querySelector(".trf-jam-t");
        if (!sd || !ul) return;
        var total = lastData && lastData.c ? lastData.c.length : ul.children.length;
        var limit = function () { return sd.getBoundingClientRect().bottom + 0.5; };
        var over = function (el) { return el.getBoundingClientRect().bottom > limit(); };
        while (ul.children.length && over(ul.lastElementChild)) ul.removeChild(ul.lastElementChild);
        var rest = total - ul.children.length;
        if (rest > 0) {
            var li = document.createElement("li");
            li.className = "trf-more";
            ul.appendChild(li);
            var put = function () { li.textContent = (ul.children.length > 1 ? "외 " + rest + "곳" : "정체 " + rest + "곳") + " · 크게 보기"; };
            put();
            while (ul.children.length > 1 && over(li)) { ul.removeChild(ul.children[ul.children.length - 2]); rest++; put(); }
            if (over(li)) {                     // 한 줄도 안 들어가면 제목 줄에 "정체 n곳 · 크게 보기"만
                ul.removeChild(li);
                if (tt) tt.textContent = "🔴 정체 " + total + "곳 · 크게 보기";
                if (tt && over(tt)) tt.remove();
            }
        }
    }
    function fail() {
        if (lastData) {   // 예전 지도가 있으면 그대로 둬요 (2026-12-28: "받는 중"이던 옛 자료면 원래 안내로)
            if (waiting(lastData)) {
                /* 2026-12-29: 폰이 깨어난 직후엔 인터넷이 아직 안 붙어 첫 받기가 실패하곤 함 → 바로 회색으로 바꾸지 않고 2·4·8초 뒤 다시 받아 봄(그동안 "받는 중"). 그래도 안 되면 아래로 */
                if (WORKER && badN < 3) {
                    clearTimeout(badT); badT = setTimeout(function () { if (!document.hidden) load(true); }, [2000, 4000, 8000][badN++]);
                    render(lastData);
                    if (window.TrafficMap && window.TrafficMap.isOpen()) window.TrafficMap.update(lastData);
                    return;
                }
                lastData.__bad = 1; lastData.stale = 1; lastData.why = "net"; blankIfDead(lastData);   // 못 받은 것은 우리 쪽 연결 문제 → "받아 오지 못하고 있어요"
                render(lastData);
                if (window.TrafficMap && window.TrafficMap.isOpen()) window.TrafficMap.update(lastData);
            }
            return;
        }
        /* 2026-12-24: 처음부터 실패하면 5초·15초 뒤 다시 받고, 그 뒤로는 1분마다(lateTimer) */
        clearTimeout(retryT);
        if (WORKER && retryN < 2) retryT = setTimeout(function () { if (!lastData && square.classList.contains("trf-on")) load(true); }, retryN++ ? 15000 : 5000);
        panel.querySelector(".trf-body").innerHTML = '<p class="trf-msg">교통 정보를 불러오지 못했어요.<br>잠시 뒤 다시 시도해 주세요.</p>';
    }
    function load(force) {
        if (!WORKER) { fail(); return; }
        /* 22:5x: 늦거나(lateMin) 비정상(stale·thin) 자료면 기억해 둔 것을 쓰지 않고 바로 새로 받아요 */
        if (!force && lastData && !isLate(lastData) && Date.now() - lastAt < REFRESH - 5000) { render(lastData); return; }
        /* 2026-12-30: 폰이 깨어난 순간 잠깐 회색이 되던 것
           ① 받는 중이면 겹쳐 받지 않음 (한꺼번에 네 번 실패하면 바로 회색이 됐음)
           ② 잠들기 전에 보낸 요청의 답(어젯밤 자료)이 깨어난 뒤 도착하면 쓰지 않고 새로 받음 */
        if (flyAt && Math.abs(Date.now() - flyAt) < 30000) return;
        var my = ++seq, t0 = flyAt = Date.now();
        fetch(WORKER + "?src=its", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); })
            .then(function (d) { if (my !== seq) return; if (!d || !d.s) throw 0; flyAt = 0;
                if (Date.now() - t0 > 60000 && ageMin(d) >= LATE_MIN) { load(true); return; }
                clearTimeout(badT); badN = 0; onlyMapped(d); blankIfDead(d); lastData = d; lastAt = d.__at = Date.now(); render(d);
                /* 2026-12-27 13:17: 늦은 자료면 중계 서버가 그때서야 새 사고 목록을 받으러 감 → 1분 기다리지 않고 8초 뒤 한 번 더 (4분에 한 번까지) */
                if (isLate(d) && Date.now() - againAt > 4 * 60e3) { againAt = Date.now(); setTimeout(function () { if (!document.hidden && (bigOpen() || square.classList.contains("trf-on"))) load(true); }, AGAIN); }
                if (modal) drawBig(); if (window.TrafficMap && window.TrafficMap.isOpen()) window.TrafficMap.update(d); })
            .catch(function () { if (my !== seq) return; flyAt = 0; fail(); });
    }

    /* ---------- 큰 지도 (＋/－, 끌기, 휠) ---------- */
    var modal = null, vb = null, view = null, bodyOverflow = "";
    var TOUCH = !!(window.matchMedia && window.matchMedia("(hover: none) and (pointer: coarse)").matches);
    /* 2026-12-16: 새 큰 지도 (OpenFreeMap 바탕 + 실제 도로 모양) — 처음 필요할 때만 불러와요
       traffic-geo.js = 도로 모양(약 140KB), traffic-map.js = 큰 지도. 불러오기에 실패하면 아래 예전 SVG 큰 지도로 열려요 */
    var GEO_JS = "traffic-geo.js?v=5", MAP_JS = "traffic-map.js?v=88";
    function loadJS(src) {
        return new Promise(function (ok, no) {
            var el = document.querySelector('script[data-trf="' + src + '"]');
            if (el) { if (el.__done) ok(); else { el.addEventListener("load", ok); el.addEventListener("error", no); } return; }
            el = document.createElement("script"); el.src = src; el.async = true; el.setAttribute("data-trf", src);
            el.onload = function () { el.__done = true; ok(); }; el.onerror = no;
            document.head.appendChild(el);
        });
    }
    var geoReady = null;
    function loadGeo() {   // 고속도로 탭을 처음 열 때 — 다 받으면 작은 지도도 부드러운 선으로 다시 그려요
        if (!geoReady) geoReady = Promise.all([loadJS(MAP_JS), loadJS(GEO_JS)]).then(function () {
            if (lastData && square.classList.contains("trf-on")) render(lastData);
        }).catch(function () { geoReady = null; });
        return geoReady;
    }
    function bigOpen() { return !!modal || !!(window.TrafficMap && window.TrafficMap.isOpen()); }
    function openBig() {
        if (!lastData || bigOpen()) return;
        clearTimeout(idleT);
        loadGeo();
        if (isLate(lastData) || Date.now() - lastAt > REFRESH) load(true);   // 22:5x 늦은·오래된 자료면 열면서 새로 받기 (오면 큰 지도도 바뀜)
        (geoReady || Promise.reject()).then(function () {
            if (!window.TrafficMap) throw 0;
            return window.TrafficMap.open(lastData, { onClose: armIdle });
        }).catch(function () {
            if (window.TrafficMap && window.TrafficMap.isOpen()) window.TrafficMap.close();
            openOldBig();
        });
    }
    function openOldBig() {   /* 예전 큰 지도 (새 지도를 못 불러올 때) */
        if (!lastData || modal) return;
        modal = document.createElement("div");
        modal.className = "trf-modal";
        modal.innerHTML =
            '<div class="trf-dlg" role="dialog" aria-modal="true" aria-label="전국 고속도로 교통상황 큰 지도">' +
            '<div class="trf-dlg-h"><h3>🚗 전국 고속도로 교통상황</h3><span class="trf-time"></span><button type="button" class="trf-x" aria-label="닫기">✕</button></div>' +
            '<div class="trf-dlg-b"><div class="trf-view"><svg class="trf-svg" preserveAspectRatio="xMidYMid meet"></svg>' +
            '<div class="trf-zoom"><button type="button" data-z="in" aria-label="확대">＋</button><button type="button" data-z="out" aria-label="축소">－</button><button type="button" class="trf-fit" data-z="fit" aria-label="전체 보기">전체</button></div>' +
            '<div class="trf-hint">' + (TOUCH ? "두 손가락으로 벌려 확대 · 끌어서 이동" : "끌어서 이동 · 휠/＋－로 확대") + '</div></div>' +
            '<div class="trf-dlg-s"></div></div>' +
            '<div class="trf-dlg-f"><span>10분마다 새 정보 · 구간마다 평균 속도</span><a class="trf-src" href="https://www.its.go.kr/" target="_blank" rel="noopener noreferrer">출처: 국가교통정보센터</a></div></div>';
        document.body.appendChild(modal);
        clearTimeout(idleT);                                   // 큰 지도 보는 동안은 날씨로 안 돌아감
        bodyOverflow = document.body.style.overflow; document.body.style.overflow = "hidden";   // 뒤 페이지가 같이 움직이지 않게
        view = modal.querySelector(".trf-view");
        vb = { x: 0, y: 0, w: MAP.W, h: MAP.H };
        drawBig();
        modal.addEventListener("click", function (e) {
            if (e.target === modal || (e.target.closest && e.target.closest(".trf-x"))) closeBig();
            var z = e.target.closest && e.target.closest(".trf-zoom button");
            if (z) {
                var k = z.getAttribute("data-z");
                if (k === "fit") { vb = { x: 0, y: 0, w: MAP.W, h: MAP.H }; drawBig(); }
                else zoomAt(k === "in" ? 0.6 : 1 / 0.6, 0.5, 0.5);
            }
        });
        document.addEventListener("keydown", onKey);
        // 끌어서 이동 + 폰 두 손가락 확대·축소 (2026-12-15)
        var pts = {}, drag = null, pinch = null;
        function count() { return Object.keys(pts).length; }
        function two() { var k = Object.keys(pts); return [pts[k[0]], pts[k[1]]]; }
        function startDrag() { var k = Object.keys(pts)[0]; drag = k ? { x: pts[k].x, y: pts[k].y, vx: vb.x, vy: vb.y } : null; }
        function startPinch() {
            var p = two(), r = view.getBoundingClientRect();
            var mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
            pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1, w0: vb.w, h0: vb.h, W: toWorld(mx, my, r) };
            drag = null;
        }
        view.addEventListener("pointerdown", function (e) {
            if (e.target.closest(".trf-zoom")) return;
            pts[e.pointerId] = { x: e.clientX, y: e.clientY };
            try { view.setPointerCapture(e.pointerId); } catch (err) {}
            view.classList.add("drag");
            if (count() >= 2) startPinch(); else startDrag();
        });
        view.addEventListener("pointermove", function (e) {
            if (!pts[e.pointerId]) return;
            pts[e.pointerId] = { x: e.clientX, y: e.clientY };
            var r = view.getBoundingClientRect();
            if (pinch && count() >= 2) {
                var p = two(), d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1;
                var nw = Math.min(MAP.W * 1.2, Math.max(MAP.W / 14, pinch.w0 * pinch.d / d)), nh = pinch.h0 * nw / pinch.w0;
                var s1 = Math.min(r.width / nw, r.height / nh), ox = (r.width - nw * s1) / 2, oy = (r.height - nh * s1) / 2;
                var mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
                vb.w = nw; vb.h = nh;
                vb.x = pinch.W.x - (mx - r.left - ox) / s1;
                vb.y = pinch.W.y - (my - r.top - oy) / s1;
                setVB();
            } else if (drag) {
                var s = viewScale(r);
                vb.x = drag.vx - (e.clientX - drag.x) / s; vb.y = drag.vy - (e.clientY - drag.y) / s;
                setVB();
            }
        });
        var end = function (e) {
            if (!pts[e.pointerId]) return;
            delete pts[e.pointerId];
            if (count() >= 2) startPinch();
            else if (count() === 1) { pinch = null; startDrag(); drawBig(); }   // 한 손가락 남으면 그대로 끌기
            else { pinch = null; drag = null; view.classList.remove("drag"); drawBig(); }
        };
        view.addEventListener("pointerup", end); view.addEventListener("pointercancel", end);
        view.addEventListener("wheel", function (e) {
            e.preventDefault();
            var r = view.getBoundingClientRect();
            zoomAt(e.deltaY < 0 ? 0.8 : 1.25, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
        }, { passive: false });
        window.addEventListener("resize", drawBig);
    }
    function onKey(e) { if (e.key === "Escape") closeBig(); }
    function closeBig() {
        if (!modal) return;
        modal.remove(); modal = null;
        document.body.style.overflow = bodyOverflow;
        armIdle();                                             // 닫으면 다시 10초
        document.removeEventListener("keydown", onKey);
        window.removeEventListener("resize", drawBig);
    }
    function viewScale(r) { return Math.min(r.width / vb.w, r.height / vb.h); }
    function toWorld(cx, cy, r) {      // 화면 좌표 → 지도 좌표 (가운데 맞춤 여백 포함)
        var s = viewScale(r), ox = (r.width - vb.w * s) / 2, oy = (r.height - vb.h * s) / 2;
        return { x: vb.x + (cx - r.left - ox) / s, y: vb.y + (cy - r.top - oy) / s };
    }
    function setVB() { modal.querySelector("svg").setAttribute("viewBox", vb.x.toFixed(2) + " " + vb.y.toFixed(2) + " " + vb.w.toFixed(2) + " " + vb.h.toFixed(2)); }
    function zoomAt(f, fx, fy) {
        var nw = Math.min(MAP.W * 1.2, Math.max(MAP.W / 14, vb.w * f)), k = nw / vb.w, nh = vb.h * k;
        vb.x += (vb.w - nw) * fx; vb.y += (vb.h - nh) * fy; vb.w = nw; vb.h = nh;
        drawBig();
    }
    function drawBig() {
        if (lastData) setSrc(lastData);
        if (!modal || !lastData) return;
        var d = lastData, r = view.getBoundingClientRect(), s = viewScale(r) || 1;
        modal.querySelector(".trf-time").textContent = timeText(d);
        setVB();
        modal.querySelector("svg").innerHTML = '<rect x="-400" y="-400" width="1200" height="1300" fill="#cfe5f6"/>' + baseSVG() + roadsSVG(d, s, true) + labelsSVG(d, s, true);
        var side = warnHTML(d, true) + legendHTML(d) +
            '<div class="trf-dir">🧭 도로마다 선이 두 줄이에요. <b>진행 방향의 오른쪽 줄</b>이 그 방향 차로예요 (우리나라는 우측통행).</div>';
        if (d.thin || d.off) { /* 일부만 왔거나(thin) 점검 중(off)이면 정체 목록·"정체 없어요"는 안 보여요 */ }
        else if (d.c && d.c.length) side += '<div class="trf-jam-t">🔴 정체 구간 ' + d.c.length + "곳</div><ul class=\"trf-jams\">" + d.c.map(jamItem).join("") + "</ul>";
        else side += '<div class="trf-ok">👍 지금 정체 구간이 없어요</div>';
        modal.querySelector(".trf-dlg-s").innerHTML = side;
    }

    /* 2026-12-15: 고속도로 탭을 보다가 10초 동안 아무 입력(마우스 움직임·누르기·휠·키·터치)이 없으면 날씨로 돌아가요.
       큰 지도를 열어 둔 동안은 돌아가지 않고, 큰 지도를 닫으면 다시 10초를 셉니다 */
    var IDLE_MS = 10000, idleT = null;
    function armIdle() {
        clearTimeout(idleT);
        if (!square.classList.contains("trf-on") || bigOpen()) return;
        idleT = setTimeout(function () { if (!bigOpen() && square.classList.contains("trf-on")) show("wx"); }, IDLE_MS);
    }
    ["pointermove", "pointerdown", "wheel", "keydown", "focusin", "touchstart"].forEach(function (ev) {
        square.addEventListener(ev, function () { if (square.classList.contains("trf-on")) armIdle(); }, { passive: true });
    });
    function show(which) {
        var trf = which === "trf";
        square.classList.toggle("trf-on", trf);
        var tb = tabs.querySelector(".wx-tab");
        if (tb) {
            tb.setAttribute("data-t", trf ? "wx" : "trf");
            if (trf) tb.textContent = TAB_WX; else tb.innerHTML = TAB_TRF_HTML;
            tb.title = trf ? "날씨 정보로 돌아가기" : "전국 고속도로 교통상황 보기";
            tb.setAttribute("aria-pressed", trf ? "true" : "false");
            tb.classList.toggle("on", trf);
        }
        var head = panel.querySelector(".trf-head");
        if (trf && head) head.insertBefore(tabs, head.querySelector(".trf-big"));
        else if (tabs.parentNode !== square) square.appendChild(tabs);
        clearInterval(timer); clearInterval(lateTimer);
        if (trf) {
            load(); loadGeo(); timer = setInterval(function () { if (!document.hidden) load(true); }, REFRESH);
            /* 22:5x: 도로공사 정보가 늦어지는 동안은 1분마다 다시 확인 → 새 정보가 오면 바로(작은 칸·큰 지도 모두) 바뀜 */
            lateTimer = setInterval(function () { if (!document.hidden && (!lastData || isLate(lastData))) load(true); }, LATE_POLL);
        }
        try { sessionStorage.setItem("wxTab.v1", which); } catch (e) {}
        if (trf) armIdle(); else clearTimeout(idleT);
    }
    tabs.addEventListener("click", function (e) {
        var b = e.target.closest && e.target.closest(".wx-tab");
        if (b) show(b.getAttribute("data-t"));
    });
    panel.addEventListener("click", function (e) {
        if (e.target.closest && (e.target.closest(".trf-big") || e.target.closest(".trf-mapbox") || e.target.closest(".trf-more") || e.target.closest(".trf-jam-t"))) openBig();
    });
    window.addEventListener("resize", function () { if (lastData && square.classList.contains("trf-on")) render(lastData); });
    document.addEventListener("visibilitychange", function () { if (!document.hidden) badN = 0; if (!document.hidden && square.classList.contains("trf-on")) load(); });
    var saved = "wx";
    try { saved = sessionStorage.getItem("wxTab.v1") || "wx"; } catch (e) {}
    if (saved === "trf") show("trf");

    window.__traffic = { render: render, show: show, openBig: openBig, closeBig: closeBig, setData: function (d) { blankIfDead(d); lastData = d; lastAt = Date.now(); render(d); } };   // 시험용
})();

window.T = window.T || function (ko) { return ko; };   /* lang.js가 없어도 한국어로 동작 */
/* ===== 날씨 정보 (Open-Meteo, API 키 필요 없음) ===== */
(function () {
    "use strict";

    /* 날씨는 Cloudflare Worker(코드: worker-weather.js)를 거쳐 먼저 받아와요 (2026-11-18부터).
       Worker가 같은 지역 날씨를 10분 동안 보관해 두어서 빠르고, 집 와이파이 등에서 날씨 서버가 끊겨도 받아와요.
       Worker가 안 되면 날씨 서버(Open-Meteo)에서 직접 받아와요.
       Worker를 만든 뒤 나온 주소를 아래에 넣어 주세요 (예: "https://weather.sumerboy.workers.dev/").
       비워 두면 날씨 서버에서 직접만 받아와요. */
    var WEATHER_PROXY = "https://gentle-glitter-54be.sumerboy.workers.dev/";   // 날씨 중계 Worker (2026-11-18)

    var FETCH_TIMEOUT = 6000;   // 한 번 기다리는 최대 시간(ms) - 늦으면 끊음
    var HEDGE_AFTER = 2500;     // Worker가 이 시간(ms) 안에 답이 없으면 날씨 서버에도 같이 물어보고, 먼저 온 답을 써요

    function fetchJson(url) {
        function get(u) {
            var ctrl = window.AbortController ? new AbortController() : null;
            var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, FETCH_TIMEOUT) : null;
            var p = fetch(u, ctrl ? { signal: ctrl.signal } : undefined).then(function (res) {
                if (!res.ok) throw new Error("HTTP " + res.status);
                return res.json();
            }).then(function (data) {
                clearTimeout(timer);
                return data;
            }, function (err) {
                clearTimeout(timer);
                throw err;
            });
            p.stop = function () { if (ctrl) ctrl.abort(); };   // 진 쪽은 끊어요
            return p;
        }
        if (!WEATHER_PROXY) {
            // Worker 주소가 없으면: 날씨 서버 직접 → 안 되면 한 번 더
            return get(url).catch(function () { return get(url); });
        }
        // Worker 먼저. 2.5초 안에 답이 없거나 실패하면 날씨 서버에도 물어봐서 먼저 온 답을 써요.
        return new Promise(function (resolve, reject) {
            var done = false, fails = 0, direct = null, hedgeTimer = null;
            var viaWorker = get(WEATHER_PROXY + "?url=" + encodeURIComponent(url));
            function win(data, loser) {
                if (done) return;
                done = true;
                clearTimeout(hedgeTimer);
                if (loser) loser.stop();
                resolve(data);
            }
            function lose(err) {
                fails++;
                if (!direct) startDirect();            // Worker가 실패하면 바로 직접
                else if (fails >= 2 && !done) { done = true; reject(err); }
            }
            function startDirect() {
                if (direct || done) return;
                direct = get(url);
                direct.then(function (d) { win(d, viaWorker); }, lose);
            }
            viaWorker.then(function (d) { win(d, direct); }, lose);
            hedgeTimer = setTimeout(startDirect, HEDGE_AFTER);
        });
    }

    /* 마지막으로 받은 날씨를 기기에 저장해 두었다가, 다음에 열 때 바로 보여줘요.
       (그다음 새 날씨를 받아와서 바꿔요. 10분 안에 받은 것이면 다시 받지 않아요.) */
    var CACHE_KEY = "weatherCache.v1";
    var CACHE_SHOW = 3 * 60 * 60 * 1000;   // 이 시간 안에 받은 것이면 먼저 보여줘요 (3시간)
    var CACHE_FRESH = 9 * 60 * 1000;       // 이 시간 안에 받은 것이면 새로 받지 않아요 (9분, 10분마다 새로고침과 안 겹치게)

    function samePlace(a, b) {
        return a && b && Math.abs(a.lat - b.lat) < 0.03 && Math.abs(a.lon - b.lon) < 0.03;
    }
    function readCache(kind, place) {
        try {
            var all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
            var c = all[kind];
            if (c && samePlace(c, place) && Date.now() - c.t < CACHE_SHOW) return c;
        } catch (e) { /* 무시 */ }
        return null;
    }
    function writeCache(kind, place, data) {
        try {
            var all = JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
            all[kind] = { lat: place.lat, lon: place.lon, t: Date.now(), data: data };
            localStorage.setItem(CACHE_KEY, JSON.stringify(all));
        } catch (e) { /* 저장 실패는 무시 */ }
    }

    var widget = document.getElementById("weather-widget");
    if (!widget) return;

    var fxEl = document.getElementById("weather-fx");
    var inputEl = document.getElementById("weather-input");
    var toggleBtn = document.getElementById("weather-toggle");
    var searchBtn = document.getElementById("weather-search");
    var searchRow = document.getElementById("weather-searchrow");
    var dropdownEl = document.getElementById("weather-dropdown");
    var placeEl = document.getElementById("weather-place");
    var iconEl = document.getElementById("weather-icon");
    var tempEl = document.getElementById("weather-temp");
    var descEl = document.getElementById("weather-desc");
    var feelEl = document.getElementById("weather-feel");
    var humEl = document.getElementById("weather-hum");
    var windEl = document.getElementById("weather-wind");
    var msgEl = document.getElementById("weather-msg");
    var forecastEl = document.getElementById("weather-forecast-list");
    var laterEl = document.getElementById("weather-later");
    var tipEl = document.getElementById("weather-tip");
    var tipTimer = null;
    var tipOwner = null;
    var DEFAULT_NOTE = T("업데이트 주기: 10분", "Updates every 10 min");
    var INPUT_HINT = T("도시 입력 (예: 뉴욕)", "City (e.g. New York)");

    // 검색창이 비어 있을 때는 항상 이 안내문이 보여요.
    inputEl.placeholder = INPUT_HINT;
    inputEl.setAttribute("aria-label", INPUT_HINT);

    function normalize(text) {
        return String(text).toLowerCase().replace(/\s+/g, "");
    }

    /* 목록에 나오는 지역들 (맨 위: 경기 포천, 강원 인제 / 그 아래: 인구 많은 대도시 + 천안 수신면, 제주) */
    var PRESETS = [
        { label: "포천", en: "Pocheon",   lat: 37.8949, lon: 127.2002, aliases: ["경기포천", "경기도포천", "pocheon"] },
        { label: "인제", en: "Inje",   lat: 38.0697, lon: 128.1706, aliases: ["인제군", "강원인제", "강원도인제", "inje"] },
        { label: "서울", en: "Seoul",   lat: 37.5665, lon: 126.9780 },
        { label: "부산", en: "Busan",   lat: 35.1796, lon: 129.0756 },
        { label: "인천", en: "Incheon",   lat: 37.4563, lon: 126.7052 },
        { label: "대구", en: "Daegu",   lat: 35.8714, lon: 128.6014 },
        { label: "대전", en: "Daejeon",   lat: 36.3504, lon: 127.3845 },
        { label: "광주", en: "Gwangju",   lat: 35.1595, lon: 126.8526 },
        { label: "울산", en: "Ulsan",   lat: 35.5384, lon: 129.3114 },
        { label: "수원", en: "Suwon",   lat: 37.2636, lon: 127.0286 },
        { label: "창원", en: "Changwon",   lat: 35.2279, lon: 128.6811 },
        { label: "고양", en: "Goyang",   lat: 37.6584, lon: 126.8320 },
        { label: "용인", en: "Yongin",   lat: 37.2411, lon: 127.1776 },
        { label: "성남", en: "Seongnam",   lat: 37.4200, lon: 127.1265 },
        { label: "청주", en: "Cheongju",   lat: 36.6424, lon: 127.4890 },
        { label: "부천", en: "Bucheon",   lat: 37.5034, lon: 126.7660 },
        { label: "화성", en: "Hwaseong",   lat: 37.1996, lon: 126.8312 },
        { label: "안산", en: "Ansan",   lat: 37.3219, lon: 126.8309 },
        { label: "남양주", en: "Namyangju", lat: 37.6360, lon: 127.2165 },
        { label: "안양", en: "Anyang",   lat: 37.3943, lon: 126.9568 },
        { label: "전주", en: "Jeonju",   lat: 35.8242, lon: 127.1480 },
        { label: "천안", en: "Cheonan",   lat: 36.8151, lon: 127.1139, aliases: ["cheonan"] },
        // ※ 수신면 좌표는 장산리(홍대용과학관) 부근 값이라 대략적이에요. 정확히 바꾸려면 lat, lon을 수정하세요.
        { label: "천안 수신면", en: "Susin-myeon, Cheonan", lat: 36.7396, lon: 127.2960, aliases: ["수신면", "천안시수신면", "충남천안수신면"] },
        { label: "제주", en: "Jeju",   lat: 33.4996, lon: 126.5312, aliases: ["제주도", "제주시"] }
    ];

    /* 전국 시·군 (2026-12-31 20:55 사용자: 주요 도시 아래에) — 목록에 없는 도시를 검색하면 외국 지명 자료가 엉뚱한 곳(강릉 → 북한, 원주 → 전남)을 찾던 것을 고침.
       "묶음|이름 영어이름 위도 경도|…" 위치는 시청·군청 부근(시·군 경계 자료로 모두 그 안에 있는 것 확인). 위 주요 도시에 있는 곳은 빼고 가나다순.
       이름이 겹치는 곳(DUP): 광주(경기) ↔ 광주광역시, 고성(강원) ↔ 고성(경남) */
    var DUP = { "경기광주": "광주(경기)", "강원고성군": "고성(강원)", "경남고성군": "고성(경남)" };
    var PROV_LONG = { "경기": "경기도", "강원": "강원도", "충북": "충청북도", "충남": "충청남도", "전북": "전라북도", "전남": "전라남도", "경북": "경상북도", "경남": "경상남도", "제주": "제주도" };
    [
        "경기|가평군 Gapyeong 37.8315 127.5099|과천 Gwacheon 37.4292 126.9876|광명 Gwangmyeong 37.4786 126.8646|광주 Gwangju-si 37.4294 127.2551|구리 Guri 37.5943 127.1296|군포 Gunpo 37.3617 126.9352|김포 Gimpo 37.6153 126.7156|동두천 Dongducheon 37.9036 127.0606|시흥 Siheung 37.3800 126.8029|안성 Anseong 37.0080 127.2797|양주 Yangju 37.7853 127.0458|양평군 Yangpyeong 37.4917 127.4875|여주 Yeoju 37.2984 127.6372|연천군 Yeoncheon 38.0964 127.0748|오산 Osan 37.1499 127.0772|의왕 Uiwang 37.3449 126.9683|의정부 Uijeongbu 37.7381 127.0337|이천 Icheon 37.2723 127.4350|파주 Paju 37.7599 126.7799|평택 Pyeongtaek 36.9921 127.1129|하남 Hanam 37.5393 127.2149",
        "인천|강화군 Ganghwa 37.7465 126.4878|백령도 Baengnyeongdo 37.9677 124.7156",
        "강원|강릉 Gangneung 37.7519 128.8761|고성군 Goseong(Gangwon) 38.3800 128.4678|동해 Donghae 37.5247 129.1143|삼척 Samcheok 37.4499 129.1652|속초 Sokcho 38.2070 128.5918|양구군 Yanggu 38.1100 127.9900|양양군 Yangyang 38.0754 128.6190|영월군 Yeongwol 37.1837 128.4617|원주 Wonju 37.3422 127.9202|정선군 Jeongseon 37.3807 128.6608|철원군 Cheorwon 38.1466 127.3132|춘천 Chuncheon 37.8813 127.7300|태백 Taebaek 37.1641 128.9856|평창군 Pyeongchang 37.3708 128.3903|홍천군 Hongcheon 37.6970 127.8888|화천군 Hwacheon 38.1062 127.7082|횡성군 Hoengseong 37.4917 127.9850",
        "충북|괴산군 Goesan 36.8153 127.7867|단양군 Danyang 36.9847 128.3655|보은군 Boeun 36.4894 127.7295|영동군 Yeongdong 36.1750 127.7834|옥천군 Okcheon 36.3064 127.5714|음성군 Eumseong 36.9402 127.6905|제천 Jecheon 37.1326 128.1910|증평군 Jeungpyeong 36.7853 127.5815|진천군 Jincheon 36.8553 127.4356|충주 Chungju 36.9910 127.9259",
        "충남·세종|세종 Sejong 36.4800 127.2890|계룡 Gyeryong 36.2745 127.2486|공주 Gongju 36.4466 127.1190|금산군 Geumsan 36.1088 127.4881|논산 Nonsan 36.1872 127.0987|당진 Dangjin 36.8899 126.6459|보령 Boryeong 36.3335 126.6127|부여군 Buyeo 36.2757 126.9098|서산 Seosan 36.7849 126.4503|서천군 Seocheon 36.0803 126.6919|아산 Asan 36.7898 127.0018|예산군 Yesan 36.6828 126.8488|청양군 Cheongyang 36.4592 126.8022|태안군 Taean 36.7457 126.2980|홍성군 Hongseong 36.6013 126.6608",
        "전북|고창군 Gochang 35.4358 126.7020|군산 Gunsan 35.9677 126.7366|김제 Gimje 35.8036 126.8809|남원 Namwon 35.4164 127.3905|무주군 Muju 36.0070 127.6608|부안군 Buan 35.7318 126.7332|순창군 Sunchang 35.3744 127.1374|완주군 Wanju 35.9047 127.1622|익산 Iksan 35.9483 126.9577|임실군 Imsil 35.6178 127.2890|장수군 Jangsu 35.6473 127.5212|정읍 Jeongeup 35.5699 126.8560|진안군 Jinan 35.7917 127.4248",
        "전남|강진군 Gangjin 34.6420 126.7672|고흥군 Goheung 34.6112 127.2850|곡성군 Gokseong 35.2820 127.2920|광양 Gwangyang 34.9407 127.6959|구례군 Gurye 35.2025 127.4627|나주 Naju 35.0158 126.7108|담양군 Damyang 35.3211 126.9882|목포 Mokpo 34.8118 126.3922|무안군 Muan 34.9904 126.4817|보성군 Boseong 34.7715 127.0799|순천 Suncheon 34.9506 127.4872|신안군 Sinan 34.8335 126.3513|여수 Yeosu 34.7604 127.6622|영광군 Yeonggwang 35.2772 126.5120|영암군 Yeongam 34.8002 126.6968|완도군 Wando 34.3110 126.7551|장성군 Jangseong 35.3019 126.7848|장흥군 Jangheung 34.6816 126.9071|진도군 Jindo 34.4869 126.2635|함평군 Hampyeong 35.0660 126.5168|해남군 Haenam 34.5736 126.5993|화순군 Hwasun 35.0645 126.9865",
        "경북|경산 Gyeongsan 35.8251 128.7414|경주 Gyeongju 35.8562 129.2247|고령군 Goryeong 35.7261 128.2629|구미 Gumi 36.1195 128.3446|김천 Gimcheon 36.1398 128.1136|문경 Mungyeong 36.5866 128.1868|봉화군 Bonghwa 36.8932 128.7325|상주 Sangju 36.4109 128.1591|성주군 Seongju 35.9191 128.2829|안동 Andong 36.5684 128.7294|영덕군 Yeongdeok 36.4150 129.3657|영양군 Yeongyang 36.6667 129.1124|영주 Yeongju 36.8057 128.6241|영천 Yeongcheon 35.9733 128.9386|예천군 Yecheon 36.6577 128.4529|울릉군 Ulleung 37.4845 130.9057|울진군 Uljin 36.9931 129.4004|의성군 Uiseong 36.3527 128.6970|청도군 Cheongdo 35.6474 128.7340|청송군 Cheongsong 36.4363 129.0571|칠곡군 Chilgok 35.9956 128.4017|포항 Pohang 36.0190 129.3435",
        "대구|군위군 Gunwi 36.2428 128.5728|달성군 Dalseong 35.7746 128.4314",
        "부산·울산|기장군 Gijang 35.2445 129.2223|울주군 Ulju 35.5223 129.2424",
        "경남|거제 Geoje 34.8806 128.6211|거창군 Geochang 35.6867 127.9095|고성군 Goseong(Gyeongnam) 34.9730 128.3223|김해 Gimhae 35.2285 128.8894|남해군 Namhae 34.8376 127.8924|밀양 Miryang 35.5038 128.7466|사천 Sacheon 35.0037 128.0642|산청군 Sancheong 35.4156 127.8735|양산 Yangsan 35.3350 129.0372|의령군 Uiryeong 35.3222 128.2617|진주 Jinju 35.1800 128.1076|창녕군 Changnyeong 35.5446 128.4924|통영 Tongyeong 34.8544 128.4332|하동군 Hadong 35.0672 127.7513|함안군 Haman 35.2725 128.4065|함양군 Hamyang 35.5204 127.7252|합천군 Hapcheon 35.5666 128.1658",
        "제주|서귀포 Seogwipo 33.2541 126.5601"
    ].forEach(function (line) {
        var part = line.split("|"), prov = part[0].split("·")[0];
        part.slice(1).forEach(function (t) {
            var f = t.split(" "), gun = /..군$/.test(f[0]), nm = gun ? f[0].slice(0, -1) : f[0], full = gun ? f[0] : f[0] + "시";
            var p = { label: DUP[prov + f[0]] || nm, en: f[1], lat: +f[2], lon: +f[3], nm: nm, group: part[0], aliases: [nm, full, prov + nm, prov + full] };
            if (PROV_LONG[prov]) p.aliases.push(PROV_LONG[prov] + nm, PROV_LONG[prov] + full);
            PRESETS.push(p);
        });
    });

    /* 영문 홈 목록 (2026-12-05 23:2x 사용자 지정, 이 순서대로). 한국어 홈은 위 PRESETS 그대로 */
    var WORLD = [
        /* 2026-12-26: 미국 대도시 30곳을 맨 앞에 (뉴욕·LA는 원래 있던 것) */
        { label: "뉴욕", en: "New York", lat: 40.7128, lon: -74.0060, aliases: ["newyork", "nyc"] },
        { label: "로스앤젤레스", en: "Los Angeles", lat: 34.0522, lon: -118.2437, aliases: ["la", "엘에이"] },
        { label: "시카고", en: "Chicago", lat: 41.8781, lon: -87.6298 },
        { label: "휴스턴", en: "Houston", lat: 29.7604, lon: -95.3698 },
        { label: "피닉스", en: "Phoenix", lat: 33.4484, lon: -112.0740 },
        { label: "필라델피아", en: "Philadelphia", lat: 39.9526, lon: -75.1652, aliases: ["philly"] },
        { label: "샌안토니오", en: "San Antonio", lat: 29.4241, lon: -98.4936 },
        { label: "샌디에이고", en: "San Diego", lat: 32.7157, lon: -117.1611 },
        { label: "댈러스", en: "Dallas", lat: 32.7767, lon: -96.7970 },
        { label: "오스틴", en: "Austin", lat: 30.2672, lon: -97.7431 },
        { label: "샌프란시스코", en: "San Francisco", lat: 37.7749, lon: -122.4194, aliases: ["sf"] },
        { label: "새너제이", en: "San Jose", lat: 37.3382, lon: -121.8863, aliases: ["산호세"] },
        { label: "시애틀", en: "Seattle", lat: 47.6062, lon: -122.3321 },
        { label: "덴버", en: "Denver", lat: 39.7392, lon: -104.9903 },
        { label: "워싱턴 DC", en: "Washington DC", lat: 38.9072, lon: -77.0369, aliases: ["washington", "워싱턴", "dc"] },
        { label: "보스턴", en: "Boston", lat: 42.3601, lon: -71.0589 },
        { label: "애틀랜타", en: "Atlanta", lat: 33.7490, lon: -84.3880 },
        { label: "마이애미", en: "Miami", lat: 25.7617, lon: -80.1918 },
        { label: "올랜도", en: "Orlando", lat: 28.5384, lon: -81.3789 },
        { label: "라스베이거스", en: "Las Vegas", lat: 36.1699, lon: -115.1398, aliases: ["라스베가스", "vegas"] },
        { label: "디트로이트", en: "Detroit", lat: 42.3314, lon: -83.0458 },
        { label: "미니애폴리스", en: "Minneapolis", lat: 44.9778, lon: -93.2650 },
        { label: "내슈빌", en: "Nashville", lat: 36.1627, lon: -86.7816 },
        { label: "샬럿", en: "Charlotte", lat: 35.2271, lon: -80.8431 },
        { label: "뉴올리언스", en: "New Orleans", lat: 29.9511, lon: -90.0715 },
        { label: "포틀랜드", en: "Portland, OR", lat: 45.5152, lon: -122.6784, aliases: ["portland"] },
        { label: "솔트레이크시티", en: "Salt Lake City", lat: 40.7608, lon: -111.8910 },
        { label: "세인트루이스", en: "St. Louis", lat: 38.6270, lon: -90.1994, aliases: ["saintlouis", "stlouis"] },
        { label: "호놀룰루", en: "Honolulu", lat: 21.3069, lon: -157.8583, aliases: ["하와이", "hawaii"] },
        { label: "앵커리지", en: "Anchorage", lat: 61.2181, lon: -149.9003, aliases: ["알래스카"] },
        /* 2026-12-26 19:34 사용자: 캐나다 대도시 20곳 (큰 순서). ca: true = 처음부터 섭씨·km/h. 토론토는 그 밖의 나라에서 옮김 */
        { label: "토론토", en: "Toronto", lat: 43.6532, lon: -79.3832, ca: true },
        { label: "몬트리올", en: "Montreal", lat: 45.5088, lon: -73.5878, ca: true, aliases: ["montréal"] },
        { label: "밴쿠버", en: "Vancouver", lat: 49.2497, lon: -123.1193, ca: true, aliases: ["벤쿠버"] },
        { label: "캘거리", en: "Calgary", lat: 51.0501, lon: -114.0853, ca: true },
        { label: "에드먼턴", en: "Edmonton", lat: 53.5501, lon: -113.4687, ca: true, aliases: ["에드먼튼"] },
        { label: "오타와", en: "Ottawa", lat: 45.4112, lon: -75.6981, ca: true },
        { label: "위니펙", en: "Winnipeg", lat: 49.8844, lon: -97.1470, ca: true, aliases: ["위니팩"] },
        { label: "미시소가", en: "Mississauga", lat: 43.5789, lon: -79.6583, ca: true, aliases: ["미시사가"] },
        { label: "브램턴", en: "Brampton", lat: 43.6834, lon: -79.7663, ca: true, aliases: ["브램튼"] },
        { label: "퀘벡시티", en: "Quebec City", lat: 46.8123, lon: -71.2145, ca: true, aliases: ["quebec", "québec", "퀘벡"] },
        { label: "해밀턴", en: "Hamilton", lat: 43.2501, lon: -79.8496, ca: true, aliases: ["해밀튼"] },
        { label: "서리", en: "Surrey, BC", lat: 49.1063, lon: -122.8251, ca: true, aliases: ["surrey"] },
        { label: "핼리팩스", en: "Halifax", lat: 44.6427, lon: -63.5769, ca: true, aliases: ["할리팩스"] },
        { label: "런던(캐나다)", en: "London, ON", lat: 42.9834, lon: -81.2330, ca: true, aliases: ["londonontario", "londonon"] },
        { label: "키치너", en: "Kitchener", lat: 43.4254, lon: -80.5112, ca: true },
        { label: "윈저", en: "Windsor, ON", lat: 42.3001, lon: -83.0165, ca: true, aliases: ["windsor"] },
        { label: "빅토리아", en: "Victoria, BC", lat: 48.4359, lon: -123.3516, ca: true, aliases: ["victoria"] },
        { label: "새스커툰", en: "Saskatoon", lat: 52.1324, lon: -106.6689, ca: true, aliases: ["사스카툰"] },
        { label: "리자이나", en: "Regina", lat: 50.4501, lon: -104.6178, ca: true, aliases: ["레지나"] },
        { label: "세인트존스", en: "St. John's", lat: 47.5649, lon: -52.7093, ca: true, aliases: ["stjohns", "saintjohns"] },
        /* 2026-12-26 01:57 사용자: 영국 대도시 24곳 (인구 25만쯤 이상, 런던 먼저 그다음 큰 순서). uk: true = 처음부터 섭씨·mph */
        { label: "런던", en: "London", lat: 51.5074, lon: -0.1278, uk: true },
        { label: "버밍엄", en: "Birmingham", lat: 52.4814, lon: -1.8998, uk: true, aliases: ["버밍햄"] },
        { label: "글래스고", en: "Glasgow", lat: 55.8652, lon: -4.2576, uk: true, aliases: ["글라스고"] },
        { label: "맨체스터", en: "Manchester", lat: 53.4810, lon: -2.2374, uk: true },
        { label: "셰필드", en: "Sheffield", lat: 53.3830, lon: -1.4659, uk: true },
        { label: "리즈", en: "Leeds", lat: 53.7965, lon: -1.5479, uk: true },
        { label: "에든버러", en: "Edinburgh", lat: 55.9521, lon: -3.1965, uk: true, aliases: ["에딘버러"] },
        { label: "리버풀", en: "Liverpool", lat: 53.4106, lon: -2.9779, uk: true },
        { label: "브리스틀", en: "Bristol", lat: 51.4552, lon: -2.5967, uk: true, aliases: ["브리스톨"] },
        { label: "카디프", en: "Cardiff", lat: 51.4800, lon: -3.1800, uk: true },
        { label: "레스터", en: "Leicester", lat: 52.6386, lon: -1.1317, uk: true },
        { label: "브래드퍼드", en: "Bradford", lat: 53.7939, lon: -1.7521, uk: true, aliases: ["브래드포드"] },
        { label: "벨파스트", en: "Belfast", lat: 54.5968, lon: -5.9254, uk: true },
        { label: "코번트리", en: "Coventry", lat: 52.4066, lon: -1.5122, uk: true, aliases: ["코벤트리"] },
        { label: "노팅엄", en: "Nottingham", lat: 52.9536, lon: -1.1505, uk: true, aliases: ["노팅햄"] },
        { label: "헐", en: "Hull", lat: 53.7446, lon: -0.3353, uk: true, aliases: ["kingstonuponhull"] },
        { label: "뉴캐슬", en: "Newcastle", lat: 54.9733, lon: -1.6140, uk: true, aliases: ["newcastleupontyne"] },
        { label: "스완지", en: "Swansea", lat: 51.6208, lon: -3.9432, uk: true },
        { label: "브라이턴", en: "Brighton", lat: 50.8284, lon: -0.1395, uk: true, aliases: ["브라이튼"] },
        { label: "더비", en: "Derby", lat: 52.9228, lon: -1.4766, uk: true },
        { label: "사우샘프턴", en: "Southampton", lat: 50.9040, lon: -1.4043, uk: true, aliases: ["사우스햄튼"] },
        { label: "울버햄프턴", en: "Wolverhampton", lat: 52.5855, lon: -2.1230, uk: true, aliases: ["울버햄튼"] },
        { label: "플리머스", en: "Plymouth", lat: 50.3715, lon: -4.1431, uk: true },
        { label: "스토크온트렌트", en: "Stoke-on-Trent", lat: 53.0042, lon: -2.1854, uk: true, aliases: ["stokeontrent", "stoke"] },
        /* 그 밖의 나라 */
        { label: "서울", en: "Seoul", lat: 37.5665, lon: 126.9780 },
        { label: "도쿄", en: "Tokyo", lat: 35.6762, lon: 139.6503 },
        { label: "파리", en: "Paris", lat: 48.8566, lon: 2.3522 },
        { label: "로마", en: "Rome", lat: 41.9028, lon: 12.4964 },
        { label: "취리히", en: "Zurich", lat: 47.3769, lon: 8.5417, aliases: ["zürich"] },
        { label: "베를린", en: "Berlin", lat: 52.5200, lon: 13.4050 },
        { label: "마드리드", en: "Madrid", lat: 40.4168, lon: -3.7038 },
        { label: "모스크바", en: "Moscow", lat: 55.7558, lon: 37.6173 },
        { label: "하노이", en: "Hanoi", lat: 21.0278, lon: 105.8342 },
        { label: "상하이", en: "Shanghai", lat: 31.2304, lon: 121.4737 },
        { label: "베이징", en: "Beijing", lat: 39.9042, lon: 116.4074 },
        { label: "상파울루", en: "São Paulo", lat: -23.5505, lon: -46.6333, aliases: ["saopaulo", "상파울로"] },
        { label: "부에노스아이레스", en: "Buenos Aires", lat: -34.6037, lon: -58.3816 },
        { label: "시드니", en: "Sydney", lat: -33.8688, lon: 151.2093 },
        { label: "싱가포르", en: "Singapore", lat: 1.3521, lon: 103.8198 },   // 23:3x 추가
        { label: "두바이", en: "Dubai", lat: 25.2048, lon: 55.2708 }
    ];
    var LIST = window.SITE_EN ? WORLD : PRESETS;   // 화살표 목록에 보일 도시

    /* 검색용 이름(공백 제거)을 미리 만들어 둬요: 이름, 이름+시, 별칭 */
    PRESETS.concat(WORLD).forEach(function (p) {
        var base = normalize(p.label);
        p.keys = [base, base + "시"];
        (p.aliases || []).forEach(function (a) { p.keys.push(normalize(a)); });
        if (p.en) p.keys.push(normalize(p.en));        // 영어 이름으로도 찾기
    });

    /* 화면에 보일 이름: 영문 페이지에서는 영어 이름 (목록에 있는 도시·현재 위치) */
    function nameOf(place) {
        if (!place) return "";
        if (!window.SITE_EN) return place.label;
        if (place.en) return place.en;
        var all = PRESETS.concat(WORLD);
        for (var i = 0; i < all.length; i++) if (all[i].label === place.label) return all[i].en || place.label;
        if (place.label === "📍 현재 위치") return "📍 My location";
        return place.label;
    }

    /* 2026-12-26 23:1x: 한국어 홈과 영어 홈이 마지막 도시를 따로 기억 (예전엔 "weatherPlace" 하나를 같이 써서 서로 바뀌었음) */
    var STORAGE_KEY = window.SITE_EN ? "weatherPlaceEn.v1" : "weatherPlaceKo.v1";
    var OLD_KEY = "weatherPlace";
    /* 예전에 같이 쓰던 도시를 어느 쪽에 물려줄지: 그쪽 목록에 있는 도시·현재 위치, 목록에 없으면 이름이 한글이면 한국어 홈, 아니면 영어 홈 */
    function oldPlaceIsMine(p) {
        if (p.auto) return true;
        function has(list) { return list.some(function (q) { return q.label === p.label; }); }
        var ko = has(PRESETS), en = has(WORLD);
        if (ko || en) return window.SITE_EN ? en : ko;
        return /[가-힣]/.test(p.label) !== !!window.SITE_EN;
    }
    // 처음 온 사람에게 보일 도시: 한국어 홈 천안, 영어 홈 뉴욕 (2026-12-26)
    var DEFAULT_PLACE = window.SITE_EN ? WORLD.filter(function (p) { return p.en === "New York"; })[0]
                                       : PRESETS.filter(function (p) { return p.label === "천안"; })[0];
    var currentPlace = DEFAULT_PLACE;
    var requestId = 0;

    /* ===== 온도 단위 (2026-12-26, 영어 홈만) =====
       영어 홈은 처음부터 화씨(°F)·mph, 오른쪽 위 "°F °C" 단추로 섭씨(°C)·m/s 로 바꿈. 고른 단위는 기기에 기억.
       영국 도시(uk: true)만 처음부터 섭씨(°C)·mph (12-26 02:01). 고른 단위는 영국과 다른 도시를 따로 기억하고, 영국은 바람이 늘 mph.
       캐나다 도시(ca: true)는 처음부터 섭씨(°C)·km/h (19:34), 단위도 따로 기억. °F로 바꾸면 mph.
       받아 오는 자료와 저장해 두는 자료는 늘 섭씨·m/s 이고, 보여 줄 때만 바꿔요. 한국어 홈은 늘 섭씨. */
    var useF = !!window.SITE_EN, inUK = false, inCA = false, lastShown = null, paintUnit = null;
    function isUK(place) {   // 목록의 영국 도시, 검색·현재 위치로 찾은 영국 도시, 예전에 저장된 "Oxford, England" 같은 이름
        return !!place && (place.uk === true || /, (England|Scotland|Wales|Northern Ireland)$/.test(place.label || ""));
    }
    function isCA(place) {   // 목록의 캐나다 도시(예전에 저장된 토론토도), 검색·현재 위치로 찾은 캐나다 도시, 저장된 "Banff, Alberta" 같은 이름
        return !!place && !isUK(place) && (place.ca === true || WORLD.some(function (p) { return p.ca && p.label === place.label; }) ||
            /, (Ontario|Quebec|Québec|British Columbia|Alberta|Manitoba|Saskatchewan|Nova Scotia|New Brunswick|Prince Edward Island|Newfoundland and Labrador|Yukon|Northwest Territories|Nunavut)$/.test(place.label || ""));
    }
    function unitKey() { return inUK ? "weatherUnitUK.v1" : inCA ? "weatherUnitCA.v1" : "weatherUnit.v1"; }
    function setUnitFor(place) {   // 보여 줄 도시에 맞는 단위 고르기
        if (!window.SITE_EN) return;
        inUK = isUK(place); inCA = isCA(place);
        var saved = null;
        try { saved = localStorage.getItem(unitKey()); } catch (e) { /* 무시 */ }
        useF = saved === "F" || saved === "C" ? saved === "F" : !inUK && !inCA;
        if (paintUnit) paintUnit();
    }
    function deg(c) { return Math.round(useF ? c * 9 / 5 + 32 : c) + "°"; }
    function windText(ms) { return useF || inUK ? Math.round(ms * 2.23694) + " mph" : inCA ? Math.round(ms * 3.6) + " km/h" : Number(ms).toFixed(1) + "m/s"; }
    function makeUnitBtn() {
        var st = document.createElement("style");
        st.textContent =
            ".weather-widget .wx-unit,.weather-widget .wx-unit:hover,.weather-widget .wx-unit:active{position:absolute;right:7px;top:8px;z-index:4;display:flex;margin:0;border:0;padding:2px;border-radius:8px;background:rgba(0,0,0,.3);color:#fff;font:inherit;font-size:.66rem;font-weight:700;line-height:1.2;text-shadow:none;box-shadow:none;transform:none;cursor:pointer}" +
            ".wx-unit::after{content:\"\";position:absolute;inset:-8px -7px -6px -8px}" +      // 폰에서 누르기 쉽게 누르는 자리만 넓게
            ".wx-unit span{padding:2px 5px;border-radius:6px;opacity:.8}.wx-unit span.on{background:#fff;color:#1d3f73;opacity:1}" +
            ".wx-unit:focus-visible{outline:2px solid #fff;outline-offset:1px}" +
            ".weather-temp small{font-size:.55em;font-weight:700;vertical-align:.5em}";
        document.head.appendChild(st);
        var b = document.createElement("button"), f = document.createElement("span"), c = document.createElement("span");
        b.type = "button"; b.className = "wx-unit"; f.textContent = "°F"; c.textContent = "°C";
        b.appendChild(f); b.appendChild(c); widget.appendChild(b);
        function paint() {
            f.className = useF ? "on" : ""; c.className = useF ? "" : "on";
            b.title = useF ? "Switch to °C" : "Switch to °F";
            b.setAttribute("aria-label", useF ? "Showing Fahrenheit. Switch to Celsius" : "Showing Celsius. Switch to Fahrenheit");
        }
        b.addEventListener("click", function () {
            useF = !useF;
            try { localStorage.setItem(unitKey(), useF ? "F" : "C"); } catch (e) { /* 저장 실패는 무시 */ }
            paint(); hideTip();
            if (lastShown) showNumbers(lastShown.current, lastShown.hourly);
        });
        paintUnit = paint;
        paint();
    }

    /* WMO 날씨 코드 -> 설명, 아이콘, 배경 종류 */
    function describe(code, isDay) {
        var day = !!isDay;
        switch (code) {
            case 0:  return { text: T("맑음", "Clear"), icon: day ? "☀️" : "🌙", cond: "clear" };
            case 1:  return { text: T("대체로 맑음", "Mostly clear"), icon: day ? "🌤️" : "🌙", cond: "clear" };
            case 2:  return { text: T("구름 조금", "Partly cloudy"), icon: day ? "⛅" : "☁️", cond: "partly" };
            case 3:  return { text: T("흐림", "Cloudy"), icon: "☁️", cond: "cloudy" };
            case 45:
            case 48: return { text: T("안개", "Fog"), icon: "🌫️", cond: "fog" };
            case 51:
            case 53:
            case 55: return { text: T("이슬비", "Drizzle"), icon: "🌦️", cond: "rain" };
            case 56:
            case 57: return { text: T("어는 이슬비", "Freezing drizzle"), icon: "🌧️", cond: "rain" };
            case 61: return { text: T("약한 비", "Light rain"), icon: "🌧️", cond: "rain" };
            case 63: return { text: T("비", "Rain"), icon: "🌧️", cond: "rain" };
            case 65: return { text: T("강한 비", "Heavy rain"), icon: "🌧️", cond: "rain" };
            case 66:
            case 67: return { text: T("어는 비", "Freezing rain"), icon: "🌧️", cond: "rain" };
            case 71: return { text: T("약한 눈", "Light snow"), icon: "🌨️", cond: "snow" };
            case 73: return { text: T("눈", "Snow"), icon: "🌨️", cond: "snow" };
            case 75: return { text: T("강한 눈", "Heavy snow"), icon: "❄️", cond: "snow" };
            case 77: return { text: T("싸락눈", "Snow grains"), icon: "❄️", cond: "snow" };
            case 80:
            case 81: return { text: T("소나기", "Showers"), icon: "🌦️", cond: "rain" };
            case 82: return { text: T("강한 소나기", "Heavy showers"), icon: "🌧️", cond: "rain" };
            case 85:
            case 86: return { text: T("소낙눈", "Snow showers"), icon: "🌨️", cond: "snow" };
            case 95: return { text: T("천둥번개", "Thunderstorm"), icon: "⛈️", cond: "storm" };
            case 96:
            case 99: return { text: T("우박 동반 천둥번개", "Thunderstorm with hail"), icon: "⛈️", cond: "storm" };
            default: return { text: T("날씨 정보 없음", "No weather data"), icon: "🌡️", cond: "partly" };
        }
    }

    /* 비 / 눈 입자 만들기 */
    function setParticles(cond) {
        fxEl.innerHTML = "";

        var type = null;
        var count = 0;

        if (cond === "rain")  { type = "drop";  count = 16; }
        if (cond === "storm") { type = "drop";  count = 22; }
        if (cond === "snow")  { type = "flake"; count = 20; }

        if (!type) return;

        for (var i = 0; i < count; i++) {
            var span = document.createElement("span");
            span.className = type;
            span.style.left = Math.random() * 100 + "%";
            span.style.animationDelay = (-Math.random() * 3).toFixed(2) + "s";

            if (type === "drop") {
                span.style.animationDuration = (0.7 + Math.random() * 0.5).toFixed(2) + "s";
            } else {
                span.style.animationDuration = (3 + Math.random() * 3).toFixed(2) + "s";
                var size = 3 + Math.random() * 4;
                span.style.width = span.style.height = size.toFixed(1) + "px";
            }

            fxEl.appendChild(span);
        }
    }

    /* 맨 아래 줄: 왼쪽 = 출처(가운데 근처까지), 오른쪽 끝 = 업데이트 주기/안내 문구 */
    var msgSrcEl = document.createElement("a");
    msgSrcEl.className = "wm-src";
    msgSrcEl.href = "https://open-meteo.com/";
    msgSrcEl.target = "_blank";
    msgSrcEl.rel = "noopener noreferrer";
    msgSrcEl.textContent = T("출처: Open-Meteo·CAMS", "Source: Open-Meteo·CAMS");
    msgSrcEl.title = T("날씨: Open-Meteo.com / 대기질: CAMS (Copernicus) via Open-Meteo", "Weather: Open-Meteo.com / Air quality: CAMS (Copernicus) via Open-Meteo");

    var msgNoteEl = document.createElement("span");
    msgNoteEl.className = "wm-note";

    msgEl.textContent = "";
    msgEl.appendChild(msgSrcEl);
    msgEl.appendChild(msgNoteEl);

    function setMessage(text) {
        msgNoteEl.textContent = text || DEFAULT_NOTE;
    }

    /* 예보 칸을 누르면(폰) 또는 키보드로 선택하면 간단한 설명을 말풍선으로 보여줘요. */
    function hideTip() {
        if (tipTimer !== null) {
            clearTimeout(tipTimer);
            tipTimer = null;
        }
        tipOwner = null;
        tipEl.hidden = true;
    }

    function toggleTip(box, text, side) {
        if (!tipEl.hidden && tipOwner === box) {
            hideTip();
            return;
        }

        hideTip();
        tipOwner = box;
        tipEl.textContent = text;
        tipEl.hidden = false;

        // 눌린 칸 옆, 세로 가운데에 붙여요. (기본: 칸의 왼쪽 / side가 "right"면 칸의 오른쪽)
        var w = widget.getBoundingClientRect();
        var b = box.getBoundingClientRect();
        if (side === "up") {
            // 칸 위쪽 가운데에 띄워요 (아래 줄 칸용)
            tipEl.style.transform = "translate(-50%, -100%)";
            tipEl.style.left = (b.left - w.left + b.width / 2) + "px";
            tipEl.style.right = "auto";
            tipEl.style.top = (b.top - w.top - 4) + "px";
            tipTimer = setTimeout(hideTip, 3000);
            return;
        }
        tipEl.style.transform = "";
        if (side === "right") {
            tipEl.style.left = (b.right - w.left + 4) + "px";
            tipEl.style.right = "auto";
        } else {
            tipEl.style.right = (w.right - b.left + 4) + "px";
            tipEl.style.left = "auto";
        }
        tipEl.style.top = (b.top - w.top + b.height / 2) + "px";

        tipTimer = setTimeout(hideTip, 3000);
    }

    function pad2(n) { return n < 10 ? "0" + n : String(n); }

    // "2026-11-01"에 n일을 더한 날짜 문자열
    function addDays(dateStr, n) {
        var p = dateStr.split("-");
        var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2] + n));
        return d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate());
    }

    /* 오른쪽 작은 네모칸: 해당 지역의 아침 6시 예보
       - 지역 현지 시각이 06시 이전(자정~새벽)이면 "오늘"도 함께 보여줘요.
       - 그 외에는 "내일", "모레"만 보여줘요. */
    /* 2026-12-07: "오늘" 칸은 그 지역 시각이 정확히 06:00이 되면 빠져요 (PC·폰 모두, 새로 받지 않아도).
       예전엔 날씨를 새로 받을 때(10분마다)만 다시 그려서, PC가 잠들었거나 탭이 뒤에 있으면 6시가 지나도 남아 있었음.
       지역 시각 = 지금 시각 + Open-Meteo의 utc_offset_seconds (current._off에 넣어 둠). 없으면(예전 저장본) 받은 시각 기준 */
    var fcData = null, fcKey = "";
    function localNow(current) {
        if (current && typeof current._off === "number") {
            var d = new Date(Date.now() + current._off * 1000);
            var p2 = function (n) { return (n < 10 ? "0" : "") + n; };
            return { date: d.getUTCFullYear() + "-" + p2(d.getUTCMonth() + 1) + "-" + p2(d.getUTCDate()), hour: d.getUTCHours() };
        }
        var t = String(current && current.time || "");
        return { date: t.slice(0, 10), hour: parseInt(t.slice(11, 13), 10) };
    }
    function forecastKey(current) { var n = localNow(current); return n.date + "|" + (n.hour < 6 ? 1 : 0); }
    setInterval(function () {   // 1초마다 "6시·자정을 넘었나"만 확인 (넘었을 때만 다시 그림)
        if (fcData && forecastKey(fcData.current) !== fcKey) renderForecast(fcData.current, fcData.hourly);
    }, 1000);
    document.addEventListener("visibilitychange", function () {
        if (!document.hidden && fcData && forecastKey(fcData.current) !== fcKey) renderForecast(fcData.current, fcData.hourly);
    });

    function renderForecast(current, hourly) {
        hideTip();
        forecastEl.innerHTML = "";
        fcData = { current: current, hourly: hourly };
        fcKey = forecastKey(current);

        var ln = localNow(current);
        var today = ln.date;
        var hour = ln.hour;

        if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return;

        var days = [];
        if (!isNaN(hour) && hour < 6) days.push({ label: T("오늘", "Today"), date: today });
        days.push({ label: T("내일", "Tomorrow"), date: addDays(today, 1) });
        days.push({ label: T("모레", "In 2 days"), date: addDays(today, 2) });

        days.forEach(function (day) {
            var idx = hourly && hourly.time ? hourly.time.indexOf(day.date + "T06:00") : -1;

            var box = document.createElement("div");
            box.className = "weather-fbox";

            var label = document.createElement("span");
            label.className = "fb-label";
            label.textContent = day.label;

            var row = document.createElement("span");
            row.className = "fb-row";

            var icon = document.createElement("span");
            icon.className = "fb-icon";

            var temp = document.createElement("span");
            temp.className = "fb-temp";

            var tipText = T("예보를 받아오지 못했어요", "Couldn't get the forecast");

            if (idx === -1) {
                icon.textContent = "-";
                temp.textContent = "--";
            } else {
                var info = describe(hourly.weather_code[idx], hourly.is_day ? hourly.is_day[idx] : 1);
                icon.textContent = info.icon;
                temp.textContent = deg(hourly.temperature_2m[idx]);
                box.title = day.label + T(" 오전 6시: ", " 6 AM: ") + info.text;
                tipText = info.text;
            }

            box.setAttribute("role", "button");
            box.tabIndex = 0;
            box.addEventListener("click", function () {
                toggleTip(box, tipText);
            });
            box.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleTip(box, tipText);
                }
            });

            row.appendChild(icon);
            row.appendChild(temp);
            box.appendChild(label);
            box.appendChild(row);
            forecastEl.appendChild(box);
        });
    }

    /* 3시간 후 / 6시간 후 / 9시간 후 예보 (현재 시각의 정시 기준, 지역 현지 시각)
       - 해당 시각을 못 찾으면 "--"로 보여줘요. */
    function renderLater(current, hourly) {
        if (!laterEl) return;
        laterEl.innerHTML = "";

        var nowText = String(current.time || "");
        var m = nowText.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2})/);
        if (!m) return;

        [3, 6, 9].forEach(function (h) {
            var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + h));
            var key = d.getUTCFullYear() + "-" + pad2(d.getUTCMonth() + 1) + "-" + pad2(d.getUTCDate()) +
                      "T" + pad2(d.getUTCHours()) + ":00";
            var idx = hourly && hourly.time ? hourly.time.indexOf(key) : -1;
            var hh = d.getUTCHours();
            var clock = window.SITE_EN ? (hh % 12 === 0 ? 12 : hh % 12) + (hh < 12 ? " AM" : " PM")
                                    : (hh < 12 ? "오전 " : "오후 ") + (hh % 12 === 0 ? 12 : hh % 12) + "시";

            var box = document.createElement("div");
            box.className = "weather-fbox";

            var label = document.createElement("span");
            label.className = "fb-label";
            label.textContent = T(h + "시간 후", "In " + h + "h");

            var row = document.createElement("span");
            row.className = "fb-row";

            var icon = document.createElement("span");
            icon.className = "fb-icon";

            var temp = document.createElement("span");
            temp.className = "fb-temp";

            var tipText = T("예보를 받아오지 못했어요", "Couldn't get the forecast");

            if (idx === -1) {
                icon.textContent = "-";
                temp.textContent = "--";
            } else {
                var info = describe(hourly.weather_code[idx], hourly.is_day ? hourly.is_day[idx] : 1);
                icon.textContent = info.icon;
                temp.textContent = deg(hourly.temperature_2m[idx]);
                tipText = clock + " " + info.text;
                box.title = T(h + "시간 후(" + tipText + ")", "In " + h + " hours (" + tipText + ")");
            }

            box.setAttribute("role", "button");
            box.tabIndex = 0;
            box.addEventListener("click", function () { toggleTip(box, tipText, "up"); });
            box.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleTip(box, tipText, "up");
                }
            });

            row.appendChild(icon);
            row.appendChild(temp);
            box.appendChild(label);
            box.appendChild(row);
            laterEl.appendChild(box);
        });
    }

    /* ===== 미세먼지 / 초미세먼지 (Open-Meteo 대기질 API, 한국 환경부 등급 기준) =====
       현재 날씨 왼쪽에 작은 칸 두 개를 만들어요. 칸을 누르면 수치(μg/m³)가 말풍선으로 나와요. */
    var AIR_GRADES = [T("좋음", "Good"), T("보통", "Fair"), T("나쁨", "Poor"), T("매우나쁨", "V. poor")];
    var AIR_ITEMS = [
        { key: "pm10",  label: T("미세먼지", "PM10"),   name: T("미세먼지(PM10)", "Fine dust (PM10)"),    short: "PM10",  limits: [30, 80, 150] },
        { key: "pm2_5", label: T("초미세먼지", "PM2.5"), name: T("초미세먼지(PM2.5)", "Ultrafine dust (PM2.5)"), short: "PM2.5", limits: [15, 35, 75] }
    ];
    var airRequestId = 0;
    var airBoxes = [];

    (function buildAirBoxes() {
        var midEl = widget.querySelector(".weather-mid");
        if (!midEl) return;

        var airEl = document.createElement("div");
        airEl.className = "weather-air";
        airEl.setAttribute("aria-label", T("미세먼지", "PM10"));

        AIR_ITEMS.forEach(function (item) {
            var box = document.createElement("div");
            box.className = "weather-abox";
            box.setAttribute("role", "button");
            box.tabIndex = 0;

            var label = document.createElement("span");
            label.className = "ab-label";
            label.textContent = item.label;

            var grade = document.createElement("span");
            grade.className = "ab-grade g0";
            grade.textContent = "…";

            box.appendChild(label);
            box.appendChild(grade);
            box._tip = item.name + T(" 불러오는 중...", " loading...");

            box.addEventListener("click", function () {
                toggleTip(box, box._tip, "right");
            });
            box.addEventListener("keydown", function (e) {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleTip(box, box._tip, "right");
                }
            });

            airEl.appendChild(box);
            airBoxes.push({ item: item, box: box, gradeEl: grade });
        });

        midEl.insertBefore(airEl, midEl.firstChild);
    })();

    function setAirBox(entry, value) {
        var item = entry.item;
        var v = (value === null || value === undefined) ? NaN : Number(value);

        if (isNaN(v)) {
            entry.gradeEl.className = "ab-grade g0";
            entry.gradeEl.textContent = "-";
            entry.box._tip = item.name + T(" 정보 없음", ": no data");
            entry.box.title = entry.box._tip;
            return;
        }

        var r = Math.round(v);
        var idx = r <= item.limits[0] ? 0 : r <= item.limits[1] ? 1 : r <= item.limits[2] ? 2 : 3;

        entry.gradeEl.className = "ab-grade g" + (idx + 1);
        entry.gradeEl.textContent = AIR_GRADES[idx];
        entry.box._tip = item.short + " " + r + "μg/m³";
        entry.box.title = entry.box._tip;
    }

    function loadAir(place, quiet) {
        var myId = ++airRequestId;

        var cached = readCache("air", place);
        if (cached && cached.data) {
            airBoxes.forEach(function (entry) { setAirBox(entry, cached.data[entry.item.key]); });
            if (Date.now() - cached.t < CACHE_FRESH) return;   // 방금 받은 것이면 그대로
            quiet = true;
        }
        if (!quiet) {
            airBoxes.forEach(function (entry) {
                entry.gradeEl.className = "ab-grade g0";
                entry.gradeEl.textContent = "…";
                entry.box._tip = entry.item.name + T(" 불러오는 중...", " loading...");
            });
        }

        var url = "https://air-quality-api.open-meteo.com/v1/air-quality" +
            "?latitude=" + place.lat +
            "&longitude=" + place.lon +
            "&current=pm10,pm2_5&timezone=auto";

        fetchJson(url)
            .then(function (data) {
                if (myId !== airRequestId) return;      // 오래된 요청은 무시
                if (!data || !data.current) throw new Error("no data");
                airBoxes.forEach(function (entry) {
                    setAirBox(entry, data.current[entry.item.key]);
                });
                writeCache("air", place, data.current);
            })
            .catch(function () {
                if (myId !== airRequestId) return;
                if (quiet) return;                     // 먼저 보여 준 값이 있으면 그대로 둬요
                airBoxes.forEach(function (entry) { setAirBox(entry, null); });
            });
    }

    function render(place, current, hourly) {
        var info = describe(current.weather_code, current.is_day);

        widget.setAttribute("data-cond", info.cond);
        widget.setAttribute("data-night", current.is_day ? "0" : "1");
        setParticles(info.cond);

        placeEl.textContent = nameOf(place);
        iconEl.textContent = info.icon;
        descEl.textContent = info.text;
        humEl.textContent = Math.round(current.relative_humidity_2m) + "%";
        lastShown = { current: current, hourly: hourly };
        setUnitFor(place);
        showNumbers(current, hourly);
        setMessage("");
    }
    /* 온도·바람 숫자와 예보 칸 (단위를 바꾸면 이것만 다시) */
    function showNumbers(current, hourly) {
        tempEl.textContent = deg(current.temperature_2m);
        if (window.SITE_EN) {
            var u = document.createElement("small");
            u.textContent = useF ? "F" : "C";
            tempEl.appendChild(u);
        }
        feelEl.textContent = deg(current.apparent_temperature);
        windEl.textContent = windText(current.wind_speed_10m);
        renderForecast(current, hourly);
        renderLater(current, hourly);
    }

    /* ===== 기상특보 딱지 (2026-12-25) =====
       기상청이 발표한 특보(주의보·경보)를 그대로 옮겨서, 보고 있는 도시에 있을 때만 왼쪽 위에 보여줘요.
       - 우리가 기온 등으로 짐작해서 만들면 안 돼요 (기상법: 특보는 기상청만). 못 받으면 "없음"이라고 하지 않고 아무것도 안 보여요.
       - 자료: worker-weather.js 의 ?warn=1 (공공데이터포털 "기상청_기상특보 조회서비스")
       - 구역 이름: 기상청 날씨누리 "특보구역" 표 (2026-06 세분화 기준). 도시: [시·도 이름들, 구역들] */
    var GG = ["경기도"], WARN_AREA = {
        "포천": [GG, ["포천"]], "수원": [GG, ["수원"]], "고양": [GG, ["고양"]], "성남": [GG, ["성남"]], "부천": [GG, ["부천"]],
        "화성": [GG, ["화성"]], "안산": [GG, ["안산"]], "남양주": [GG, ["남양주"]], "안양": [GG, ["안양"]],
        "용인": [GG, ["용인동북부", "용인서북부", "용인남부"]],
        "인제": [["강원도", "강원자치도", "강원특별자치도"], ["인제평지", "인제산지"]],
        "서울": [["서울"], ["서울동남권", "서울동북권", "서울서남권", "서울서북권"]],
        "인천": [["인천"], ["인천영종", "인천남부", "인천북부"]],
        "부산": [["부산"], ["부산동부", "부산중부", "부산서부"]],
        "대구": [["대구"], ["대구중부", "달성북부", "달성남부"]],
        "대전": [["대전"], ["대전"]],
        "울산": [["울산"], ["울산동부", "울산서부"]],
        "광주": [["광주", "전남광주통합시", "전남광주통합특별시", "전라남도"], ["광주서부", "광주동부"]],
        "창원": [["경상남도"], ["창원"]],
        "청주": [["충청북도"], ["청주동부", "청주서부"]],
        "전주": [["전북자치도", "전북특별자치도"], ["전주"]],
        "천안": [["충청남도"], ["천안"]],
        /* 2026-12-31: 전국 시·군 (기상청 "특보구역 세분화 안내" 2026-06-01 표). 아래 WARN_SUB에 없는 곳은 시·군 전체가 한 구역 */
        "제주": [["제주도", "제주특별자치도"], ["제주시서부", "제주시북부", "제주시동부", "제주시중산간"], "제주시"]
    };
    var WARN_PROV = { "경기": GG, "강원": ["강원도", "강원자치도", "강원특별자치도"], "충북": ["충청북도"], "충남": ["충청남도"], "전북": ["전북자치도", "전북특별자치도", "전라북도"],
        "전남": ["전남광주통합시", "전남광주통합특별시", "전라남도"], "경북": ["경상북도"], "경남": ["경상남도"], "인천": ["인천"], "대구": ["대구"], "제주": ["제주도", "제주특별자치도"] };
    var WARN_SUB = { "파주": "서북부 동북부 남부", "여주": "서부 동남부", "양평": "서부 동부", "고성(강원)": "평지 산지", "양구": "평지 산지", "속초": "평지 산지", "양양": "평지 산지", "강릉": "평지 산지", "평창": "평지 산지",
        "홍천": "평지 산지", "동해": "평지 산지", "삼척": "평지 산지", "정선": "평지 산지", "세종": "북부 남부", "홍성": "서부 동부", "보령": "- 도서", "군산": "- 옥도면 어청도", "부안": "- 위도면",
        "나주": "서북부 동남부", "고흥": "북부 남부", "곡성": "북부 남부", "해남": "북부 남부", "구례": "평지 산간", "무안": "북부 남부", "완도": "- 여서도", "영광": "- 낙월면", "달성": "북부 남부", "봉화": "평지 산지", "울진": "평지 산지",
        "영양": "평지 산지", "경주": "중북부 서부 남부 동부", "안동": "북부 동남부 서부", "김천": "북부 남부", "하동": "북부 남부", "산청": "북부 서남부 동남부", "함양": "서북부 중부", "거창": "북부 남부", "합천": "서북부 중부 남부" };
    PRESETS.forEach(function (p) {
        if (!p.group || WARN_AREA[p.label]) return;
        var prov = p.group.split("·")[0];
        if (p.nm === "기장" || p.nm === "울주") return;   // 부산·울산 안의 어느 구역인지 표에 이름이 없어서 특보는 안 보임
        if (p.nm === "백령도") { WARN_AREA[p.label] = [["서해5도"], ["백령도.대청도"], "백령도"]; return; }
        if (p.nm === "세종") prov = "세종";
        var sub = WARN_SUB[p.label], base = p.nm === "서귀포" ? "서귀포시" : p.nm;
        if (p.nm === "서귀포") sub = "동부 서부 남부 중산간";
        WARN_AREA[p.label] = [prov === "세종" ? ["세종", "세종특별자치시"] : WARN_PROV[prov], sub ? sub.split(" ").map(function (z) { return z === "-" ? base : base + z; }) : [base], base];
    });
    var WARN_ICON = { "태풍": "🌀", "호우": "🌧️", "대설": "❄️", "폭염": "🥵", "한파": "🥶", "강풍": "💨", "건조": "🔥", "황사": "😷", "폭풍해일": "🌊", "열대야": "🌙" };
    var WARN_ORDER = ["태풍", "폭풍해일", "호우", "대설", "폭염", "한파", "강풍", "황사", "건조", "열대야"];
    var WARN_LINK = "https://www.weather.go.kr/w/wnuri-fct/weather/today-warning.do";
    var WARN_KEEP = 30 * 60 * 1000;      // 새로 못 받을 때 마지막 특보를 보여 주는 최대 시간 (30분)
    var warnData = null, warnAt = 0, warnTry = 0, warnBtn = null, warnPop = null, warnShown = "";

    /* "가, 나(다, 라), 마" → 괄호 밖 쉼표로만 나눔 */
    function splitTop(text) {
        var out = [], depth = 0, cur = "";
        for (var i = 0; i < text.length; i++) {
            var ch = text.charAt(i);
            if (ch === "(") depth++;
            if (ch === ")") depth--;
            if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; } else cur += ch;
        }
        if (cur.trim()) out.push(cur.trim());
        return out;
    }
    /* 특보 글 → [{ kind, level, regions:[...] }] */
    function parseWarn(text) {
        var list = [];
        String(text || "").split(/\r?\n|(?=\s[oO○ㅇ]\s)/).forEach(function (line) {
            var m = /^\s*(?:[oO○ㅇ]\s*)?([가-힣]+?)\s*(중대경보|경보|주의보)\s*:\s*(.+)$/.exec(line);
            if (m) list.push({ kind: m[1], level: m[2], regions: splitTop(m[3]) });
        });
        return list;
    }
    /* 이 도시가 들어 있나: 0 없음 / 1 일부 지역 / 2 전체 */
    function warnCover(area, regions) {
        var provs = area[0], zones = area[1], hit = {}, full = false, part = false;
        regions.forEach(function (r) {
            var p = r.indexOf("("), head = (p < 0 ? r : r.slice(0, p)).trim();
            if (provs.indexOf(head) < 0) return;
            if (p < 0) { full = true; return; }
            var inner = r.slice(p + 1, r.lastIndexOf(")")).trim();
            var except = /[^(]\s제외$/.test(inner);                 // "영동 제외", "안동동남부, 봉화산지 제외" → 적힌 곳만 빠짐
            if (except) inner = inner.replace(/\s제외$/, "");
            var names = splitTop(inner).map(function (n) { return n.replace(/\(.*$/, "").trim(); });
            var whole = area[2] || (zones.length > 1 ? zones[0].replace(/(동북부|서북부|동남권|동부|서부|평지|영종|중부)$/, "") : zones[0]);
            var named = function (z) { return names.some(function (n) { return n.length > 1 && z.indexOf(n) === 0; }); };   // "용인" → 용인 전체, "달성" → 달성 전체
            zones.forEach(function (z) { if (except ? !named(z) : named(z)) hit[z] = 1; });
            // 표에 없는 새 구역 이름(예: 천안북부)이 나오면 "일부 지역"으로
            if (names.some(function (n) { return n !== whole && n.indexOf(whole) === 0 && zones.indexOf(n) < 0; })) part = true;
        });
        var n = Object.keys(hit).length;
        if (full || (n === zones.length && !part)) return 2;
        return n || part ? 1 : 0;
    }
    /* 보고 있는 곳 → 표의 도시 이름. 현재 위치·검색한 곳은 이름이 들어 있고 가까울 때만 (경기 광주 ↔ 광주광역시 구분) */
    function warnCity(place) {
        if (!place || window.SITE_EN) return "";
        for (var i = 0; i < PRESETS.length; i++) {
            var p = PRESETS[i], name = p.group ? p.label : p.label.split(" ")[0];
            if (!WARN_AREA[name]) continue;
            if (place.label === p.label && samePlace(place, p)) return name;
        }
        for (i = 0; i < PRESETS.length; i++) {
            p = PRESETS[i]; name = p.group ? p.label : p.label.split(" ")[0];
            if (WARN_AREA[name] && new RegExp("(^|[\\s,])" + (p.nm || name) + "(시|군|특별시|광역시|특례시)?($|[\\s,])").test(String(place.label).replace("📍", "").trim()) &&
                Math.abs(place.lat - p.lat) < 0.4 && Math.abs(place.lon - p.lon) < 0.4) return name;
        }
        return "";
    }
    function warnTime(t) {   // "202612252110" → "12월 25일 오후 9시 10분"
        var m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(String(t || ""));
        if (!m) return "";
        var h = +m[4];
        return +m[2] + "월 " + +m[3] + "일 " + (h < 12 ? "오전 " : "오후 ") + (h % 12 || 12) + "시" + (+m[5] ? " " + +m[5] + "분" : "");
    }
    function closeWarn() {
        if (warnPop) warnPop.hidden = true;
        if (warnBtn) warnBtn.setAttribute("aria-expanded", "false");
    }
    function makeWarn() {
        if (warnBtn) return;
        var st = document.createElement("style");
        st.textContent =
            ".wx-warn{position:absolute;left:7px;top:8px;z-index:4;margin:0;border:0;padding:4px 7px;border-radius:7px;font:inherit;font-size:.66rem;font-weight:800;line-height:1.2;text-align:center;white-space:nowrap;text-shadow:none;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.35);}" +
            ".weather-widget .wx-warn,.weather-widget .wx-warn:hover,.weather-widget .wx-warn:focus,.weather-widget .wx-warn:active{background:#ffd43b;color:#3a2a00;transform:none}" +
            ".weather-widget .wx-warn[data-lv=\"2\"]{background:#e03131;color:#fff}.weather-widget .wx-warn[data-lv=\"3\"]{background:#8f0d3c;color:#fff}" +
            ".wx-warn[hidden],.wx-pop[hidden]{display:none}" +
            ".wx-warn i{margin-left:3px;padding:0 3px;border-radius:6px;background:rgba(255,255,255,.92);color:#222;font-style:normal;font-size:.9em}" +
            // 깜박임: 1초 동안 나타나고 1초 동안 완전히 사라짐(밝을 때 은은한 빛). 설명 창이 열려 있거나 마우스를 올리면 멈춤, 기기에서 "동작 줄이기"를 켠 사람에게는 안 깜박임
            "@keyframes wxWarnBlink{from{opacity:0;box-shadow:0 1px 4px rgba(0,0,0,.35),0 0 0 0 var(--wg)}to{opacity:1;box-shadow:0 1px 4px rgba(0,0,0,.35),0 0 11px 2px var(--wg)}}" +
            ".weather-widget .wx-warn{--wg:rgba(255,212,59,.6);transition:none;animation:wxWarnBlink 1s cubic-bezier(.45,.05,.55,.95) infinite alternate}.weather-widget .wx-warn[data-lv=\"2\"]{--wg:rgba(255,84,84,.7)}.weather-widget .wx-warn[data-lv=\"3\"]{--wg:rgba(255,70,140,.7)}" +
            ".weather-widget .wx-warn:hover,.weather-widget .wx-warn:focus-visible,.weather-widget .wx-warn[aria-expanded=\"true\"]{animation:none}" +
            "@media (prefers-reduced-motion:reduce){.weather-widget .wx-warn{animation:none}}" +
            ".wx-pop{position:absolute;left:8px;right:8px;top:42px;z-index:9;max-height:calc(100% - 50px);overflow:auto;box-sizing:border-box;padding:9px 11px;border-radius:10px;background:#fff;color:#222;font-size:.72rem;line-height:1.45;text-align:left;text-shadow:none;box-shadow:0 6px 20px rgba(0,0,0,.45)}" +
            ".wx-pop b{display:block;font-size:.84rem;padding-right:22px}.wx-pop p{margin:0 0 5px;color:#555}" +
            ".weather-widget .wx-pop button,.weather-widget .wx-pop button:hover{position:absolute;right:3px;top:3px;width:28px;height:28px;border:0;padding:0;background:none;box-shadow:none;color:#666;font-size:.8rem;cursor:pointer}" +
            ".wx-pop div{padding-top:5px;border-top:1px solid #e9e9e9;font-size:.62rem;color:#555}.wx-pop a{color:#1c5fb8;display:inline-block;white-space:nowrap}";
        document.head.appendChild(st);
        warnBtn = document.createElement("button");
        warnBtn.type = "button"; warnBtn.className = "wx-warn"; warnBtn.hidden = true;
        warnPop = document.createElement("div");
        warnPop.className = "wx-pop"; warnPop.hidden = true;
        warnPop.setAttribute("role", "dialog"); warnPop.setAttribute("aria-label", "기상특보");
        widget.appendChild(warnBtn); widget.appendChild(warnPop);
        warnBtn.addEventListener("click", function () {
            var open = warnPop.hidden;
            closeDropdown();
            warnPop.hidden = !open;
            warnBtn.setAttribute("aria-expanded", open ? "true" : "false");
        });
        document.addEventListener("click", function (e) {
            if (!warnPop.hidden && !warnPop.contains(e.target) && !warnBtn.contains(e.target)) closeWarn();
        });
        document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeWarn(); });
    }
    /* 이름이 길면(폭염중대경보, +1 등) "날씨 정보" 제목과 안 겹치게 글씨를 조금 줄여요 */
    function fitWarn() {
        if (!warnBtn || warnBtn.hidden) return;
        warnBtn.style.fontSize = "";
        var h = widget.querySelector("h2");
        if (!h || !warnBtn.offsetWidth) return;
        var g = document.createRange(); g.selectNodeContents(h);
        var limit = g.getBoundingClientRect().left - 4, size = parseFloat(getComputedStyle(warnBtn).fontSize);
        while (size > 8 && warnBtn.getBoundingClientRect().right > limit) { size -= 0.5; warnBtn.style.fontSize = size + "px"; }
    }
    window.addEventListener("resize", fitWarn);
    function showWarn(place) {
        var city = warnShown = warnCity(place), items = [], lvNo = { "주의보": 1, "경보": 2, "중대경보": 3 };
        if (city && warnData && Date.now() - warnAt < WARN_KEEP) {
            warnData.list.forEach(function (w) {
                var c = warnCover(WARN_AREA[city], w.regions);
                if (c) items.push({ kind: w.kind, level: w.level, lv: lvNo[w.level], cover: c });
            });
            // 같은 특보의 경보가 도시 전체면 주의보는 안 보여요. 센 것 먼저
            items = items.filter(function (a) { return !items.some(function (b) { return b.kind === a.kind && b.lv > a.lv && b.cover === 2; }); });
            items.sort(function (a, b) {
                var x = WARN_ORDER.indexOf(a.kind), y = WARN_ORDER.indexOf(b.kind);
                return b.lv - a.lv || (x < 0 ? 99 : x) - (y < 0 ? 99 : y);
            });
        }
        if (!items.length) { if (warnBtn) { warnBtn.hidden = true; closeWarn(); } return; }
        makeWarn();
        var top = items[0], el = function (tag, text) { var e = document.createElement(tag); e.textContent = text; return e; };
        var icon = function (k) { return WARN_ICON[k] || "⚠️"; };
        warnBtn.textContent = "";
        warnBtn.appendChild(document.createTextNode(icon(top.kind) + " " + top.kind + top.level));
        if (items.length > 1) warnBtn.appendChild(el("i", "+" + (items.length - 1)));
        warnBtn.setAttribute("data-lv", top.lv);
        warnBtn.setAttribute("aria-expanded", warnPop.hidden ? "false" : "true");
        warnBtn.setAttribute("aria-label", city + " " + items.map(function (i) { return i.kind + i.level; }).join(", ") + " 자세히 보기");
        warnBtn.hidden = false;
        fitWarn();
        warnPop.textContent = "";
        items.forEach(function (i) {
            warnPop.appendChild(el("b", icon(i.kind) + " " + i.kind + i.level));
            warnPop.appendChild(el("p", city + (i.cover === 1 ? " 일부 지역" : "")));
        });
        var foot = el("div", (warnTime(warnData.t) ? warnTime(warnData.t) + " 발표 · " : "") + "출처: 기상청 · ");
        var a = el("a", "자세히 보기"); a.href = WARN_LINK; a.target = "_blank"; a.rel = "noopener noreferrer";
        foot.appendChild(a); warnPop.appendChild(foot);
        var x = el("button", "✕"); x.type = "button"; x.setAttribute("aria-label", "닫기"); x.addEventListener("click", closeWarn);
        warnPop.appendChild(x);
    }
    function loadWarn(place) {
        if (warnCity(place) !== warnShown) closeWarn();
        showWarn(place);
        if (!WEATHER_PROXY || !warnCity(place)) return;
        if (Date.now() - warnAt < 4 * 60 * 1000 || Date.now() - warnTry < 20 * 1000) return;   // 방금 받았으면 그대로
        warnTry = Date.now();
        fetch(WEATHER_PROXY + "?warn=1").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
            .then(function (d) {
                if (!d || typeof d.text !== "string") throw new Error("no data");
                warnData = { t: d.t, list: parseWarn(d.text) };
                warnAt = Date.now();
                showWarn(currentPlace);
            })
            .catch(function () { showWarn(currentPlace); });
    }

    // quiet: 화면에 이미 날씨가 있을 때(10분마다 새로고침 등) "불러오는 중"을 띄우지 않아요
    function loadWeather(place, quiet) {
        var myId = ++requestId;
        currentPlace = place;
        placeEl.textContent = nameOf(place);
        loadAir(place, quiet);
        loadWarn(place);

        var cached = readCache("weather", place);
        if (cached && cached.data) {
            render(place, cached.data.current, cached.data.hourly);   // 저장해 둔 날씨를 바로 보여줘요
            if (Date.now() - cached.t < CACHE_FRESH) return;          // 방금 받은 것이면 그대로
            quiet = true;
        }
        if (!quiet) setMessage(T("불러오는 중...", "Loading..."));

        var url = "https://api.open-meteo.com/v1/forecast" +
            "?latitude=" + place.lat +
            "&longitude=" + place.lon +
            "&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,is_day" +
            "&hourly=temperature_2m,weather_code,is_day&forecast_days=3" +
            "&wind_speed_unit=ms&timezone=auto";

        fetchJson(url)
            .then(function (data) {
                if (myId !== requestId) return;      // 오래된 요청은 무시
                if (!data || !data.current) throw new Error("no data");
                if (typeof data.utc_offset_seconds === "number") data.current._off = data.utc_offset_seconds;   // 12-07: 지역 시각 계산용
                render(place, data.current, data.hourly);
                writeCache("weather", place, { current: data.current, hourly: data.hourly });
            })
            .catch(function () {
                if (myId !== requestId) return;
                if (quiet) return;                     // 보이는 날씨가 있으면 그대로 두고 다음에 다시
                setMessage(T("날씨를 불러오지 못했어요.", "Couldn't load the weather."));
            });
    }

    function findPreset(query) {
        var key = normalize(query);
        if (!key) return null;
        var all = LIST.concat(LIST === PRESETS ? WORLD : PRESETS);   // 보이는 목록 먼저, 그다음 다른 목록 (영문 홈에서 한국 도시를 쳐도 찾음)
        for (var i = 0; i < all.length; i++) {
            if (all[i].keys.indexOf(key) !== -1) return all[i];
        }
        return null;
    }

    function savePlace(place) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(place));
        } catch (e) { /* 저장 실패는 무시 */ }
    }

    /* ===== 지역 목록 (직접 만든 목록) =====
       브라우저 기본 목록(datalist)은 폰에서 열렸다가 바로 사라지는 문제가 있어서
       직접 만든 목록으로 바꿨어요. 선택하거나 바깥을 누르거나, 4초 동안 움직임이 없으면 닫혀요. */
    function buildDropdown(filterText) {
        var key = normalize(filterText || "");
        var count = 0;

        hotEl = null;
        dropdownEl.innerHTML = "";

        if (!key) {
            var here = document.createElement("button");
            here.type = "button";
            here.className = "weather-option weather-option-loc";   // 직전 지역 빨간 표시는 뺐어요 (2026-11-19, 검색창에만 보여요)
            here.textContent = "📍 " + LOC_LABEL;
            here.addEventListener("click", function () { useMyLocation(false); });
            dropdownEl.appendChild(here);
            count++;
        }

        var group = "";
        LIST.forEach(function (p) {
            if (!key && p.group && p.group !== group) {   // 전국 시·군은 묶음 제목 아래에 (글자를 쳐서 찾을 때는 제목 없이)
                group = p.group;
                var hd = document.createElement("div");
                hd.className = "weather-group";
                hd.textContent = group;
                dropdownEl.appendChild(hd);
            }
            if (key) {
                var match = p.keys.some(function (k) { return k.indexOf(key) !== -1; });
                if (!match) return;
            }

            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "weather-option";
            btn.textContent = nameOf(p);
            if (btn.textContent.length > 12) btn.style.letterSpacing = "-0.04em";   // 긴 이름(Wolverhampton 등)이 좁은 PC 창에서 안 잘리게
            btn.addEventListener("click", function () {
                choosePreset(p);
            });

            dropdownEl.appendChild(btn);
            count++;
        });

        return count;
    }

    function openDropdown(filterText) {
        if (buildDropdown(filterText) === 0) {
            closeDropdown();
            return;
        }

        // 검색줄 바로 아래에서 시작해서 날씨 칸 안쪽에 꽉 차게 보여줘요.
        var w = widget.getBoundingClientRect();
        var r = searchRow.getBoundingClientRect();
        dropdownEl.style.top = (r.bottom - w.top + 3) + "px";

        dropdownEl.hidden = false;
        dropdownEl.scrollTop = 0;
        toggleBtn.setAttribute("aria-expanded", "true");
        pokeList();
    }

    /* 2026-12-26 23:1x: 목록을 연 뒤 4초 동안 아무 움직임(마우스·손가락·스크롤·글자·키보드)이 없으면 저절로 닫아요.
       움직일 때마다 4초를 다시 세고, 손가락을 대고 있는 동안에는 닫지 않아요 */
    var LIST_IDLE = 4000;
    var listTimer = null;
    function pokeList() {
        clearTimeout(listTimer);
        if (dropdownEl.hidden) return;
        listTimer = setTimeout(function () {
            if (touching) pokeList(); else closeDropdown();
        }, LIST_IDLE);
    }
    ["pointermove", "pointerdown", "pointerleave", "wheel", "scroll", "touchstart", "touchmove", "touchend", "focusin", "keydown"].forEach(function (n) {
        dropdownEl.addEventListener(n, pokeList, { passive: true });
    });
    searchRow.addEventListener("keydown", pokeList);

    function closeDropdown() {
        clearTimeout(listTimer);
        clearHot();
        dropdownEl.hidden = true;
        toggleBtn.setAttribute("aria-expanded", "false");
    }

    function choosePreset(place) {
        inputEl.value = nameOf(place);
        closeDropdown();
        savePlace(place);
        loadWeather(place);
    }

    /* ===== 현재 위치 (📍 버튼 / 목록 맨 위) =====
       - 브라우저에 위치 권한을 물어보고, 허락하면 그 자리의 날씨를 보여줘요.
       - 한 번 고르면 기억해서, 다음에 들어올 때도 현재 위치로 자동으로 찾아요. */
    var LOC_LABEL = T("현재 위치", "My location");

    function reverseName(lat, lon, place) {
        // 좌표 → 동네 이름 (키 필요 없음). 실패하면 "현재 위치"로 보여줘요.
        var url = "https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=" + lat +
                  "&longitude=" + lon + "&localityLanguage=" + T("ko", "en");
        return fetch(url)
            .then(function (res) { if (!res.ok) throw new Error("HTTP " + res.status); return res.json(); })
            .then(function (d) {
                place.uk = d.countryCode === "GB"; place.ca = d.countryCode === "CA";
                var name = d.city || d.locality || d.principalSubdivision || "";
                if (d.city && d.locality && d.locality !== d.city) name = d.city + " " + d.locality;
                return name ? "📍 " + name : "📍 " + LOC_LABEL;
            })
            .catch(function () { return "📍 " + LOC_LABEL; });
    }

    function useMyLocation(quiet) {
        closeDropdown();
        if (!navigator.geolocation) {
            if (!quiet) setMessage(T("이 브라우저는 위치 찾기를 지원하지 않아요.", "This browser doesn't support location."));
            return;
        }
        var myId = ++requestId;
        if (!quiet) setMessage(T("현재 위치 찾는 중...", "Finding your location..."));
        if (locBtn) locBtn.classList.add("busy");

        navigator.geolocation.getCurrentPosition(function (pos) {
            if (locBtn) locBtn.classList.remove("busy");
            if (myId !== requestId) return;
            var lat = Math.round(pos.coords.latitude * 10000) / 10000;
            var lon = Math.round(pos.coords.longitude * 10000) / 10000;
            var place = { label: "📍 " + LOC_LABEL, lat: lat, lon: lon, auto: true };
            if (currentPlace && currentPlace.auto && samePlace(currentPlace, place)) { place.label = currentPlace.label; place.uk = currentPlace.uk; place.ca = currentPlace.ca; }   // 같은 동네면 이름 그대로
            inputEl.value = "";
            savePlace(place);
            loadWeather(place);
            reverseName(lat, lon, place).then(function (name) {
                if (currentPlace !== place) return;          // 그새 다른 도시를 골랐으면 그대로 둬요
                place.label = name;
                placeEl.textContent = name;
                loadWarn(place);   // 이름을 알아야 어느 도시인지 알 수 있으니, 이때 특보를 받아요 (showWarn만 하면 받은 적이 없을 때 안 보임)
                savePlace(place);
                if (window.SITE_EN && lastShown && (inUK !== isUK(place) || inCA !== isCA(place))) { setUnitFor(place); showNumbers(lastShown.current, lastShown.hourly); }   // 영국·캐나다인지 이제 알았으면 단위만 고쳐요
            });
        }, function (err) {
            if (locBtn) locBtn.classList.remove("busy");
            if (myId !== requestId) return;
            if (quiet) { loadWeather(currentPlace); return; }
            setMessage(err && err.code === 1 ? T("위치 권한이 꺼져 있어요.", "Location permission is off.") : T("위치를 찾지 못했어요.", "Couldn't find your location."));
        }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 });
    }

    // 검색창 왼쪽에 📍 버튼
    var locBtn = document.createElement("button");
    locBtn.type = "button";
    locBtn.className = "weather-loc";
    locBtn.setAttribute("aria-label", T("현재 위치 날씨", "Weather at my location"));
    locBtn.title = T("현재 위치 날씨", "Weather at my location");
    locBtn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7z" fill="currentColor"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>';
    locBtn.addEventListener("click", function () { useMyLocation(false); });
    searchRow.insertBefore(locBtn, searchRow.firstChild);

    /* ===== 검색 ===== */
    function searchPlace() {
        closeDropdown();

        var query = inputEl.value.trim();
        if (!query) {
            setMessage(T("도시 이름을 입력해 주세요.", "Please enter a city name."));
            return;
        }

        var same = LIST.filter(function (p) { return p.keys.indexOf(normalize(query)) !== -1; });
        if (same.length > 1 && same.some(function (p) { return p.group; }) && normalize(same[0].label) !== normalize(query)) {   // "고성"처럼 두 곳이면 목록에서 고르게 (그냥 "광주"는 광주광역시)
            openDropdown(query);
            return;
        }
        var preset = findPreset(query);
        if (preset) {
            savePlace(preset);
            loadWeather(preset);
            return;
        }

        var myId = ++requestId;
        setMessage(T("검색 중...", "Searching..."));

        var url = "https://geocoding-api.open-meteo.com/v1/search?name=" +
            encodeURIComponent(query) + "&count=1&language=" + T("ko", "en") + "&format=json";

        fetchJson(url)
            .then(function (data) {
                if (myId !== requestId) return;

                if (!data || !data.results || data.results.length === 0) {
                    setMessage(T("'" + query + "'을(를) 찾지 못했어요.", "Couldn't find '" + query + "'."));
                    return;
                }

                var r = data.results[0];
                var label = r.name + (r.admin1 && r.admin1 !== r.name ? ", " + r.admin1 : "");
                var place = { label: label, lat: r.latitude, lon: r.longitude };
                if (r.country_code === "GB") place.uk = true;
                if (r.country_code === "CA") place.ca = true;

                savePlace(place);
                loadWeather(place);
            })
            .catch(function () {
                if (myId !== requestId) return;
                setMessage(T("검색에 실패했어요.", "Search failed."));
            });
    }

    searchBtn.addEventListener("click", searchPlace);

    inputEl.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
            searchPlace();
        } else if (e.key === "Escape") {
            closeDropdown();
        }
    });

    // 검색창을 누르면 전체 목록을 보여줘요. (목록은 바깥을 누를 때까지 유지)
    var justFocused = false;
    inputEl.addEventListener("focus", function () {
        justFocused = true;
        // 이전 도시가 적혀 있으면 전체 선택해서, 바로 새 도시를 덮어쓸 수 있게 해요.
        try { inputEl.select(); } catch (err) { /* 무시 */ }
        setTimeout(function () {
            try { inputEl.select(); } catch (err) { /* 무시 */ }
        }, 0);
        openDropdown("");
    });
    // 마우스를 뗄 때 선택이 풀리는 것을 막아요. (처음 누를 때 한 번만)
    inputEl.addEventListener("mouseup", function (e) {
        if (justFocused) {
            e.preventDefault();
            justFocused = false;
        }
    });
    inputEl.addEventListener("blur", function () { justFocused = false; });
    inputEl.addEventListener("click", function () {
        if (dropdownEl.hidden) openDropdown("");
    });

    // 글자를 입력하면 일치하는 지역만 보여줘요.
    inputEl.addEventListener("input", function () {
        openDropdown(inputEl.value);
    });

    // 아래 화살표: 목록 열기/닫기
    toggleBtn.addEventListener("click", function () {
        if (dropdownEl.hidden) {
            openDropdown("");
        } else {
            closeDropdown();
        }
    });

    /* ===== 지역 목록: 손가락·마우스가 지나가는 지역을 파랗게 (2026-11-19) =====
       - PC: 마우스가 지나가는 지역이 파란색으로 바뀌고, 지나간 칸은 바로 원래대로 (늘 한 칸만 파랑).
       - 폰: 손가락을 올리면 목록도 위로 올라가요(보통 스크롤). 손가락 아래를 지나가는 지역이 파랗게,
         손을 떼고 목록이 미끄러지는 동안에도 그 자리를 지나가는 지역이 파랗게 바뀌어요.
       - 손가락·마우스가 떠나도 마지막에 지나간 지역 한 칸은 4초 동안 파랗게 남았다가 꺼져요 (2026-11-19 18:50, HOT_KEEP). 목록을 닫으면 바로 지워져요.
       - 직전에 고른 지역은 목록에 따로 칠하지 않아요 (검색창에만 보여요).
       - 색은 css가 예전 것(캐시)이어도 되게 여기서 직접 칠해요. */
    var HOT_BG = "rgba(40, 120, 255, 0.7)";
    // 2026-11-19 18시: 지나간 칸이 0.35초 동안 서서히 꺼져서 여러 칸이 같이 파랗게 보였음 → 바로 꺼지게 (한 칸만 파랑)
    var HOT_FADE = "none";
    var hotEl = null;
    var HOT_KEEP = 4000;        // 손가락·마우스가 떠난 뒤 파랑이 남아 있는 시간 (ms) — 12-26 3초→4초 (목록이 닫히는 LIST_IDLE과 같게)
    var keepTimer = null;
    function keepThenClear() {  // 4초 뒤 끄기 (그 사이 다시 들어오면 cancelKeep)
        clearTimeout(keepTimer);
        keepTimer = setTimeout(clearHot, HOT_KEEP);
    }
    function cancelKeep() { clearTimeout(keepTimer); keepTimer = null; }

    function setHot(btn) {
        if (btn === hotEl) return;
        if (!btn) return;       // 칸 사이·목록 밖이면 마지막 파란 칸을 그대로 둬요 (18:30)
        clearHot();
        hotEl = btn;
        btn.style.transition = "none";
        btn.style.backgroundColor = HOT_BG;
    }
    function clearHot() {
        cancelKeep();
        if (!hotEl) return;
        hotEl.style.transition = HOT_FADE;
        hotEl.style.backgroundColor = "";
        hotEl = null;
    }
    function optionAt(x, y) {
        var el = document.elementFromPoint(x, y);
        var btn = el && el.closest ? el.closest(".weather-option") : null;
        return btn && dropdownEl.contains(btn) ? btn : null;
    }

    // PC (마우스·펜)
    dropdownEl.addEventListener("pointermove", function (e) {
        if (e.pointerType === "touch") return;
        cancelKeep();
        setHot(e.target.closest ? e.target.closest(".weather-option") : null);
    });
    // 마우스가 목록 밖으로 나가면 마지막 칸은 4초 동안 파랗게 남았다가 꺼져요 (2026-11-19 18:45 사용자 요청)
    dropdownEl.addEventListener("pointerleave", function (e) {
        if (e.pointerType !== "touch") keepThenClear();
    });

    // 폰 (손가락) - 스크롤은 브라우저 기본 그대로(손가락 방향으로 목록이 움직임)
    var finger = null;          // 마지막 손가락 자리 {x, y}
    var touching = false;
    var idleTimer = null;

    function fingerHot() {
        if (finger) setHot(optionAt(finger.x, finger.y));
    }
    function endSoon(ms) {
        clearTimeout(idleTimer);
        idleTimer = setTimeout(function () {
            if (touching) return;
            finger = null;
            keepThenClear();        // 마지막 칸은 4초 동안 파랗게 남았다가 꺼져요 (18:45)
        }, ms);
    }
    dropdownEl.addEventListener("touchstart", function (e) {
        var t = e.touches[0];
        touching = true;
        clearTimeout(idleTimer);
        cancelKeep();
        finger = { x: t.clientX, y: t.clientY };
        fingerHot();
    }, { passive: true });
    dropdownEl.addEventListener("touchmove", function (e) {
        var t = e.touches[0];
        finger = { x: t.clientX, y: t.clientY };
        fingerHot();
    }, { passive: true });
    // 목록이 움직일 때(끄는 중 + 손을 뗀 뒤 미끄러질 때) 손가락 자리를 지나가는 지역을 칠해요
    dropdownEl.addEventListener("scroll", function () {
        if (!finger) return;
        fingerHot();
        if (!touching) endSoon(180);
    }, { passive: true });
    function touchDone() {
        touching = false;
        endSoon(250);           // 탭이면 잠깐 파랗게 보였다가, 미끄러지는 중이면 멈출 때까지
    }
    dropdownEl.addEventListener("touchend", touchDone);
    dropdownEl.addEventListener("touchcancel", touchDone);

    // 검색줄이나 목록 바깥을 누르면 닫아요. (화면 크기 변화나 키보드 때문에는 닫지 않아요)
    document.addEventListener("pointerdown", function (e) {
        if (dropdownEl.hidden) return;
        if (searchRow.contains(e.target) || dropdownEl.contains(e.target)) return;
        closeDropdown();
    });

    // 예보 칸 바깥을 누르면 말풍선을 닫아요.
    document.addEventListener("pointerdown", function (e) {
        if (tipEl.hidden) return;
        if (e.target.closest && e.target.closest(".weather-fbox, .weather-abox")) return;
        hideTip();
    });

    if (window.SITE_EN) makeUnitBtn();

    /* 시작: 저장된 지역이 있으면 그곳, 없으면 천안 (영어 홈은 뉴욕) */
    var startPlace = DEFAULT_PLACE;
    try {
        var saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
        if (!saved) {                                   // 예전 기억이 있으면 맞는 쪽 홈만 한 번 물려받아요
            var old = JSON.parse(localStorage.getItem(OLD_KEY));
            if (old && old.label && oldPlaceIsMine(old)) { saved = old; savePlace(old); }
        }
        if (saved && typeof saved.lat === "number" && typeof saved.lon === "number" && saved.label) {
            // 목록에 있는 지역이면 항상 최신 좌표를 사용해요.
            startPlace = findPreset(saved.label) || saved;
            // 이전에 검색한 도시를 검색창에도 바로 보여줘요.
            inputEl.value = nameOf(startPlace);
        }
    } catch (e) { /* 무시 */ }

    if (startPlace.auto) inputEl.value = "";
    loadWeather(startPlace);

    // 지난번에 "현재 위치"를 골랐다면, 권한이 이미 허락된 경우 조용히 위치를 다시 찾아요.
    if (startPlace.auto && navigator.permissions && navigator.permissions.query) {
        navigator.permissions.query({ name: "geolocation" }).then(function (st) {
            if (st.state === "granted") useMyLocation(true);
        }).catch(function () {});
    }

    /* 10분마다 자동 새로고침 */
    setInterval(function () {
        loadWeather(currentPlace, true);
    }, 10 * 60 * 1000);
})();

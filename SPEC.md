# SPEC.md — 지금 현타 온도계 (Apps-in-Toss Mini-App)

> **문서 용도:** 안티그래비티(프론트엔드/UI)와 코덱스(백엔드/테스트)가 동일한 기준으로 작업하기 위한 동결 사양서(v2 Freeze).
> **원본 시각 기준:** `prototype/index.v2.html` (이 파일은 절대 수정·삭제하지 말고 참조 백업본으로 유지)

---

## 1. 프로젝트 개요

* **서비스명:** 지금 현타 온도계 (앱인토스 미니앱)
* **한 줄 콘셉트:** 로그인·강제 위치 권한 없이 버튼 1번(1초)만 누르면 전국 기분 온도와 시·군·구(서울 25구 확대 포함) 지도를 바로 보고, 한 장 카드로 공유하는 초단순 소셜 토이
* **핵심 동선 (3초 루프):**
  1. 진입 → 시간대·요일별 한 줄 질문 + 큰 감정 버튼 1탭
  2. 즉시 결과 공개 → 전국 온도 게이지 + 메타 정보 + 6시간 스파크라인 + 전국 시·군 지도(서울 탭 시 25구 확대) + 선택형 이유 태그 + 익명 1줄 티커
  3. 선택 동네 맞추기 → IP 추천 칩 / 검색 / 시·도→시 2탭 칩 / 선택형 `[현위치로 맞추기]`
  4. 하단 고정 버튼 → 순수 Canvas 2D 한 장 카드 미리보기·저장·공유

---

## 2. 절대 변경 금지 규칙 (v2 Freeze)

안티그래비티와 코덱스 모두 아래 항목을 임의로 재디자인하거나 생략하지 않는다.

1. **원본 디자인·문구 보존:** `prototype/index.v2.html`의 색상 팔레트, 타이포, 버튼 배치(기본 4버튼 2×2), 애니메이션, 카피 톤, 지도 스타일(보로노이 SVG)을 그대로 유지한다.
2. **외부 지도 API 사용 금지:** 네이버/카카오 지도 API 대신 인라인 SVG(보로노이 기반)만 사용한다. 추후 실경계 TopoJSON으로 교체 가능하도록 `src/data/mapGeometry.js`로 인터페이스만 분리한다.
3. **`html2canvas` 사용 금지:** 캡처 카드는 반드시 순수 Canvas 2D API(`1080×1350` 4:5, `1080×1080` 1:1)로 직접 그린다. (`document.fonts.ready` 이후 렌더링)
4. **검수 친화 문구 유지:** 비속어·초성(`ㅈ망`)·과도한 우울/자해 연상 표현 금지. 가벼운 일상 피로 톤(`살만함 / 버티는 중 / 집 가고 싶다 / 멘탈 나감`)을 유지한다.
5. **강제 게이트·가짜 데이터 금지:**
   * 로그인 요구 금지, 첫 화면 GPS 팝업 금지, "공유해야 결과 공개" 금지
   * 가짜 유저 수/더미 티커를 프로덕션 실시간 데이터처럼 노출 금지
6. **외부 이탈 최소화:** 캡처 카드 하단은 외부 클릭 유도 URL 대신 브랜드 텍스트(`토스 · 지금 현타 온도계`) 중심으로 표기한다.
7. **개발 패널 격리:** 시간대 시나리오/3·4버튼 토글/활발·초기 모드/스파이크 시뮬레이션 검토 패널은 반드시 `import.meta.env.DEV` 환경에서만 렌더링하며 프로덕션 빌드에서 제외한다.

---

## 3. 프론트엔드 상세 사양

### 3.1 감정 버튼 & 시간대 변주
* **프로덕션 기본 (4버튼 2×2):**
  * `살만함 😎` — `15℃` (`mood: "ok"`)
  * `버티는 중 🫠` — `45℃` (`mood: "hold"`)
  * `집 가고 싶다 🏃` — `75℃` (`mood: "home"`)
  * `멘탈 나감 🤯` — `98℃` (`mood: "burn"`)
* **3버튼 옵션:** DEV 검토 패널 토글 확인용으로 보존한다.
* **시간대·요일 자동 카피 (`src/data/copyByTime.js`):** 평일 오전/오후, 월요일 오전, 금요일 밤, 주말 오후, 새벽 시간대에 맞춰 질문·서브 카피 자동 변경.

### 3.2 지도 & 신뢰도 표시
* **전국 SVG 지도 + 서울 25구 확대:** `prototype/index.v2.html`의 지역 데이터와 반평면 클리핑 보로노이 생성 로직을 그대로 `src/data/regions.js`, `src/data/mapGeometry.js`로 이관. 서울 영역 탭 또는 상단 세그먼트로 `viewBox` 확대.
* **표본 부족 폴백 (콜드스타트 방어):** 투표수가 `5명 미만`인 도시는 상위 시·도 평균 온도를 반투명 점선 스타일로 채우고 선택 시 `집계 중 · 시·도 평균 반영`으로 솔직하게 표기.
* **소형 광역시/구 보완:** 지도 아래 가로 미니 칩/리스트로도 선택 가능하게 유지.
* **집계 메타 라인:** `최근 3시간 · 참여 N명 · HH:MM 기준` + 1시간 전 대비 변화량 + 순수 SVG **6시간 미니 스파크라인**.
* **선택형 이유 태그 4종 (건너뛰기 가능):** `업무·공부` (`work`), `통근·날씨` (`commute`), `인간관계` (`people`), `그냥 피곤` (`tired`). 자유 텍스트 댓글 입력 금지.
* **실시간 익명 1줄 티커:** 서버에서 받은 실제 최근 투표만 표시 (예: `방금 · 마포구에서 '버티는 중'`).

`SPEC.md`가 3.3절 '하루 최대'에서 잘렸었습니다. 아래가 **3.3절 전체 ~ 8장 끝 원문**입니다. 시안의 `id`와 `sido` 값은 그대로 추출하되, API JSON 필드명은 5장 계약(`code`, `province`, `regionCode`, `suggestedRegionCode`)을 유지해 주세요.

### 3.3 하이브리드 동네 선택 & 인증 UI
* **기본 선택 (무권한):** IP 추정 추천 칩(`혹시 수원시?`) + 검색 자동완성 + `[시·도 → 시]` 2탭 칩. 선택 값은 `localStorage`에 저장.
* **선택형 `[현위치로 맞추기]`:** 버튼 클릭 시에만 권한 안내 바텀시트를 표시. 클라이언트에서 좌표를 행정구역 코드로 변환한 뒤 **원본 좌표(위도/경도)는 즉시 폐기**하고 서버에는 행정구역 코드와 `locationVerified: true` 여부만 전송한다. *(실제 배포 전 앱인토스 공식 가이드의 위치 권한·심사 규정 확인 필수)*
* **IP 불일치 부드러운 확인 시트:** IP 추정 시·도와 선택한 도시가 멀리 다를 때 한 줄 확인 시트를 표시 (출장·통신사 오차 등을 고려해 강제 차단은 하지 않음).
* **동네 변경 쿨다운:** 하루 최대 2회 제한(기분 변경 쿨다운과 분리).

### 3.4 Canvas 2D 캡처 카드 & 웹뷰 대응
* **규격/테마:** `4:5 (1080×1350)` / `1:1 (1080×1080)`, `라이트` / `다크 히트`.
* **포함 요소:** 시각(`[MM.DD 요일 HH:MM]`), 전국 온도, 6시간 스파크라인, 베이지안 보정 1위 도시 + 1순위 이유 태그, 미니 보로노이 지도, `"나는 [선택] 찍음"` 도장, 브랜드 텍스트.
* **이모지 방어:** OS별 렌더링 차이를 피하기 위해 카드 핵심 도형·지도·게이지·도장은 Canvas 경로로 직접 그린다.
* **저장 2중 폴백:** (1) 앱인토스 공유/저장 브릿지 또는 Web Share API 지원 시 우선 호출 → (2) 미지원·실패 시 생성된 `<img>` 미리보기 모달과 `"길게 눌러 저장 / 캡처해서 공유"` 안내.
* **앱인토스 레이아웃:** `100dvh`, `env(safe-area-inset-*)`, 자체 무거운 헤더/하단 탭바 중복 금지, 하단 `서비스 안내` 모달(집계 방식 · 원본 IP/좌표 미저장 원칙 · 문의 이메일) 포함.

---

## 4. 백엔드·집계·보안 규칙 (`worker/`)

* **스택:** Cloudflare Workers (TypeScript) + D1 (SQLite)
* **집계 윈도우:** 기본 최근 3시간 (`WINDOW_HOURS = 3`, 초기 트래픽이 적을 때 설정으로 24시간 확장 가능) / 스파크라인은 최근 6개 1시간 구간.
* **베이지안 평균 (소수 표본 1위 왜곡 방지):**
  * 공식: `adjustedTemp = (v / (v + m)) * R + (m / (v + m)) * C`
  * 기본 기준 표본수: `m = 10` (`v`: 도시 투표수, `R`: 도시 원평균, `C`: 전국 평균)
  * 지도 개별 색상 임계값: `v >= 5` (미만 시 `isFallback: true`로 시·도 평균 사용)
  * HOT 도시 랭킹: `v >= 5` 이상 도시 중 `adjustedTemp` 내림차순 (동률 시 `v` 우선).
* **스파이크(급등) 완화:** 특정 도시에 10분 내 동일 감정이 비정상적으로 몰리면(예: 직전 평균 대비 급증 + 최소 표본 이상), 랭킹 가중치를 일시적으로 완충하고 응답에 `isSpike: true` 표시.
* **개인정보 보호 & 중복/도배 방지:**
  * 원본 IP, 원본 GPS 위·경도 **절대 저장 금지**.
  * `IP + User-Agent + 일별 회전 솔트`의 단방향 해시(`voterHash`)로 rate limit 적용.
  * 익명 클라이언트 토큰(`anonToken`)은 `localStorage`에서 발급·전달 (배포 전 앱인토스 SDK에서 비식별 식별자 지원 여부 확인).
  * **기분 투표 교체:** 동일 사용자가 1~3시간 내(기본 2시간) 다시 누르면 중복 추가하지 않고 **기존 표를 수정(upsert)** 처리.
  * **동네 변경 쿨다운:** KST 기준 하루 최대 **2회** 변경 허용 (초과 시 `429`와 안내 메시지 반환).
* **캐시 & 낙관적 업데이트:**
  * `GET /api/state`는 Edge 캐시(`s-maxage=10` ~ `30`) 적용.
  * 프론트는 `15~30초` 주기 폴링, 내 클릭 시 즉시 낙관적 업데이트(+1) 후 API 실패 시 토스트 + 재시도.
* **CORS:** 프로덕션은 `ALLOWED_ORIGINS`에 등록된 앱인토스 웹뷰 오리진과 지정 도메인만 허용.

---

## 5. API 계약 (프론트 ↔ 백엔드 공용)

### `GET /api/state`
* **응답 (200 JSON):**
```json
{
  "updatedAt": "2026-12-19T16:58:00+09:00",
  "windowHours": 3,
  "national": {
    "totalVotes": 127,
    "avgTemp": 68.4,
    "delta1h": 4.2,
    "verifiedRatio": 0.24,
    "moodCounts": { "ok": 20, "hold": 35, "home": 42, "burn": 30 },
    "topReason": "work"
  },
  "sparkline": [
    { "hourLabel": "11시", "avgTemp": 54.0, "votes": 14 },
    { "hourLabel": "16시", "avgTemp": 68.4, "votes": 31 }
  ],
  "provinces": {
    "seoul": { "avgTemp": 71.2, "votes": 44 },
    "gyeonggi": { "avgTemp": 69.5, "votes": 38 }
  },
  "regions": [
    {
      "code": "seongnam",
      "province": "gyeonggi",
      "votes": 16,
      "rawTemp": 82.0,
      "adjustedTemp": 76.7,
      "isFallback": false,
      "isSpike": false,
      "topReason": "work"
    }
  ],
  "hottestRegion": {
    "code": "seongnam",
    "adjustedTemp": 76.7,
    "votes": 16,
    "topReason": "work"
  },
  "ticker": [
    { "regionCode": "seoul-mapo", "mood": "hold", "createdAt": "2026-12-19T16:57:40+09:00" }
  ],
  "suggestedRegionCode": "seoul-eunpyeong"
}
```
*(참고: `suggestedRegionCode`는 Cloudflare 요청 지역 메타데이터로 추정한 제안값이며 원본 IP는 포함하지 않는다. `ticker`에는 익명 식별자도 포함하지 않는다.)*

### `POST /api/vote`
* **요청 (JSON):**
```json
{
  "anonToken": "uuid-v4-from-local-storage",
  "mood": "home",
  "regionCode": "seongnam",
  "locationVerified": false,
  "reasonTag": null
}
```
* **응답 (200 JSON):** `{ "ok": true, "replaced": false, "regionChangesLeft": 1, "voteId": "...", "cooldownUntil": "...", "stateSummary": { ... } }`
* **동네 변경 한도 초과 (429 JSON):** `{ "ok": false, "error": "REGION_COOLDOWN", "message": "동네는 하루에 2번까지만 바꿀 수 있어요." }`

### `POST /api/reason`
* **요청 (JSON):** `{ "anonToken": "uuid-v4-from-local-storage", "voteId": "...", "reasonTag": "work" }`
* **응답 (200 JSON):** `{ "ok": true, "reasonTag": "work" }`

*(참고: 계약 외 추가 에러 코드 `INVALID_INPUT`, `RATE_LIMITED`, `FORBIDDEN`, `NOT_FOUND` 등은 `{ "ok": false, "error": "...", "message": "..." }` 형식으로 통일하고 최종 보고에 정리해 주세요.)*

---

## 6. 폴더 구조

```text
hyunta-thermometer/
├─ prototype/
│  └─ index.v2.html          # 동결 시안 원본 (수정 금지)
├─ SPEC.md                   # 본 문서 (안티그래비티/코덱스 공용 기준)
├─ index.html                # Vite 엔트리 HTML
├─ vite.config.js
├─ src/
│  ├─ styles/
│  │  ├─ tokens.css          # 색상·타이포·온도 그라데이션 변수
│  │  ├─ layout.css          # 100dvh·Safe Area·공통 프레임
│  │  ├─ map.css             # SVG 지도·툴팁·티커·스파크라인
│  │  └─ sheets.css          # 동네 선택·현위치·캡처 카드·서비스 안내 모달
│  ├─ data/
│  │  ├─ regions.js          # 시·군 + 서울 25구 메타/좌표
│  │  ├─ mapGeometry.js      # 보로노이 SVG path 생성 (실경계 교체 가능 인터페이스)
│  │  └─ copyByTime.js       # 시간대·요일별 헤드라인/버튼 카피
│  ├─ lib/
│  │  ├─ api.js              # Worker fetch·낙관적 업데이트·오프라인 폴백
│  │  ├─ bayesian.js         # 베이지안 보정 공용 유틸
│  │  ├─ captureCard.js      # 순수 Canvas 2D 카드 렌더러 (4:5 / 1:1)
│  │  └─ storage.js          # anonToken·선택 지역·쿨다운 캐시
│  ├─ components/
│  │  ├─ VotePanel.js        # 1탭 버튼 + 선택형 이유 태그 바
│  │  ├─ KoreaMap.js         # 전국 ↔ 서울 25구 viewBox 확대 지도
│  │  ├─ RegionSheet.js      # IP 추천·검색·2탭 칩·선택형 현위치 시트
│  │  ├─ CaptureModal.js     # 미리보기 + 공유/길게 눌러 저장 폴백
│  │  └─ ServiceInfoModal.js # 앱인토스 심사/투명성 안내 모달
│  ├─ dev/
│  │  └─ reviewPanel.js      # import.meta.env.DEV 전용 시뮬레이터
│  └─ main.js
└─ worker/
   ├─ schema.sql             # D1 스키마 (원본 IP/좌표 컬럼 없음)
   ├─ aggregate.ts           # 베이지안 보정·스파이크 감지·시·도 폴백·스파크라인
   ├─ rateLimit.ts           # 일별 회전 솔트 해시·기분 교체·동네 쿨다운
   ├─ index.ts               # GET /api/state, POST /api/vote, POST /api/reason, CORS
   ├─ wrangler.toml          # D1 바인딩 및 환경 설정 템플릿
   └─ tests/                 # 베이지안·쿨다운·스파이크·티커 유닛 테스트
```

---

## 7. 환경 변수 & 배포 전 확정 항목

* **프론트 (`src/`):**
  * `VITE_API_BASE_URL` — 로컬 테스트 시 dev Worker URL, 프로덕션은 배포된 Worker 도메인
  * `VITE_SUPPORT_EMAIL` — 하단 `서비스 안내` 모달에 노출할 문의 이메일 (출시 전 확정)
* **백엔드 (`worker/`):**
  * `DB` — Cloudflare D1 바인딩 이름
  * `HASH_SALT_SECRET` — 일별 회전 솔트 해시 생성용 시크릿 (`wrangler secret`)
  * `ALLOWED_ORIGINS` — 쉼표 구분 허용 오리진 (앱인토스 WebView 오리진 확인 후 기입)
* **배포 직전 공식 문서 재확인 항목:**
  * 앱인토스 WebView CORS 허용 오리진, 공유/이미지 저장 브릿지 API, 비식별 식별자 지원 여부, 위치 권한 사용 시 심사/동의 요건

---

## 8. 툴 분업 가이드

* **안티그래비티 (프론트엔드):** `prototype/index.v2.html` → `src/` Vite 모듈 분리, 시각/SVG/Canvas 동일성 검증, `ServiceInfoModal` 추가, API 연동 및 모바일 WebView 마감.
* **코덱스 (백엔드/테스트):** `worker/` 전체 구현 (`schema.sql`, `aggregate.ts`, `rateLimit.ts`, `index.ts`) + 유닛 테스트 작성 및 전체 통과 확인.
* **공통 규칙:** 작업 완료 시 변경 파일 목록과 테스트/프리뷰 확인 결과를 남기고, 본 문서의 API 계약이나 freeze 규칙을 바꿔야 하면 먼저 사용자 승인을 받는다.

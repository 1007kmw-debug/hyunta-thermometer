// worker/regions.ts 및 prototype/index.v2.html과 id·sido·lon·lat 1:1 일치하는 지역 메타데이터 (총 105개: 전국 80 + 서울 25구)

export const CITIES_NATIONAL = [
  { id: 'seoul', name: '서울특별시', short: '서울', sido: '서울특별시', lon: 126.98, lat: 37.56 },
  { id: 'incheon', name: '인천광역시', short: '인천', sido: '인천광역시', lon: 126.64, lat: 37.45 },
  { id: 'suwon', name: '수원시', short: '수원', sido: '경기도', lon: 127.02, lat: 37.27 },
  { id: 'seongnam', name: '성남시', short: '성남', sido: '경기도', lon: 127.14, lat: 37.42 },
  { id: 'goyang', name: '고양시', short: '고양', sido: '경기도', lon: 126.83, lat: 37.66 },
  { id: 'yongin', name: '용인시', short: '용인', sido: '경기도', lon: 127.20, lat: 37.24 },
  { id: 'hwaseong', name: '화성시', short: '화성', sido: '경기도', lon: 126.83, lat: 37.15 },
  { id: 'bucheon', name: '부천시', short: '부천', sido: '경기도', lon: 126.78, lat: 37.50 },
  { id: 'anyang', name: '안양시', short: '안양', sido: '경기도', lon: 126.93, lat: 37.39 },
  { id: 'ansan', name: '안산시', short: '안산', sido: '경기도', lon: 126.82, lat: 37.32 },
  { id: 'pyeongtaek', name: '평택시', short: '평택', sido: '경기도', lon: 127.08, lat: 37.00 },
  { id: 'namyangju', name: '남양주시', short: '남양주', sido: '경기도', lon: 127.22, lat: 37.64 },
  { id: 'uijeongbu', name: '의정부시', short: '의정부', sido: '경기도', lon: 127.04, lat: 37.74 },
  { id: 'paju', name: '파주시', short: '파주', sido: '경기도', lon: 126.78, lat: 37.82 },
  { id: 'gimpo', name: '김포시', short: '김포', sido: '경기도', lon: 126.64, lat: 37.66 },
  { id: 'siheung', name: '시흥시', short: '시흥', sido: '경기도', lon: 126.79, lat: 37.38 },
  { id: 'hanam', name: '하남시', short: '하남', sido: '경기도', lon: 127.21, lat: 37.54 },
  { id: 'gapyeong', name: '가평군', short: '가평', sido: '경기도', lon: 127.51, lat: 37.83 },
  { id: 'pocheon', name: '포천시', short: '포천', sido: '경기도', lon: 127.22, lat: 37.98 },
  { id: 'yangpyeong', name: '양평군', short: '양평', sido: '경기도', lon: 127.52, lat: 37.50 },
  { id: 'icheon', name: '이천시', short: '이천', sido: '경기도', lon: 127.44, lat: 37.27 },
  { id: 'yeoju', name: '여주시', short: '여주', sido: '경기도', lon: 127.64, lat: 37.30 },
  { id: 'chuncheon', name: '춘천시', short: '춘천', sido: '강원도', lon: 127.73, lat: 37.88 },
  { id: 'wonju', name: '원주시', short: '원주', sido: '강원도', lon: 127.94, lat: 37.34 },
  { id: 'gangneung', name: '강릉시', short: '강릉', sido: '강원도', lon: 128.88, lat: 37.75 },
  { id: 'sokcho', name: '속초시', short: '속초', sido: '강원도', lon: 128.59, lat: 38.20 },
  { id: 'donghae', name: '동해시', short: '동해', sido: '강원도', lon: 129.11, lat: 37.52 },
  { id: 'samcheok', name: '삼척시', short: '삼척', sido: '강원도', lon: 129.16, lat: 37.28 },
  { id: 'taebaek', name: '태백시', short: '태백', sido: '강원도', lon: 128.98, lat: 37.16 },
  { id: 'hongcheon', name: '홍천군', short: '홍천', sido: '강원도', lon: 128.22, lat: 37.70 },
  { id: 'cheongju', name: '청주시', short: '청주', sido: '충청북도', lon: 127.49, lat: 36.64 },
  { id: 'chungju', name: '충주시', short: '충주', sido: '충청북도', lon: 127.93, lat: 36.99 },
  { id: 'jecheon', name: '제천시', short: '제천', sido: '충청북도', lon: 128.21, lat: 37.13 },
  { id: 'daejeon', name: '대전광역시', short: '대전', sido: '대전광역시', lon: 127.38, lat: 36.35 },
  { id: 'sejong', name: '세종특별시', short: '세종', sido: '세종특별시', lon: 127.26, lat: 36.50 },
  { id: 'cheonan', name: '천안시', short: '천안', sido: '충청남도', lon: 127.15, lat: 36.81 },
  { id: 'asan', name: '아산시', short: '아산', sido: '충청남도', lon: 126.98, lat: 36.79 },
  { id: 'seosan', name: '서산시', short: '서산', sido: '충청남도', lon: 126.45, lat: 36.78 },
  { id: 'dangjin', name: '당진시', short: '당진', sido: '충청남도', lon: 126.63, lat: 36.89 },
  { id: 'gongju', name: '공주시', short: '공주', sido: '충청남도', lon: 127.12, lat: 36.45 },
  { id: 'boryeong', name: '보령시', short: '보령', sido: '충청남도', lon: 126.61, lat: 36.33 },
  { id: 'nonsan', name: '논산시', short: '논산', sido: '충청남도', lon: 127.10, lat: 36.19 },
  { id: 'buyeo', name: '부여군', short: '부여', sido: '충청남도', lon: 126.91, lat: 36.28 },
  { id: 'jeonju', name: '전주시', short: '전주', sido: '전라북도', lon: 127.15, lat: 35.82 },
  { id: 'iksan', name: '익산시', short: '익산', sido: '전라북도', lon: 126.95, lat: 35.95 },
  { id: 'gunsan', name: '군산시', short: '군산', sido: '전라북도', lon: 126.74, lat: 35.97 },
  { id: 'jeongeup', name: '정읍시', short: '정읍', sido: '전라북도', lon: 126.86, lat: 35.57 },
  { id: 'namwon', name: '남원시', short: '남원', sido: '전라북도', lon: 127.39, lat: 35.42 },
  { id: 'muju', name: '무주군', short: '무주', sido: '전라북도', lon: 127.66, lat: 35.96 },
  { id: 'gwangju', name: '광주광역시', short: '광주', sido: '광주광역시', lon: 126.85, lat: 35.16 },
  { id: 'mokpo', name: '목포시', short: '목포', sido: '전라남도', lon: 126.40, lat: 34.81 },
  { id: 'yeosu', name: '여수시', short: '여수', sido: '전라남도', lon: 127.66, lat: 34.76 },
  { id: 'suncheon', name: '순천시', short: '순천', sido: '전라남도', lon: 127.49, lat: 34.95 },
  { id: 'gwangyang', name: '광양시', short: '광양', sido: '전라남도', lon: 127.70, lat: 34.94 },
  { id: 'naju', name: '나주시', short: '나주', sido: '전라남도', lon: 126.72, lat: 35.02 },
  { id: 'haenam', name: '해남군', short: '해남', sido: '전라남도', lon: 126.60, lat: 34.55 },
  { id: 'daegu', name: '대구광역시', short: '대구', sido: '대구광역시', lon: 128.60, lat: 35.87 },
  { id: 'pohang', name: '포항시', short: '포항', sido: '경상북도', lon: 129.35, lat: 36.02 },
  { id: 'gyeongju', name: '경주시', short: '경주', sido: '경상북도', lon: 129.22, lat: 35.85 },
  { id: 'gumi', name: '구미시', short: '구미', sido: '경상북도', lon: 128.34, lat: 36.12 },
  { id: 'andong', name: '안동시', short: '안동', sido: '경상북도', lon: 128.73, lat: 36.57 },
  { id: 'gimcheon', name: '김천시', short: '김천', sido: '경상북도', lon: 128.11, lat: 36.14 },
  { id: 'gyeongsan', name: '경산시', short: '경산', sido: '경상북도', lon: 128.74, lat: 35.82 },
  { id: 'yeongju', name: '영주시', short: '영주', sido: '경상북도', lon: 128.62, lat: 36.81 },
  { id: 'sangju', name: '상주시', short: '상주', sido: '경상북도', lon: 128.16, lat: 36.41 },
  { id: 'mungyeong', name: '문경시', short: '문경', sido: '경상북도', lon: 128.19, lat: 36.62 },
  { id: 'yeongdeok', name: '영덕군', short: '영덕', sido: '경상북도', lon: 129.36, lat: 36.42 },
  { id: 'busan', name: '부산광역시', short: '부산', sido: '부산광역시', lon: 129.07, lat: 35.18 },
  { id: 'ulsan', name: '울산광역시', short: '울산', sido: '울산광역시', lon: 129.31, lat: 35.54 },
  { id: 'changwon', name: '창원시', short: '창원', sido: '경상남도', lon: 128.68, lat: 35.23 },
  { id: 'gimhae', name: '김해시', short: '김해', sido: '경상남도', lon: 128.88, lat: 35.23 },
  { id: 'jinju', name: '진주시', short: '진주', sido: '경상남도', lon: 128.11, lat: 35.18 },
  { id: 'yangsan', name: '양산시', short: '양산', sido: '경상남도', lon: 129.04, lat: 35.34 },
  { id: 'geoje', name: '거제시', short: '거제', sido: '경상남도', lon: 128.62, lat: 34.88 },
  { id: 'tongyeong', name: '통영시', short: '통영', sido: '경상남도', lon: 128.43, lat: 34.85 },
  { id: 'miryang', name: '밀양시', short: '밀양', sido: '경상남도', lon: 128.75, lat: 35.50 },
  { id: 'sacheon', name: '사천시', short: '사천', sido: '경상남도', lon: 128.06, lat: 35.00 },
  { id: 'geochang', name: '거창군', short: '거창', sido: '경상남도', lon: 127.91, lat: 35.69 },
  { id: 'jeju_city', name: '제주시', short: '제주시', sido: '제주도', lon: 126.53, lat: 33.48, isJeju: true },
  { id: 'seogwipo', name: '서귀포시', short: '서귀포', sido: '제주도', lon: 126.56, lat: 33.27, isJeju: true },
];

export const SEOUL_DISTRICTS = [
  { id: 's_jongno', name: '종로구', short: '종로', sido: '서울특별시', lon: 126.98, lat: 37.585 },
  { id: 's_jung', name: '중구', short: '중구', sido: '서울특별시', lon: 126.995, lat: 37.560 },
  { id: 's_yongsan', name: '용산구', short: '용산', sido: '서울특별시', lon: 126.978, lat: 37.532 },
  { id: 's_seongdong', name: '성동구', short: '성동', sido: '서울특별시', lon: 127.041, lat: 37.556 },
  { id: 's_gwangjin', name: '광진구', short: '광진', sido: '서울특별시', lon: 127.084, lat: 37.546 },
  { id: 's_ddm', name: '동대문구', short: '동대문', sido: '서울특별시', lon: 127.055, lat: 37.582 },
  { id: 's_jungnang', name: '중랑구', short: '중랑', sido: '서울특별시', lon: 127.092, lat: 37.598 },
  { id: 's_seongbuk', name: '성북구', short: '성북', sido: '서울특별시', lon: 127.018, lat: 37.603 },
  { id: 's_gangbuk', name: '강북구', short: '강북', sido: '서울특별시', lon: 127.011, lat: 37.638 },
  { id: 's_dobong', name: '도봉구', short: '도봉', sido: '서울특별시', lon: 127.032, lat: 37.665 },
  { id: 's_nowon', name: '노원구', short: '노원', sido: '서울특별시', lon: 127.072, lat: 37.652 },
  { id: 's_eunpyeong', name: '은평구', short: '은평', sido: '서울특별시', lon: 126.929, lat: 37.619 },
  { id: 's_sdm', name: '서대문구', short: '서대문', sido: '서울특별시', lon: 126.938, lat: 37.578 },
  { id: 's_mapo', name: '마포구', short: '마포', sido: '서울특별시', lon: 126.908, lat: 37.556 },
  { id: 's_yangcheon', name: '양천구', short: '양천', sido: '서울특별시', lon: 126.856, lat: 37.523 },
  { id: 's_gangseo', name: '강서구', short: '강서', sido: '서울특별시', lon: 126.822, lat: 37.560 },
  { id: 's_guro', name: '구로구', short: '구로', sido: '서울특별시', lon: 126.856, lat: 37.492 },
  { id: 's_geumcheon', name: '금천구', short: '금천', sido: '서울특별시', lon: 126.900, lat: 37.460 },
  { id: 's_ydp', name: '영등포구', short: '영등포', sido: '서울특별시', lon: 126.912, lat: 37.521 },
  { id: 's_dongjak', name: '동작구', short: '동작', sido: '서울특별시', lon: 126.952, lat: 37.498 },
  { id: 's_gwanak', name: '관악구', short: '관악', sido: '서울특별시', lon: 126.946, lat: 37.466 },
  { id: 's_seocho', name: '서초구', short: '서초', sido: '서울특별시', lon: 127.018, lat: 37.476 },
  { id: 's_gangnam', name: '강남구', short: '강남', sido: '서울특별시', lon: 127.062, lat: 37.498 },
  { id: 's_songpa', name: '송파구', short: '송파', sido: '서울특별시', lon: 127.115, lat: 37.506 },
  { id: 's_gangdong', name: '강동구', short: '강동', sido: '서울특별시', lon: 127.145, lat: 37.546 },
];

export const ALL_REGIONS = [...CITIES_NATIONAL, ...SEOUL_DISTRICTS];
export const REGION_MAP = new Map(ALL_REGIONS.map((r) => [r.id, r]));

export const SIDO_LIST = [
  '서울특별시',
  '경기도',
  '인천광역시',
  '부산광역시',
  '대구광역시',
  '대전광역시',
  '광주광역시',
  '울산광역시',
  '세종특별시',
  '강원도',
  '충청북도',
  '충청남도',
  '전라북도',
  '전라남도',
  '경상북도',
  '경상남도',
  '제주도',
];

export function getRegionById(id) {
  if (!id || typeof id !== 'string') return null;
  return REGION_MAP.get(id) ?? null;
}

export function getRegionOrDefault(id, fallbackId = 'seoul') {
  return getRegionById(id) ?? getRegionById(fallbackId) ?? CITIES_NATIONAL[0];
}

export function formatRegionDisplay(region) {
  if (!region) return '미지정';
  if (region.sido === '서울특별시' && region.id.startsWith('s_')) {
    return `서울 ${region.name}`;
  }
  return region.name;
}

export function formatSidoShort(sido) {
  if (!sido) return '';
  return sido.replace('특별시', '').replace('광역시', '');
}

/**
 * 위도/경도에서 가장 가까운 행정구역 코드를 찾는다.
 * (서울 영역 내일 때는 포괄 'seoul' 대신 25개 자치구 중 가장 가까운 구를 반환)
 */
export function findNearestRegion(lat, lon) {
  const latNum = Number(lat);
  const lonNum = Number(lon);
  if (!(latNum >= 32 && latNum <= 39 && lonNum >= 124 && lonNum <= 132)) {
    return null;
  }
  const scale = Math.cos((latNum * Math.PI) / 180);
  const candidates = ALL_REGIONS.filter((r) => r.id !== 'seoul');
  let best = Infinity;
  let bestRegion = null;
  for (const r of candidates) {
    const dist = (latNum - r.lat) ** 2 + ((lonNum - r.lon) * scale) ** 2;
    if (dist < best) {
      best = dist;
      bestRegion = r;
    }
  }
  return bestRegion;
}

/**
 * worker/regions.ts 목록과 1:1 일치 여부 검증 헬퍼
 */
export function validateRegionList(expectedEntries) {
  const missing = [];
  const mismatched = [];
  const expectedSet = new Set();

  for (const item of expectedEntries) {
    const code = item.regionCode ?? item.id;
    const province = item.province ?? item.sido;
    expectedSet.add(code);
    const local = REGION_MAP.get(code);
    if (!local) {
      missing.push(code);
      continue;
    }
    if (local.sido !== province) {
      mismatched.push({ code, localSido: local.sido, expectedSido: province });
    }
  }

  const extra = ALL_REGIONS.filter((r) => !expectedSet.has(r.id)).map((r) => r.id);
  return {
    ok: missing.length === 0 && extra.length === 0 && mismatched.length === 0,
    totalLocal: ALL_REGIONS.length,
    totalExpected: expectedEntries.length,
    missing,
    extra,
    mismatched,
  };
}

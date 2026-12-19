import {
  ALL_REGIONS,
  CITIES_NATIONAL,
  findNearestRegion,
  formatRegionDisplay,
  formatSidoShort,
  getRegionById,
  SEOUL_DISTRICTS,
  SIDO_LIST,
} from '../data/regions.js';
import { MAX_REGION_CHANGES } from '../lib/storage.js';

export function renderRegionCard(els, vm, userState, handlers) {
  // IP 추정 추천 칩 (서버 suggestedRegionCode가 null이면 숨김)
  if (vm.suggestedRegion) {
    els.ipSuggestBox.style.display = 'flex';
    els.ipSuggestText.innerHTML = `혹시 <strong>${formatRegionDisplay(vm.suggestedRegion)}</strong> 근처인가요?`;
  } else {
    els.ipSuggestBox.style.display = 'none';
  }

  const remain = Math.max(0, Math.min(MAX_REGION_CHANGES, Number(userState.regionChangesLeft) ?? MAX_REGION_CHANGES));
  els.cooldownStatusText.textContent = `동네 변경 잔여 ${remain}/${MAX_REGION_CHANGES}회 (하루 기준)`;

  // 시·도 → 시 2탭 칩
  els.sidoFilterChips.innerHTML = SIDO_LIST.map(
    (sd) =>
      `<button type="button" class="quick-chip ${userState.selectedSidoFilter === sd ? 'active' : ''}" data-sido="${sd}">${formatSidoShort(sd)}</button>`,
  ).join('');
  els.sidoFilterChips.querySelectorAll('.quick-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onSidoFilterChange(btn.getAttribute('data-sido'));
    });
  });

  const subCities =
    userState.selectedSidoFilter === '서울특별시'
      ? SEOUL_DISTRICTS
      : CITIES_NATIONAL.filter((c) => c.sido === userState.selectedSidoFilter);
  els.cityOfSidoChips.innerHTML = subCities
    .map(
      (c) =>
        `<button type="button" class="quick-chip ${userState.myRegionId === c.id ? 'active' : ''}" data-pick-reg="${c.id}">${c.short}</button>`,
    )
    .join('');
  els.cityOfSidoChips.querySelectorAll('.quick-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      handlers.onRequestSelectRegion(btn.getAttribute('data-pick-reg'), false);
    });
  });

  if (userState.myRegionId) {
    const myRegion = getRegionById(userState.myRegionId);
    if (myRegion) {
      els.myRegionBanner.style.display = 'flex';
      els.myRegionText.textContent = `📍 내 지역: ${formatRegionDisplay(myRegion)}${userState.isLocationVerified ? ' (위치 확인)' : ''}`;
      return;
    }
  }
  els.myRegionBanner.style.display = 'none';
}

export function bindRegionSearch(els, handlers) {
  els.regionSearchInput.addEventListener('input', (e) => {
    const q = e.target.value.trim();
    const list = els.autocompleteList;
    if (!q) {
      list.classList.remove('open');
      list.innerHTML = '';
      return;
    }
    const matched = ALL_REGIONS.filter(
      (r) => r.name.includes(q) || r.short.includes(q) || r.sido.includes(q),
    ).slice(0, 8);
    list.innerHTML = matched.length
      ? matched
          .map(
            (r) =>
              `<button type="button" class="autocomplete-item" data-id="${r.id}"><strong>${formatRegionDisplay(r)}</strong><span style="font-size:11.5px; color:var(--text-caption);">${r.sido}</span></button>`,
          )
          .join('')
      : `<div class="autocomplete-item" style="color:var(--text-caption); cursor:default;">검색 결과가 없어요</div>`;
    list.classList.add('open');
    list.querySelectorAll('button[data-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handlers.onRequestSelectRegion(btn.getAttribute('data-id'), false);
      });
    });
  });
}

export function clearRegionSearch(els) {
  els.autocompleteList.classList.remove('open');
  els.autocompleteList.innerHTML = '';
  els.regionSearchInput.value = '';
}

export function openMismatchSheet(els, suggestedRegion, targetRegion) {
  if (!suggestedRegion || !targetRegion) return;
  const ipSidoShort = formatSidoShort(suggestedRegion.sido);
  els.mismatchHeadline.textContent = `지금 접속 지역은 ${ipSidoShort} 근처로 보이는데, ${targetRegion.name}로 찍을까요?`;
  els.ipMismatchSheet.classList.add('open');
}

/**
 * 선택형 현위치 맞추기:
 * 클라이언트에서 위·경도를 행정구역 코드로 변환한 뒤 원본 좌표는 즉시 폐기한다.
 */
export function resolveGpsRegion({ isSimulation = false, suggestedRegionCode = null }) {
  return new Promise((resolve) => {
    const canGeo = typeof navigator !== 'undefined' && navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function';
    if (!canGeo) {
      if (isSimulation && suggestedRegionCode) {
        resolve({ ok: true, regionId: suggestedRegionCode, simulated: true });
      } else {
        resolve({ ok: false, message: '이 환경에서는 위치 정보를 사용할 수 없어요. 검색이나 칩으로 골라 주세요.' });
      }
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = findNearestRegion(pos.coords.latitude, pos.coords.longitude);
        // 원본 좌표는 이 스코프를 벗어나지 않고 즉시 폐기된다.
        if (nearest) {
          resolve({ ok: true, regionId: nearest.id, simulated: false });
        } else {
          resolve({ ok: false, message: '대한민국 영역 밖으로 확인돼요. 검색으로 동네를 골라 주세요.' });
        }
      },
      () => {
        if (isSimulation && suggestedRegionCode) {
          resolve({ ok: true, regionId: suggestedRegionCode, simulated: true });
        } else {
          resolve({ ok: false, message: '위치 권한이 허용되지 않았어요. 검색이나 칩으로 동네를 골라 주세요.' });
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 },
    );
  });
}

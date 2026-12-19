import { buildShareSummaryText } from '../lib/api.js';
import { canvasToPngBlob, renderCaptureCard } from '../lib/captureCard.js';

export function copyTextSafe(text, showToast) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard
      .writeText(text)
      .then(() => showToast('한 줄 요약을 복사했어요!'))
      .catch(() => fallbackCopyText(text, showToast));
    return;
  }
  fallbackCopyText(text, showToast);
}

function fallbackCopyText(text, showToast) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  try {
    document.execCommand('copy');
    showToast('한 줄 요약을 복사했어요!');
  } catch {
    showToast('복사에 실패했어요');
  }
  document.body.removeChild(ta);
}

export function createCaptureModal(els, { getViewModel, getUserState, showToast, onOpenChange }) {
  let ratio = '4:5';
  let theme = 'light';
  let longPressMode = false;
  let renderSeq = 0;

  function syncPreviewMode() {
    if (longPressMode) {
      try {
        els.longPressImg.src = els.shareCardCanvas.toDataURL('image/png');
      } catch {
        // ignore
      }
      els.shareCardCanvas.style.display = 'none';
      els.longPressImg.style.display = 'block';
      els.longPressGuide.style.display = 'block';
      els.btnToggleLongPress.classList.add('active');
      els.btnToggleLongPress.textContent = '캔버스 보기로 전환';
    } else {
      els.shareCardCanvas.style.display = 'block';
      els.longPressImg.style.display = 'none';
      els.longPressGuide.style.display = 'none';
      els.btnToggleLongPress.classList.remove('active');
      els.btnToggleLongPress.textContent = '길게 눌러 저장 모드';
    }
  }

  async function refresh() {
    const seq = ++renderSeq;
    await renderCaptureCard(els.shareCardCanvas, getViewModel(), getUserState(), { ratio, theme });
    if (seq !== renderSeq) return;
    if (longPressMode) {
      try {
        els.longPressImg.src = els.shareCardCanvas.toDataURL('image/png');
      } catch {
        // ignore
      }
    }
  }

  async function open() {
    els.cardSheet.classList.add('open');
    syncPreviewMode();
    await refresh();
    onOpenChange?.(true);
  }

  function close() {
    els.cardSheet.classList.remove('open');
    onOpenChange?.(false);
  }

  async function handleSaveOrShare() {
    await refresh();
    const vm = getViewModel();
    const userState = getUserState();
    const filename = `hyeonta-${ratio.replace(':', 'x')}-${theme}.png`;

    // 1) Web Share API 지원 시 우선 호출
    try {
      const blob = await canvasToPngBlob(els.shareCardCanvas);
      if (blob && typeof File === 'function' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        const file = new File([blob], filename, { type: 'image/png' });
        const shareData = {
          files: [file],
          title: '지금 현타 온도계',
          text: buildShareSummaryText(vm, userState),
        };
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share(shareData);
          showToast('카드를 공유했어요!');
          return;
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      // 미지원/실패 시 2) 폴백으로 진행
    }

    // 2) 데스크톱/일반 브라우저 다운로드 시도 후 미지원·실패 시 길게 눌러 저장 모드로 전환
    try {
      const dataUrl = els.shareCardCanvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('이미지를 저장했어요!');
    } catch {
      longPressMode = true;
      syncPreviewMode();
      showToast('길게 눌러 저장 모드로 전환했어요');
    }
  }

  // 이벤트 바인딩
  els.btnCloseCardSheet.addEventListener('click', close);
  els.cardSheet.querySelectorAll('[data-ratio]').forEach((btn) => {
    btn.addEventListener('click', () => {
      ratio = btn.getAttribute('data-ratio');
      els.cardSheet.querySelectorAll('[data-ratio]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      refresh();
    });
  });

  els.cardSheet.querySelectorAll('[data-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      theme = btn.getAttribute('data-theme');
      els.cardSheet.querySelectorAll('[data-theme]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      refresh();
    });
  });

  els.btnToggleLongPress.addEventListener('click', () => {
    longPressMode = !longPressMode;
    syncPreviewMode();
  });

  els.btnDownloadCard.addEventListener('click', handleSaveOrShare);
  els.btnCopyCardText.addEventListener('click', () => {
    copyTextSafe(buildShareSummaryText(getViewModel(), getUserState()), showToast);
  });

  return {
    open,
    close,
    refresh,
    isOpen: () => els.cardSheet.classList.contains('open'),
  };
}

export function getSupportContactText() {
  const email = (import.meta.env.VITE_SUPPORT_EMAIL || '').trim();
  if (email) {
    return `문의 이메일: ${email}`;
  }
  return '문의: 앱인토스 미니앱 내 고객 문의 메뉴를 이용해 주세요.';
}

export function createServiceInfoModal(els) {
  const contactEl = els.infoSupportContact;
  if (contactEl) {
    contactEl.textContent = `본 서비스는 의료·심리 진단 도구가 아닌 일상 공감 소셜 토이입니다. ${getSupportContactText()}`;
  }

  const open = () => els.infoSheet.classList.add('open');
  const close = () => els.infoSheet.classList.remove('open');

  els.btnCloseInfoSheet.addEventListener('click', close);
  els.btnConfirmInfo.addEventListener('click', close);

  return { open, close };
}

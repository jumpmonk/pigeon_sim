export function initMobileHomeTag() {
  const isTouch = window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  if (!isTouch) return;
  const titleEl = document.querySelector('#welcomeOverlay .welcome-card h1');
  if (!titleEl || titleEl.parentElement.querySelector('.welcome-mobile-tag')) return;
  const tag = document.createElement('div');
  tag.className = 'welcome-mobile-tag';
  tag.style.color = '#74b897';
  tag.textContent = 'mobile';
  titleEl.parentElement.insertBefore(tag, titleEl);
}

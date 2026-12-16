// 기기별 앱 화면 설정 (내 정보 → 화면 설정)
//   읽기 화면의 보기 설정은 2단계에서 view.js 로 따로 관리
import { loadFont, FONTS } from './fonts.js';
import { getView } from './view.js';

const KEY = 'ui:prefs';
const DEFAULTS = { mode: 'auto', appFont: 'system', sameAsBody: false, sameScope: 'column', appSize: 'normal', tabTitle: 'full', tabName: '', tabIcon: 'book' };
const SIZES = { small: '14px', normal: '15px', large: '17px' };

export function getPrefs() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...DEFAULTS }; }
}

export function setPrefs(patch) {
  const next = { ...getPrefs(), ...patch };
  if ('appFont' in patch) next.fontChosen = true;   // 직접 고른 글꼴은 새 화면에서도 그대로
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.setItem('ui:mode', next.mode);   // index.html 의 깜빡임 방지 스크립트용
  } catch {}
  applyPrefs(next);
  return next;
}

const darkMq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
// 읽기 화면은 제 색을 따로 넣으므로 그때는 건드리지 않음
darkMq?.addEventListener('change', () => { if (getPrefs().mode === 'auto' && !document.querySelector('.reader')) applyPrefs(); });

// 브라우저 탭의 제목·아이콘 (이 기기 설정). 읽는 글 제목은 화면이 setReadingTitle 로 알려 줌
export const TAB_NAME_MAX = 20;
const svgIcon = (body) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${body}</svg>`)}`;
const TAB_ICONS = { dot: svgIcon('<circle cx="32" cy="32" r="14" fill="#8A8A8F"/>'), none: svgIcon('') };
let reading = null;   // { main, withBase }
let iconHref = null;  // 원래 아이콘 주소

export const baseTitle = (p = getPrefs()) => (p.tabName || '').trim().slice(0, TAB_NAME_MAX) || '서재';

export function setReadingTitle(main, withBase = false) {
  reading = main ? { main, withBase } : null;
  applyTabLook();
}

export function applyTabLook(p = getPrefs()) {
  const base = baseTitle(p);
  document.title = !reading || p.tabTitle === 'brand' ? base : reading.withBase ? `${reading.main} · ${base}` : reading.main;
  const link = document.querySelector('link[rel="icon"]');
  if (!link) return;
  if (iconHref === null) iconHref = link.getAttribute('href');
  link.setAttribute('href', TAB_ICONS[p.tabIcon] || iconHref);
  link.setAttribute('type', 'image/svg+xml');
}

// 화면을 옮기면 브라우저가 탭에 옛 제목을 보여줄 때가 있어서, 옮길 때마다 한 번 흔들어 다시 정한다
// (같은 값을 다시 넣으면 무시되므로 눈에 안 보이는 글자를 잠깐 붙였다 뗌)
export function refreshTabTitle() {
  applyTabLook();
  document.title += '\u200b';
  setTimeout(() => applyTabLook(), 0);
}

export function applyPrefs(p = getPrefs()) {
  const root = document.documentElement;
  // '기기 설정'도 data-theme 을 넣음 (tokens.css 가 이 값만 봄)
  const dark = p.mode === 'dark' || (p.mode === 'auto' && !!darkMq?.matches);
  root.dataset.theme = dark ? 'dark' : 'light';

  // "본문 글꼴과 같게": 읽기 화면 보기 설정의 글꼴을 앱 전체에
  const key = p.sameAsBody ? getView(p.sameScope === 'novel' ? 'novel' : 'column').font : p.appFont;
  const font = FONTS[key] || FONTS.system;
  loadFont(key);
  root.style.setProperty('--app-font', font.stack);
  root.style.setProperty('--app-size', SIZES[p.appSize] || SIZES.normal);
  root.dataset.size = p.appSize;
  // 새 화면의 기본 글꼴은 Pretendard. 직접 고른 경우만 그 글꼴
  if (p.sameAsBody || p.fontChosen || p.appFont !== 'system') root.style.setProperty('--app-font-user', font.stack);
  else root.style.removeProperty('--app-font-user');

  applyTabLook(p);

  const bg = getComputedStyle(root).getPropertyValue('--bg-2').trim();
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg || (dark ? '#0F0F10' : '#F7F7F8')));
}

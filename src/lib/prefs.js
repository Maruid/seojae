// 기기별 앱 화면 설정 (내 정보 → 화면 설정)
//   읽기 화면의 보기 설정은 2단계에서 view.js 로 따로 관리
import { loadFont, FONTS } from './fonts.js';
import { getView } from './view.js';

const KEY = 'ui:prefs';
const DEFAULTS = { mode: 'auto', appFont: 'system', sameAsBody: false, sameScope: 'column', appSize: 'normal' };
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

// 새 디자인을 켠 화면인지 (<html data-ui="new">). 화면을 바꿀 때 main.js 가 부름
export function setUi(isNew) {
  if (isNew) document.documentElement.dataset.ui = 'new';
  else delete document.documentElement.dataset.ui;
  applyPrefs();
}

const darkMq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
// 읽기 화면은 제 색을 따로 넣으므로 그때는 건드리지 않음
darkMq?.addEventListener('change', () => { if (getPrefs().mode === 'auto' && !document.querySelector('.reader')) applyPrefs(); });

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

  const bg = root.dataset.ui === 'new' ? getComputedStyle(root).getPropertyValue('--bg-2').trim() : '';
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg || (dark ? '#15171A' : '#F5F4F0')));
}

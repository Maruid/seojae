// 브라우저 탭 제목·아이콘 설정
import test from 'node:test';
import assert from 'node:assert/strict';

const store = {};
const link = { a: { href: '/favicon.svg' }, getAttribute(k) { return this.a[k]; }, setAttribute(k, v) { this.a[k] = v; } };
globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); } };
globalThis.document = { title: '', querySelector: (s) => (s.includes('icon') ? link : null), querySelectorAll: () => [], documentElement: { dataset: {}, style: { setProperty() {}, removeProperty() {} } } };
globalThis.getComputedStyle = () => ({ getPropertyValue: () => '' });
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { setPrefs, setReadingTitle, baseTitle } = await import('../src/lib/prefs.js');

test('기본: 글 제목이 보이고, 글 밖에서는 서재', () => {
  setReadingTitle('154화 · 협객');
  assert.equal(document.title, '154화 · 협객');
  setReadingTitle('칼럼 제목', true);
  assert.equal(document.title, '칼럼 제목 · 서재');
  setReadingTitle(null);
  assert.equal(document.title, '서재');
});
test('이름만 보이기: 읽는 중에도 이름만', () => {
  setPrefs({ tabTitle: 'brand', tabName: '메모' });
  setReadingTitle('154화 · 협객');
  assert.equal(document.title, '메모');
  setPrefs({ tabTitle: 'full' });
  assert.equal(document.title, '154화 · 협객');
});
test('이름을 비우면 서재, 길면 20자까지', () => {
  setPrefs({ tabName: '   ' });
  assert.equal(baseTitle(), '서재');
  setPrefs({ tabName: 'a'.repeat(30) });
  assert.equal(baseTitle().length, 20);
});
test('아이콘: 점·비우기로 바꾸고 책 모양으로 되돌림', () => {
  setPrefs({ tabIcon: 'dot' });
  assert.match(link.a.href, /^data:image\/svg\+xml/);
  setPrefs({ tabIcon: 'none' });
  assert.match(link.a.href, /^data:image\/svg\+xml/);
  setPrefs({ tabIcon: 'book' });
  assert.equal(link.a.href, '/favicon.svg');
});

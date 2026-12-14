// 칼럼 목록
//   모바일: 목록 화면 하나 (#/columns) → 글 누르면 읽기 화면 (#/c/<id>)
//   PC(1024px~): 왼쪽 목록 + 오른쪽 글 (목록은 화면이 바뀌어도 그대로 유지)
import { html, mount, onAction, toast } from '../lib/dom.js';
import { errorMessage } from '../lib/supabase.js';
import { loadColumns, cachedColumns, categoriesOf, fmtDate, monthOf } from '../lib/columns.js';
import { loadReading, getReading, statusOf, onReadingChange } from '../lib/progress.js';
import { mi } from '../components/icons.js';
import { isColumnSaved, savedColumnsNow, refreshIndex, onSaved } from '../lib/offline/index.js';
import { openColumnDownload } from '../components/dlFlow.js';

const STATE_KEY = 'ui:colList';
const FILTERS = [['all', '전체'], ['unread', '안 읽음'], ['reading', '읽는 중'], ['read', '다 읽음']];

export function listState() {
  try { return { cat: '', filter: 'all', sort: 'new', q: '', ...JSON.parse(sessionStorage.getItem(STATE_KEY) || '{}') }; }
  catch { return { cat: '', filter: 'all', sort: 'new', q: '' }; }
}
function setListState(patch) {
  const s = { ...listState(), ...patch };
  try { sessionStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch {}
  return s;
}

// 현재 목록 조건으로 거른 글 (읽기 화면의 이전·다음 글에도 씀)
export function filteredColumns(cols, st = listState(), { ignoreRead = false } = {}) {
  const q = st.q.trim().toLowerCase();
  let out = cols.filter((c) => {
    if (st.cat && (c.category || '기타') !== st.cat) return false;
    if (!ignoreRead && st.filter !== 'all' && statusOf(getReading('column', c.id)) !== st.filter) return false;
    if (q && !(c.title || '').toLowerCase().includes(q) && !(c.tags || []).some((t) => t.toLowerCase().includes(q))) return false;
    return true;
  });
  if (st.sort === 'old') out = [...out].reverse();
  return out;
}

export function unreadCount(cols) {
  return cols.filter((c) => statusOf(getReading('column', c.id)) === 'unread').length;
}

// ---------------------------------------------------------------------
// 목록 패널 (모바일 목록 화면과 PC 왼쪽 패널 공용)
// ---------------------------------------------------------------------
let pane = null;

function createPane() {
  const el = document.createElement('div');
  el.className = 'col-list-pane';
  const p = { el, activeId: null, cols: cachedColumns(), error: null, searching: !!listState().q };

  p.draw = () => {
    const st = listState();
    const cols = p.cols || [];
    const cats = categoriesOf(cols);
    const items = filteredColumns(cols, st);
    let lastMonth = '';
    mount(el, html`
      <div class="cl-head">
        <header class="cl-top">
          <h1>칼럼</h1>
          ${navigator.onLine ? html`<button type="button" class="cl-icon" data-action="dl" aria-label="${st.cat ? `${st.cat} 받기` : '칼럼 받기'}" title="오프라인으로 받기">${mi('download', 24)}</button>` : ''}
          <button type="button" class="cl-icon" data-action="search" aria-label="검색" aria-pressed="${String(p.searching)}">${mi('search', 24)}</button>
        </header>
        ${p.searching ? html`
          <label class="cl-search">${mi('search', 20)}
            <input type="search" data-input="q" value="${st.q}" placeholder="제목·태그 검색" aria-label="제목·태그 검색" enterkeyhint="search">
          </label>` : ''}
        <label class="cl-cat ${st.cat ? 'is-on' : ''}">
          <select data-input="cat" aria-label="분류">
            <option value="" ${st.cat ? '' : 'selected'}>분류 · 전체 ${cols.length}</option>
            ${cats.map((c) => html`<option value="${c.name}" ${st.cat === c.name ? 'selected' : ''}>${c.name} ${c.count}</option>`)}
          </select>
          ${mi('chevD', 20)}
        </label>
        <div class="cl-filters">
          ${FILTERS.map(([k, l]) => html`
            <button type="button" class="cl-chip" data-action="filter" data-v="${k}" aria-pressed="${String(st.filter === k)}">${l}</button>`)}
          <button type="button" class="cl-sort" data-action="sort">${st.sort === 'new' ? '최신순' : '오래된순'}</button>
        </div>
      </div>
      <div class="cl-list" role="list">
        ${!p.cols && !p.error ? html`
          <div class="cl-skel" role="status" aria-label="불러오는 중">${Array.from({ length: 6 }, () => html`<span class="ui-skel" aria-hidden="true"></span>`)}</div>` : ''}
        ${!p.cols && p.error ? html`<p role="alert" class="cl-error"><span>${mi('alert', 20)}</span>${p.error}</p>` : ''}
        ${p.cols && !cols.length ? html`<p class="cl-empty">아직 올라온 칼럼이 없어요</p>` : ''}
        ${p.cols && cols.length && !items.length ? html`
          <div class="cl-empty"><p>조건에 맞는 글이 없어요</p>
            <button type="button" class="cl-btn" data-action="clear">조건 지우기</button></div>` : ''}
        ${items.map((c) => {
          const m = monthOf(c.published_at);
          const head = m !== lastMonth ? html`<div class="cl-month">${m}</div>` : '';
          lastMonth = m;
          const r = getReading('column', c.id);
          const s = statusOf(r);
          const on = c.id === p.activeId;
          const saved = isColumnSaved(c.id);
          const pct = Math.round((r?.progress || 0) * 100);
          return html`${head}
            <a role="listitem" href="#/c/${encodeURIComponent(c.id)}" data-id="${c.id}" ${on ? html`aria-current="true"` : ''}
               class="cl-item is-${s} ${!navigator.onLine && !saved ? 'is-off' : ''}">
              ${s === 'unread' ? html`<span class="cl-dot" role="img" aria-label="안 읽음"></span>` : ''}
              <span class="cl-title">${c.title}</span>
              <span class="cl-meta">
                <span>${c.category || '기타'} · ${fmtDate(c.published_at)}</span>
                ${saved ? html`<span class="cl-ok" role="img" aria-label="받아 둠" title="받아 둠">${mi('download', 16)}</span>` : ''}
                ${s === 'reading' ? html`<span class="cl-prog" role="img" aria-label="${pct}% 읽음"><i style="width:${Math.max(4, pct)}%"></i></span>` : ''}
                ${s === 'read' ? html`<span class="cl-ok cl-end">${mi('check', 16)}다 읽음</span>` : ''}
              </span>
            </a>`;
        })}
      </div>`);
    if (p.searching) {
      const inp = el.querySelector('[data-input="q"]');
      if (p.focusSearch && inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); p.focusSearch = false; }
    }
  };

  el.addEventListener('change', (e) => {
    if (e.target.dataset.input === 'cat') { setListState({ cat: e.target.value }); p.draw(); }
  });
  onAction(el, {
    filter(b) { setListState({ filter: b.dataset.v }); p.draw(); },
    clear() { p.searching = false; setListState({ cat: '', filter: 'all', q: '' }); p.draw(); },
    async dl() {
      const st = listState();
      const cols = (p.cols || []).filter((c) => !st.cat || (c.category || '기타') === st.cat);
      await openColumnDownload(cols, { title: st.cat ? `칼럼 받기 · ${st.cat}` : '칼럼 받기 · 전체' });
      if (el.isConnected) p.draw();
    },
    sort() { setListState({ sort: listState().sort === 'new' ? 'old' : 'new' }); p.draw(); },
    search() {
      p.searching = !p.searching;
      if (!p.searching) setListState({ q: '' });
      p.focusSearch = p.searching;
      p.draw();
    },
  });
  let t = null;
  el.addEventListener('input', (e) => {
    if (e.target.dataset.input !== 'q') return;
    clearTimeout(t);
    t = setTimeout(() => { setListState({ q: e.target.value }); p.focusSearch = true; p.draw(); }, 180);
  });

  onReadingChange(() => { if (el.isConnected) p.draw(); });
  onSaved(() => { if (el.isConnected) p.draw(); });
  const onNet = () => { if (el.isConnected) p.draw(); };
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  refreshIndex().catch(() => {});

  p.refresh = async () => {
    try {
      const [cols] = await Promise.all([loadColumns(), loadReading().catch(() => null)]);
      p.cols = cols;
      p.error = null;
    } catch (err) {
      console.error(errorMessage(err));
      p.error = '불러오지 못했어요 · 인터넷 연결을 확인해 주세요';
      if (p.cols) toast(p.error);
    }
    if (el.isConnected) p.draw();
  };
  return p;
}

export function getPane() {
  if (!pane) pane = createPane();
  return pane;
}
export function resetPane() { pane = null; }

// 활성 글을 목록 화면 안에 보이게
export function revealActive(p) {
  const a = p.el.querySelector('[aria-current="true"]');
  if (!a) return;
  const box = p.el.getBoundingClientRect();
  const r = a.getBoundingClientRect();
  if (r.top < box.top + 140 || r.bottom > box.bottom) p.el.scrollTop += r.top - box.top - box.height / 3;
}

// ---------------------------------------------------------------------
// #/columns
// ---------------------------------------------------------------------
const wide = () => matchMedia('(min-width: 1024px)').matches;

export function renderColumns(view, app) {
  // 홈의 "이어 읽기 · 칼럼 › 전체" → 읽는 중
  const f = app?.route?.query?.f;
  if (f && FILTERS.some(([k]) => k === f)) { setListState({ filter: f, cat: '', q: '' }); history.replaceState(null, '', '#/columns'); }
  const p = getPane();
  p.activeId = null;
  const savedScroll = p.el.scrollTop;

  if (wide()) {
    mount(view, html`<div class="col-split"><div data-slot></div>
      <section class="cl-pick">
        ${mi('columns', 24)}
        <p>왼쪽 목록에서 읽을 글을 골라 주세요.</p>
        <small>J · K 키로 다음·이전 글로 넘어갈 수 있어요.</small>
      </section></div>`);
  } else {
    mount(view, html`<div data-slot></div>`);
  }
  view.querySelector('[data-slot]').replaceWith(p.el);
  p.draw();
  p.el.scrollTop = savedScroll;

  // 모바일: 목록에서 읽던 위치로
  if (!wide()) {
    const y = +sessionStorage.getItem('ui:colListY') || 0;
    if (y) requestAnimationFrame(() => window.scrollTo(0, y));
  }
  p.refresh();

  return () => { if (!wide()) { try { sessionStorage.setItem('ui:colListY', String(window.scrollY)); } catch {} } };
}

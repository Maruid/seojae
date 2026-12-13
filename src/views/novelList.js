// 소설 목록 (#/novels) — 보기 3종(카드 · 작은 카드 · 리스트) · 검색 · 필터 창
import { html, mount, onAction, toast } from '../lib/dom.js';
import { errorMessage } from '../lib/supabase.js';
import { loadNovels, cachedNovels, novelById } from '../lib/novels.js';
import { chapterNoLabel, chapterRest, lastOpened, filterNovels, genresOf, parseQuery, matchNovel, novelStatus, sortNovels, hasNew } from '../lib/novelText.js';
import { signCovers } from '../lib/covers.js';
import { latestOf, contCached, resolveCont } from '../lib/continue.js';
import { coverBox } from '../components/cover.js';
import { attachScrollJump } from '../components/scrollJump.js';
import { loadReading, novelReading, statusOf } from '../lib/progress.js';
import { mi } from '../components/icons.js';
import { isNovelSaved, savedNovelsNow, refreshIndex, onSaved } from '../lib/offline/index.js';
import { openNovelDownload, quickNext } from '../components/dlFlow.js';
import { cachedQuota, loadQuota } from '../lib/offline/quota.js';
import { fmtBytes, roomOf } from '../lib/offline/plan.js';

export const chapterHref = (nid, key) => `#/n/${encodeURIComponent(nid)}/${encodeURIComponent(key)}`;

// ---------------------------------------------------------------------
// #/novels  — 보기 3종(카드 · 작은 카드 · 리스트) · 검색 · 필터 창
// ---------------------------------------------------------------------
const LOAD_ERROR = '불러오지 못했어요 · 인터넷 연결을 확인해 주세요';
const FILTER_KEY = 'ui:nvFilter';
const VIEW_KEY = 'ui:nvView';
const DEF = { q: '', genres: [], tags: [], status: 'all', sort: 'recent', saved: false };
const STATUS = [['all', '전체'], ['reading', '읽는 중'], ['unread', '안 읽음'], ['read', '다 읽음'], ['new', '새 회차 있음']];
const SORTS = [['recent', '최근 읽은 순'], ['added', '최근 추가 순'], ['title', '제목 순'], ['count', '회차 많은 순']];
const VIEWS = [['card', '카드', 'viewCard'], ['small', '작은 카드', 'viewSmall'], ['list', '리스트', 'viewList']];
const readFilter = () => {
  try {
    const f = JSON.parse(sessionStorage.getItem(FILTER_KEY) || '{}');
    return { ...DEF, ...f, genres: f.genres || (f.genre ? [f.genre] : []), tags: f.tags || [] };
  } catch { return { ...DEF }; }
};
export const saveFilter = (f) => { try { sessionStorage.setItem(FILTER_KEY, JSON.stringify(f)); } catch {} };
const readView = () => { try { return localStorage.getItem(VIEW_KEY) || 'card'; } catch { return 'card'; } };

export function renderNovels(view, query = {}) {
  let list = cachedNovels();
  let error = null;
  let filter = readFilter();
  if (query.status) { filter = { ...DEF, status: query.status }; saveFilter(filter); history.replaceState(null, '', '#/novels'); }
  let mode = readView();
  let sheet = false;
  let tagQ = '';
  let pick = null;        // 여러 편 받기: 고른 소설 id Set (null = 평소)
  let menuFor = null;     // 카드 메뉴가 열린 소설

  const openedOf = (n) => lastOpened(novelReading(n.id));
  const statusOk = (n) => {
    if (filter.saved && !isNovelSaved(n.id)) return false;
    if (filter.status === 'all') return true;
    if (filter.status === 'new') return hasNew(n, openedOf(n));
    return novelStatus(n, novelReading(n.id)) === filter.status;
  };

  mount(view, html`
    <header class="nl-wrap h-16 lg:h-auto lg:pt-10 flex items-center gap-2" data-slot="head"></header>
    <div class="nl-wrap flex flex-col gap-3 lg:pt-4">
      <div class="flex gap-2">
        <label class="nl-search">${mi('search', 20)}<span class="sr-only">소설 검색</span>
          <input type="search" data-input="q" value="${filter.q}" placeholder="제목·작가·장르·#태그" enterkeyhint="search" autocomplete="off"></label>
        <button type="button" class="nl-filterbtn" data-action="sheet" data-slot="fbtn" aria-haspopup="dialog"></button>
      </div>
      <div data-slot="chips"></div>
    </div>
    <div class="nl-wrap pb-10 pt-4" data-slot="list"></div>
    <div data-slot="sheet"></div>
    <div data-slot="pickbar"></div>
    <div data-slot="menu"></div>`);
  const slot = (k) => view.querySelector(`[data-slot="${k}"]`);

  let visible = [];
  const draw = () => {
    const all = list || [];
    const tokens = parseQuery(filter.q);
    filter.genres = filter.genres.filter((g) => all.some((n) => genresOf(n).includes(g)));
    filter.tags = filter.tags.filter((t) => all.some((n) => (n.tags || []).includes(t)));
    const base = all.filter((n) => matchNovel(n, tokens) && statusOk(n));
    const f = filterNovels(base, filter);
    const items = sortNovels(f.list, filter.sort, openedOf);
    const nCond = filter.genres.length + filter.tags.length + (filter.status !== 'all' ? 1 : 0) + (filter.sort !== DEF.sort ? 1 : 0) + (filter.saved ? 1 : 0);

    mount(slot('head'), pick ? html`
      <h1 class="m-0 flex-1 text-heading font-semibold">받을 소설 고르기</h1>
      <button type="button" class="nl-hbtn is-text" data-action="pick-all">모두 선택</button>
      <button type="button" class="nl-hbtn" data-action="pick-cancel">취소</button>` : html`
      <h1 class="m-0 flex-1 text-title3 font-bold">소설</h1>
      ${navigator.onLine ? html`<button type="button" class="nl-hbtn" data-action="pick-start" aria-label="여러 편 받기" title="여러 편 받기">${mi('download', 20)}<span>여러 편 받기</span></button>` : ''}
      <div class="nl-views" role="group" aria-label="보기">${VIEWS.map(([k, l, ic]) => html`
        <button type="button" data-action="view" data-v="${k}" aria-pressed="${String(mode === k)}" aria-label="${l}로 보기" title="${l}">${mi(ic, 20)}</button>`)}</div>`);
    const q = cachedQuota();
    mount(slot('pickbar'), pick ? html`
      <div class="nl-pickbar">
        <span><b>${pick.size}편</b> 선택${q && !q.unlimited ? html`<br><small>남은 한도 ${fmtBytes(roomOf(q))}</small>` : ''}</span>
        <button type="button" class="dl-main" data-action="pick-go" ${pick.size ? '' : 'disabled'}>회차 고르기</button>
      </div>` : '');
    mount(slot('fbtn'), html`${mi('filter', 20)}<span>필터</span>${nCond ? html`<b>${nCond}</b>` : ''}`);
    const label = (k, arr) => arr.find((x) => x[0] === k)?.[1];
    mount(slot('chips'), nCond || filter.q ? html`
      <div class="nl-active">
        ${filter.saved ? html`<button type="button" data-action="rm" data-k="saved">받아 둠${mi('close', 16)}</button>` : ''}
        ${filter.status !== 'all' ? html`<button type="button" data-action="rm" data-k="status">${label(filter.status, STATUS)}${mi('close', 16)}</button>` : ''}
        ${filter.genres.map((g) => html`<button type="button" data-action="rm" data-k="genre" data-v="${g}">${g}${mi('close', 16)}</button>`)}
        ${filter.tags.map((t) => html`<button type="button" data-action="rm" data-k="tag" data-v="${t}">#${t}${mi('close', 16)}</button>`)}
        ${filter.sort !== DEF.sort ? html`<button type="button" data-action="rm" data-k="sort">${label(filter.sort, SORTS)}${mi('close', 16)}</button>` : ''}
        <span class="nl-active-n">${items.length}편</span>
        ${nCond ? html`<button type="button" class="is-clear" data-action="clear">조건 지우기</button>` : ''}
      </div>` : '');

    mount(slot('list'), html`
      ${!list && !error ? html`
        <div class="nl-grid is-${mode}" role="status" aria-label="불러오는 중">${Array.from({ length: mode === 'list' ? 4 : 6 }, () => html`
          <span class="ui-skel ${mode === 'list' ? 'h-20' : 'aspect-2/3'}" aria-hidden="true"></span>`)}</div>` : ''}
      ${!list && error ? html`
        <p role="alert" class="ui-card m-0 bg-surface rounded-16 p-4 flex gap-2 items-start text-label1">
          <span class="text-negative shrink-0">${mi('alert', 20)}</span><span>${error}</span></p>` : ''}
      ${list && !all.length ? html`<p class="nl-empty">아직 올라온 소설이 없어요</p>` : ''}
      ${list && all.length && !items.length ? html`
        <div class="nl-empty"><p class="m-0">조건에 맞는 소설이 없어요</p>
          <button type="button" class="nl-hbtn" data-action="clear-all">조건 지우기</button></div>` : ''}
      <div class="nl-grid is-${mode} ${pick ? 'is-pick' : ''}">${items.map((n) => (mode === 'small' ? smallCard(n) : mode === 'list' ? listRow(n) : bigCard(n)))}</div>`);

    mount(slot('sheet'), sheet ? sheetHtml(f, items.length) : '');
    mount(slot('menu'), menuFor ? menuHtml(menuFor) : '');
    visible = items;
  };

  // ---- 카드 3종 ----
  const progressOf = (n) => {
    const rows = novelReading(n.id);
    const read = Object.entries(rows).filter(([k, r]) => k !== 'intro' && statusOf(r) === 'read').length;
    return { started: Object.keys(rows).length > 0, pct: n.chapter_count ? Math.min(100, Math.round((read / n.chapter_count) * 100)) : 0 };
  };
  const contLink = (n, cls) => {
    const c = contCached(n);
    if (!c || c.done) return '';
    const no = chapterNoLabel(c.chapter) || chapterRest(c.chapter);
    return html`<a href="${chapterHref(n.id, c.chapter.key)}" class="${cls}" aria-label="${n.title} ${no} 이어 읽기">${mi('play', 16)}<span>${no}</span></a>`;
  };
  const newBadge = (n) => {
    const c = contCached(n);
    return c?.newCount ? html`<span class="nv-badge">새 ${c.newCount}</span>` : '';
  };
  const coverLink = (n, cls = '') => {
    const p = progressOf(n);
    const saved = isNovelSaved(n.id);
    return html`
      <span class="nl-card-wrap ${!navigator.onLine && !saved ? 'is-off' : ''}">
        <a href="#/n/${encodeURIComponent(n.id)}" class="nl-card-link" aria-label="${n.title}${!navigator.onLine && !saved ? ' (연결되면 열 수 있어요)' : ''}" data-card="${n.id}">
          ${coverBox(n, { cls })}
          ${newBadge(n)}
          ${saved ? html`<span class="nl-dl" title="받아 둠" aria-label="받아 둠">${mi('download', 16)}</span>` : ''}
          ${p.started ? html`<span class="nv-card-p"><i style="width:${Math.max(3, p.pct)}%"></i></span>` : ''}
        </a>
        ${pick ? html`<input type="checkbox" class="nl-pick" data-action="pick-one" data-id="${n.id}" ${pick.has(n.id) ? 'checked' : ''} aria-label="${n.title} 고르기">`
          : navigator.onLine ? html`<button type="button" class="nl-more" data-action="menu" data-id="${n.id}" aria-label="${n.title} 메뉴">${mi('more', 20)}</button>` : ''}
      </span>`;
  };
  // 카드 메뉴 (휴대폰: 길게 누르기 · PC: ⋯ 버튼)
  const menuHtml = (id) => {
    const n = (list || []).find((x) => x.id === id);
    if (!n) return '';
    const s = savedNovelsNow().get(id);
    return html`
      <div class="nv-sheet-back" data-action="menu-close"></div>
      <section class="nv-sheet nl-menu" role="dialog" aria-label="${n.title} 메뉴">
        <div class="nl-menu-h">${coverBox(n, { cls: 'is-sm' })}<span><b>${n.title}</b><small>${n.chapter_count.toLocaleString()}화${s ? ` · 받은 ${s.saved.size}화` : ''}</small></span></div>
        <button type="button" class="nl-mi" data-action="m-pick" data-id="${id}">${mi('download', 20)}<span>회차 골라 받기</span></button>
        <button type="button" class="nl-mi" data-action="m-next" data-id="${id}">${mi('next', 20)}<span>다음 50화 바로 받기<small>읽던 회차부터 · 받은 회차는 빼고</small></span></button>
        <a class="nl-mi" href="#/n/${encodeURIComponent(id)}">${mi('novels', 20)}<span>소설 보기</span></a>
        <button type="button" class="nl-mi" data-action="m-multi" data-id="${id}">${mi('check', 20)}<span>여러 편 고르기<small>이 소설부터 선택해서 시작</small></span></button>
      </section>`;
  };
  const genreChips = (n) => (genresOf(n).length ? html`<span class="nl-card-g">${genresOf(n).map((g) => html`<button type="button" data-action="genre-add" data-v="${g}" class="nl-gchip ${filter.genres.includes(g) ? 'is-on' : ''}">${g}</button>`)}</span>` : '');
  const bigCard = (n) => {
    const p = progressOf(n);
    const ntags = n.tags || [];
    return html`
      <article class="nl-card">
        ${coverLink(n)}
        <a href="#/n/${encodeURIComponent(n.id)}" class="nl-card-t">${n.title}</a>
        <span class="nl-card-a">${n.author ? html`<span>${n.author}</span> · ` : ''}${n.chapter_count.toLocaleString()}화${p.started ? ` · ${p.pct}%` : ''}</span>
        ${genreChips(n)}
        ${ntags.length ? html`<span class="nl-card-tags">
          ${ntags.slice(0, 3).map((t) => html`<button type="button" data-action="tag" data-v="${t}" class="${filter.tags.includes(t) ? 'is-on' : ''}">#${t}</button>`)}
          ${ntags.length > 3 ? html`<span>+${ntags.length - 3}</span>` : ''}</span>` : ''}
        ${contLink(n, 'nl-card-go')}
      </article>`;
  };
  const smallCard = (n) => html`
    <article class="nl-card is-small">
      ${coverLink(n, 'is-sm')}
      <a href="#/n/${encodeURIComponent(n.id)}" class="nl-card-t">${n.title}</a>
    </article>`;
  const listRow = (n) => {
    const p = progressOf(n);
    const g = genresOf(n);
    return html`
      <article class="nl-lrow">
        ${coverLink(n, 'is-sm')}
        <a href="#/n/${encodeURIComponent(n.id)}" class="nl-lrow-main">
          <b>${n.title}</b>
          <span>${[n.author, g.join(' · ')].filter(Boolean).join(' · ') || ' '}</span>
          <small>${n.chapter_count.toLocaleString()}화${p.started ? ` · ${p.pct}%` : ''}${(n.tags || []).length ? ` · ${n.tags.slice(0, 3).map((t) => `#${t}`).join(' ')}` : ''}</small>
        </a>
        ${contLink(n, 'nl-lrow-go')}
      </article>`;
  };

  // ---- 필터 창 ----
  const sheetHtml = (f, count) => {
    const chip = (on) => `nl-fchip ${on ? 'is-on' : ''}`;
    const tq = fold(tagQ);
    const tags = f.tags.filter((t) => !tq || fold(t.name).includes(tq));
    return html`
      <div class="nv-sheet-back" data-action="sheet-close"></div>
      <section class="nv-sheet" role="dialog" aria-label="필터">
        <header><strong>필터</strong><button type="button" data-action="reset">초기화</button></header>
        <div class="nv-sheet-body">
          <h3>보관</h3>
          <div class="nl-fchips"><button type="button" class="${chip(filter.saved)}" data-action="f-saved" aria-pressed="${String(filter.saved)}">받아 둠 <span>${(list || []).filter((n) => isNovelSaved(n.id)).length}</span></button></div>
          <h3>읽기 상태</h3>
          <div class="nl-fchips">${STATUS.map(([k, l]) => html`<button type="button" class="${chip(filter.status === k)}" data-action="f-status" data-v="${k}" aria-pressed="${String(filter.status === k)}">${l}</button>`)}</div>
          <h3>정렬</h3>
          <div class="nl-fchips">${SORTS.map(([k, l]) => html`<button type="button" class="${chip(filter.sort === k)}" data-action="f-sort" data-v="${k}" aria-pressed="${String(filter.sort === k)}">${l}</button>`)}</div>
          <h3>장르 <small>여러 개 고르면 모두 포함</small></h3>
          <div class="nl-fchips">${f.genres.length ? f.genres.map((g) => { const on = filter.genres.includes(g.name); return html`<button type="button" class="${chip(on)}" data-action="genre" data-v="${g.name}" aria-pressed="${String(on)}" ${!on && !g.count ? 'disabled' : ''}>${g.name} <span>${g.count}</span></button>`; }) : html`<span class="nl-fnone">장르가 아직 없어요</span>`}</div>
          <h3>태그 <small>여러 개 고르면 모두 포함</small></h3>
          ${f.tags.length > 12 ? html`<input class="nl-ftagq" data-input="tagq" value="${tagQ}" placeholder="태그 찾기" autocomplete="off">` : ''}
          <div class="nl-fchips" data-slot="ftags">${tagChips(tags)}</div>
        </div>
        <footer><button type="button" class="dl-main w-full" data-action="sheet-close">${count.toLocaleString()}편 보기</button></footer>
      </section>`;
  };
  const tagChips = (tags) => (tags.length
    ? tags.map((t) => { const on = filter.tags.includes(t.name); return html`<button type="button" class="nl-fchip ${on ? 'is-on' : ''}" data-action="tag" data-v="${t.name}" aria-pressed="${String(on)}" ${!on && !t.count ? 'disabled' : ''}>#${t.name} <span>${t.count}</span></button>`; })
    : html`<span class="nl-fnone">${tagQ ? '맞는 태그가 없어요' : '태그가 아직 없어요'}</span>`);
  const fold = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');

  const set = (patch) => { filter = { ...filter, ...patch }; saveFilter(filter); draw(); };
  const toggle = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const keepSheetScroll = (fn) => {
    const b = view.querySelector('.nv-sheet-body');
    const y = b ? b.scrollTop : 0;
    fn();
    const nb = view.querySelector('.nv-sheet-body');
    if (nb) nb.scrollTop = y;
  };
  onAction(view, {
    view(b) { mode = b.dataset.v; try { localStorage.setItem(VIEW_KEY, mode); } catch {} draw(); },
    sheet() { sheet = true; tagQ = ''; draw(); view.querySelector('.nv-sheet header button')?.focus({ preventScroll: true }); },
    'sheet-close'() { sheet = false; draw(); },
    reset() { keepSheetScroll(() => set({ genres: [], tags: [], status: 'all', sort: DEF.sort, saved: false })); },
    'f-saved'() { keepSheetScroll(() => set({ saved: !filter.saved })); },
    'f-status'(b) { keepSheetScroll(() => set({ status: b.dataset.v })); },
    'f-sort'(b) { keepSheetScroll(() => set({ sort: b.dataset.v })); },
    genre(b) { keepSheetScroll(() => set({ genres: toggle(filter.genres, b.dataset.v) })); },
    tag(b) { keepSheetScroll(() => set({ tags: toggle(filter.tags, b.dataset.v) })); },
    'genre-add'(b) { if (!filter.genres.includes(b.dataset.v)) set({ genres: [...filter.genres, b.dataset.v] }); window.scrollTo({ top: 0 }); },
    rm(b) {
      const k = b.dataset.k;
      if (k === 'saved') set({ saved: false });
      else if (k === 'status') set({ status: 'all' });
      else if (k === 'sort') set({ sort: DEF.sort });
      else if (k === 'genre') set({ genres: filter.genres.filter((x) => x !== b.dataset.v) });
      else set({ tags: filter.tags.filter((x) => x !== b.dataset.v) });
    },
    clear() { set({ genres: [], tags: [], status: 'all', sort: DEF.sort, saved: false }); },
    'clear-all'() { view.querySelector('[data-input="q"]').value = ''; set({ q: '', genres: [], tags: [], status: 'all', sort: DEF.sort, saved: false }); },
    'pick-start'() { pick = new Set(); loadQuota().then(() => { if (pick && view.isConnected) draw(); }).catch(() => {}); draw(); },
    'pick-cancel'() { pick = null; draw(); },
    'pick-all'() { pick = new Set(visible.map((n) => n.id)); draw(); },
    async 'pick-go'() {
      const ns = (list || []).filter((n) => pick.has(n.id));
      const r = await openNovelDownload(ns);
      if (r) { pick = null; }
      if (view.isConnected) draw();
    },
    menu(b) { menuFor = b.dataset.id; draw(); },
    'menu-close'() { menuFor = null; draw(); },
    async 'm-pick'(b) { menuFor = null; draw(); await openNovelDownload([novelById(b.dataset.id)]); if (view.isConnected) draw(); },
    async 'm-next'(b) { menuFor = null; draw(); await quickNext(novelById(b.dataset.id), 50); if (view.isConnected) draw(); },
    'm-multi'(b) { menuFor = null; pick = new Set([b.dataset.id]); loadQuota().then(() => { if (pick && view.isConnected) draw(); }).catch(() => {}); draw(); },
  });
  view.addEventListener('change', (e) => {
    if (e.target.dataset.action !== 'pick-one' || !pick) return;
    if (e.target.checked) pick.add(e.target.dataset.id); else pick.delete(e.target.dataset.id);
    draw();
  });
  // 고르는 중에는 카드를 눌러도 들어가지 않고 고르기
  view.addEventListener('click', (e) => {
    if (!pick) return;
    const a = e.target.closest('.nl-card-link, .nl-card-t, .nl-lrow-main');
    if (!a) return;
    e.preventDefault();
    const id = a.dataset.card || a.closest('.nl-card, .nl-lrow')?.querySelector('[data-card]')?.dataset.card;
    if (!id) return;
    if (pick.has(id)) pick.delete(id); else pick.add(id);
    draw();
  }, true);
  // 길게 누르기 → 카드 메뉴
  let lp = null; let lpFired = false;
  view.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || pick || !navigator.onLine) return;
    const a = e.target.closest('[data-card]');
    if (!a) return;
    lpFired = false;
    lp = setTimeout(() => { lpFired = true; menuFor = a.dataset.card; draw(); try { navigator.vibrate?.(10); } catch {} }, 520);
  });
  const lpCancel = () => clearTimeout(lp);
  view.addEventListener('pointerup', lpCancel);
  view.addEventListener('pointercancel', lpCancel);
  view.addEventListener('pointermove', (e) => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) lpCancel(); });
  view.addEventListener('click', (e) => { if (lpFired && e.target.closest('[data-card]')) { e.preventDefault(); lpFired = false; } }, true);
  // 안드로이드는 길게 누르면 링크 메뉴가 먼저 뜸 → 터치일 때는 그 대신 카드 메뉴
  let lastPointer = 'mouse';
  view.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; }, true);
  view.addEventListener('contextmenu', (e) => {
    const a = e.target.closest('[data-card]');
    if (!a || lastPointer === 'mouse' || pick || !navigator.onLine) return;
    e.preventDefault();
    if (!lpFired) { clearTimeout(lp); lpFired = true; menuFor = a.dataset.card; draw(); }
  });

  let qt = null;
  view.addEventListener('input', (e) => {
    if (e.target.dataset.input === 'q') {
      clearTimeout(qt);
      qt = setTimeout(() => { filter = { ...filter, q: e.target.value }; saveFilter(filter); draw(); }, 150);
    } else if (e.target.dataset.input === 'tagq') {
      tagQ = e.target.value;
      // 태그 목록만 다시 (입력칸 포커스 유지)
      const all = list || [];
      const f = filterNovels(all.filter((n) => matchNovel(n, parseQuery(filter.q)) && statusOk(n)), filter);
      const tq = fold(tagQ);
      mount(view.querySelector('[data-slot="ftags"]'), html`${tagChips(f.tags.filter((t) => !tq || fold(t.name).includes(tq)))}`);
    }
  });
  const onKey = (e) => {
    if (e.key !== 'Escape') return;
    if (menuFor) { menuFor = null; draw(); } else if (sheet) { sheet = false; draw(); } else if (pick) { pick = null; draw(); } else return;
    e.preventDefault();   // 처리함 (앱 뒤로가기가 화면을 넘기지 않게)
  };
  document.addEventListener('keydown', onKey);
  const jumpers = attachScrollJump(view);

  const refresh = async () => {
    try {
      const [ns] = await Promise.all([loadNovels(), loadReading().catch(() => null)]);
      list = ns;
      if (view.isConnected) draw();
      signCovers(ns.map((n) => n.cover_path)).then((got) => { if (got && view.isConnected) draw(); }).catch(() => {});
      // 읽던 소설의 이어 읽을 회차 · 새 회차 수 (기억해 둔 건 바로)
      const todo = ns.filter((n) => latestOf(n.id) && !contCached(n));
      if (todo.length) { await Promise.allSettled(todo.map((n) => resolveCont(n))); if (view.isConnected) draw(); }
    } catch (err) { console.error(errorMessage(err)); error = LOAD_ERROR; if (!list) draw(); else toast(error); }
  };
  const offSaved = onSaved(() => { if (view.isConnected) draw(); });
  const onNet = () => { if (view.isConnected) { if (!navigator.onLine) { pick = null; menuFor = null; } draw(); } };
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  refreshIndex().catch(() => {});
  draw();
  refresh();
  return () => {
    clearTimeout(qt); clearTimeout(lp); offSaved(); document.removeEventListener('keydown', onKey); jumpers.destroy();
    window.removeEventListener('online', onNet); window.removeEventListener('offline', onNet);
  };
}

// 회차 목록 (#/n/<id>). 소설 목록(#/novels)은 novelList.js
import { html, mount, onAction, toast } from '../lib/dom.js';
import { errorMessage } from '../lib/supabase.js';
import { loadNovels, novelById, loadChapters, cachedChapters, chapterSortDesc, setChapterSortDesc } from '../lib/novels.js';
import { chapterNoLabel, chapterRest, chapterTitleLine, chapterTotal, continueTarget, lastOpened, genresOf } from '../lib/novelText.js';
import { coverUrl, signCovers } from '../lib/covers.js';
import { coverBox } from '../components/cover.js';
import { attachScrollJump } from '../components/scrollJump.js';
import { loadReading, novelReading, statusOf } from '../lib/progress.js';
import { fmtDate } from '../lib/columns.js';
import { icon } from '../components/icons.js';
import { savedNovelsNow, savedKeysOf, novelDiff, refreshIndex, onSaved } from '../lib/offline/index.js';
import { openNovelDownload } from '../components/dlFlow.js';
import { fmtBytes } from '../lib/offline/plan.js';
import { saveFilter, chapterHref } from './novelList.js';
export { renderNovels, chapterHref } from './novelList.js';


// 표지 상자는 홈과 같이 씀
export { coverBox };

// ---------------------------------------------------------------------
// 회차 목록 행 (회차 목록 화면 · 읽기 화면의 회차 패널 공용)
// ---------------------------------------------------------------------
export function chapterRows(nid, chapters, { current = null, since = null, desc = false } = {}) {
  const rows = novelReading(nid);
  const list = desc ? [...chapters].reverse() : chapters;
  // 받아 둔 회차 표시: 받음 · 바뀜 / 오프라인이면 안 받은 회차는 흐리게
  const saved = savedKeysOf(nid);
  const d = saved.size ? novelDiff(nid, chapters) : null;
  const changed = new Set(d?.changed || []);
  const fresh = new Set(d?.fresh || []);
  const off = !navigator.onLine;
  return list.map((c) => {
    const r = rows[c.key];
    const s = statusOf(r);
    const on = c.key === current;
    const isNew = (since && c.added_at > since && s === 'unread') || fresh.has(c.key);
    const have = saved.has(c.key);
    return html`
      <a href="${chapterHref(nid, c.key)}" data-key="${c.key}" ${on ? html`aria-current="true"` : ''}
         class="nv-row ${on ? 'is-current' : ''} ${s === 'read' ? 'is-read' : ''} ${off && !have ? 'is-off' : ''}">
        <span class="nv-row-n">${chapterNoLabel(c)}</span>
        <span class="nv-row-t">${chapterRest(c)}</span>
        ${isNew ? html`<span class="nv-new">새</span>` : ''}
        ${changed.has(c.key) ? html`<span class="dl-badge is-acc">바뀜</span>` : have ? html`<span class="nv-row-dl" aria-label="받아 둠">${icon('download', 14, 2.4)}</span>` : ''}
        ${s === 'reading' ? html`<span class="nv-row-p" aria-label="${Math.round((r.progress || 0) * 100)}% 읽음"><i style="width:${Math.max(6, Math.round((r.progress || 0) * 100))}%"></i></span>` : ''}
        ${s === 'read' ? html`<span class="nv-row-c" aria-label="읽음">${icon('check', 15, 2.4)}</span>` : ''}
      </a>`;
  });
}

// ---------------------------------------------------------------------
// #/n/<id>
// ---------------------------------------------------------------------
export function renderNovel(view, id) {
  let novel = novelById(id);
  let chapters = cachedChapters(id);
  let error = null;
  let desc = chapterSortDesc(id);
  let since = lastOpened(novelReading(id));   // 들어오기 전 마지막으로 연 시각 (새 회차 표시용)
  let scrolled = false;

  const draw = () => {
    const rows = novelReading(id);
    const cont = chapters ? continueTarget(chapters, rows) : null;
    const read = Object.values(rows).filter((r) => statusOf(r) === 'read').length;
    mount(view, html`
      <header class="h-16 px-2 lg:px-10 lg:pt-6 flex items-center gap-1">
        <a href="#/novels" class="w-11 h-11 rounded-full flex items-center justify-center text-ink hover-mouse:bg-chip" aria-label="소설 목록">${icon('back', 24)}</a>
        <h1 class="m-0 flex-1 min-w-0 text-[20px] font-bold truncate">${novel?.title || ''}</h1>
      </header>
      <div class="px-5 lg:px-12 pb-10 max-w-[760px] flex flex-col gap-4">
        ${novel ? html`
          <div class="nv-head">
            ${novel.cover_path ? html`<button type="button" class="nv-cover-btn" data-action="cover" aria-label="표지 크게 보기">${coverBox(novel, { cls: 'is-lg' })}</button>` : coverBox(novel, { cls: 'is-lg' })}
            <div class="nv-head-info">
              ${novel.author ? html`<span class="text-[14px]">${novel.author}</span>` : ''}
              ${genresOf(novel).length ? html`<span class="nv-card-g">${genresOf(novel).map((g) => html`<a class="nv-gchip" href="#/novels" data-genre="${g}">${g}</a>`)}</span>` : ''}
              ${(novel.tags || []).length ? html`<span class="nv-card-tags">${novel.tags.map((t) => html`<span>#${t}</span>`)}</span>` : ''}
              ${chapters ? html`<span class="text-[13px] text-muted">${chapterTotal(chapters).toLocaleString()}화 · 읽은 회차 ${read.toLocaleString()}${novel.last_added_at ? html`<br>마지막 추가 ${fmtDate(novel.last_added_at)}` : ''}</span>` : ''}
            </div>
          </div>` : ''}
        ${!chapters ? html`<p class="text-sm text-muted py-6">${error || '불러오는 중…'}</p>` : html`
          ${cont ? html`
            <a href="${chapterHref(id, cont.chapter.key)}" class="no-underline bg-hero text-hero-ink rounded-[16px] p-4 flex items-center gap-3 hover-mouse:opacity-95">
              <span class="w-10 h-10 rounded-full bg-accent text-white flex items-center justify-center shrink-0">${icon('play', 18)}</span>
              <span class="flex-1 min-w-0 flex flex-col gap-0.5">
                <span class="text-xs text-hero-muted">${cont.fresh && !since ? '처음부터 읽기' : cont.fresh ? '다음 회차' : '이어 읽기'}</span>
                <span class="font-bold truncate">${chapterTitleLine(cont.chapter)}</span>
              </span>
            </a>` : ''}
          ${keepCard()}
          <div class="flex items-center gap-2 border-b border-line pb-2 text-[13px]">
            <span class="flex-1 font-bold">회차</span>
            ${cont && !cont.fresh ? html`<button type="button" data-action="jump" class="h-8 px-2.5 rounded-lg border-0 bg-transparent text-muted cursor-pointer hover-mouse:text-ink">읽던 회차로</button>` : ''}
            <button type="button" data-action="sort" class="h-8 px-2.5 rounded-lg border-0 bg-chip text-ink cursor-pointer">${desc ? '최신 회차부터' : '1화부터'}</button>
          </div>
          <nav class="nv-list" aria-label="회차 목록">${chapterRows(id, chapters, { current: cont && !cont.fresh ? cont.chapter.key : null, since, desc })}</nav>`}
      </div>`);
  };

  // 오프라인 보관 카드: 받은 회차 · 크기 · 새 회차 · 바뀐 회차 · [회차 받기] · 관리 ›
  const keepCard = () => {
    const sv = savedNovelsNow().get(id);
    const d = sv && chapters ? novelDiff(id, chapters) : { fresh: [], changed: [], resplit: false };
    if (!sv?.saved.size) {
      return navigator.onLine ? html`
        <div class="dl-keep is-empty">
          <span class="dl-keep-ic">${icon('download', 18)}</span>
          <span class="dl-keep-t"><b>오프라인으로 읽기</b><small>회차를 받아 두면 인터넷 없이 읽을 수 있어요</small></span>
          <button type="button" class="dl-main is-sm" data-action="dl">회차 받기</button>
        </div>` : '';
    }
    return html`
      <section class="dl-keep" aria-label="오프라인 보관">
        <div class="flex items-center gap-2.5">
          <span class="dl-keep-ic is-ok">${icon('download', 18)}</span>
          <span class="dl-keep-t"><b>오프라인 보관 중 · ${sv.saved.size}화</b><small>${fmtBytes(sv.bytes)} · 이 브라우저에 저장됨</small></span>
          ${navigator.onLine ? html`<button type="button" class="dl-main is-sm" data-action="dl">회차 받기</button>` : ''}
        </div>
        <div class="flex items-center gap-1.5 flex-wrap">
          ${d.resplit || sv.rec.resplit ? html`<span class="dl-badge is-acc">회차가 새로 나뉨</span>` : ''}
          ${d.fresh.length ? html`<span class="dl-badge is-acc">새 회차 ${d.fresh.length}</span>` : ''}
          ${d.changed.length ? html`<span class="dl-badge is-acc">바뀐 회차 ${d.changed.length}</span>` : ''}
          <span class="flex-1"></span>
          <a href="#/downloads" class="text-[13px] no-underline">관리 ›</a>
        </div>
      </section>`;
  };

  const jump = () => {
    const el = view.querySelector('.nv-row.is-current');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - window.innerHeight / 3 });
  };
  onAction(view, {
    sort() { desc = !desc; setChapterSortDesc(id, desc); draw(); },
    jump,
    cover() { if (novel) openCover(novel); },
    async dl() { if (novel) { await openNovelDownload([novel]); if (view.isConnected) draw(); } },
  });
  const offSaved = onSaved(() => { if (view.isConnected && chapters) draw(); });
  const onNet = () => { if (view.isConnected && chapters) draw(); };
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);
  refreshIndex().catch(() => {});
  const jumpers = attachScrollJump(view);
  const syncJump = () => {
    const cont = chapters ? continueTarget(chapters, novelReading(id)) : null;
    jumpers.setExtra(cont && !cont.fresh ? { label: '읽던 회차', run: jump } : null);
  };
  // 장르 칩 → 그 장르로 거른 소설 목록
  view.addEventListener('click', (e) => {
    const g = e.target.closest?.('[data-genre]');
    if (g) saveFilter({ ...DEF, genres: [g.dataset.genre] });
  });

  draw();
  (async () => {
    try {
      if (!novel) { await loadNovels(); novel = novelById(id); }
      if (novel?.cover_path && !coverUrl(novel.cover_path)) signCovers([novel.cover_path]).then((got) => { if (got && view.isConnected) draw(); }).catch(() => {});
      const [chs] = await Promise.all([loadChapters(id), loadReading().catch(() => null)]);
      chapters = chs;
      if (!novel) { error = '소설을 찾을 수 없어요.'; chapters = null; }
      since = since || null;
      if (!view.isConnected) return;
      draw();
      syncJump();
      if (!scrolled) { scrolled = true; requestAnimationFrame(jump); }
    } catch (err) { error = errorMessage(err); if (!chapters) draw(); else toast(error); }
  })();
  return () => { jumpers.destroy(); closeCover(); offSaved(); window.removeEventListener('online', onNet); window.removeEventListener('offline', onNet); };
}

// ---------------------------------------------------------------------
// 표지 크게 보기: 화면에 맞춰 띄움 (확대·축소 없음). 크게 보기용 표지가 있으면 그것, 없으면 목록용 표지
// ---------------------------------------------------------------------
let coverEl = null;
function closeCover() {
  if (!coverEl) return;
  coverEl.remove();
  coverEl = null;
  document.removeEventListener('keydown', coverKey, true);
}
const coverKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeCover(); } };
async function openCover(n) {
  closeCover();
  const big = n.cover_large_path;
  const small = coverUrl(n.cover_path);
  coverEl = document.createElement('div');
  coverEl.className = 'cv-modal';
  coverEl.setAttribute('role', 'dialog');
  coverEl.setAttribute('aria-label', `${n.title} 표지`);
  mount(coverEl, html`
    <button type="button" class="cv-x" aria-label="닫기">${icon('close', 22)}</button>
    <img alt="${n.title} 표지" src="${coverUrl(big) || small || ''}">`);
  coverEl.addEventListener('click', closeCover);
  document.body.append(coverEl);
  document.addEventListener('keydown', coverKey, true);
  coverEl.querySelector('.cv-x').focus({ preventScroll: true });
  if (big && !coverUrl(big)) {
    try {
      await signCovers([big]);
      const img = coverEl?.querySelector('img');
      if (img && coverUrl(big)) img.src = coverUrl(big);
    } catch {}
  }
}

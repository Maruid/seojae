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
import { mi } from '../components/icons.js';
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
        ${changed.has(c.key) ? html`<span class="dl-badge is-acc">바뀜</span>` : have ? html`<span class="nv-row-dl" aria-label="받아 둠">${mi('download', 16)}</span>` : ''}
        ${s === 'reading' ? html`<span class="nv-row-p" aria-label="${Math.round((r.progress || 0) * 100)}% 읽음"><i style="width:${Math.max(6, Math.round((r.progress || 0) * 100))}%"></i></span>` : ''}
        ${s === 'read' ? html`<span class="nv-row-c" aria-label="읽음">${mi('check', 16)}</span>` : ''}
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
      <header class="ch-top">
        <a href="#/novels" class="ch-back" aria-label="소설 목록">${mi('back', 24)}</a>
        <h1>${novel?.title || ''}</h1>
      </header>
      <div class="ch-body">
        ${novel ? html`
          <div class="nv-head">
            ${novel.cover_path ? html`<button type="button" class="nv-cover-btn" data-action="cover" aria-label="표지 크게 보기">${coverBox(novel, { cls: 'is-lg' })}</button>` : coverBox(novel, { cls: 'is-lg' })}
            <div class="nv-head-info">
              ${novel.author ? html`<span class="ch-author">${novel.author}</span>` : ''}
              ${genresOf(novel).length ? html`<span class="ch-genres">${genresOf(novel).map((g) => html`<a class="ch-genre" href="#/novels" data-genre="${g}">${g}</a>`)}</span>` : ''}
              ${(novel.tags || []).length ? html`<span class="ch-tags">${novel.tags.map((t) => html`<span>#${t}</span>`)}</span>` : ''}
              ${chapters ? html`<span class="ch-meta">${chapterTotal(chapters).toLocaleString()}화 · 읽은 회차 ${read.toLocaleString()}${novel.last_added_at ? html`<br>마지막 추가 ${fmtDate(novel.last_added_at)}` : ''}</span>` : ''}
            </div>
          </div>` : ''}
        ${!chapters && !error ? html`
          <div class="ch-skel" role="status" aria-label="불러오는 중">${Array.from({ length: 6 }, () => html`<span class="ui-skel" aria-hidden="true"></span>`)}</div>` : ''}
        ${!chapters && error ? html`
          <p role="alert" class="ch-error"><span>${mi('alert', 20)}</span>${error}</p>` : ''}
        ${chapters ? html`
          ${cont ? html`
            <a href="${chapterHref(id, cont.chapter.key)}" class="ch-cont">
              ${mi('play', 24)}
              <span>
                <small>${cont.fresh && !since ? '처음부터 읽기' : cont.fresh ? '다음 회차' : '이어 읽기'}</small>
                <b>${chapterTitleLine(cont.chapter)}</b>
              </span>
            </a>` : ''}
          ${keepCard()}
          <div class="ch-bar">
            <h2>회차</h2>
            ${cont && !cont.fresh ? html`<button type="button" data-action="jump">읽던 회차로</button>` : ''}
            <button type="button" data-action="sort" class="is-on">${desc ? '최신 회차부터' : '1화부터'}</button>
          </div>
          <nav class="nv-list ch-list" aria-label="회차 목록">${chapterRows(id, chapters, { current: cont && !cont.fresh ? cont.chapter.key : null, since, desc })}</nav>` : ''}
      </div>`);
  };

  // 오프라인 보관 카드: 받은 회차 · 크기 · 새 회차 · 바뀐 회차 · [회차 받기] · 관리
  const keepCard = () => {
    const sv = savedNovelsNow().get(id);
    const d = sv && chapters ? novelDiff(id, chapters) : { fresh: [], changed: [], resplit: false };
    if (!sv?.saved.size) {
      return navigator.onLine ? html`
        <section class="ch-keep">
          <div class="ch-keep-row">
            <span class="ch-keep-ic">${mi('download', 20)}</span>
            <span class="ch-keep-t"><b>오프라인으로 읽기</b><small>회차를 받아 두면 인터넷 없이 읽을 수 있어요</small></span>
            <button type="button" class="ch-btn" data-action="dl">회차 받기</button>
          </div>
        </section>` : '';
    }
    return html`
      <section class="ch-keep" aria-label="오프라인 보관">
        <div class="ch-keep-row">
          <span class="ch-keep-ic is-ok">${mi('download', 20)}</span>
          <span class="ch-keep-t"><b>받아 둔 회차 ${sv.saved.size}화</b><small>${fmtBytes(sv.bytes)} · 이 브라우저에 저장됨</small></span>
          ${navigator.onLine ? html`<button type="button" class="ch-btn" data-action="dl">회차 받기</button>` : ''}
        </div>
        <div class="ch-keep-foot">
          ${d.resplit || sv.rec.resplit ? html`<span class="ch-badge">회차가 새로 나뉨</span>` : ''}
          ${d.fresh.length ? html`<span class="ch-badge">새 회차 ${d.fresh.length}</span>` : ''}
          ${d.changed.length ? html`<span class="ch-badge">바뀐 회차 ${d.changed.length}</span>` : ''}
          <a href="#/downloads">관리${mi('chevR', 16)}</a>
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
      if (!novel) { error = '소설을 불러오지 못했어요 · 목록에서 다시 골라 주세요'; chapters = null; }
      since = since || null;
      if (!view.isConnected) return;
      draw();
      syncJump();
      if (!scrolled) { scrolled = true; requestAnimationFrame(jump); }
    } catch (err) { console.error(errorMessage(err)); error = '불러오지 못했어요 · 인터넷 연결을 확인해 주세요'; if (!chapters) draw(); else toast(error); }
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
    <button type="button" class="cv-x" aria-label="닫기">${mi('close', 24)}</button>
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

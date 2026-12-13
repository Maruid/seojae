import { html, mount } from '../lib/dom.js';
import { canAccess } from '../lib/nav.js';
import { mi } from '../components/icons.js';
import { initial } from '../components/layout.js';
import { loadColumns, cachedColumns } from '../lib/columns.js';
import { loadReading, allReading, statusOf } from '../lib/progress.js';
import { loadNovels, cachedNovels } from '../lib/novels.js';
import { chapterNoLabel, chapterRest } from '../lib/novelText.js';
import { latestOf, contCached, resolveCont } from '../lib/continue.js';
import { signCovers } from '../lib/covers.js';
import { coverBox } from '../components/cover.js';

// 이어 읽기 · 소설: 읽던 소설 (최근 순). 마지막 화까지 다 읽은 소설은 빼고, 새 회차가 올라오면 다시
const contNovels = (me) => {
  if (!canAccess(me, 'novel')) return [];
  return (cachedNovels() || [])
    .map((n) => ({ n, b: latestOf(n.id) }))
    .filter((x) => x.b)
    .sort((a, b) => String(b.b.r.updated_at).localeCompare(String(a.b.r.updated_at)))
    .slice(0, 20)
    .map(({ n }) => ({ n, c: contCached(n) }));
};
// 이어 읽기 · 칼럼: 읽는 중인 글 (최근 순, 최대 5개)
const contColumns = (me) => {
  if (!canAccess(me, 'column')) return [];
  const byId = new Map((cachedColumns() || []).map((c) => [c.id, c]));
  return Object.values(allReading())
    .filter((r) => r.item_kind === 'column' && statusOf(r) === 'reading' && byId.has(r.item_id))
    .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
    .slice(0, 5)
    .map((r) => ({ c: byId.get(r.item_id), progress: r.progress || 0 }));
};

const fmtDate = (iso) => {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
};

async function loadStats(me) {
  const out = { columns: null, unread: null, novels: null, chapters: null, recent: [] };
  const jobs = [loadReading().catch(() => null)];
  if (canAccess(me, 'column')) jobs.push(loadColumns().then((cols) => fillColumns(out, cols)));
  if (canAccess(me, 'novel')) jobs.push(loadNovels().then((ns) => fillNovels(out, ns)));
  await Promise.allSettled(jobs);
  if (out.columns != null) fillColumns(out, cachedColumns());   // 읽기 기록이 늦게 와도 안 읽음 수 다시
  return out;
}

function fillColumns(out, cols) {
  out.columns = cols.length;
  out.recent = cols.slice(0, 5);
  out.unread = cols.filter((c) => statusOf(allReading()[`column:${c.id}`]) === 'unread').length;
}
function fillNovels(out, ns) {
  out.novels = ns.length;
  out.chapters = ns.reduce((a, n) => a + (n.chapter_count || 0), 0);
}

export async function renderHome(view, app) {
  const me = app.me;
  const hasCol = canAccess(me, 'column');
  const hasNov = canAccess(me, 'novel');
  const sectorCount = (hasCol ? 1 : 0) + (hasNov ? 1 : 0);

  const skel = (cls) => html`<span class="ui-skel ${cls}" aria-hidden="true"></span>`;
  const more = (href, label) => html`<a href="${href}" aria-label="${label} 전체 보기">전체${mi('chevR', 16)}</a>`;
  const h2 = 'm-0 text-headline font-semibold';
  const card = 'no-underline text-text ui-card bg-surface rounded-16 p-4 flex hover-mouse:bg-fill';

  // busy: 아직 받는 중, failed: 다 받았는데 목록이 없음
  const draw = (st, busy) => {
    const ns = contNovels(me).filter((x) => !x.c?.done);
    const cs = contColumns(me);
    const failed = !busy && ((hasCol && st.columns == null) || (hasNov && st.novels == null));
    const sector = (href, key, label, line) => html`
      <a href="${href}" class="${card} ${sectorCount === 1 ? 'items-center gap-4' : 'flex-col gap-3'}">
        <span>${mi(key)}</span>
        <span class="flex flex-col gap-1 flex-1"><span class="text-headline font-semibold">${label}</span>
          ${line ? html`<span class="text-label2 text-text-2">${line}</span>` : busy ? skel('h-4 w-20') : ''}</span>
      </a>`;
    mount(view, html`
    <header class="lg:hidden h-16 px-5 flex items-center justify-between">
      <span class="text-title3 font-bold">서재</span>
      <a href="#/me" aria-label="내 정보" class="w-11 h-11 rounded-full bg-fill text-text-2 text-label1 font-semibold no-underline flex items-center justify-center">${initial(me)}</a>
    </header>
    <div class="px-5 pt-1 pb-8 lg:px-10 lg:pt-10 max-w-160 lg:max-w-270 mx-auto flex flex-col gap-8">
      ${failed ? html`
        <p role="alert" class="m-0 ui-card bg-surface rounded-16 p-4 flex gap-2 items-start text-label1">
          <span class="text-negative shrink-0">${mi('alert', 20)}</span>
          <span>목록을 불러오지 못했어요 · 인터넷 연결을 확인해 주세요</span></p>` : ''}
      ${sectorCount === 0 ? html`
        <div class="ui-card bg-surface rounded-16 p-6 flex flex-col gap-2">
          <h1 class="m-0 text-heading font-semibold">아직 열람 권한이 없어요</h1>
          <p class="m-0 text-label1 text-text-2">관리자가 칼럼이나 소설 권한을 주면 여기에 나타나요.</p>
        </div>` : html`
      ${failed && !ns.length && !cs.length ? '' : html`
      <section class="flex flex-col gap-2">
        <h2 class="${h2}">이어 읽기</h2>
        ${ns.length ? html`
          <div class="hm-sub"><h3>소설</h3>${more('#/novels?status=reading', '읽는 소설')}</div>
          <div class="hm-shelf" data-keep-scroll="shelf">
            ${ns.map(({ n, c }) => {
              const href = c ? `#/n/${encodeURIComponent(n.id)}/${encodeURIComponent(c.chapter.key)}` : `#/n/${encodeURIComponent(n.id)}`;
              const no = c ? chapterNoLabel(c.chapter) || chapterRest(c.chapter) : '';
              const pct = c ? Math.round(c.progress * 100) : 0;
              return html`
              <a class="hm-book" href="${href}" aria-label="${n.title} 이어 읽기">
                <span class="hm-book-c">${coverBox(n, { cls: 'is-sm' })}
                  ${c?.newCount ? html`<span class="nv-badge">새 ${c.newCount}</span>` : ''}
                  ${c && !c.fresh ? html`<span class="nv-card-p"><i style="width:${Math.max(3, pct)}%"></i></span>` : ''}</span>
                <b>${n.title}</b>
                ${c ? html`<small>${c.fresh ? `${no}부터` : `${no} · ${pct}%`}</small>` : skel('h-4 w-14')}
              </a>`;
            })}
          </div>` : ''}
        ${cs.length ? html`
          <div class="hm-sub"><h3>칼럼</h3>${more('#/columns?f=reading', '읽는 칼럼')}</div>
          <div class="hm-cols ui-card">
            ${cs.map(({ c, progress }) => html`
              <a href="#/c/${encodeURIComponent(c.id)}" class="hm-col">
                <span class="hm-col-t">${c.title}</span>
                <span class="hm-col-m">${c.category || '기타'} · ${Math.round(progress * 100)}%</span>
                <span class="hm-col-p"><i style="width:${Math.max(3, Math.round(progress * 100))}%"></i></span>
              </a>`)}
          </div>` : ''}
        ${ns.length || cs.length ? '' : busy ? skel('h-18 w-full') : html`
          <div class="ui-card bg-surface rounded-16 p-4 flex flex-col gap-1">
            <p class="m-0 text-body2">아직 읽던 글이 없어요</p>
            <p class="m-0 text-label2 text-text-2">글을 열면 여기에서 이어 읽을 수 있어요</p>
          </div>`}
      </section>`}

      <div class="flex flex-col lg:flex-row lg:flex-wrap gap-8">
        <section class="flex flex-col gap-3 lg:flex-1 lg:basis-80">
          <h2 class="${h2}">내 서재</h2>
          <div class="grid gap-3 ${sectorCount === 2 ? 'grid-cols-2' : 'grid-cols-1'}">
            ${hasCol ? sector('#/columns', 'columns', '칼럼', st.columns == null ? '' : `${st.columns}편${st.unread ? ` · 안 읽음 ${st.unread}` : ''}`) : ''}
            ${hasNov ? sector('#/novels', 'novels', '소설', st.novels == null ? '' : `${st.novels}편 · ${st.chapters.toLocaleString()}화`) : ''}
          </div>
        </section>

        ${hasCol && !(failed && !st.recent.length) ? html`
        <section class="flex flex-col gap-3 lg:flex-1 lg:basis-105 min-w-0">
          <h2 class="${h2}">최근 올라온 칼럼</h2>
          <div class="ui-card bg-surface rounded-16 px-4 flex flex-col">
            ${st.recent.length ? st.recent.map((c, i) => html`
              <a href="#/c/${encodeURIComponent(c.id)}" class="no-underline text-text py-3 flex gap-3 items-baseline ${i < st.recent.length - 1 ? 'border-b border-line-3' : ''}">
                <span class="flex-1 text-body2 truncate">${c.title}</span>
                <span class="text-caption1 text-text-2 shrink-0"><span class="hidden lg:inline">${c.category} · </span>${fmtDate(c.published_at)}</span>
              </a>`) : st.columns === 0 ? html`<p class="m-0 py-3 text-label1 text-text-2">아직 올라온 칼럼이 없어요</p>`
              : html`<span class="flex flex-col gap-3 py-4">${skel('h-4 w-full')}${skel('h-4 w-4/5')}${skel('h-4 w-3/5')}</span>`}
          </div>
        </section>` : ''}
      </div>`}
    </div>`);
  };

  const first = { columns: null, unread: null, novels: null, chapters: null, recent: [] };
  if (hasCol && cachedColumns()) fillColumns(first, cachedColumns());
  if (hasNov && cachedNovels()) fillNovels(first, cachedNovels());
  draw(first, sectorCount > 0);
  if (!sectorCount) return;
  const st = await loadStats(me);
  if (!view.isConnected) return;
  draw(st, false);
  // 소설: 이어 읽을 회차를 확인하고(기억해 둔 건 바로), 표지 주소를 받은 뒤 다시 그림
  const items = contNovels(me);
  const redraw = () => { if (view.isConnected) draw(st, false); };
  signCovers(items.map((x) => x.n.cover_path)).then((got) => got && redraw()).catch(() => {});
  const todo = items.filter((x) => !x.c);
  if (todo.length) {
    await Promise.allSettled(todo.map((x) => resolveCont(x.n)));
    redraw();
  }
}

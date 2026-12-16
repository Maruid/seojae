import { html, mount, onAction, toast } from '../lib/dom.js';
import { signOut, updateMyName } from '../lib/auth.js';
import { errorMessage } from '../lib/supabase.js';
import { getPrefs, setPrefs, TAB_NAME_MAX } from '../lib/prefs.js';
import { FONTS, APP_FONTS, loadFont } from '../lib/fonts.js';
import { initial } from '../components/layout.js';
import { canAccess } from '../lib/nav.js';
import { mi } from '../components/icons.js';
import { cachedQuota, loadQuota, quotaMissing, resetText, onQuota } from '../lib/offline/quota.js';
import { fmtBytes, usedRatio } from '../lib/offline/plan.js';
import { refreshIndex, savedNovelsNow, savedColumnsNow, onSaved } from '../lib/offline/index.js';

const MODE_TEXT = { auto: '자동 (나눌 양을 승인된 인원이 똑같이 나눔)', stopped: '자동 · 이번 달 몫을 다 씀', direct: '관리자가 정한 한도', admin: '관리자 · 한도 없음' };

// 이번 달 다운로드 + 다운로드 관리 바로 가기
function quotaCard() {
  const q = cachedQuota();
  const nv = savedNovelsNow(); const cl = savedColumnsNow();
  let total = 0; for (const x of nv.values()) total += x.bytes; for (const c of cl.values()) total += c.bytes || 0;
  const r = usedRatio(q);
  const left = q && !q.unlimited ? Math.max(0, (q.limit || 0) - (q.used || 0)) : 0;
  const pct = Math.round(r * 100);
  return html`
    <section class="pg-card" aria-labelledby="dlq">
      <div class="pg-row"><h2 id="dlq">이번 달 다운로드</h2>
        ${q && !q.unlimited ? html`<small>${resetText(q)}에 다시 채워져요</small>` : ''}</div>
      ${quotaMissing() ? html`<p class="pg-sub">관리자가 서버 설정을 마치면 쓸 수 있어요.</p>`
        : !q ? html`<span class="ui-skel me-skel" role="status" aria-label="불러오는 중"></span>`
        : q.unlimited ? html`<p>관리자 · 한도 없음 <span class="pg-sub">· 이번 달 ${fmtBytes(q.used)} 받음</span></p>`
        : html`
          <div class="me-left"><b>${fmtBytes(left)}</b><span>남음 · ${fmtBytes(q.limit)} 중 ${fmtBytes(q.used)} 씀</span></div>
          <div class="dl-bar is-lg" role="progressbar" aria-label="이번 달 사용량" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${Math.min(100, r * 100)}%" class="${r >= 0.8 ? 'is-over' : ''}"></i></div>
          ${r >= 0.8 ? html`<p class="dl-warn">이번 달 한도의 ${pct}%를 썼어요. 남은 ${fmtBytes(left)} 안에서 받을 수 있어요.</p>` : ''}
          <small>한도: ${MODE_TEXT[q.mode] || '자동'}. 다운로드로 서버에서 받은 양만 세요.</small>`}
      <a href="#/downloads" class="me-link">
        ${mi('download', 20)}<span>다운로드 관리</span>
        <small>${canAccessAny() ? `소설 ${nv.size} · 칼럼 ${cl.size} · ${fmtBytes(total)}` : ''}</small>${mi('chevR', 16)}</a>
      <small>이 브라우저에 저장돼요 · 다른 브라우저(앱)에서는 따로 받아요</small>
    </section>`;
}
const canAccessAny = () => true;

const chips = (label, action, list, current, extra = () => '') => html`
  <div role="group" aria-label="${label}" class="pg-chips">
    ${list.map(([k, l]) => html`
      <button type="button" class="pg-chip" data-action="${action}" data-v="${k}" aria-pressed="${String(current === k)}" style="${extra(k)}">${l}</button>`)}
  </div>`;

export function renderMe(view, app, { onNameChanged }) {
  let editing = false;
  APP_FONTS.forEach(loadFont);   // 버튼에 각 글꼴 모양을 보여주기 위해

  const draw = () => {
    const p = getPrefs();
    const prof = app.me.profile || {};
    mount(view, html`
      <header class="pg-top"><h1>내 정보</h1></header>
      <div class="pg">
        <div class="pg-card me-prof">
          <span class="me-avatar">${initial(app.me)}</span>
          ${editing ? html`
            <form data-name-form class="me-form">
              <label class="sr-only" for="name-input">표시 이름</label>
              <input id="name-input" name="name" maxlength="40" required value="${prof.display_name || ''}">
              <button type="submit" class="pg-btn is-main">저장</button>
            </form>` : html`
            <div class="me-who">
              <b>${prof.display_name || ''}</b>
              <span>${prof.email || ''}</span>
            </div>
            <button type="button" data-action="edit-name" class="pg-btn">이름 변경</button>`}
        </div>

        ${canAccess(app.me, 'novel') || canAccess(app.me, 'column') ? quotaCard() : ''}

        <h2 class="pg-h">화면 설정 · 이 기기</h2>
        <div class="pg-card me-set">
          <div class="me-field">
            <span>앱 글꼴</span>
            <div class="${p.sameAsBody ? 'me-off' : ''}">${chips('앱 글꼴', 'font', APP_FONTS.map((k) => [k, FONTS[k].label]), p.sameAsBody ? null : p.appFont, (k) => `font-family: ${FONTS[k].stack}`)}</div>
          </div>
          <div class="pg-row">
            <span class="me-col">본문 글꼴과 같게<small>켜면 목록·메뉴도 읽기 화면 보기 설정의 글꼴로</small></span>
            <button type="button" role="switch" aria-checked="${String(p.sameAsBody)}" aria-label="본문 글꼴과 같게" data-action="same" class="pg-switch"><i></i></button>
          </div>
          <div class="me-field">
            <span>앱 글자 크기</span>
            ${chips('앱 글자 크기', 'size', [['small', '작게'], ['normal', '보통'], ['large', '크게']], p.appSize)}
          </div>
          <div class="me-field">
            <span>화면 모드</span>
            ${chips('화면 모드', 'mode', [['light', '밝게'], ['dark', '어둡게'], ['auto', '기기 설정 따르기']], p.mode)}
          </div>
          <div class="me-field">
            <span>브라우저 탭 제목</span>
            ${chips('브라우저 탭 제목', 'tabtitle', [['full', '글 제목 보이기'], ['brand', '이름만 보이기']], p.tabTitle)}
            <label class="me-form">
              <span class="sr-only">탭에 보일 이름</span>
              <input data-input="tabname" maxlength="${TAB_NAME_MAX}" placeholder="서재" value="${p.tabName}" autocomplete="off">
            </label>
            <small>이름을 비우면 '서재'로 보여요 · 글을 읽지 않을 때도 이 이름이 보여요</small>
          </div>
          <div class="me-field">
            <span>브라우저 탭 아이콘</span>
            ${chips('브라우저 탭 아이콘', 'tabicon', [['book', '책 모양'], ['dot', '회색 점'], ['none', '비우기']], p.tabIcon)}
            <small>PC·휴대폰 브라우저의 탭에만 적용돼요 · 앱에는 탭이 없어요</small>
          </div>
          <small>읽기 화면의 글꼴·크기·색은 각 읽기 화면의 [보기 설정] 버튼에서 따로 정해요.</small>
        </div>

        <div class="pg-card me-menu">
          <a href="#/install" class="me-item">앱으로 설치${mi('chevR', 16)}</a>
          <button type="button" data-action="logout" class="me-item is-out"><span>로그아웃 <small>· 받아 둔 글도 지워져요</small></span></button>
        </div>
      </div>`);
  };

  draw();
  const offs = [onQuota(() => { if (view.isConnected) draw(); }), onSaved(() => { if (view.isConnected) draw(); })];
  if (navigator.onLine) loadQuota().catch(() => {});
  refreshIndex().catch(() => {});

  onAction(view, {
    'edit-name'() { editing = true; draw(); view.querySelector('#name-input')?.focus(); },
    font(b) { setPrefs({ appFont: b.dataset.v, sameAsBody: false }); draw(); },
    same() { setPrefs({ sameAsBody: !getPrefs().sameAsBody, sameScope: canAccess(app.me, 'column') ? 'column' : 'novel' }); draw(); },
    size(b) { setPrefs({ appSize: b.dataset.v }); draw(); },
    mode(b) { setPrefs({ mode: b.dataset.v }); draw(); },
    tabtitle(b) { setPrefs({ tabTitle: b.dataset.v }); draw(); },
    tabicon(b) { setPrefs({ tabIcon: b.dataset.v }); draw(); },
    async logout() { await signOut(); location.hash = '#/login'; location.reload(); },
  });

  // 탭 이름은 입력하는 대로 바로 적용 (다시 그리면 입력 중인 칸이 풀려서 그리지 않음)
  view.addEventListener('input', (e) => {
    if (e.target.matches('[data-input="tabname"]')) setPrefs({ tabName: e.target.value.slice(0, TAB_NAME_MAX) });
  });

  view.addEventListener('submit', async (e) => {
    if (!e.target.matches('[data-name-form]')) return;
    e.preventDefault();
    const name = new FormData(e.target).get('name').toString().trim();
    try {
      await updateMyName(name);
      app.me.profile.display_name = name;
      editing = false;
      draw();
      onNameChanged?.();
      toast('이름을 바꿨어요');
    } catch (err) { console.error(errorMessage(err)); toast('이름을 바꾸지 못했어요 · 다시 눌러 주세요'); }
  });
  return () => offs.forEach((f) => f());
}

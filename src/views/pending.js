import { html, mount, onAction, toast } from '../lib/dom.js';
import { signOut } from '../lib/auth.js';
import { mi } from '../components/icons.js';
import { initial } from '../components/layout.js';

// 승인 대기 / 차단 화면 (메뉴 없음)
export function renderPending(root, app, { onRefresh }) {
  const blocked = app.me?.status === 'blocked';
  const p = app.me?.profile || {};

  mount(root, html`
    <div class="au-page">
      <div class="au-wrap">
        <div class="au-top">
          <span class="au-name">서재</span>
          <button type="button" data-action="logout" class="au-text">로그아웃</button>
        </div>
        <div class="au-main">
          <div>
            <h1 class="au-title">${blocked ? '이용이 제한된 계정이에요' : '승인을 기다리고 있어요'}</h1>
            <p class="au-desc">${blocked
              ? '관리자에게 문의해 주세요. 이 기기에 저장된 읽기 기록은 정리했어요.'
              : '관리자가 확인하면 읽을 수 있는 서재가 열려요. 승인되면 아래 버튼을 눌러 주세요.'}</p>
          </div>
          <div class="au-card">
            <span class="au-avatar">${initial(app.me)}</span>
            <span class="au-who"><b>${p.display_name || ''}</b><small>${p.email || ''}</small></span>
          </div>
          ${blocked ? '' : html`
          <ol class="au-steps">
            <li class="is-done"><span class="au-dot">${mi('check', 16)}</span>Google 로그인 완료</li>
            <li class="is-now" aria-current="step"><span class="au-dot"></span>관리자 승인 대기 중</li>
            <li><span class="au-dot"></span>칼럼 · 소설 열람 권한 받기</li>
          </ol>`}
        </div>
        ${blocked ? '' : html`<div class="au-foot"><button type="button" data-action="refresh" class="au-primary">승인됐는지 확인</button></div>`}
      </div>
    </div>`);

  onAction(root, {
    async refresh(btn) {
      btn.disabled = true;
      const status = await onRefresh();
      btn.disabled = false;
      if (status === 'pending') toast('아직 승인 전이에요.');
    },
    async logout() { await signOut(); location.hash = '#/login'; location.reload(); },
  });
}

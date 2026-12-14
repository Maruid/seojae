import { html, mount, onAction, toast } from '../lib/dom.js';
import { signInWithGoogle } from '../lib/auth.js';
import { errorMessage } from '../lib/supabase.js';
import { logo, mi } from '../components/icons.js';

export function renderLogin(root, { authError } = {}) {
  mount(root, html`
    <div class="au-page">
      <div class="au-wrap">
        <div class="au-main">
          <div class="au-logo">${logo(32)}</div>
          <div>
            <h1 class="au-brand">서재</h1>
            <p class="au-desc">구독 칼럼과 소설을 읽던 자리부터<br>이어서 읽는 개인 서재예요.</p>
          </div>
          ${authError ? html`<p role="alert" class="au-error"><span>${mi('alert', 20)}</span>로그인을 완료하지 못했어요. 다시 시도해 주세요.</p>` : ''}
        </div>
        <div class="au-foot">
          <button type="button" data-action="google" class="au-google">${mi('google', 20)}Google로 계속하기</button>
          <p class="au-note">처음 로그인하면 관리자 승인 후 이용할 수 있어요.</p>
        </div>
      </div>
    </div>`);

  onAction(root, {
    async google(btn) {
      btn.disabled = true;
      try { await signInWithGoogle(); }
      catch (err) { btn.disabled = false; toast(errorMessage(err)); }
    },
  });
}

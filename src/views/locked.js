// 30일 넘게 온라인 확인을 못 해서 받아 둔 글이 잠긴 화면
import { html, mount, onAction } from '../lib/dom.js';
import { lastOnlineAt } from '../lib/offline/index.js';
import { mi } from '../components/icons.js';
import { fmtDate } from '../lib/columns.js';

export function renderLocked(view, app, { retry }) {
  let last = null;
  const draw = () => mount(view, html`
    <div class="lk">
      <section class="pg-card lk-box" role="alert">
        <span class="lk-ic" aria-hidden="true">${mi('lock', 24)}</span>
        <h1>받아 둔 글이 잠겼어요</h1>
        <p>마지막으로 확인한 지 30일이 지났어요.<br>인터넷에 한 번 연결하면 권한을 확인하고 바로 다시 열려요.<br>받아 둔 글은 지우지 않았어요.</p>
        <button type="button" data-action="retry" class="pg-btn is-main is-wide">다시 확인</button>
        ${last ? html`<small>마지막 확인 ${fmtDate(new Date(last).toISOString())}</small>` : ''}
      </section>
    </div>`);
  onAction(view, { retry() { retry?.(); } });
  draw();
  lastOnlineAt().then((t) => { last = t; if (view.isConnected) draw(); });
}

// 소설 표지 (upload.py 가 올린 novels/<id>/cover-<해시>.webp)
//   - 비공개 저장소라 서명 주소가 필요 → 7일짜리로 받아 이 기기에 기억
//   - 서비스 워커가 주소 뒤 토큰을 빼고 저장하므로, 기한이 지난 주소라도 한 번 본 표지는 오프라인에서 보임
//   - 표지가 바뀌면 파일 이름(해시)이 바뀌어 새로 받음
import { supabase, isOffline } from './supabase.js';
import { STORAGE_BUCKET } from '../config.js';

const KEY = 'cover:urls';
const TTL = 7 * 24 * 3600;
let urls = null;
const load = () => { if (!urls) { try { urls = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { urls = {}; } } return urls; };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(urls)); } catch {} };

// 지금 바로 쓸 수 있는 주소 (기한 지난 것도 돌려줌 → 오프라인 캐시용)
export const coverUrl = (path) => (path ? load()[path]?.url || null : null);

// 필요한 표지 주소를 받아 둠. 새로 받은 게 있으면 true
export async function signCovers(paths) {
  const m = load();
  const now = Date.now();
  const need = [...new Set(paths.filter(Boolean))].filter((p) => !(m[p]?.exp > now + 3600_000));
  if (!need.length || isOffline()) return false;
  for (let i = 0; i < need.length; i += 100) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(need.slice(i, i + 100), TTL);
    if (error) throw error;
    for (const d of data || []) if (d.signedUrl) m[d.path] = { url: d.signedUrl, exp: now + TTL * 1000 };
  }
  // 목록에 없는 옛 표지 주소는 정리
  const keep = new Set(paths);
  for (const k of Object.keys(m)) if (!keep.has(k) && m[k].exp < now) delete m[k];
  save();
  return true;
}

// 표지를 못 불러오면 깨진 아이콘 대신 기본 표지를 보이고, 새 주소로 한 번만 다시 받아 본다
const retried = new Set();
export async function retryCover(img) {
  img.hidden = true;
  const m = load();
  const src = img.getAttribute('src');
  const path = Object.keys(m).find((k) => m[k].url === src);
  if (!path || retried.has(path) || isOffline()) return;
  retried.add(path);
  const old = m[path];
  delete m[path];
  try { await signCovers([path]); } catch {}
  if (!m[path]) { m[path] = old; return; }
  img.addEventListener('load', () => { img.hidden = false; }, { once: true });
  img.loading = 'eager';   // 숨은 lazy 이미지는 받아 오지 않음
  img.src = m[path].url;
}
// 이미지의 error 는 위로 전달되지 않아 잡는 단계(capture)에서 받는다
globalThis.document?.addEventListener('error', (e) => {
  if (e.target?.matches?.('.nv-cover img')) retryCover(e.target);
}, true);

// 표지가 없을 때: 제목으로 색을 정해 만든 기본 표지
export function coverHue(title) {
  let h = 0;
  for (const ch of String(title || '')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

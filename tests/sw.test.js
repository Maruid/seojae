// 서비스 워커의 저장소 이미지 처리: 실패 응답은 저장하지 않고, 예전 opaque 저장본은 다시 받는다
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const URL_ = 'https://x.supabase.co/storage/v1/object/sign/content/a.webp?token=1';
const res = (ok, type = 'cors', tag = '') => ({ ok, type, tag, clone() { return this; } });

async function run({ saved, net }) {
  const store = new Map(saved ? [['seojae-content', saved]] : []);
  const handlers = {};
  const ctx = {
    self: { location: { origin: 'https://app.test' }, addEventListener: (n, f) => { handlers[n] = f; } },
    URL, setTimeout,
    caches: { open: async (name) => ({
      match: async () => store.get(name),
      put: async (_k, r) => { store.set(name, r); },
      keys: async () => [], delete: async () => true,
    }) },
    fetch: async (url, opts) => { assert.equal(opts.mode, 'cors'); return net(); },
  };
  vm.runInNewContext(readFileSync('src/sw/sw.js', 'utf8').replaceAll('__PRECACHE__', '[]'), ctx);
  let out;
  handlers.fetch({ request: { method: 'GET', url: URL_, mode: 'no-cors' }, respondWith: (p) => { out = p; } });
  return { got: await out, kept: store.get('seojae-content') };
}

test('실패 응답은 저장하지 않는다', async () => {
  const { got, kept } = await run({ net: () => res(false) });
  assert.equal(got.ok, false);
  assert.equal(kept, undefined);
});
test('예전 opaque 저장본은 새로 받아 바꾼다', async () => {
  const { got, kept } = await run({ saved: res(false, 'opaque'), net: () => res(true, 'cors', 'new') });
  assert.equal(got.tag, 'new');
  assert.equal(kept.tag, 'new');
});
test('오프라인이면 예전 저장본을 그대로 쓴다', async () => {
  const { got } = await run({ saved: res(false, 'opaque', 'old'), net: () => { throw new Error('offline'); } });
  assert.equal(got.tag, 'old');
});

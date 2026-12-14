// 새 디자인으로 옮긴 파일에 hex·팔레트·임의 값이 남지 않았는지 (규칙 1장). 화면을 옮길 때마다 목록에 추가
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const SCREENS = ['src/views/home.js', 'src/views/novelList.js', 'src/views/novels.js', 'src/views/login.js', 'src/views/pending.js', 'src/views/columns.js', 'src/views/column.js', 'src/views/chapter.js', 'src/components/readerChrome.js', 'src/components/otherDevice.js', 'src/components/viewSettings.js', 'src/views/me.js', 'src/views/admin.js', 'src/views/adminNovels.js', 'src/views/adminDownloads.js', 'src/views/placeholder.js', 'src/views/downloads.js', 'src/views/install.js', 'src/views/locked.js', 'src/components/dlSheet.js', 'src/components/modal.js', 'src/components/layout.js'];
const STYLES = ['src/styles/ui.css', 'src/styles/novels.css', 'src/styles/chapters.css', 'src/styles/sheet.css', 'src/styles/auth.css', 'src/styles/columns.css', 'src/styles/reader.css', 'src/styles/settings.css', 'src/styles/screens.css', 'src/styles/admin.css'];
const COLOR = /#[0-9a-fA-F]{3,8}\b(?![\w/?-])|rgba?\(/g;
const BANNED = [
  COLOR,
  /[\w-]+-\[[^\]]+\]/g,                                          // text-[13px] 같은 임의 값
  /(?<![\w-])(text-(xs|sm|base|lg|xl|2xl)|rounded(-(sm|md|lg|xl|2xl))?|font-serif)(?![\w-])/g,
  /(?<![\w-])(text|bg|border)-(ink|muted|chip|accent|hero|line-soft|white)(?![\w-])/g,
];
// 주소의 '#/...' 는 색이 아님
const code = (f) => fs.readFileSync(f, 'utf8').replace(/['"`]#\/[^'"`]*['"`]/g, "''");

for (const f of SCREENS) {
  test(`토큰만 사용: ${f}`, () => {
    const found = BANNED.flatMap((re) => code(f).match(re) || []);
    assert.deepEqual(found, []);
  });
}
for (const f of STYLES) {
  test(`색을 직접 적지 않음: ${f}`, () => assert.deepEqual(code(f).match(COLOR) || [], []));
}

// Montage 아이콘(@montage-ui/icon, MIT) → 서재용 SVG 문자열 모음 (src/components/micons.js)
// 사용: npm pack @montage-ui/icon@4.4.0 → tar xzf → node tools/montage-icons.cjs <package 폴더>
// 쓰는 아이콘만 NAMES 에 적는다 (규칙 7장). 결과 파일 맨 위에 MIT 고지를 남긴다.
const fs = require("fs");
const path = require("path");
const Module = require("module");

const NAMES = {
  // 서재 이름: Montage 이름
  home: "home", columns: "document-text", novels: "book", me: "person", admin: "setting",
  chevR: "chevron-right", alert: "circle-exclamation",
  search: "search", filter: "filter", viewCard: "thumbnail", viewSmall: "apps", viewList: "list",
  download: "download", more: "more-horizontal", play: "play", close: "close", check: "check", next: "arrow-right",
  up: "arrow-up", down: "arrow-down",
  back: "chevron-left", chevD: "chevron-down", chevU: "chevron-up", star: "star-fill", google: "logo-google-color",
  stop: "square-fill", pin: "pin", minus: "minus", plus: "plus", erase: "arrow-left", external: "external-link", starLine: "star", trash: "trash", share: "share-ios", menu: "more-vertical", lock: "lock",
};

const pkg = path.resolve(process.argv[2] || "package");
const license = (fs.readFileSync(path.join(pkg, "LICENSE.md"), "utf8").match(/Copyright[^\n]*/) || [""])[0].trim();

// react / engine 을 가짜로 바꿔 jsx 트리를 객체로 받음
const jsx = (type, props) => ({ type, props });
const fake = {
  react: { forwardRef: (fn) => fn },
  "react/jsx-runtime": { jsx, jsxs: jsx, Fragment: "frag" },
  "@montage-ui/engine": { Box: "box" },
};
const load = Module._load;
Module._load = function (req, ...rest) { return fake[req] || load.call(this, req, ...rest); };

const KEEP = new Set(["viewBox"]);
const attr = (k) => (KEEP.has(k) ? k : k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase()));
function svg(node) {
  if (node == null || node === false) return "";
  if (Array.isArray(node)) return node.map(svg).join("");
  if (typeof node !== "object") return String(node);
  const { children, as, ref, width, height, ...p } = node.props || {};
  const tag = node.type === "box" ? as : node.type;
  const attrs = Object.entries(p).filter(([, v]) => v != null && typeof v !== "object")
    .map(([k, v]) => ` ${attr(k)}="${String(v).replace(/"/g, "&quot;")}"`).join("");
  return `<${tag}${attrs}>${svg(children)}</${tag}>`;
}

const out = {};
for (const [key, name] of Object.entries(NAMES)) {
  const file = path.join(pkg, "dist", `icon-${name}.js`);
  if (!fs.existsSync(file)) throw new Error(`아이콘 없음: ${name}`);
  const mod = require(file);
  const comp = Object.values(mod).find((v) => typeof v === "function");
  const tree = comp({}, null);
  out[key] = svg(tree).replace(/^<svg/, '<svg aria-hidden="true"').replace(/ xmlns="[^"]*"/, "");
}

const lines = Object.entries(out).map(([k, v]) => `  ${k}: '${v.replace(/'/g, "\\'")}',`).join("\n");
const header = `// 자동 생성: tools/montage-icons.cjs — 직접 고치지 않는다\n// Montage icons (@montage-ui/icon 4.4.0) — ${license}, MIT License (micons.LICENSE.md)\n`;
fs.writeFileSync(path.resolve(__dirname, "../src/components/micons.js"), `${header}export const MI = {\n${lines}\n};\n`);
console.log(`micons.js: ${Object.keys(out).length}개`);

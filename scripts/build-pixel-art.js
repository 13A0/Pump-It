// Original grid artwork. Run with node scripts/build-pixel-art.js.
import { mkdirSync, writeFileSync } from "node:fs";
const dir = new URL("../assets/pixel/", import.meta.url);
mkdirSync(dir, { recursive: true });
const ink = "193649";
const r = (x, y, w, h, c = ink) =>
  `<path fill="#${c}" d="M${x} ${y}h${w}v${h}h-${w}Z"/>`;
const p = (d, c = ink) => `<path fill="#${c}" d="${d}"/>`;
const at = (x, y, s, body) =>
  `<g transform="translate(${x} ${y}) scale(${s})">${body}</g>`;
function save(name, w, h, body) {
  writeFileSync(
    new URL(name + ".svg", dir),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" ${name === "landscape" ? 'preserveAspectRatio="none"' : ""} shape-rendering="crispEdges">${body}</svg>`,
  );
}
// Fixed seed keeps the meadow identical on every build.
let seed = 47;
const rand = (n) => {
  seed = (seed * 16807) % 2147483647;
  return Math.floor((seed * n) / 2147483647);
};
let scene = `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#65c6e7"/><stop offset="1" stop-color="#ffefbc"/></linearGradient></defs><rect width="320" height="100" fill="url(#sky)"/>`;
function oval(x, y, w, h, color) {
  let art = "";
  for (let j = -h; j <= h; j += 2) {
    const dx = Math.round(w * Math.sqrt(1 - (j / (h + 1)) ** 2));
    art += r(x - dx, y + j, 2 * dx, 2, color);
  }
  return art;
}
scene += oval(226, 31, 17, 16, "ffefae") + oval(226, 31, 14, 14, "fffcdb");
for (const [x, y, s] of [
  [-9, 31, 1],
  [62, 21, 0.85],
  [174, 29, 0.55],
  [231, 42, 1.1],
  [104, 41, 0.45],
]) {
  scene += at(
    x,
    y,
    s,
    p("M0 0h7v-4h8v-5h6v-5h13v4h5v6h10v4h9v4H0Z", "fffbe2") +
      r(6, 2, 45, 2, "d5ede2") +
      r(54, 2, 12, 2, "fffbe2") +
      r(2, 7, 19, 1, "fffbe2"),
  );
}
for (const [x, y] of [
  [114, 24],
  [122, 20],
  [130, 26],
  [201, 38],
])
  scene += at(x, y, 1, p("M0 0h3v1h2V0h3v1H6v1H5v1H3V2H2V1H0Z", "497587"));
// Stepped ridges with sunlit faces.
for (const [x, y, w] of [
  [4, 37, 80],
  [113, 47, 82],
  [300, 30, 85],
  [192, 54, 68],
  [64, 34, 86],
  [264, 47, 73],
]) {
  for (let j = 0; j < 94 - y; j += 3) {
    const dx = 4 + Math.floor((j * w) / (94 - y)) + rand(3);
    scene +=
      r(x - dx, y + j, dx * 2, 3, "689eaa") +
      r(
        x + Math.floor(j * 0.38) + rand(4) - 3,
        y + j,
        dx - Math.floor(j * 0.38),
        3,
        "8cb9b4",
      );
  }
}
for (let x = -8; x < 332; x += 4) {
  const y = Math.round(72 + 7 * Math.sin((x - 95) / 38)) + rand(4);
  scene +=
    r(x, y, 6, 97 - y, "498987") + r(x, y + 10 + rand(6), 6, 14, "367775");
}
scene +=
  r(0, 96, 320, 84, "91bf60") +
  r(0, 96, 320, 4, "d8df77") +
  r(0, 100, 320, 4, "bada65") +
  r(0, 140, 320, 40, "78ad55") +
  r(0, 163, 320, 17, "619852");
for (let i = 0; i < 280; i++) {
  const x = rand(320),
    y = 102 + rand(78);
  scene += r(
    x,
    y,
    2 + rand(8),
    1 + rand(2),
    ["afce61", "689e50", "c7db68", "549655"][i % 4],
  );
  if (i % 5 === 0)
    scene += r(x + 1, y - 2, 1, 3, "47824b") + r(x + 3, y - 1, 1, 2, "47824b");
}
// River bends away behind the pump.
for (let y = 96; y < 180; y += 3) {
  const t = (y - 96) / 84,
    x = Math.round(212 - 137 * t + 13 * Math.sin(t * 9)),
    w = Math.floor(6 + t * 31);
  scene +=
    r(x - w - 5, y, 2 * w + 10, 3, "e8cd82") +
    r(x - w - 3, y, 2 * w + 6, 3, "976f50") +
    r(x - w, y, 2 * w, 3, "2389a6") +
    r(x - w + 3, y, 2 * w - 6, 3, "49ccdb") +
    r(x - w + rand(w), y, 3 + rand(w), 1, "b3f5e3");
}
scene +=
  oval(161, 123, 63, 12, "b89354") +
  oval(161, 121, 62, 11, "eed18a") +
  oval(156, 120, 48, 8, "ffe1a0");
function tree(x, y, s) {
  let a =
    oval(0, 0, 15, 2, "50844c") +
    p("M-5 0v-3h2v-22h6v22h2v3Z", "553e3b") +
    r(0, -19, 2, 16, "a46a44");
  for (const [u, v] of [
    [-8, -18],
    [7, -20],
    [0, -27],
  ]) {
    a +=
      oval(u, v, 11, 8, "205752") +
      oval(u, v - 3, 10, 7, "29805b") +
      oval(u + 2, v - 6, 8, 4, "61a948") +
      r(u + 1, v - 10, 6, 2, "acce50") +
      r(u - 5, v - 5, 4, 2, "87bc4d");
  }
  return at(x, y, s, a);
}
for (const t of [
  [5, 109, 1.3],
  [59, 102, 0.7],
  [91, 105, 0.55],
  [305, 104, 1],
  [24, 131, 1.65],
  [283, 123, 0.72],
  [317, 152, 1.9],
  [-7, 166, 2],
])
  scene += tree(...t);
for (const x of [41, 242]) {
  scene +=
    r(x, 130, 38, 3, "80543b") +
    r(x, 129, 38, 1, "ffe2a0") +
    r(x, 136, 38, 2, "936543");
  for (let j = 2; j < 38; j += 15)
    scene +=
      r(x + j, 126, 4, 16, "734937") +
      r(x + j, 126, 3, 13, "d99756") +
      r(x + j, 126, 4, 2, "ffe4a2");
}
for (let i = 0; i < 52; i++) {
  const x = rand(320),
    y = 126 + rand(54);
  if (x > 87 && x < 226) continue;
  scene +=
    r(x, y, 5, 2, "377c4a") +
    r(x + 2, y - 3, 1, 4, "377c4a") +
    r(x + 1, y - 4, 3, 2, i % 3 ? "ffe269" : "fff9cd") +
    r(x + 2, y - 3, 1, 1, "ef8346");
}
save("landscape", 320, 180, scene);
let village = "";
for (const [x, y] of [
  [42, 3],
  [4, 23],
  [73, 33],
]) {
  village += at(
    x,
    y,
    1,
    oval(21, 46, 21, 2, "50804d") +
      r(3, 20, 36, 26, "76443a") +
      r(5, 23, 32, 20, "ffdf99") +
      r(5, 23, 9, 20, "d99660") +
      r(5, 23, 32, 4, "bb704c") +
      p("M0 24V16h5v-5h5V6h5V1h12v5h5v5h5v5h5v8Z", "753943") +
      p("M2 20v-3h5v-5h5V7h5V3h9v5h5v5h5v4h4v3Z", "dc6140") +
      p("M18 18v-5h3V8h2V4h3v4h5v5h5v5Z", "ff9850") +
      r(17, 30, 9, 15, "69413a") +
      r(19, 32, 6, 13, "353f49") +
      r(8, 30, 6, 7, "315064") +
      r(29, 30, 6, 7, "315064") +
      r(30, 31, 4, 4, "ffbf49") +
      r(15, 44, 13, 2, "f4b66f"),
  );
}
save("village", 120, 90, village);

// Cast iron pump. The lever rotates around the brass pin at (44,20).
const gold = "ffbd23",
  light = "fff092",
  rust = "bc6327",
  teal = "158991",
  shine = "83ede0",
  dark = "23516a";
for (const [f, drop] of [0, 13, 24, 10].entries()) {
  let body =
    oval(52, 77, 39, 3, "83714e") +
    r(18, 69, 68, 8, "374755") +
    r(20, 70, 64, 5, "818890") +
    r(21, 67, 62, 5, "bfc3bd") +
    r(23, 66, 58, 3, "fff0cb");
  for (const x of [30, 53, 73]) body += r(x, 72, 2, 4, "495869");
  body +=
    r(35, 23, 18, 42) +
    r(38, 25, 12, 38, dark) +
    r(38, 25, 9, 36, teal) +
    r(39, 28, 3, 31, shine) +
    r(44, 29, 2, 29, "35bdb5");
  for (const [x, y, w] of [
    [29, 62, 30],
    [32, 57, 24],
    [33, 26, 22],
    [34, 13, 20],
  ]) {
    body +=
      r(x, y, w, 7) +
      r(x + 2, y + 2, w - 4, 3, teal) +
      r(x + 3, y + 2, 6, 2, shine);
  }
  body +=
    r(36, 16, 16, 11) +
    r(38, 18, 12, 8, dark) +
    r(50, 33, 22, 9) +
    r(64, 35, 9, 10) +
    r(51, 35, 19, 4, teal) +
    r(67, 36, 4, 7, teal) +
    r(51, 35, 17, 2, shine) +
    r(63, 42, 11, 4) +
    r(65, 43, 7, 2, gold) +
    r(49, 32, 5, 11) +
    r(50, 34, 2, 7, gold);
  body +=
    r(38, 40, 12, 13) +
    r(39, 41, 10, 11, gold) +
    p("M43 42h2v2h1v2h1v4h-6v-4h1v-2h1Z", dark) +
    r(42, 47, 1, 2, shine);
  const angle = (Math.asin((10 - drop) / 33) * 180) / Math.PI;
  body +=
    `<g transform="rotate(${angle} 44 20)">` +
    r(9, 17, 36, 7) +
    r(11, 19, 32, 3, "73979f") +
    r(12, 19, 29, 1, "e0f0d1") +
    r(5, 15, 17, 11) +
    r(7, 17, 13, 7, rust) +
    r(7, 17, 13, 5, gold) +
    r(8, 17, 11, 2, light) +
    "</g>" +
    r(39, 15, 10, 11) +
    r(41, 17, 6, 7, rust) +
    r(41, 17, 6, 5, gold) +
    r(42, 18, 3, 2, light);
  save("pump-" + f, 100, 88, body);
}
save(
  "can",
  24,
  30,
  r(9, 1, 12, 3) +
    r(9, 2, 3, 8) +
    r(18, 3, 3, 8) +
    r(1, 3, 7, 6) +
    r(2, 4, 5, 2, "5895ae") +
    r(0, 8, 23, 19) +
    r(2, 7, 19, 22) +
    r(2, 9, 19, 17, rust) +
    r(2, 9, 17, 15, gold) +
    r(3, 10, 15, 2, light) +
    r(3, 12, 2, 11, light) +
    p("M11 13h2v2h1v2h2v5h-2v1H9v-1H8v-5h2v-2h1Z", "965021") +
    r(10, 18, 1, 3, light),
);
save(
  "water",
  16,
  32,
  r(5, 0, 6, 29, "137fa9") +
    r(6, 0, 4, 29, "55e6ff") +
    r(6, 1, 2, 9, "efffff") +
    r(8, 14, 2, 6, "efffff") +
    r(6, 24, 2, 5, "efffff") +
    r(2, 19, 2, 4, "cdfbff") +
    r(12, 9, 2, 3, "cdfbff") +
    p("M1 26h3v2h8v-2h3v4h-4v2H5v-2H1Z", "b3f6ff"),
);
const icons = {
  handle:
    r(6, 6, 8, 23) +
    r(8, 8, 4, 19, teal) +
    r(8, 10, 2, 16, shine) +
    r(3, 26, 16, 6) +
    r(5, 28, 12, 2, "92b6b9") +
    r(10, 6, 21, 7) +
    r(14, 8, 14, 3, "92b6b9") +
    r(20, 4, 13, 11) +
    r(22, 6, 9, 7, rust) +
    r(22, 6, 9, 5, gold) +
    r(22, 6, 9, 2, light) +
    r(8, 8, 4, 4, gold),
  solar:
    r(14, 20, 8, 10) +
    r(16, 22, 4, 7, "88b2bf") +
    r(7, 28, 22, 5) +
    r(9, 30, 18, 1, "e2dfc4") +
    r(2, 5, 32, 19) +
    r(4, 7, 28, 15, "98e3f1"),
  filter:
    r(13, 2, 10, 6) +
    r(8, 6, 20, 24) +
    r(11, 29, 14, 4) +
    r(10, 8, 16, 20, teal) +
    r(12, 10, 12, 17, "b1f5ec") +
    r(13, 17, 10, 9, "359cd0") +
    r(14, 12, 2, 12, "fffde5") +
    r(9, 8, 18, 3, gold) +
    r(9, 26, 18, 3, gold) +
    r(16, 4, 4, 2, shine),
  crew:
    r(10, 6, 16, 14) +
    r(12, 10, 12, 9, "bb663d") +
    r(12, 11, 10, 6, "ed9d64") +
    r(14, 13, 2, 3) +
    r(20, 13, 2, 3) +
    r(9, 5, 18, 6) +
    r(13, 2, 10, 4) +
    r(7, 9, 22, 4) +
    r(11, 6, 14, 4, gold) +
    r(15, 4, 6, 5, gold) +
    r(9, 10, 18, 2, light) +
    r(8, 19, 20, 13) +
    r(5, 22, 26, 8) +
    r(7, 24, 22, 4, "d67e4b") +
    r(10, 21, 16, 9, teal) +
    r(12, 21, 3, 8, gold) +
    r(21, 21, 3, 8, gold) +
    r(12, 26, 12, 4, dark),
  battery:
    r(12, 2, 12, 6) +
    r(14, 4, 8, 3, "a1c2ca") +
    r(7, 6, 22, 27) +
    r(9, 8, 18, 23, "30725e") +
    r(11, 10, 14, 19, "78c84d") +
    r(11, 10, 2, 17, "c3f48f") +
    p("M18 10h6l-5 8h5l-9 11 2-8h-5Z", ink) +
    p("M19 11h3l-5 8h5l-5 6 1-5h-4Z", light),
};
for (const x of [5, 14, 23])
  for (const y of [8, 15])
    icons.solar += r(x, y, 8, 6, "26529c") + r(x, y, 8, 2, "4385cf");
for (const [id, body] of Object.entries(icons)) save(id, 36, 36, body);

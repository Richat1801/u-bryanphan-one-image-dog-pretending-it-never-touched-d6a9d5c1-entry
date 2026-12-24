// "It was like that when I got here."
// A golden retriever sits proudly in the wreckage of a sofa cushion,
// wearing a crooked halo and a piece of the evidence on its head.
// Fully procedural: SDF shapes rasterised with analytic anti-aliasing,
// PNG encoded by hand (node:zlib deflate + CRC32). No assets, no network.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const W = 1024, H = 1024;
const px = new Uint8ClampedArray(W * H * 4);

type Col = [number, number, number];
const C = {
  wall: [247, 231, 199] as Col, wallDot: [240, 216, 178] as Col,
  floor: [196, 141, 96] as Col, floorDark: [172, 118, 76] as Col,
  rug: [176, 72, 62] as Col, rugIn: [198, 96, 78] as Col,
  sofa: [38, 122, 126] as Col, sofaDark: [27, 94, 100] as Col,
  sofaLight: [58, 148, 150] as Col, cushion: [232, 164, 60] as Col,
  cushionDark: [205, 138, 42] as Col,
  fluff: [255, 253, 248] as Col, fluffShade: [226, 232, 238] as Col,
  gold: [232, 168, 74] as Col, goldDark: [199, 128, 46] as Col,
  goldDeep: [168, 102, 34] as Col, cream: [252, 233, 196] as Col,
  ink: [52, 36, 28] as Col, nose: [40, 30, 34] as Col,
  pink: [238, 140, 140] as Col, tongue: [240, 120, 132] as Col,
  halo: [250, 205, 70] as Col, white: [255, 255, 255] as Col,
};

// deterministic rng so both grader runs are byte-identical
let seed = 20261224;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function blend(x: number, y: number, c: Col, a: number) {
  if (a <= 0 || x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4, t = Math.min(1, a);
  px[i] += (c[0] - px[i]) * t;
  px[i + 1] += (c[1] - px[i + 1]) * t;
  px[i + 2] += (c[2] - px[i + 2]) * t;
  px[i + 3] = 255;
}
// paint where sdf(x,y) < 0, anti-aliased by the signed distance
function shape(x0: number, y0: number, x1: number, y1: number,
               sdf: (x: number, y: number) => number, c: Col) {
  const xa = Math.max(0, Math.floor(x0)), xb = Math.min(W - 1, Math.ceil(x1));
  const ya = Math.max(0, Math.floor(y0)), yb = Math.min(H - 1, Math.ceil(y1));
  for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++)
    blend(x, y, c, 0.5 - sdf(x + 0.5, y + 0.5));
}
const ellSdf = (cx: number, cy: number, rx: number, ry: number, rot = 0) =>
  (x: number, y: number) => {
    const dx = x - cx, dy = y - cy, cs = Math.cos(rot), sn = Math.sin(rot);
    const u = (dx * cs + dy * sn) / rx, v = (-dx * sn + dy * cs) / ry;
    const k = Math.hypot(u, v);
    return (k - 1) * Math.min(rx, ry);
  };
function ell(cx: number, cy: number, rx: number, ry: number, c: Col, rot = 0, line = 0) {
  const r = Math.max(rx, ry) + line + 2;
  if (line) shape(cx - r, cy - r, cx + r, cy + r,
    (x, y) => ellSdf(cx, cy, rx + line, ry + line, rot)(x, y), C.ink);
  shape(cx - r, cy - r, cx + r, cy + r, ellSdf(cx, cy, rx, ry, rot), c);
}
function capsule(xa: number, ya: number, xb: number, yb: number, r: number, c: Col, line = 0) {
  const sdf = (x: number, y: number) => {
    const vx = xb - xa, vy = yb - ya;
    const t = Math.max(0, Math.min(1, ((x - xa) * vx + (y - ya) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(x - xa - vx * t, y - ya - vy * t) - r;
  };
  const m = r + line + 2;
  if (line) shape(Math.min(xa, xb) - m, Math.min(ya, yb) - m,
    Math.max(xa, xb) + m, Math.max(ya, yb) + m,
    (x, y) => sdf(x, y) - line, C.ink);
  shape(Math.min(xa, xb) - m, Math.min(ya, yb) - m,
    Math.max(xa, xb) + m, Math.max(ya, yb) + m, sdf, c);
}
function rrect(cx: number, cy: number, hw: number, hh: number, r: number, c: Col, line = 0) {
  const sdf = (x: number, y: number) => {
    const qx = Math.abs(x - cx) - (hw - r), qy = Math.abs(y - cy) - (hh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
      Math.min(Math.max(qx, qy), 0) - r;
  };
  if (line) shape(cx - hw - line - 2, cy - hh - line - 2, cx + hw + line + 2,
    cy + hh + line + 2, (x, y) => sdf(x, y) - line, C.ink);
  shape(cx - hw - 2, cy - hh - 2, cx + hw + 2, cy + hh + 2, sdf, c);
}
function poly(pts: [number, number][], c: Col, line = 0) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const sdf = (x: number, y: number) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      const vx = xj - xi, vy = yj - yi;
      const t = Math.max(0, Math.min(1, ((x - xi) * vx + (y - yi) * vy) / (vx * vx + vy * vy || 1)));
      d = Math.min(d, Math.hypot(x - xi - vx * t, y - yi - vy * t));
      if ((yi > y) !== (yj > y) && x < xi + (y - yi) / (yj - yi) * vx) inside = !inside;
    }
    return inside ? -d : d;
  };
  const m = line + 2;
  if (line) shape(Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m,
    Math.max(...ys) + m, (x, y) => sdf(x, y) - line, C.ink);
  shape(Math.min(...xs) - m, Math.min(...ys) - m, Math.max(...xs) + m,
    Math.max(...ys) + m, sdf, c);
}
// a cloud of stuffing: overlapping puffs, shaded underside, ink-free soft edge
function fluff(cx: number, cy: number, r: number, n = 7) {
  const puffs: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.7;
    const d = r * (0.35 + rnd() * 0.4);
    puffs.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.72, r * (0.42 + rnd() * 0.3)]);
  }
  puffs.push([cx, cy, r * 0.62]);
  for (const [x, y, pr] of puffs) ell(x, y + pr * 0.22, pr, pr * 0.86, C.fluffShade);
  for (const [x, y, pr] of puffs) ell(x, y, pr, pr * 0.86, C.fluff);
  // a few grey-blue crease arcs so it reads as stuffing, not snow
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2;
    capsule(cx + Math.cos(a) * r * 0.3, cy + Math.sin(a) * r * 0.2,
      cx + Math.cos(a) * r * 0.55, cy + Math.sin(a) * r * 0.38 + 6, 2.5, C.fluffShade);
  }
}

// ---------- room ----------
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const c = y < 760 ? C.wall : C.floor;
  const i = (y * W + x) * 4;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
}
for (let i = 0; i < 46; i++) // wallpaper dots
  ell(40 + (i % 8) * 135 + (Math.floor(i / 8) % 2) * 60, 60 + Math.floor(i / 8) * 118, 9, 9, C.wallDot);
// a picture frame knocked crooked by the "accident"
poly([[812, 78], [948, 104], [928, 226], [792, 198]], C.cushionDark, 6);
poly([[828, 98], [930, 118], [916, 208], [814, 186]], C.cream);
ell(872, 150, 34, 30, C.gold); ell(842, 158, 12, 24, C.goldDeep, 0.3);
ell(902, 158, 12, 24, C.goldDeep, -0.3); ell(872, 162, 10, 8, C.nose);
ell(858, 144, 5, 6, C.ink); ell(886, 144, 5, 6, C.ink);
for (let i = 0; i < 5; i++) // floor boards
  capsule(0, 800 + i * 52, W, 788 + i * 52, 3, C.floorDark);
ell(512, 905, 430, 105, C.rug); ell(512, 900, 385, 88, C.rugIn); ell(512, 900, 300, 64, C.rug);

// ---------- sofa (the victim) ----------
rrect(512, 470, 392, 215, 70, C.sofa, 7);                    // backrest
rrect(512, 455, 350, 175, 55, C.sofaLight);
capsule(512, 300, 512, 620, 5, C.sofaDark);                  // centre seam
rrect(300, 520, 150, 105, 45, C.sofa, 6);                    // surviving left cushion
rrect(724, 520, 150, 105, 45, C.sofaDark, 6);                // right seat, emptied
rrect(118, 585, 78, 165, 55, C.sofa, 7);                     // arms
rrect(906, 585, 78, 165, 55, C.sofa, 7);
ell(118, 445, 72, 48, C.sofaLight); ell(906, 445, 72, 48, C.sofaLight);
rrect(512, 715, 400, 62, 30, C.sofaDark, 7);                 // base
capsule(180, 790, 180, 830, 13, C.ink); capsule(844, 790, 844, 830, 13, C.ink);

// torn mustard cushion halves, guts spilling — big, jagged, unmissable
poly([[150, 615], [345, 575], [310, 640], [365, 672], [300, 712], [355, 752], [185, 765], [135, 690]], C.cushion, 7);
poly([[205, 632], [315, 605], [292, 648], [332, 675], [282, 705], [318, 732], [215, 728], [185, 682]], C.fluff);
capsule(165, 650, 215, 640, 7, C.cushionDark); capsule(175, 720, 225, 728, 7, C.cushionDark);
poly([[878, 600], [690, 650], [745, 688], [678, 725], [750, 760], [700, 800], [862, 782], [905, 685]], C.cushionDark, 7);
poly([[828, 632], [722, 668], [762, 696], [715, 726], [765, 752], [735, 778], [832, 748], [858, 688]], C.fluff);
capsule(862, 655, 815, 675, 7, C.cushion); capsule(845, 745, 798, 752, 7, C.cushion);
ell(215, 675, 13, 13, C.cushionDark, 0, 4); ell(838, 712, 13, 13, C.cushion, 0, 4); // tuft buttons
fluff(285, 665, 52, 6); fluff(765, 700, 56, 6);              // guts billowing out

// stuffing everywhere: sofa, floor, mid-air
fluff(300, 610, 62); fluff(730, 615, 70); fluff(512, 655, 58);
fluff(170, 850, 74); fluff(855, 855, 80); fluff(512, 905, 66);
fluff(120, 700, 44); fluff(905, 705, 46); fluff(250, 925, 52); fluff(790, 930, 56);
for (let i = 0; i < 26; i++) { // airborne bits
  const x = 90 + rnd() * 844, y = 180 + rnd() * 520;
  if (Math.hypot(x - 512, y - 430) > 215) fluff(x, y, 13 + rnd() * 20, 5);
}

// ---------- the accused, sitting VERY proudly ----------
const tailPt = (u: number): [number, number] =>
  [635 + u * 185, 800 - Math.sin(u * Math.PI * 0.85) * 95 + u * 30];
for (let pass = 0; pass < 2; pass++)                         // outline pass, then fill
  for (let i = 0; i < 12; i++) {
    const t = i / 12, [ax, ay] = tailPt(t), [bx, by] = tailPt((i + 1) / 12);
    if (pass === 0) capsule(ax, ay, bx, by, 39 - t * 12, C.ink);
    else capsule(ax, ay, bx, by, 34 - t * 12, t > 0.72 ? C.cream : C.goldDark);
  }
ell(392, 830, 95, 52, C.goldDark, 0.35, 6);                  // hind paws splayed
ell(632, 830, 95, 52, C.goldDark, -0.35, 6);
ell(360, 848, 58, 34, C.cream, 0.3, 5); ell(664, 848, 58, 34, C.cream, -0.3, 5);
ell(512, 665, 178, 205, C.gold, 0, 7);                       // body, chest out
ell(512, 690, 118, 165, C.cream);                            // chest bib
capsule(448, 640, 438, 838, 40, C.gold, 6);                  // front legs, ramrod straight
capsule(576, 640, 586, 838, 40, C.gold, 6);
ell(436, 855, 56, 32, C.cream, 0, 5); ell(588, 855, 56, 32, C.cream, 0, 5);
for (const px0 of [416, 436, 456, 568, 588, 608])            // toe lines
  capsule(px0, 838, px0, 862, 3.5, C.goldDeep);

// head, tilted in practised innocence (features shifted up-left)
ell(372, 400, 62, 128, C.goldDeep, 0.28, 6);                 // floppy ears
ell(652, 392, 62, 128, C.goldDeep, -0.34, 6);
ell(382, 415, 34, 92, C.goldDark, 0.28); ell(642, 407, 34, 92, C.goldDark, -0.34);
ell(512, 395, 168, 158, C.gold, 0, 7);                       // skull
ell(512, 300, 120, 62, C.gold);                              // crown fluff of fur
ell(455, 282, 46, 34, C.gold); ell(560, 280, 44, 32, C.gold);
ell(500, 478, 104, 78, C.cream, 0, 5);                       // muzzle
ell(500, 438, 46, 34, C.nose, 0, 4);                         // nose
ell(484, 426, 15, 9, C.white, -0.4);                         // nose shine
capsule(500, 468, 492, 492, 5, C.ink);                       // mouth: whistling, obviously
ell(476, 508, 20, 17, C.ink, 0, 3);                          // little "o" of innocence
ell(476, 508, 11, 9, C.tongue);
capsule(512, 492, 548, 482, 5, C.ink);                       // smug cheek line
// musical notes drifting from the whistle — nothing to see here
for (const [nx, ny, ns] of [[252, 462, 1.15], [198, 396, 0.85], [262, 352, 0.65]] as const) {
  ell(nx, ny, 13 * ns, 10 * ns, C.ink, -0.4);
  capsule(nx + 11 * ns, ny - 4, nx + 11 * ns, ny - 44 * ns, 4 * ns, C.ink);
  poly([[nx + 11 * ns, ny - 44 * ns], [nx + 34 * ns, ny - 34 * ns],
        [nx + 34 * ns, ny - 16 * ns], [nx + 11 * ns, ny - 26 * ns]], C.ink);
}
ell(408, 472, 30, 18, C.pink); ell(600, 462, 30, 18, C.pink); // blush

// eyes: huge, glossy, looking anywhere but at you (up and to the left)
for (const ex of [440, 572]) {
  ell(ex, 382, 37, 44, C.white, 0, 5);
  ell(ex - 18, 364, 18, 22, C.ink);                          // pupils: far up-left, away
  ell(ex - 24, 354, 7, 9, C.white); ell(ex - 11, 374, 4, 5, C.white);
}
// brows raised in high, blameless arcs
for (let i = 0; i < 8; i++) {
  const t0 = i / 8, t1 = (i + 1) / 8;
  capsule(400 + t0 * 72, 322 - Math.sin(t0 * Math.PI) * 20,
          400 + t1 * 72, 322 - Math.sin(t1 * Math.PI) * 20, 8, C.goldDeep);
  capsule(536 + t0 * 74, 318 - Math.sin(t0 * Math.PI) * 20,
          536 + t1 * 74, 318 - Math.sin(t1 * Math.PI) * 20, 8, C.goldDeep);
}

// crooked halo: the finishing touch of the performance
shape(340, 130, 690, 260, (x, y) => {
  const dx = x - 512, dy = y - 195, cs = Math.cos(-0.14), sn = Math.sin(-0.14);
  const u = (dx * cs + dy * sn) / 128, v = (-dx * sn + dy * cs) / 34;
  return Math.abs(Math.hypot(u, v) - 1) * 34 - 11;
}, C.halo);
shape(340, 130, 690, 260, (x, y) => {
  const dx = x - 512, dy = y - 195, cs = Math.cos(-0.14), sn = Math.sin(-0.14);
  const u = (dx * cs + dy * sn) / 128, v = (-dx * sn + dy * cs) / 34;
  return Math.abs(Math.hypot(u, v) - 1) * 34 - 4;
}, [255, 232, 150] as Col);

// the evidence he forgot: fluff on head, nose, and one ear
fluff(585, 262, 40, 6); fluff(545, 432, 24, 5); fluff(360, 500, 30, 5);
fluff(468, 845, 30, 5); fluff(620, 700, 34, 5);               // on paw + chest
// a few heroic sparkles around the halo
for (const [sx, sy, sr] of [[330, 180, 20], [700, 160, 16], [655, 250, 12]] as const) {
  poly([[sx, sy - sr], [sx + sr * 0.28, sy - sr * 0.28], [sx + sr, sy],
        [sx + sr * 0.28, sy + sr * 0.28], [sx, sy + sr], [sx - sr * 0.28, sy + sr * 0.28],
        [sx - sr, sy], [sx - sr * 0.28, sy - sr * 0.28]], C.halo);
}

// ---------- PNG encode ----------
const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf: Buffer): number {
  let c = -1;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);
const out = process.env.OUTPUT ?? "/output/entry.png";
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} ${W}x${H} ${png.length} bytes`);

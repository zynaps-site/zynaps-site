// A QR code of a short text (bytes, correction level M, versions 1 to 10, ISO/IEC 18004), made on this page:
// the text is the secret of an authenticator and goes nowhere. Gives rows of true for dark.
const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const ALIGN = [0, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const EXP = [1];
for (let i = 1; i < 255; i++) EXP[i] = (EXP[i - 1] << 1) ^ (EXP[i - 1] & 128 ? 285 : 0);
const times = (a, b) => (a && b ? EXP[(EXP.indexOf(a) + EXP.indexOf(b)) % 255] : 0);

function correction(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = [...g, 0];
    g.forEach((c, k) => { next[k + 1] ^= times(c, EXP[i]); });
    g = next;
  }
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const lead = rest[i];
    if (lead) g.forEach((c, k) => { rest[i + k] ^= times(c, lead); });
  }
  return rest.slice(data.length);
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function penalty(m) {
  const n = m.length;
  let score = 0, dark = 0;
  for (const lines of [m, m.map((_, i) => m.map((row) => row[i]))])
    for (const line of lines) {
      for (let i = 0, run = 1; i < n; i++, run++)
        if (i + 1 === n || line[i + 1] !== line[i]) { if (run >= 5) score += run - 2; run = 0; }
      const s = line.map(Number).join('');
      for (let i = 0; i + 11 <= n; i++) if (['10111010000', '00001011101'].includes(s.slice(i, i + 11))) score += 40;
    }
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      dark += m[r][c];
      if (r + 1 < n && c + 1 < n && m[r][c] === m[r][c + 1] && m[r][c] === m[r + 1][c] && m[r][c] === m[r + 1][c + 1]) score += 3;
    }
  return score + 10 * Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5);
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  let version = 1, words = 0;
  for (; ; version++) {
    if (version > 10) throw new RangeError('Too long for this QR code');
    const side = ALIGN[version].length;
    const modules = (16 * version + 128) * version + 64 - (side ? (25 * side - 10) * side - 55 : 0) - (version > 6 ? 36 : 0);
    words = Math.floor(modules / 8);
    if (bytes.length + (version > 9 ? 3 : 2) <= words - EC[version] * BLOCKS[version]) break;
  }
  const room = words - EC[version] * BLOCKS[version];
  let bits = '0100' + bytes.length.toString(2).padStart(version > 9 ? 16 : 8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length));
  bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let pad = 236; data.length < room; pad ^= 253) data.push(pad);

  const count = BLOCKS[version], short = Math.floor(room / count), long = room % count;
  const blocks = [];
  for (let i = 0, at = 0; i < count; i++) {
    const size = short + (i >= count - long ? 1 : 0);
    blocks.push(data.slice(at, (at += size)));
  }
  const checks = blocks.map((b) => correction(b, EC[version]));
  const stream = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) stream.push(b[i]);
  for (let i = 0; i < EC[version]; i++) for (const c of checks) stream.push(c[i]);

  const n = version * 4 + 17;
  const grid = Array.from({ length: n }, () => Array(n).fill(null));
  const put = (r, c, on) => { if (r >= 0 && c >= 0 && r < n && c < n) grid[r][c] = on; };
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]])
    for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); put(r + y, c + x, d !== 2 && d !== 4); }
  for (const r of ALIGN[version]) for (const c of ALIGN[version])
    if (!((r === 6 && c === 6) || (r === 6 && c === n - 7) || (r === n - 7 && c === 6)))
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(r + y, c + x, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  for (let i = 8; i < n - 8; i++) { grid[6][i] ??= i % 2 === 0; grid[i][6] ??= i % 2 === 0; }

  const format = (mask, m) => {
    let rest = mask << 10;   // level M is 00
    for (let i = 14; i >= 10; i--) if ((rest >> i) & 1) rest ^= 1335 << (i - 10);
    const f = ((mask << 10) | rest) ^ 21522, bit = (i) => ((f >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      m[i < 6 ? i : i < 8 ? i + 1 : n - 15 + i][8] = bit(i);
      m[8][i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i] = bit(i);
    }
    m[n - 8][8] = true;
  };
  format(0, grid);
  if (version > 6) {
    let rest = version << 12;
    for (let i = 17; i >= 12; i--) if ((rest >> i) & 1) rest ^= 7973 << (i - 12);
    const v = (version << 12) | rest;
    for (let i = 0; i < 18; i++) {
      const on = ((v >> i) & 1) === 1, a = n - 11 + (i % 3), b = Math.floor(i / 3);
      grid[a][b] = on;
      grid[b][a] = on;
    }
  }

  const free = grid.map((row) => row.map((v) => v === null));
  let at = 0;
  for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right--;
    for (let i = 0; i < n; i++) for (const c of [right, right - 1]) {
      const r = up ? n - 1 - i : i;
      if (free[r][c]) { grid[r][c] = ((stream[at >> 3] >> (7 - (at & 7))) & 1) === 1; at++; }
    }
  }
  let best = null, least = Infinity;
  MASKS.forEach((on, mask) => {
    const m = grid.map((row, r) => row.map((v, c) => (free[r][c] && on(r, c) ? !v : v)));
    format(mask, m);
    const p = penalty(m);
    if (p < least) { least = p; best = m; }
  });
  return best;
}

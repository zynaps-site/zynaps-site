'use strict';

// The newest release: its version on the page, and its installer behind every download link. Without an
// answer the links lead to the release's own page.
const REPO = 'zynaps-site/SynapseBrowser-releases';
fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
  .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
  .then((release) => {
    const setup = release.assets.find((a) => /^Synapse-Setup-[\d.]+\.exe$/.test(a.name));
    for (const el of document.querySelectorAll('[data-version]')) el.textContent = release.tag_name.replace(/^v/, '');
    if (!setup) return;
    for (const a of document.querySelectorAll('a[data-download]')) a.href = setup.browser_download_url;
    const sum = document.querySelector('[data-sum]');
    if (sum && /^sha256:/.test(setup.digest || '')) {
      sum.querySelector('code:last-child').textContent = setup.digest.slice(7);
      sum.hidden = false;
    }
  })
  .catch(() => {});

// Synapse's wave: a sheet of threads along a curve that turns over on its way, as on its New Tab. Each kind
// is the curve's four points, in parts of the canvas, its half width in px, how far it turns, and its threads.
const WAVES = {
  hero: { at: [[-0.05, 1.02], [0.3, 0.86], [0.55, 0.36], [1.04, 0.12]], half: 190, turn: 4.2, threads: 34 },
  card: { at: [[-0.05, 0.12], [0.3, 0.62], [0.6, 0.62], [1.05, 0.4]], half: 70, turn: 3.4, threads: 14 },
  wide: { at: [[-0.05, 0.7], [0.3, 0.2], [0.7, 0.95], [1.05, 0.35]], half: 90, turn: 5, threads: 16 },
  dark: { at: [[0.2, 1.1], [0.5, 0.9], [0.7, 0.3], [1.05, 0]], half: 170, turn: 4.4, threads: 26 },
  end: { at: [[0.45, 1.3], [0.65, 0.8], [0.8, 0.5], [1.05, -0.2]], half: 120, turn: 3, threads: 16 },
};
const STEPS = 56;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

function draw(canvas, wave, time) {
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const c = canvas.getContext('2d');
  c.setTransform(scale, 0, 0, scale, 0, 0);
  c.clearRect(0, 0, w, h);
  const color = c.createLinearGradient(0, 0, w, 0);
  color.addColorStop(0, '#9bd93c00');
  color.addColorStop(0.12, '#8fd645');
  color.addColorStop(0.45, '#2fd08a');
  color.addColorStop(0.85, '#12b3a0');
  color.addColorStop(1, '#12b3a000');
  c.strokeStyle = color;
  c.lineWidth = 1;
  const [p0, p1, p2, p3] = wave.at;
  const drift = Math.sin(time / 5200) * 0.03;
  const line = [];
  for (let i = 0; i <= STEPS; i++) {
    const t = i / STEPS, m = 1 - t;
    const bend = (k, d) => m * m * m * p0[k] + 3 * m * m * t * (p1[k] + d) + 3 * m * t * t * (p2[k] - d) + t * t * t * p3[k];
    const slope = (k) => 3 * m * m * (p1[k] - p0[k]) + 6 * m * t * (p2[k] - p1[k]) + 3 * t * t * (p3[k] - p2[k]);
    const dx = slope(0) * w, dy = slope(1) * h, length = Math.hypot(dx, dy) || 1;
    const angle = 0.5 + t * wave.turn + time / 9000;
    line.push([bend(0, 0) * w, bend(1, drift) * h, -dy / length, dx / length, Math.cos(angle), Math.sin(angle)]);
  }
  const half = wave.half * Math.min(1, 0.45 + w / 1800);
  for (let k = 0; k < wave.threads; k++) {
    const s = (2 * k) / (wave.threads - 1) - 1;
    c.globalAlpha = 0.35 + 0.5 * Math.abs(s);
    c.beginPath();
    for (const [x, y, nx, ny, cos, sin] of line) {
      const off = half * (s * cos + 0.35 * s * s * sin);
      c.lineTo(x + nx * off, y + ny * off);
    }
    c.stroke();
  }
}

// They move slowly, only while they are seen, and not for those who asked for no motion.
const seen = new Set();
let running = false, last = 0;
function frame(now) {
  if (now - last > 32) {
    last = now;
    for (const canvas of seen) draw(canvas, WAVES[canvas.dataset.wave], now);
  }
  running = seen.size > 0 && !still;
  if (running) requestAnimationFrame(frame);
}
function start() {
  if (!running && seen.size > 0) {
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  }
}
const watch = new IntersectionObserver((entries) => {
  for (const e of entries) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
  start();
});
for (const canvas of document.querySelectorAll('canvas[data-wave]')) watch.observe(canvas);
addEventListener('resize', start);

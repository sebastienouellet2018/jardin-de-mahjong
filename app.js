import { Game, LEVEL_COUNT, LEVEL_NAMES, formatDuration } from './game.js';
import { TileArt } from './tile-art.js';
import { SoundEngine } from './sound.js';

const LAYER_COLORS = ['#28664b', '#246cb2', '#a64d18', '#7946a5', '#a52f59'];
const STORAGE_KEY = 'jardin_mahjong_pwa_v1';

const art = new TileArt();
const sound = new SoundEngine();

// Persistent state
const prefs = loadPrefs();
let game = restoreGame() || new Game(Math.min(LEVEL_COUNT - 1, Math.max(0, prefs.lastLevel || 0)));
let selected = -1;
let highlight = null;
let dialogOpen = false;
let timerActive = false;
let timerStartedAt = 0;

// Break timer state (persists across levels during a work break)
let breakLimitMinutes = null;
let breakRemainingSeconds = null;
let timeUpOpen = false;

// DOM refs
const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const elLevelTitle = document.getElementById('level-title');
const elClock = document.getElementById('clock');
const elBreakPill = document.getElementById('break-pill');
const elStats = document.getElementById('stats');
const elLegend = document.getElementById('legend');
const elMessage = document.getElementById('message');
const btnHint = document.getElementById('btn-hint');
const btnUndo = document.getElementById('btn-undo');
const btnShuffle = document.getElementById('btn-shuffle');
const btnOptions = document.getElementById('btn-options');
const btnLevels = document.getElementById('btn-levels');
const btnRules = document.getElementById('btn-rules');
const btnSound = document.getElementById('btn-sound');
const btnZoomOut = document.getElementById('btn-zoom-out');
const btnZoomIn = document.getElementById('btn-zoom-in');
const btnZoomReset = document.getElementById('btn-zoom-reset');
const modalBackdrop = document.getElementById('modal-backdrop');
const modalTitle = document.getElementById('modal-title');
const modalBody = document.getElementById('modal-body');
const modalActions = document.getElementById('modal-actions');

sound.enabled = prefs.sound !== false;
updateSoundButton();

// Felt procedural pattern (same subtle grain as MahjongBoard.java)
const feltPattern = (() => {
  const t = document.createElement('canvas');
  t.width = 96;
  t.height = 96;
  const tc = t.getContext('2d');
  const img = tc.createImageData(96, 96);
  let s = 42;
  for (let i = 0; i < img.data.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = (s % 9) - 4;
    img.data[i] = 24 + n;
    img.data[i + 1] = 82 + n;
    img.data[i + 2] = 61 + n;
    img.data[i + 3] = 255;
  }
  tc.putImageData(img, 0, 0);
  return ctx.createPattern(t, 'repeat');
})();

// Canvas board geometry & zoom/pan state
let cssW = 300;
let cssH = 300;
let dpr = 1;
let unit = 40;
let zoom = 1;
let panX = 0;
let panY = 0;
let bounds = [];
let drawOrder = [];
let fading = null;
let fadeStarted = 0;

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;
  const nextW = rect.width;
  const nextH = rect.height;
  const nextDpr = Math.min(window.devicePixelRatio || 1, 3);
  if (Math.abs(nextW - cssW) < 0.5 && Math.abs(nextH - cssH) < 0.5 && nextDpr === dpr) return;
  cssW = nextW;
  cssH = nextH;
  dpr = nextDpr;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  clampPan();
  drawBoard();
}

function clampPan() {
  const mx = (cssW * (zoom - 1)) / 2;
  const my = (cssH * (zoom - 1)) / 2;
  panX = Math.max(-mx, Math.min(mx, panX));
  panY = Math.max(-my, Math.min(my, panY));
}

function resetZoom() {
  zoom = 1;
  panX = 0;
  panY = 0;
  btnZoomReset.textContent = '100 %';
  drawBoard();
}

function zoomBy(factor, focusX = cssW / 2, focusY = cssH / 2) {
  const old = zoom;
  zoom = Math.max(1, Math.min(3.5, zoom * factor));
  const ratio = zoom / old;
  panX = focusX - cssW / 2 - (focusX - cssW / 2 - panX) * ratio;
  panY = focusY - cssH / 2 - (focusY - cssH / 2 - panY) * ratio;
  clampPan();
  btnZoomReset.textContent = `${Math.round(zoom * 100)} %`;
  drawBoard();
}

function revealTile(i) {
  if (bounds[i] && zoom > 1) {
    const r = bounds[i];
    panX = -((r.x + r.w / 2) - cssW / 2) * zoom;
    panY = -((r.y + r.h / 2) - cssH / 2) * zoom;
    clampPan();
  }
}

function computeGeometry() {
  bounds = new Array(game.tiles.length);
  drawOrder = [];
  let minX = 1000, minY = 1000, maxX = -1000, maxY = -1000;
  for (let i = 0; i < game.tiles.length; i++) {
    const t = game.tiles[i];
    const x = t.x * 0.5 - t.z * 0.09;
    const y = t.y * 0.64 - t.z * 0.12;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + 0.98);
    maxY = Math.max(maxY, y + 1.34);
    drawOrder.push(i);
  }
  const ww = maxX - minX;
  const hh = maxY - minY;
  unit = Math.min((cssW - 16) / ww, (cssH - 18) / hh);
  const ox = (cssW - ww * unit) / 2 - minX * unit;
  const oy = (cssH - hh * unit) / 2 - minY * unit;
  for (let i = 0; i < game.tiles.length; i++) {
    const t = game.tiles[i];
    bounds[i] = {
      x: ox + (t.x * 0.5 - t.z * 0.09) * unit,
      y: oy + (t.y * 0.64 - t.z * 0.12) * unit,
      w: unit * 0.98,
      h: unit * 1.25
    };
  }
  drawOrder.sort((a, b) => {
    const ta = game.tiles[a];
    const tb = game.tiles[b];
    if (ta.z !== tb.z) return ta.z - tb.z;
    if (ta.y !== tb.y) return ta.y - tb.y;
    return ta.x - tb.x;
  });
}

function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawDecorations(c) {
  c.save();
  c.strokeStyle = 'rgba(126, 172, 131, 0.22)';
  c.lineWidth = 1;
  for (let side = 0; side < 4; side++) {
    c.save();
    c.translate(side % 2 === 0 ? 9 : cssW - 9, side < 2 ? 9 : cssH - 9);
    c.scale(side % 2 === 0 ? 1 : -1, side < 2 ? 1 : -1);
    c.beginPath();
    c.moveTo(0, 40);
    c.lineTo(0, 0);
    c.lineTo(40, 0);
    c.stroke();
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      c.ellipse(8.5 + j * 5, 9.5, 3.5, 4.5, 0, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

function drawTile(c, i, alpha, removing) {
  const t = game.tiles[i];
  const r = bounds[i];
  const radius = unit * 0.075;
  const isSelected = i === selected;
  const isHinted = highlight && (highlight[0] === i || highlight[1] === i);

  c.save();
  c.globalAlpha = alpha;

  // Drop shadow + dark jade base
  c.save();
  c.shadowColor = 'rgba(9, 25, 19, 0.58)';
  c.shadowBlur = unit * 0.09;
  c.shadowOffsetX = unit * 0.02;
  c.shadowOffsetY = unit * 0.065;
  roundRectPath(c, r.x, r.y + unit * 0.08, r.w, r.h + unit * 0.02, radius);
  c.fillStyle = '#0b392a';
  c.fill();
  c.restore();

  // Middle ivory bevel edge
  roundRectPath(c, r.x, r.y + unit * 0.045, r.w, r.h + unit * 0.01, radius);
  c.fillStyle = '#c8b98c';
  c.fill();

  // Top face ivory fill
  roundRectPath(c, r.x, r.y, r.w, r.h, radius);
  c.fillStyle = isSelected || isHinted ? '#ffe5a1' : '#fff8e6';
  c.fill();

  // Subtle ceramic top sheen
  const grad = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  grad.addColorStop(0, 'rgba(255,255,255,0.27)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(178,155,98,0.10)');
  c.fillStyle = grad;
  c.fill();

  // Layer-colored inner border
  const layerColor = LAYER_COLORS[t.z % LAYER_COLORS.length];
  roundRectPath(c, r.x + unit * 0.025, r.y + unit * 0.025, r.w - unit * 0.05, r.h - unit * 0.05, radius * 0.8);
  c.strokeStyle = layerColor;
  c.lineWidth = unit * 0.035;
  c.stroke();

  // Tile artwork
  const faceImg = art.get(t.type);
  c.drawImage(faceImg, r.x + unit * 0.10, r.y + unit * 0.16, r.w - unit * 0.20, r.h - unit * 0.23);

  // Optional blocked-tile dimming (Assist mode)
  if (prefs.assist && !game.free(i) && !removing) {
    roundRectPath(c, r.x, r.y, r.w, r.h, radius);
    c.fillStyle = 'rgba(4, 33, 22, 0.28)';
    c.fill();
  }

  // Numbered layer badge (1..5)
  const bx = r.x + unit * 0.035;
  const by = r.y + unit * 0.035;
  const bw = unit * 0.225;
  const bh = unit * 0.23;
  roundRectPath(c, bx, by, bw, bh, unit * 0.035);
  c.fillStyle = layerColor;
  c.fill();
  c.fillStyle = '#ffffff';
  c.font = `700 ${Math.max(8, unit * 0.175)}px -apple-system, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(String(t.z + 1), bx + bw / 2, by + bh / 2 + 0.5);

  // Golden highlight + white corner accents when selected or hinted
  if (isSelected || isHinted) {
    roundRectPath(c, r.x, r.y, r.w, r.h, radius);
    c.strokeStyle = '#e1c07e';
    c.lineWidth = unit * 0.048;
    c.stroke();

    const inset = unit * 0.075;
    const len = unit * 0.16;
    c.beginPath();
    c.moveTo(r.x + inset, r.y + inset + len);
    c.lineTo(r.x + inset, r.y + inset);
    c.lineTo(r.x + inset + len, r.y + inset);
    c.moveTo(r.x + r.w - inset - len, r.y + r.h - inset);
    c.lineTo(r.x + r.w - inset, r.y + r.h - inset);
    c.lineTo(r.x + r.w - inset, r.y + r.h - inset - len);
    c.strokeStyle = '#ffffff';
    c.lineWidth = unit * 0.035;
    c.stroke();
  }

  c.restore();
}

function drawBoard() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Felt texture + subtle vignette
  ctx.fillStyle = feltPattern || '#18523d';
  ctx.fillRect(0, 0, cssW, cssH);
  const rad = ctx.createRadialGradient(cssW * 0.5, cssH * 0.42, 0, cssW * 0.5, cssH * 0.42, Math.max(cssW, cssH) * 0.72);
  rad.addColorStop(0, 'rgba(33, 64, 48, 0)');
  rad.addColorStop(1, 'rgba(5, 29, 24, 0.46)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, cssW, cssH);

  drawDecorations(ctx);
  computeGeometry();

  ctx.save();
  ctx.translate(cssW / 2 + panX, cssH / 2 + panY);
  ctx.scale(zoom, zoom);
  ctx.translate(-cssW / 2, -cssH / 2);

  for (const i of drawOrder) {
    if (!game.tiles[i].removed) drawTile(ctx, i, 1, false);
  }

  if (fading) {
    const age = (performance.now() - fadeStarted) / 320;
    if (age < 1) {
      for (const i of fading) {
        const r = bounds[i];
        const s = 1 - age * 0.15;
        ctx.save();
        ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
        ctx.scale(s, s);
        ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
        drawTile(ctx, i, 1 - age, true);
        ctx.restore();
      }
      requestAnimationFrame(drawBoard);
    } else {
      fading = null;
    }
  }

  ctx.restore();

  if (game.remaining() === 0) {
    ctx.fillStyle = '#fff4db';
    ctx.font = '26px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Le plateau est à vous', cssW / 2, cssH / 2);
  }
}

// --- Multi-touch iPhone/iPad (native Touch Events) + Desktop Mouse gestures ---
// Using e.touches directly on iOS Safari avoids PointerEvent/setPointerCapture phantom-pointer bugs.
let touchGestureMode = 'none'; // 'none' | 'tap_or_pan' | 'pinch'
let touchStartX = 0;
let touchStartY = 0;
let touchLastX = 0;
let touchLastY = 0;
let touchMoved = false;
let lastPinchDist = 0;
let lastEmptyTapTime = 0;
let lastEmptyTapX = 0;
let lastEmptyTapY = 0;
let ignoreMouseUntil = 0;

function clientToCanvas(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: ((clientX - rect.left) / rect.width) * cssW,
    y: ((clientY - rect.top) / rect.height) * cssH
  };
}

function hitTestTile(sx, sy) {
  const x = (sx - cssW / 2 - panX) / zoom + cssW / 2;
  const y = (sy - cssH / 2 - panY) / zoom + cssH / 2;

  // 1. Exact top-most visual hit (includes subtle bottom bevel so taps near tile bottom feel natural)
  const bevelPad = unit * 0.06;
  for (let j = drawOrder.length - 1; j >= 0; j--) {
    const i = drawOrder[j];
    const r = bounds[i];
    if (!game.tiles[i].removed && r &&
        x >= r.x && x <= r.x + r.w &&
        y >= r.y && y <= r.y + r.h + bevelPad) {
      return i;
    }
  }

  // 2. Small fingertip forgiveness radius for compact iPhone layouts (prefers free tiles)
  const pad = Math.min(unit * 0.14, 7);
  let fallback = -1;
  for (let j = drawOrder.length - 1; j >= 0; j--) {
    const i = drawOrder[j];
    const r = bounds[i];
    if (!game.tiles[i].removed && r &&
        x >= r.x - pad && x <= r.x + r.w + pad &&
        y >= r.y - pad && y <= r.y + r.h + bevelPad + pad) {
      if (game.free(i)) return i;
      if (fallback < 0) fallback = i;
    }
  }
  return fallback;
}

function handleTapAt(sx, sy) {
  sound.unlock();
  const hit = hitTestTile(sx, sy);
  if (hit >= 0) {
    lastEmptyTapTime = 0;
    tapTile(hit);
    return;
  }
  // Double-tap on empty felt resets zoom (never swallows rapid taps on two Mahjong tiles!)
  const now = performance.now();
  if (zoom > 1.02 && now - lastEmptyTapTime < 350 && Math.hypot(sx - lastEmptyTapX, sy - lastEmptyTapY) < 36) {
    lastEmptyTapTime = 0;
    resetZoom();
  } else {
    lastEmptyTapTime = now;
    lastEmptyTapX = sx;
    lastEmptyTapY = sy;
  }
}

canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  ignoreMouseUntil = performance.now() + 800;
  sound.unlock();

  if (e.touches.length === 1) {
    const p = clientToCanvas(e.touches[0].clientX, e.touches[0].clientY);
    touchGestureMode = 'tap_or_pan';
    touchStartX = p.x;
    touchStartY = p.y;
    touchLastX = p.x;
    touchLastY = p.y;
    touchMoved = false;
  } else if (e.touches.length >= 2) {
    touchGestureMode = 'pinch';
    touchMoved = true;
    const a = clientToCanvas(e.touches[0].clientX, e.touches[0].clientY);
    const b = clientToCanvas(e.touches[1].clientX, e.touches[1].clientY);
    lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
  }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  if (e.touches.length >= 2) {
    touchGestureMode = 'pinch';
    touchMoved = true;
    const a = clientToCanvas(e.touches[0].clientX, e.touches[0].clientY);
    const b = clientToCanvas(e.touches[1].clientX, e.touches[1].clientY);
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (lastPinchDist > 4) {
      zoomBy(dist / lastPinchDist, (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
    lastPinchDist = dist;
  } else if (e.touches.length === 1 && touchGestureMode === 'tap_or_pan') {
    const p = clientToCanvas(e.touches[0].clientX, e.touches[0].clientY);
    // When not zoomed (zoom == 1), panning does nothing — allow natural finger wiggle without cancelling taps!
    const threshold = zoom > 1.02 ? 12 : 28;
    if (Math.hypot(p.x - touchStartX, p.y - touchStartY) > threshold) {
      touchMoved = true;
    }
    if (touchMoved && zoom > 1.02) {
      panX += p.x - touchLastX;
      panY += p.y - touchLastY;
      clampPan();
      drawBoard();
    }
    touchLastX = p.x;
    touchLastY = p.y;
  }
}, { passive: false });

canvas.addEventListener('touchend', e => {
  e.preventDefault();
  ignoreMouseUntil = performance.now() + 800;

  if (e.touches.length === 0) {
    if (touchGestureMode === 'tap_or_pan' && !touchMoved && e.changedTouches.length > 0) {
      const p = clientToCanvas(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
      handleTapAt(p.x, p.y);
    }
    touchGestureMode = 'none';
    touchMoved = false;
    lastPinchDist = 0;
  } else if (e.touches.length === 1) {
    // Dropped from 2-finger pinch to 1 finger: do NOT fire a tap on release
    const p = clientToCanvas(e.touches[0].clientX, e.touches[0].clientY);
    touchLastX = p.x;
    touchLastY = p.y;
    lastPinchDist = 0;
  }
}, { passive: false });

canvas.addEventListener('touchcancel', () => {
  touchGestureMode = 'none';
  touchMoved = false;
  lastPinchDist = 0;
});

// Desktop mouse support (ignored right after touch events to prevent double-firing)
let mouseDown = false;
let mouseStartX = 0;
let mouseStartY = 0;
let mouseLastX = 0;
let mouseLastY = 0;
let mouseDragged = false;

canvas.addEventListener('mousedown', e => {
  if (performance.now() < ignoreMouseUntil || e.button !== 0) return;
  sound.unlock();
  const p = clientToCanvas(e.clientX, e.clientY);
  mouseDown = true;
  mouseStartX = p.x;
  mouseStartY = p.y;
  mouseLastX = p.x;
  mouseLastY = p.y;
  mouseDragged = false;
});

window.addEventListener('mousemove', e => {
  if (!mouseDown) return;
  const p = clientToCanvas(e.clientX, e.clientY);
  if (Math.hypot(p.x - mouseStartX, p.y - mouseStartY) > 8) mouseDragged = true;
  if (mouseDragged && zoom > 1.02) {
    panX += p.x - mouseLastX;
    panY += p.y - mouseLastY;
    clampPan();
    drawBoard();
  }
  mouseLastX = p.x;
  mouseLastY = p.y;
});

window.addEventListener('mouseup', e => {
  if (!mouseDown) return;
  mouseDown = false;
  if (!mouseDragged) {
    const p = clientToCanvas(e.clientX, e.clientY);
    handleTapAt(p.x, p.y);
  }
});

canvas.addEventListener('wheel', e => {
  e.preventDefault();
  const p = clientToCanvas(e.clientX, e.clientY);
  zoomBy(e.deltaY < 0 ? 1.15 : 0.87, p.x, p.y);
}, { passive: false });

// --- Gameplay logic ---
function tapTile(i) {
  if (game.remaining() === 0 || dialogOpen) return;
  if (!game.free(i)) {
    sound.play('blocked');
    refresh('Tuile bloquée : son dessus et au moins un côté doivent être libres.');
    return;
  }
  if (selected === i) {
    selected = -1;
    sound.play('deselect');
    drawBoard();
    return;
  }
  const previous = selected;
  if (selected >= 0 && game.match(selected, i)) {
    fading = [previous, i];
    fadeStarted = performance.now();
    selected = -1;
    highlight = null;
    sound.play(game.remaining() === 0 ? 'victory' : 'match');
    refresh('Paire retirée. Quel étage allez-vous libérer ?');
    saveAll();
    if (game.remaining() === 0) showWinModal();
  } else {
    selected = i;
    sound.play('select');
    refresh('Cherchez la même illustration sur une autre tuile libre.');
  }
}

function startLevel(level) {
  freezeTimer();
  game = new Game(level, Date.now());
  selected = -1;
  highlight = null;
  fading = null;
  resetZoom();
  sound.play('shuffle');
  refresh(null);
  saveAll();
  resumeTimer();
}

function renderLegend() {
  let top = 0;
  for (const t of game.tiles) top = Math.max(top, t.z);
  elLegend.innerHTML = '<span>Étages · bas → haut</span>';
  for (let z = 0; z <= top; z++) {
    const span = document.createElement('span');
    span.className = 'legend-badge';
    span.style.background = LAYER_COLORS[z];
    span.textContent = String(z + 1);
    elLegend.appendChild(span);
  }
}

function refresh(customMessage) {
  renderLegend();
  const lvlNum = String(game.level + 1).padStart(2, '0');
  elLevelTitle.textContent = `${lvlNum} / ${LEVEL_COUNT} · ${LEVEL_NAMES[game.level]}`;
  elStats.textContent = `${game.remaining()} tuiles · ${game.pairCount()} paires libres · ${game.moves} coups`;

  const hintsLeft = Math.max(0, game.hintBudget() - game.hintsUsed);
  const shufflesLeft = Math.max(0, game.shuffleBudget() - game.shufflesUsed);
  btnHint.textContent = `Indice · ${hintsLeft}`;
  btnHint.disabled = !(game.remaining() > 0 && hintsLeft > 0);
  btnUndo.disabled = !(game.remaining() > 0 && game.history.length > 0);
  btnShuffle.textContent = `Mélanger · ${shufflesLeft}`;
  btnShuffle.disabled = !(game.remaining() > 0 && shufflesLeft > 0);

  if (game.remaining() > 0 && game.hint() === null) {
    elMessage.textContent = shufflesLeft > 0
      ? 'Plus de paire libre : annulez un coup ou utilisez un mélange.'
      : 'Plus de paire libre : annulez un coup ou recommencez depuis Options.';
  } else {
    elMessage.textContent = customMessage || 'Choisissez vos paires avec soin : chaque retrait ouvre un autre chemin.';
  }
  updateClocks();
  drawBoard();
}

// --- Timers (Game clock + Break countdown) ---
function currentElapsedMs() {
  return game.elapsed + (timerActive ? performance.now() - timerStartedAt : 0);
}

function freezeTimer() {
  if (timerActive) {
    game.elapsed += performance.now() - timerStartedAt;
    timerActive = false;
  }
}

function resumeTimer() {
  if (!document.hidden && !timerActive && !dialogOpen && game.remaining() > 0) {
    timerStartedAt = performance.now();
    timerActive = true;
  }
}

function updateClocks() {
  elClock.textContent = formatDuration(currentElapsedMs() / 1000);
  if (breakRemainingSeconds !== null) {
    elBreakPill.classList.remove('hidden');
    elBreakPill.classList.toggle('urgent', breakRemainingSeconds <= 60);
    elBreakPill.textContent = `Pause ${formatDuration(breakRemainingSeconds)}`;
  } else {
    elBreakPill.classList.add('hidden');
  }
}

setInterval(() => {
  if (document.hidden || dialogOpen || timeUpOpen) return;
  if (timerActive) updateClocks();
  if (breakRemainingSeconds !== null && game.remaining() > 0) {
    breakRemainingSeconds = Math.max(0, breakRemainingSeconds - 1);
    updateClocks();
    if (breakRemainingSeconds === 0) {
      showTimeUpModal();
    }
  }
}, 1000);

document.addEventListener('visibilitychange', () => {
  sound.onVisibilityChange(document.hidden);
  if (document.hidden) {
    freezeTimer();
    saveAll();
  } else {
    resumeTimer();
  }
});

// --- Modals ---
function openModal(title, bodyContent, actions) {
  freezeTimer();
  dialogOpen = true;
  modalTitle.textContent = title;
  modalBody.innerHTML = '';
  if (typeof bodyContent === 'string') {
    const p = document.createElement('div');
    p.style.whiteSpace = 'pre-line';
    p.textContent = bodyContent;
    modalBody.appendChild(p);
  } else {
    modalBody.appendChild(bodyContent);
  }
  modalActions.innerHTML = '';
  for (const act of actions) {
    const b = document.createElement('button');
    b.className = `btn ${act.gold ? 'btn-gold' : act.coral ? 'btn-coral' : ''}`;
    b.textContent = act.label;
    b.onclick = () => {
      closeModal();
      if (act.onClick) act.onClick();
    };
    modalActions.appendChild(b);
  }
  modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  modalBackdrop.classList.add('hidden');
  dialogOpen = false;
  timeUpOpen = false;
  resumeTimer();
}

function showRulesModal() {
  openModal(
    'La collection impériale',
    '30 plateaux de 96 à 232 tuiles et jusqu’à 5 étages.\n\n' +
    'Chaque étage a sa bordure colorée et son numéro, du bas (1) vers le haut (5). Le contour doré et les coins blancs signalent une sélection ou un indice.\n\n' +
    'Associez deux illustrations identiques libres (aucune tuile au-dessus et au moins un côté gauche ou droit dégagé). Les 42 illustrations sont distinctes, y compris les 8 fleurs/saisons.\n\n' +
    'Pincez pour zoomer, glissez pour déplacer ; touchez deux fois pour réinitialiser la vue.\n\n' +
    'Astuce pause : dans Options, vous pouvez régler un minuteur (10, 15, 30 ou 45 min) pour être averti en fin de pause avec le choix de poursuivre.',
    [{ label: 'Jouer', gold: true }]
  );
}

function showOptionsModal() {
  const wrap = document.createElement('div');

  const assistRow = document.createElement('label');
  assistRow.className = 'option-row';
  assistRow.innerHTML = `<span>Mettre les tuiles libres en évidence</span><input type="checkbox" ${prefs.assist ? 'checked' : ''}>`;
  assistRow.querySelector('input').onchange = e => {
    prefs.assist = e.target.checked;
    saveAll();
    drawBoard();
  };
  wrap.appendChild(assistRow);

  const soundRow = document.createElement('label');
  soundRow.className = 'option-row';
  soundRow.innerHTML = `<span>Effets sonores de mahjong</span><input type="checkbox" ${sound.enabled ? 'checked' : ''}>`;
  soundRow.querySelector('input').onchange = e => {
    sound.enabled = e.target.checked;
    prefs.sound = sound.enabled;
    updateSoundButton();
    if (sound.enabled) sound.play('select');
    saveAll();
  };
  wrap.appendChild(soundRow);

  const breakCard = document.createElement('div');
  breakCard.className = 'option-row';
  breakCard.style.flexDirection = 'column';
  breakCard.style.alignItems = 'stretch';
  const breakLabel = document.createElement('div');
  breakLabel.textContent = breakRemainingSeconds !== null
    ? `Minuteur de pause (reste ${formatDuration(breakRemainingSeconds)})`
    : 'Minuteur de pause (aucune limite)';
  breakCard.appendChild(breakLabel);

  const presets = document.createElement('div');
  presets.className = 'break-presets';
  for (const [label, mins] of [['Off', null], ['10m', 10], ['15m', 15], ['30m', 30], ['45m', 45]]) {
    const b = document.createElement('button');
    b.className = `btn ${breakLimitMinutes === mins ? 'btn-gold' : ''}`;
    b.textContent = label;
    b.onclick = () => {
      breakLimitMinutes = mins;
      breakRemainingSeconds = mins ? mins * 60 : null;
      sound.play('select');
      updateClocks();
      closeModal();
      refresh(mins ? `Minuteur de pause réglé sur ${mins} min.` : 'Minuteur de pause désactivé.');
    };
    presets.appendChild(b);
  }
  breakCard.appendChild(presets);
  wrap.appendChild(breakCard);

  openModal('Votre table de jeu', wrap, [
    { label: 'Vue initiale', onClick: () => resetZoom() },
    { label: 'Recommencer', onClick: () => confirmNewGame(game.level) },
    { label: 'Revenir', gold: true }
  ]);
}

function showLevelsModal() {
  const list = document.createElement('div');
  list.className = 'level-list';
  for (let i = 0; i < LEVEL_COUNT; i++) {
    const locked = i > prefs.unlocked;
    const stars = prefs.stars[i] || 0;
    const btn = document.createElement('button');
    btn.className = `level-item ${locked ? 'locked' : ''} ${i === game.level ? 'current' : ''}`;
    const num = String(i + 1).padStart(2, '0');
    const starText = stars > 0 ? (stars === 3 ? '★★★' : stars === 2 ? '★★☆' : '★☆☆') : '';
    btn.innerHTML = `<span>${locked ? '🔒 ' : `${num} · `}${LEVEL_NAMES[i]}</span><span class="level-stars">${starText}</span>`;
    btn.onclick = () => {
      if (locked) {
        sound.play('blocked');
        elMessage.textContent = 'Terminez le plateau précédent pour débloquer celui-ci.';
        return;
      }
      closeModal();
      confirmNewGame(i);
    };
    list.appendChild(btn);
  }
  openModal('Les 30 plateaux', list, [{ label: 'Revenir', gold: true }]);
}

function confirmNewGame(level) {
  openModal(
    'Commencer une nouvelle partie ?',
    'Le plateau en cours sera remplacé. Vos niveaux débloqués et vos étoiles seront conservés.',
    [
      { label: 'Garder ma partie' },
      { label: 'Commencer', gold: true, onClick: () => startLevel(level) }
    ]
  );
}

function showWinModal() {
  freezeTimer();
  const stars = game.stars();
  prefs.unlocked = Math.max(prefs.unlocked, Math.min(LEVEL_COUNT - 1, game.level + 1));
  prefs.stars[game.level] = Math.max(stars, prefs.stars[game.level] || 0);
  saveAll();
  const starStr = stars === 3 ? '★ ★ ★' : stars === 2 ? '★ ★ ☆' : '★ ☆ ☆';
  const actions = [
    { label: 'Admirer' },
    { label: 'Rejouer', onClick: () => startLevel(game.level) }
  ];
  if (game.level < LEVEL_COUNT - 1) {
    actions.push({ label: 'Plateau suivant', gold: true, onClick: () => startLevel(game.level + 1) });
  } else {
    actions.push({ label: 'Les plateaux', gold: true, onClick: () => showLevelsModal() });
  }
  openModal(
    `${starStr}\nPlateau terminé !`,
    `${LEVEL_NAMES[game.level]}\n${elClock.textContent} · ${game.moves} coups\n\n` +
    (game.level === LEVEL_COUNT - 1 ? 'Vous avez maîtrisé les 30 plateaux. Bravo !' : 'Un nouveau plateau vous attend.'),
    actions
  );
}

function showTimeUpModal() {
  timeUpOpen = true;
  sound.play('timeup');
  openModal(
    'Temps de pause écoulé !',
    `Votre limite de ${breakLimitMinutes} min est atteinte.\n` +
    `Partie en cours : ${formatDuration(currentElapsedMs() / 1000)} · ${game.remaining()} tuiles restantes.`,
    [
      {
        label: '+5 min',
        onClick: () => {
          breakLimitMinutes = (breakLimitMinutes || 0) + 5;
          breakRemainingSeconds = 5 * 60;
          updateClocks();
          refresh('+5 min ajoutées au minuteur de pause.');
        }
      },
      {
        label: 'Poursuivre la partie',
        gold: true,
        onClick: () => {
          breakLimitMinutes = null;
          breakRemainingSeconds = null;
          updateClocks();
          refresh('Partie poursuivie (sans limite de temps).');
        }
      }
    ]
  );
}

// --- Persistence ---
function loadPrefs() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      unlocked: Number(raw.unlocked) || 0,
      lastLevel: Number(raw.lastLevel) || 0,
      assist: Boolean(raw.assist),
      sound: raw.sound !== false,
      introSeen: Boolean(raw.introSeen),
      stars: raw.stars && typeof raw.stars === 'object' ? raw.stars : {},
      savedGame: raw.savedGame || null
    };
  } catch {
    return { unlocked: 0, lastLevel: 0, assist: false, sound: true, introSeen: false, stars: {}, savedGame: null };
  }
}

function restoreGame() {
  return Game.restore(prefs.savedGame);
}

function saveAll() {
  try {
    prefs.lastLevel = game.level;
    prefs.savedGame = game.serialize(Math.round(currentElapsedMs()));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function updateSoundButton() {
  btnSound.textContent = sound.enabled ? '🔊' : '🔇';
}

// --- Button bindings ---
btnHint.onclick = () => {
  sound.unlock();
  if (game.hintsUsed >= game.hintBudget()) return;
  const p = game.hint();
  if (!p) { refresh(null); return; }
  game.hintsUsed++;
  selected = -1;
  highlight = p;
  revealTile(p[0]);
  sound.play('hint');
  refresh('Les deux tuiles dorées forment une paire. Vérifiez ce qu’elle libère.');
  saveAll();
};

btnUndo.onclick = () => {
  sound.unlock();
  if (game.undo()) {
    selected = -1;
    highlight = null;
    fading = null;
    sound.play('undo');
    refresh('La dernière paire a été remise en place.');
    saveAll();
  }
};

btnShuffle.onclick = () => {
  sound.unlock();
  if (game.shufflesUsed >= game.shuffleBudget()) return;
  openModal(
    'Redistribuer les tuiles ?',
    'Un mélange sera utilisé. Les tuiles restantes auront une solution et l’historique d’annulation sera effacé.',
    [
      { label: 'Revenir' },
      {
        label: 'Mélanger',
        gold: true,
        onClick: () => {
          game.redeal(Date.now());
          game.shufflesUsed++;
          selected = -1;
          highlight = null;
          resetZoom();
          sound.play('shuffle');
          refresh('Une nouvelle distribution. Observez les recouvrements avant de jouer.');
          saveAll();
        }
      }
    ]
  );
};

btnOptions.onclick = () => { sound.unlock(); showOptionsModal(); };
btnLevels.onclick = () => { sound.unlock(); showLevelsModal(); };
btnRules.onclick = () => { sound.unlock(); showRulesModal(); };
btnSound.onclick = () => {
  sound.enabled = !sound.enabled;
  prefs.sound = sound.enabled;
  updateSoundButton();
  if (sound.enabled) sound.play('select');
  saveAll();
};
btnZoomOut.onclick = () => zoomBy(0.8);
btnZoomIn.onclick = () => zoomBy(1.25);
btnZoomReset.onclick = () => resetZoom();
elBreakPill.onclick = () => showOptionsModal();

window.addEventListener('resize', resizeCanvas);
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 150));
if (typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => resizeCanvas()).observe(canvas.parentElement);
}
refresh(null);
resizeCanvas();
requestAnimationFrame(resizeCanvas);
resumeTimer();

if (!prefs.introSeen) {
  prefs.introSeen = true;
  saveAll();
  showRulesModal();
}

// Register Service Worker for full offline iOS PWA capability
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

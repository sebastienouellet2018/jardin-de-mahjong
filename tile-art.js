// Exact HTML5 Canvas 2D port of TileArt.java — 42 original resolution-independent
// traditional Mahjong illustrations rasterized once onto offscreen HiDPI canvases.

const RED = 'rgb(173,38,36)';
const BLUE = 'rgb(31,66,123)';
const GREEN = 'rgb(23,102,72)';
const GOLD = 'rgb(180,133,55)';
const BRUSH_FONT = 'Georgia, "Times New Roman", "Songti SC", "PingFang SC", serif';

export class TileArt {
  constructor() {
    this.cache = new Array(42).fill(null);
  }

  get(type) {
    if (!this.cache[type]) {
      const canvas = document.createElement('canvas');
      canvas.width = 288;
      canvas.height = 384;
      const ctx = canvas.getContext('2d');
      ctx.scale(3, 3);
      this._draw(ctx, type);
      this.cache[type] = canvas;
    }
    return this.cache[type];
  }

  _line(c, x, y, xx, yy, color, width) {
    c.beginPath();
    c.strokeStyle = color;
    c.lineWidth = width;
    c.lineCap = 'round';
    c.moveTo(x, y);
    c.lineTo(xx, yy);
    c.stroke();
  }

  _text(c, s, x, y, size, color) {
    c.fillStyle = color;
    c.font = `bold ${size}px ${BRUSH_FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillText(s, x, y);
  }

  _oval(c, x, y, rx, ry, color) {
    c.beginPath();
    c.fillStyle = color;
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
  }

  _circle(c, x, y, r, color) {
    c.beginPath();
    c.fillStyle = color;
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  }

  _draw(c, type) {
    if (type < 9) { this._dots(c, type + 1); return; }
    if (type < 18) {
      const n = type - 8;
      this._text(c, String(n), 12, 16, 11, GREEN);
      if (n === 1) this._bird(c); else this._bamboo(c, n);
      return;
    }
    if (type < 27) {
      const n = type - 17;
      this._text(c, String(n), 12, 16, 11, BLUE);
      this._text(c, ['一', '二', '三', '四', '五', '六', '七', '八', '九'][n - 1], 48, 62, 44, BLUE);
      this._text(c, '萬', 48, 109, 46, RED);
      return;
    }
    if (type < 31) {
      const n = type - 27;
      this._text(c, ['E', 'S', 'W', 'N'][n], 13, 17, 10, BLUE);
      this._text(c, ['東', '南', '西', '北'][n], 48, 87, 64, BLUE);
      return;
    }
    if (type === 31) { this._text(c, '中', 48, 89, 70, RED); return; }
    if (type === 32) { this._text(c, '發', 48, 89, 66, GREEN); return; }
    if (type === 33) {
      c.strokeStyle = BLUE;
      c.lineWidth = 3.5;
      this._roundRectStroke(c, 22, 30, 52, 73, 3);
      c.lineWidth = 1.2;
      c.strokeRect(28, 36, 40, 61);
      for (let y = 39; y < 98; y += 10) {
        this._line(c, 22, y, 28, y + 5, BLUE, 1.2);
        this._line(c, 68, y, 74, y + 5, BLUE, 1.2);
      }
      return;
    }
    const flower = type - 34;
    this._text(c, String((flower % 4) + 1), 13, 17, 12, flower < 4 ? RED : BLUE);
    if (flower === 0) this._plum(c);
    else if (flower === 1) this._orchid(c);
    else if (flower === 2) this._chrysanthemum(c);
    else if (flower === 3) this._bambooGarden(c);
    else if (flower === 4) this._lotus(c);
    else if (flower === 5) this._pine(c);
    else if (flower === 6) this._maple(c);
    else this._peony(c);
    this._line(c, 26, 113, 72, 113, GOLD, 1);
    this._text(c, ['梅', '蘭', '菊', '竹', '春', '夏', '秋', '冬'][flower], 78, 29, 14, flower < 4 ? RED : BLUE);
  }

  _roundRectStroke(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.stroke();
  }

  _ring(c, x, y, r, color) {
    this._circle(c, x, y, r, color);
    this._circle(c, x, y, r * 0.70, '#fff9e9');
    this._circle(c, x, y, r * 0.43, color);
    this._circle(c, x, y, r * 0.15, '#fff9e9');
    for (let a = 0; a < 8; a++) {
      const d = (a * Math.PI) / 4;
      this._oval(c, x + Math.cos(d) * r * 0.83, y + Math.sin(d) * r * 0.83, r * 0.055, r * 0.055, '#ffe9ac');
    }
  }

  _dots(c, n) {
    this._text(c, String(n), 12, 16, 11, BLUE);
    if (n === 1) { this._ring(c, 48, 65, 29, BLUE); this._ring(c, 48, 65, 18, GREEN); this._ring(c, 48, 65, 8, RED); return; }
    if (n === 2) { this._ring(c, 48, 37, 15, GREEN); this._ring(c, 48, 93, 15, BLUE); return; }
    if (n === 3) { this._ring(c, 27, 31, 13, BLUE); this._ring(c, 48, 65, 13, RED); this._ring(c, 69, 100, 13, GREEN); return; }
    if (n === 4 || n === 5) {
      for (const y of [38, 94]) for (const x of [25, 71]) this._ring(c, x, y, 12, BLUE);
      if (n === 5) this._ring(c, 48, 66, 12, RED);
      return;
    }
    if (n === 6) {
      for (const y of [33, 66, 99]) for (const x of [27, 69]) this._ring(c, x, y, 11, y === 33 ? GREEN : BLUE);
      return;
    }
    if (n === 7) {
      this._ring(c, 24, 26, 10, GREEN);
      this._ring(c, 48, 43, 10, GREEN);
      this._ring(c, 72, 60, 10, GREEN);
      for (const y of [83, 108]) for (const x of [29, 67]) this._ring(c, x, y, 10, BLUE);
      return;
    }
    if (n === 8) {
      for (const y of [25, 52, 79, 106]) for (const x of [27, 69]) this._ring(c, x, y, 10, BLUE);
      return;
    }
    for (let y = 0; y < 3; y++) {
      for (let x = 0; x < 3; x++) {
        this._ring(c, 23 + x * 25, 33 + y * 34, 10, y === 0 ? BLUE : y === 1 ? RED : GREEN);
      }
    }
  }

  _stalk(c, x, y, len, color) {
    this._line(c, x, y - len / 2, x, y + len / 2, color, 5);
    this._line(c, x - 1.2, y - len / 2 + 2, x - 1.2, y + len / 2 - 2, '#84b389', 1.1);
    for (const v of [-0.35, 0, 0.35]) this._line(c, x - 3, y + len * v, x + 3, y + len * v, color, 1.5);
  }

  _bamboo(c, n) {
    if (n === 2) { this._stalk(c, 32, 64, 68, GREEN); this._stalk(c, 64, 64, 68, GREEN); return; }
    if (n === 3) {
      this._stalk(c, 48, 39, 34, BLUE);
      this._stalk(c, 27, 88, 34, GREEN);
      this._stalk(c, 69, 88, 34, GREEN);
      return;
    }
    const rows = n <= 4 ? 2 : 3;
    for (let i = 0; i < n; i++) {
      let x, y;
      if (n <= 6) {
        x = 29 + (i % 2) * 38;
        y = rows === 2 ? 40 + Math.floor(i / 2) * 50 : 30 + Math.floor(i / 2) * 35;
      } else {
        x = 23 + (i % 3) * 25;
        y = 30 + Math.floor(i / 3) * 35;
      }
      const color = (n === 5 && i === 4) || (n === 7 && i === 0) ? RED : i % 3 === 0 ? BLUE : GREEN;
      this._stalk(c, x, y, n <= 4 ? 30 : 24, color);
    }
  }

  _leaf(c, x, y, size, angleDeg, color) {
    c.save();
    c.translate(x, y);
    c.rotate((angleDeg * Math.PI) / 180);
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(-size * 0.55, -size * 0.4, -size * 0.45, -size * 0.9, 0, -size);
    c.bezierCurveTo(size * 0.38, -size * 0.6, size * 0.5, -size * 0.2, 0, 0);
    c.fillStyle = color;
    c.fill();
    this._line(c, 0, 0, 0, -size * 0.85, '#9da774', 0.6);
    c.restore();
  }

  _bird(c) {
    for (let i = 0; i < 7; i++) {
      const a = ((i * 18 + 35) * Math.PI) / 180;
      const x = 48 + Math.cos(a) * 34;
      const y = 70 - Math.sin(a) * 37;
      this._line(c, 49, 83, x, y, GREEN, 2);
      this._oval(c, x, y, 6, 10, GREEN);
      this._oval(c, x, y, 3.8, 5.8, GOLD);
      this._oval(c, x, y, 2.2, 3.4, BLUE);
    }
    this._oval(c, 48, 82, 15, 19, BLUE);
    this._oval(c, 44, 81, 9, 14, GREEN);
    this._line(c, 57, 80, 62, 51, BLUE, 9);
    this._oval(c, 61, 47, 8, 7, BLUE);
    this._line(c, 66, 48, 74, 51, GOLD, 3);
    this._oval(c, 63, 45, 1.3, 1.3, '#fff9e9');
    for (let i = 0; i < 3; i++) {
      this._line(c, 58 + i * 3, 42, 56 + i * 6, 34, GREEN, 1.4);
      this._oval(c, 56 + i * 6, 33, 2, 2, RED);
    }
    this._line(c, 43, 98, 39, 109, RED, 2);
    this._line(c, 54, 98, 58, 109, RED, 2);
    this._line(c, 34, 110, 43, 110, RED, 1.6);
    this._line(c, 54, 110, 64, 110, RED, 1.6);
  }

  _blossom(c, x, y, r, color, petals) {
    for (let i = 0; i < petals; i++) {
      c.save();
      c.translate(x, y);
      c.rotate((i * 2 * Math.PI) / petals);
      this._oval(c, 0, -r * 0.65, r * 0.43, r * 0.60, color);
      c.restore();
    }
    this._oval(c, x, y, r * 0.30, r * 0.30, GOLD);
    for (let i = 0; i < 5; i++) {
      const a = (i * 6.28) / 5;
      this._oval(c, x + Math.cos(a) * r * 0.2, y + Math.sin(a) * r * 0.2, 0.8, 0.8, '#ffefb4');
    }
  }

  _plum(c) {
    this._line(c, 28, 107, 58, 35, '#66533d', 3.8);
    this._line(c, 43, 72, 24, 49, '#66533d', 2);
    this._line(c, 50, 56, 74, 45, '#66533d', 2);
    this._blossom(c, 27, 48, 10, RED, 5);
    this._blossom(c, 57, 35, 11, RED, 5);
    this._blossom(c, 73, 47, 9, '#cd5a65', 5);
    this._blossom(c, 43, 76, 9, RED, 5);
    this._leaf(c, 32, 95, 15, 42, GREEN);
  }

  _orchid(c) {
    for (let i = 0; i < 5; i++) {
      c.beginPath();
      c.moveTo(47, 109);
      c.quadraticCurveTo(10 + i * 13, 62, 20 + i * 12, 39 + i * 4);
      c.strokeStyle = i % 2 === 0 ? GREEN : '#59845e';
      c.lineWidth = 2;
      c.stroke();
    }
    this._line(c, 47, 108, 63, 42, GREEN, 2);
    this._blossom(c, 63, 43, 12, '#8765a1', 5);
    this._blossom(c, 45, 69, 9, '#9b76aa', 5);
  }

  _chrysanthemum(c) {
    this._line(c, 47, 109, 48, 49, GREEN, 2.5);
    this._leaf(c, 47, 96, 22, -52, GREEN);
    this._leaf(c, 49, 83, 19, 53, GREEN);
    this._blossom(c, 48, 47, 18, GOLD, 14);
    this._blossom(c, 48, 47, 11, '#d7a037', 12);
    this._oval(c, 48, 47, 5, 5, RED);
  }

  _bambooGarden(c) {
    this._stalk(c, 39, 70, 79, GREEN);
    this._stalk(c, 63, 73, 69, GREEN);
    for (const y of [47, 68, 89]) {
      this._leaf(c, 40, y, 22, -65, GREEN);
      this._leaf(c, 64, y + 6, 19, 58, GREEN);
      this._leaf(c, 39, y - 2, 15, 45, BLUE);
    }
  }

  _lotus(c) {
    this._line(c, 48, 111, 49, 67, GREEN, 2);
    this._oval(c, 35, 104, 20, 6, GREEN);
    this._oval(c, 66, 99, 16, 5, '#568b69');
    for (let i = -2; i <= 2; i++) {
      c.save();
      c.translate(48, 75);
      c.rotate((i * 23 * Math.PI) / 180);
      this._leaf(c, 0, 0, 38, 0, i % 2 === 0 ? '#c34b6b' : '#df91a3');
      c.restore();
    }
    this._oval(c, 48, 73, 11, 4, GOLD);
  }

  _pine(c) {
    this._line(c, 44, 109, 54, 39, '#6a5038', 5);
    this._line(c, 48, 80, 25, 65, '#6a5038', 2);
    this._line(c, 50, 63, 72, 52, '#6a5038', 2);
    for (const [px, py] of [[27, 62], [70, 49], [54, 35], [43, 77]]) {
      for (let i = 0; i < 9; i++) {
        const a = ((i * 22 + 5) * Math.PI) / 180;
        this._line(c, px, py, px + Math.cos(a) * 17, py - Math.sin(a) * 15, GREEN, 1.8);
      }
    }
  }

  _maple(c) {
    this._line(c, 40, 108, 57, 40, '#795336', 3);
    this._line(c, 47, 79, 27, 60, '#795336', 2);
    this._line(c, 52, 59, 75, 46, '#795336', 2);
    const pts = [[0, 12], [-4, 4], [-13, 0], [-8, -4], [-9, -14], [-2, -9], [0, -20], [5, -9], [13, -12], [10, -1], [15, 4], [4, 6]];
    for (const [px, py] of [[27, 58], [57, 37], [74, 47], [49, 81]]) {
      c.save();
      c.translate(px, py);
      c.beginPath();
      c.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) c.lineTo(pts[k][0], pts[k][1]);
      c.closePath();
      c.fillStyle = px > 50 ? RED : '#cb7536';
      c.fill();
      c.restore();
    }
  }

  _peony(c) {
    this._line(c, 47, 110, 48, 57, GREEN, 3);
    this._leaf(c, 48, 99, 28, -49, GREEN);
    this._leaf(c, 49, 87, 25, 55, GREEN);
    this._blossom(c, 48, 49, 22, '#bb3e57', 9);
    this._blossom(c, 48, 49, 15, '#d87c8c', 8);
    this._blossom(c, 48, 49, 8, RED, 6);
  }
}

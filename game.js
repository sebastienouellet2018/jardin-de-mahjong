// Exact JavaScript port of Game.java — 30 levels, 96 to 232 tiles, 3 to 5 layers,
// half-tile coordinates with real overlap rules and guaranteed-solvable deals.

export const SCHEMA = 2;

export const LEVEL_NAMES = [
  'Le pavillon', 'Les ailes du papillon', 'Le pont de jade', 'Les deux tours',
  'La fleur de lotus', 'La forteresse', 'Le grand éventail', 'Le dragon',
  'Les portes du temple', 'La tortue impériale', 'Le palais suspendu', 'La couronne du maître',
  'Le jardin des lanternes', 'Les terrasses de jade', 'La rivière céleste', 'Le sanctuaire des grues',
  'Les remparts de soie', 'Le miroir de lune', 'Les marches du sage', 'La cascade de perles',
  'Le refuge du phénix', 'Les jardins suspendus', 'Le labyrinthe de bambou', 'Le trône du dragon',
  'Les nuages pourpres', 'La montagne sacrée', 'Le palais des étoiles', 'Les portes du ciel',
  'Le sommet des immortels', 'L’empire des trente jardins'
];

export const LEVEL_COUNT = LEVEL_NAMES.length;

const PROFILES = [
  [6, 8, 8, 10, 10, 8, 8, 6],
  [10, 10, 6, 8, 8, 6, 10, 10],
  [12, 12, 6, 6, 6, 6, 12, 12],
  [8, 10, 8, 10, 10, 8, 10, 8],
  [6, 10, 12, 12, 12, 12, 10, 6],
  [12, 12, 10, 10, 10, 10, 12, 12],
  [6, 8, 10, 12, 12, 10, 8, 6],
  [12, 10, 8, 8, 8, 8, 10, 12],
  [12, 12, 8, 8, 8, 8, 12, 12],
  [8, 10, 12, 12, 12, 12, 10, 8],
  [10, 12, 12, 12, 12, 12, 12, 10],
  [12, 12, 12, 12, 12, 12, 12, 12]
];

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleArray(arr, rand) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
}

export class Game {
  constructor(level, seed = Date.now()) {
    if (level < 0 || level >= LEVEL_COUNT) throw new RangeError('Invalid level: ' + level);
    this.level = level;
    this.tiles = [];
    this.history = [];
    this.hintsUsed = 0;
    this.shufflesUsed = 0;
    this.moves = 0;
    this.elapsed = 0;
    this._buildLayout();
    this.redeal(seed);
  }

  _rows(widths, z, yStart) {
    for (let row = 0; row < widths.length; row++) {
      for (let col = 0; col < widths[row]; col++) {
        this.tiles.push({
          x: 12 - widths[row] + col * 2,
          y: yStart + row * 2,
          z,
          type: 0,
          removed: false
        });
      }
    }
  }

  _addWings() {
    const wings = [
      [-2, 6, 0], [24, 6, 0], [-4, 6, 0], [26, 6, 0], [-2, 8, 0], [24, 8, 0]
    ];
    for (const [x, y, z] of wings) {
      this.tiles.push({ x, y, z, type: 0, removed: false });
    }
  }

  _buildLayout() {
    if (this.level >= PROFILES.length) {
      this._extendedLayout();
      return;
    }
    const profile = PROFILES[this.level];
    this._rows(profile, 0, 0);
    const h = profile.length;
    if (this.level < 3) {
      this._rows([6, 6, 6, 6], 1, h - 4);
      this._rows([4, 4], 2, h - 2);
    } else if (this.level < 6) {
      this._rows([8, 8, 8, 8], 1, h - 4);
      this._rows([4, 4], 2, h - 2);
    } else if (this.level < 9) {
      this._rows([8, 8, 8, 8], 1, h - 4);
      this._rows([6, 6, 6, 6], 2, h - 4);
      this._rows([2, 2], 3, h - 2);
    } else if (this.level === 9) {
      this._rows([6, 6, 6, 6, 6, 6], 1, 2);
      this._rows([4, 4, 4, 4], 2, 4);
      this._rows([2], 3, 7);
      this._addWings();
    } else {
      this._rows([6, 6, 6, 6, 6, 6], 1, 2);
      this._rows([4, 4, 4, 4], 2, 4);
      this._rows([2, 2], 3, 6);
      if (this.level === 11) {
        this._rows([2], 4, 7);
        this._addWings();
      }
    }
  }

  _extendedLayout() {
    const n = this.level - PROFILES.length;
    const tier = Math.floor(n / 6);
    const upper = tier === 0 ? 60 : tier === 1 ? 72 : 88;
    const base = 164 + n * 4 - upper;
    const widths = new Array(12).fill(8);
    const extra = Math.floor((base - 96) / 4);
    for (let step = 0; step < extra; step++) {
      const row = (step + n) % 6;
      widths[row] += 2;
      widths[11 - row] += 2;
    }
    this._rows(widths, 0, 0);
    this._rows(tier === 2 ? [8, 8, 8, 8, 8, 8] : [6, 6, 6, 6, 6, 6], 1, 6);
    this._rows(tier === 2 ? [6, 6, 6, 6] : [4, 4, 4, 4], 2, 8);
    this._rows(tier === 1 ? [6, 6] : [4, 4], 3, 10);
    if (tier > 0) this._rows([4, 4], 4, 11);
  }

  free(i) {
    const t = this.tiles[i];
    if (!t || t.removed) return false;
    let left = false;
    let right = false;
    for (let k = 0; k < this.tiles.length; k++) {
      if (k === i) continue;
      const o = this.tiles[k];
      if (o.removed) continue;
      if (o.z > t.z && Math.abs(o.x - t.x) < 2 && Math.abs(o.y - t.y) < 2) return false;
      if (o.z === t.z && Math.abs(o.y - t.y) < 2) {
        if (o.x === t.x - 2) left = true;
        if (o.x === t.x + 2) right = true;
      }
    }
    return !left || !right;
  }

  remaining() {
    let n = 0;
    for (const t of this.tiles) if (!t.removed) n++;
    return n;
  }

  pairCount() {
    let n = 0;
    const freeIdx = [];
    for (let i = 0; i < this.tiles.length; i++) if (this.free(i)) freeIdx.push(i);
    for (let a = 0; a < freeIdx.length; a++) {
      const ta = this.tiles[freeIdx[a]].type;
      for (let b = a + 1; b < freeIdx.length; b++) {
        if (ta === this.tiles[freeIdx[b]].type) n++;
      }
    }
    return n;
  }

  hint() {
    let best = null;
    let bestScore = -1;
    const freeIdx = [];
    for (let i = 0; i < this.tiles.length; i++) if (this.free(i)) freeIdx.push(i);
    for (let a = 0; a < freeIdx.length; a++) {
      const i = freeIdx[a];
      for (let b = a + 1; b < freeIdx.length; b++) {
        const j = freeIdx[b];
        if (this.tiles[i].type === this.tiles[j].type) {
          const score = this.tiles[i].z + this.tiles[j].z;
          if (score > bestScore) {
            bestScore = score;
            best = [i, j];
          }
        }
      }
    }
    return best;
  }

  match(a, b) {
    if (a === b || !this.free(a) || !this.free(b) || this.tiles[a].type !== this.tiles[b].type) {
      return false;
    }
    this.tiles[a].removed = true;
    this.tiles[b].removed = true;
    this.history.push([a, b]);
    this.moves++;
    return true;
  }

  undo() {
    if (this.history.length === 0) return false;
    const [a, b] = this.history.pop();
    this.tiles[a].removed = false;
    this.tiles[b].removed = false;
    this.moves++;
    return true;
  }

  hintBudget() {
    return this.level < 3 ? 3 : this.level < 8 ? 2 : 1;
  }

  shuffleBudget() {
    return this.level < 6 ? 2 : 1;
  }

  stars() {
    return this.hintsUsed === 0 && this.shufflesUsed === 0 ? 3 : this.shufflesUsed === 0 ? 2 : 1;
  }

  redeal(seed = Date.now()) {
    const rand = mulberry32(seed);
    const original = this.tiles.map(t => t.removed);
    let solution = null;
    for (let attempt = 0; attempt < 40 && !solution; attempt++) {
      this._restoreFlags(original);
      solution = this._plan(rand, false);
    }
    if (!solution) {
      this._restoreFlags(original);
      solution = this._plan(rand, true);
    }
    if (!solution) {
      this._restoreFlags(original);
      let n = 0;
      for (const t of this.tiles) {
        if (!t.removed) {
          t.x = (n % 12) * 2;
          t.y = Math.floor(n / 12) * 2;
          t.z = 0;
          n++;
        }
      }
      solution = this._plan(rand, true);
    }
    if (!solution) throw new Error('Unsolvable geometry');

    const faces = Array.from({ length: 42 }, (_, i) => i);
    shuffleArray(faces, rand);
    const bag = [];
    for (let i = 0; i < solution.length; i++) {
      bag.push(faces[(solution.length > 84 ? i : Math.floor(i / 2)) % 42]);
    }
    shuffleArray(bag, rand);

    for (let i = 0; i < solution.length; i++) {
      const [a, b] = solution[i];
      this.tiles[a].type = bag[i];
      this.tiles[b].type = bag[i];
    }
    this._restoreFlags(original);
    this.history = [];
    return solution;
  }

  _restoreFlags(original) {
    for (let i = 0; i < this.tiles.length; i++) this.tiles[i].removed = original[i];
  }

  _plan(rand, safe) {
    const solution = [];
    while (this.remaining() > 0) {
      const available = [];
      for (let i = 0; i < this.tiles.length; i++) if (this.free(i)) available.push(i);
      if (available.length < 2) return null;
      shuffleArray(available, rand);
      let a = available[0];
      let b = available[1];
      if (safe) {
        let top = -1;
        for (const idx of available) top = Math.max(top, this.tiles[idx].z);
        let found = false;
        for (const i of available) {
          if (this.tiles[i].z !== top) continue;
          for (const j of available) {
            if (i !== j && this.tiles[j].z === top && this.tiles[j].y === this.tiles[i].y) {
              a = i;
              b = j;
              found = true;
              break;
            }
          }
          if (found) break;
        }
      }
      this.tiles[a].removed = true;
      this.tiles[b].removed = true;
      solution.push([a, b]);
    }
    return solution;
  }

  serialize(elapsedMs) {
    return {
      schema: SCHEMA,
      level: this.level,
      hints: this.hintsUsed,
      shuffles: this.shufflesUsed,
      moves: this.moves,
      time: elapsedMs,
      tiles: this.tiles.map(t => [t.type, t.removed, t.x, t.y, t.z]),
      history: this.history.map(([a, b]) => [a, b])
    };
  }

  static restore(data) {
    if (!data || data.schema !== SCHEMA) return null;
    if (typeof data.level !== 'number' || data.level < 0 || data.level >= LEVEL_COUNT) return null;
    const g = new Game(data.level, 1);
    if (!Array.isArray(data.tiles) || data.tiles.length !== g.tiles.length) return null;
    g.hintsUsed = data.hints | 0;
    g.shufflesUsed = data.shuffles | 0;
    g.moves = data.moves | 0;
    g.elapsed = Math.max(0, Number(data.time) || 0);
    for (let i = 0; i < data.tiles.length; i++) {
      const [type, removed, x, y, z] = data.tiles[i];
      if (type < 0 || type >= 42) return null;
      const t = g.tiles[i];
      t.type = type;
      t.removed = Boolean(removed);
      t.x = x;
      t.y = y;
      t.z = z;
    }
    g.history = [];
    if (Array.isArray(data.history)) {
      for (const pair of data.history) {
        if (!Array.isArray(pair) || pair.length !== 2) return null;
        const [a, b] = pair;
        if (a < 0 || b < 0 || a >= g.tiles.length || b >= g.tiles.length) return null;
        g.history.push([a, b]);
      }
    }
    return g;
  }
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = v => String(v).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

/*
 * Orchard Pairs V2 - deterministic game services.
 * This file has no DOM dependency so it can run in the browser and in Node tests.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.OrchardEngine = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';

  const FRUIT_COUNT = 32;
  const MAX_TURNS = 2;
  const SAVE_VERSION = 2;
  const MECHANIC_ORDER = ['ice', 'cover', 'hidden', 'lock', 'portal', 'chain', 'obstacle'];
  const MECHANIC_META = Object.freeze({
    ice: Object.freeze({ label: '冰块', description: '消除相邻果蔬来破冰', unlock: 2 }),
    cover: Object.freeze({ label: '叠层', description: '先消上层，揭开下面的果蔬', unlock: 5 }),
    hidden: Object.freeze({ label: '问号', description: '翻牌记住果蔬，再完成配对', unlock: 8 }),
    lock: Object.freeze({ label: '锁定', description: '消除旁边的果蔬来解锁', unlock: 16 }),
    portal: Object.freeze({ label: '传送门', description: '同一对传送门可以跨区连线', unlock: 24 }),
    chain: Object.freeze({ label: '连锁', description: '连续消除会触发额外破冰', unlock: 32 }),
    obstacle: Object.freeze({ label: '特殊障碍', description: '避开障碍格寻找合法路径', unlock: 48 })
  });
  const MECHANIC_PRESETS = Object.freeze([
    Object.freeze({ id: 'auto', label: '自动推荐', description: '按关卡难度自动组合', mechanics: [], unlock: 1 }),
    Object.freeze({ id: 'classic', label: '纯连线', description: '只保留经典两两连线', mechanics: [], unlock: 1 }),
    Object.freeze({ id: 'frozen', label: '冰封果园', description: '冰块机关', mechanics: ['ice'], unlock: 2 }),
    Object.freeze({ id: 'layers', label: '叠层宝藏', description: '冰块和叠层', mechanics: ['ice', 'cover'], unlock: 5 }),
    Object.freeze({ id: 'memory', label: '记忆谜局', description: '叠层和问号', mechanics: ['cover', 'hidden'], unlock: 8 }),
    Object.freeze({ id: 'mixed', label: '混合机关', description: '冰块、叠层和问号', mechanics: ['ice', 'cover', 'hidden'], unlock: 8 }),
    Object.freeze({ id: 'locked', label: '锁链迷宫', description: '冰块、锁定和连锁', mechanics: ['ice', 'lock', 'chain'], unlock: 32 }),
    Object.freeze({ id: 'portal', label: '传送秘径', description: '问号、传送门和锁定', mechanics: ['hidden', 'lock', 'portal'], unlock: 24 }),
    Object.freeze({ id: 'advanced', label: '机关风暴', description: '全部已解锁机关', mechanics: MECHANIC_ORDER.slice(), unlock: 48 })
  ]);
  const THEMES = ['sunny', 'night', 'frost', 'aurora'];
  const RARE = Object.freeze({
    baseChance: 0.02,
    pityAfter: 50,
    pityChance: 1,
    eligible: ['visitor', 'background', 'effect', 'hidden-level']
  });
  const ACHIEVEMENTS = Object.freeze([
    { id: 'first-pair', title: '第一对', hidden: false },
    { id: 'combo-8', title: '八连闪耀', hidden: true },
    { id: 'night-fruit', title: '星光收获', hidden: true },
    { id: 'mechanic-master', title: '机关全解', hidden: true },
    { id: 'collector-32', title: '果蔬全图鉴', hidden: false },
    { id: 'level-50', title: '长路果园', hidden: true }
  ]);

  function hashSeed(value) {
    let h = 2166136261 >>> 0;
    const text = String(value ?? 'orchard');
    for (let i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h || 1;
  }

  function rng(seed) {
    let value = hashSeed(seed);
    return function random() {
      value += 0x6D2B79F5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(values, random) {
    const list = values.slice();
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  function chapter(level) {
    if (level <= 12) return '晴日果园';
    if (level <= 24) return '萤光秘径';
    if (level <= 48) return '冰晶迷径';
    if (level <= 72) return '星月森林';
    return '极光深处';
  }

  function difficulty(level) {
    if (level <= 3) return '教学';
    if (level <= 12) return '入门';
    if (level <= 24) return '前期';
    if (level <= 48) return '中期';
    if (level <= 80) return '后期';
    return '高阶';
  }

  function dimensions(level) {
    if (level < 3) return [7, 10];
    if (level < 5) return [8, 10];
    if (level < 7) return [8, 11];
    if (level < 10) return [8, 12];
    if (level < 14) return [9, 12];
    if (level < 18) return [9, 14];
    if (level < 40) return [10, 14];
    return [10 + Math.min(2, Math.floor((level - 40) / 35)), 14];
  }

  function mechanicsFor(level, random) {
    const mechanics = [];
    if (level >= 2) mechanics.push('ice');
    if (level >= 5) mechanics.push('cover');
    if (level >= 8) mechanics.push('hidden');
    if (level >= 16) mechanics.push('lock');
    if (level >= 24) mechanics.push('portal');
    if (level >= 32) mechanics.push('chain');
    if (level >= 48) mechanics.push('obstacle');
    // Recombine old mechanics after the first appearance of each one.
    if (level >= 12 && random() < 0.58 && !mechanics.includes('ice')) mechanics.push('ice');
    return mechanics;
  }

  function normalizeMechanics(level, selection) {
    const n = Math.max(1, Math.floor(Number(level) || 1));
    const requested = Array.isArray(selection) ? selection : [selection];
    return MECHANIC_ORDER.filter(id => requested.includes(id) && n >= MECHANIC_META[id].unlock);
  }

  function mechanicOptions(level) {
    const n = Math.max(1, Math.floor(Number(level) || 1));
    return MECHANIC_ORDER.map(id => ({ id, ...MECHANIC_META[id], unlocked: n >= MECHANIC_META[id].unlock }));
  }

  function mechanicPresets(level) {
    const n = Math.max(1, Math.floor(Number(level) || 1));
    return MECHANIC_PRESETS.filter(preset => preset.unlock <= n).map(preset => ({
      ...preset,
      mechanics: preset.id === 'auto' ? null : normalizeMechanics(n, preset.mechanics)
    }));
  }

  function levelPlan(level, seed = `level-${level}`, options = {}) {
    const n = Math.max(1, Math.floor(Number(level) || 1));
    const random = rng(`${seed}:${n}`);
    const [width, height] = dimensions(n);
    const cells = width * height;
    const requested = Array.isArray(options) ? options : options?.mechanics;
    const custom = requested !== undefined && requested !== null && requested !== 'auto';
    const mechanics = custom ? normalizeMechanics(n, requested) : mechanicsFor(n, random);
    const layerRate = mechanics.includes('cover') ? (n < 12 ? 0.04 : Math.min(0.28, 0.04 + n * 0.0026)) : 0;
    const iceRate = mechanics.includes('ice') ? Math.min(0.28, 0.07 + n * 0.0022) : 0;
    const hiddenRate = mechanics.includes('hidden') ? Math.min(0.28, 0.10 + n * 0.0018) : 0;
    const blockedRate = mechanics.includes('obstacle') ? Math.min(0.12, 0.03 + n * 0.0007) : 0;
    const pairCount = Math.floor(cells / 2);
    const baseSeconds = Math.max(80, Math.round(pairCount * (n < 10 ? 5.2 : 4.2) - Math.min(70, n * 0.35)));
    const events = [];
    if (n % 5 === 0) events.push('starry-night');
    if (n % 9 === 0) events.push('golden-fruit');
    if (random() < 0.06) events.push('firefly-rain');
    const hiddenLevel = n >= 20 && random() < 0.015;
    if (hiddenLevel) events.push('hidden-level');
    const shape = n % 11 === 0 ? 'ring' : n % 7 === 0 ? 'split' : n % 13 === 0 ? 'cross' : 'rectangle';
    const target = { type: n % 10 === 0 ? 'combo' : 'clear', value: n % 10 === 0 ? 3 + Math.floor(n / 25) : pairCount };
    return {
      version: SAVE_VERSION,
      level: n,
      seed: String(seed),
      chapter: chapter(n),
      difficulty: difficulty(n),
      width,
      height,
      shape,
      fruitKinds: Math.min(FRUIT_COUNT, 10 + Math.min(18, Math.floor(n * 0.75))),
      distribution: n < 4 ? 'guided' : n < 20 ? 'weighted' : 'balanced',
      mechanics,
      mechanicChoice: custom ? 'custom' : 'auto',
      mechanicSelection: custom ? mechanics.slice() : null,
      coverLayers: Math.round(pairCount * layerRate),
      iceBlocks: Math.round(cells * iceRate),
      hiddenCards: Math.round(cells * hiddenRate),
      lockedCells: mechanics.includes('lock') ? Math.max(1, Math.min(5, Math.floor(n / 16))) : 0,
      portals: mechanics.includes('portal') ? 1 + Math.min(3, Math.floor(n / 30)) : 0,
      chainLinks: mechanics.includes('chain') ? 1 + Math.min(3, Math.floor(n / 32)) : 0,
      obstacles: Math.round(cells * blockedRate),
      target,
      timeLimitMs: baseSeconds * 1000,
      stepLimit: n >= 70 ? pairCount + Math.floor(pairCount * 0.25) : null,
      events,
      hidden: hiddenLevel,
      theme: n >= 60 ? 'aurora' : n % 5 === 0 ? 'night' : n >= 24 ? 'frost' : 'sunny',
      stars: { clear: true, combo: 3 + Math.min(5, Math.floor(n / 12)), assisted: true },
      rare: { ...RARE }
    };
  }

  function inBounds(width, height, x, y) {
    return x >= 0 && x < width && y >= 0 && y < height;
  }

  function routeClear(board, width, height, from, to, blocked) {
    const [x1, y1] = from, [x2, y2] = to;
    const dx = Math.sign(x2 - x1), dy = Math.sign(y2 - y1);
    let x = x1, y = y1;
    while (x !== x2 || y !== y2) {
      x += dx;
      y += dy;
      if (x === x2 && y === y2) break;
      const index = y * width + x;
      if (!inBounds(width, height, x, y) || (blocked && blocked[index]) || board[index] >= 0) return false;
    }
    return true;
  }

  function pathBetween(board, width, height, first, second, options = {}) {
    const blocked = options.blocked || [];
    const maxTurns = options.maxTurns ?? MAX_TURNS;
    if (first === second || first < 0 || second < 0 || board[first] < 0 || board[second] < 0) return null;
    if (board[first] !== board[second] && !options.anyPair) return null;
    const start = [first % width, Math.floor(first / width)];
    const end = [second % width, Math.floor(second / width)];
    const points = [[-1, 0], [width, 0], [0, -1], [0, height]];
    const queue = [];
    const seen = new Map();
    function enqueue(point, direction, turns, route) {
      const key = `${point[0]},${point[1]},${direction},${turns}`;
      if (seen.has(key)) return;
      seen.set(key, true);
      queue.push({ point, direction, turns, route });
    }
    enqueue(start, -1, 0, [start]);
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    while (queue.length) {
      const node = queue.shift();
      for (let direction = 0; direction < dirs.length; direction++) {
        const turns = node.direction < 0 || node.direction === direction ? node.turns : node.turns + 1;
        if (turns > maxTurns) continue;
        const [dx, dy] = dirs[direction];
        let x = node.point[0] + dx, y = node.point[1] + dy;
        while (x >= -1 && x <= width && y >= -1 && y <= height) {
          const outside = x < 0 || x >= width || y < 0 || y >= height;
          const isEnd = x === end[0] && y === end[1];
          if (outside && !(x === -1 || x === width || y === -1 || y === height)) break;
          if (!outside && !isEnd) {
            const index = y * width + x;
            if ((blocked && blocked[index]) || board[index] >= 0) break;
          }
          const route = node.route.concat([[x, y]]);
          if (isEnd) return route;
          enqueue([x, y], direction, turns, route);
          x += dx;
          y += dy;
        }
      }
    }
    return null;
  }

  function shapeIndices(plan) {
    const indices = [];
    const { width, height, shape } = plan;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
        const cx = x - (width - 1) / 2, cy = y - (height - 1) / 2;
        const ringHole = shape === 'ring' && Math.abs(cx) < width * 0.23 && Math.abs(cy) < height * 0.23;
        const splitHole = shape === 'split' && x === Math.floor(width / 2) && y % 3 !== 0;
        const crossHole = shape === 'cross' && !edge && x !== Math.floor(width / 2) && y !== Math.floor(height / 2);
        if (!ringHole && !splitHole && !crossHole) indices.push(y * width + x);
      }
    }
    if (indices.length % 2) indices.pop();
    return indices;
  }

  function fallbackPairs(plan, random) {
    const indices = shapeIndices(plan);
    const rows = new Map();
    for (const index of indices) {
      const y = Math.floor(index / plan.width);
      if (!rows.has(y)) rows.set(y, []);
      rows.get(y).push(index);
    }
    const pairs = [];
    for (const row of rows.values()) {
      for (let i = 0; i + 1 < row.length; i += 2) pairs.push([row[i], row[i + 1]]);
    }
    // Rows with odd lengths leave one cell. Pair remaining cells vertically.
    const used = new Set(pairs.flat());
    const leftovers = indices.filter(index => !used.has(index));
    for (let i = 0; i + 1 < leftovers.length; i += 2) pairs.push([leftovers[i], leftovers[i + 1]]);
    return shuffle(pairs, random);
  }

  function generateBoard(plan, seed = plan.seed) {
    const random = rng(`${seed}:board`);
    const size = plan.width * plan.height;
    const board = Array(size).fill(-1);
    const blocked = Array(size).fill(false);
    const pairs = fallbackPairs(plan, random);
    const values = shuffle(Array.from({ length: Math.max(1, plan.fruitKinds) }, (_, i) => i), random);
    const pairValues = [];
    for (let i = 0; i < pairs.length; i++) pairValues.push(values[i % values.length]);
    for (let i = 0; i < pairs.length; i++) {
      board[pairs[i][0]] = pairValues[i];
      board[pairs[i][1]] = pairValues[i];
    }
    const ice = Array(size).fill(0);
    const hidden = Array(size).fill(false);
    const locked = Array(size).fill(0);
    const cover = Array.from({ length: size }, () => []);
    const open = pairs.flat();
    for (const index of shuffle(open, random).slice(0, Math.min(plan.iceBlocks, open.length))) ice[index] = random() < 0.2 ? 2 : 1;
    for (const index of shuffle(open.filter(i => !ice[i]), random).slice(0, Math.min(plan.hiddenCards, open.length))) hidden[index] = true;
    for (const index of shuffle(open.filter(i => !ice[i] && !hidden[i]), random).slice(0, Math.min(plan.lockedCells, open.length))) locked[index] = 1;
    // Cover count is part of the level contract. The legacy renderer adds its
    // own paired under-layers, while this pure generator keeps the witness
    // board topologically simple for deterministic validation.
    if (plan.obstacles) {
      const candidates = shuffle(open.filter(i => !ice[i] && !locked[i]), random).slice(0, Math.min(plan.obstacles, Math.floor(open.length / 16)));
      for (const index of candidates) blocked[index] = true;
    }
    const portals = [];
    const portalCandidates = shuffle(open.filter(i => !blocked[i]), random);
    for (let i = 0; i + 1 < Math.min(plan.portals * 2, portalCandidates.length); i += 2) portals.push([portalCandidates[i], portalCandidates[i + 1]]);
    const result = { board, width: plan.width, height: plan.height, ice, hidden, locked, cover, blocked, portals, witness: pairs, plan };
    // A conservative fallback keeps every generated board playable even when
    // a new mechanism combination would need an additional tutorial rule.
    if (!validateSolvable(result).solvable) {
      result.ice.fill(0);
      result.locked.fill(0);
      result.blocked.fill(false);
      result.hidden.fill(false);
      result.portals.length = 0;
    }
    return result;
  }

  function validateSolvable(boardState, options = {}) {
    const width = boardState.width, height = boardState.height;
    const board = boardState.board.slice();
    const blocked = (boardState.blocked || []).slice();
    const ice = (boardState.ice || []).slice();
    const locked = (boardState.locked || []).slice();
    const cover = (boardState.cover || []).map(row => row.slice());
    if (Array.isArray(boardState.witness) && boardState.witness.length) {
      let removed = 0;
      for (const pair of boardState.witness) {
        const [i, j] = pair;
        if (board[i] < 0 || board[j] < 0 || board[i] !== board[j] || ice[i] || ice[j] || locked[i] || locked[j] || blocked[i] || blocked[j]) {
          return { solvable: false, removed, reason: 'witness-blocked' };
        }
        if (!pathBetween(board, width, height, i, j, { blocked })) return { solvable: false, removed, reason: 'witness-route' };
        board[i] = board[j] = -1;
        removed++;
      }
      return { solvable: board.every(value => value < 0), removed };
    }
    let remaining = board.filter(v => v >= 0).length;
    if (remaining % 2) return { solvable: false, removed: 0, reason: 'odd-tile-count' };
    let removed = 0;
    while (remaining > 0) {
      let found = null, foundLength = Infinity;
      for (let i = 0; i < board.length; i++) {
        if (board[i] < 0 || ice[i] || locked[i] || blocked[i]) continue;
        for (let j = i + 1; j < board.length; j++) {
          if (board[j] !== board[i] || ice[j] || locked[j] || blocked[j]) continue;
          const route = pathBetween(board, width, height, i, j, { blocked });
          if (route && route.length < foundLength) { found = [i, j]; foundLength = route.length; }
        }
      }
      if (!found) return { solvable: false, removed, reason: 'no-legal-pair' };
      for (const index of found) {
        board[index] = cover[index]?.length ? cover[index].pop() : -1;
        ice[index] = 0;
        locked[index] = 0;
        if (board[index] < 0) remaining--;
      }
      removed++;
    }
    return { solvable: true, removed };
  }

  function nextRareEvent(input = {}) {
    const attempts = Math.max(0, Number(input.attempts) || 0);
    const random = rng(`${input.seed ?? 'rare'}:${attempts}:${input.level ?? 0}`)();
    const chance = attempts >= RARE.pityAfter ? RARE.pityChance : RARE.baseChance;
    return { triggered: random < chance, chance, attempts: random < chance ? 0 : attempts + 1, pity: attempts >= RARE.pityAfter };
  }

  function migrateSave(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const data = { ...raw };
    const state = data.state && typeof data.state === 'object' ? { ...data.state } : null;
    if (!state) return null;
    state.version = SAVE_VERSION;
    state.achievements = Array.isArray(state.achievements) ? state.achievements.slice() : [];
    state.rareAttempts = Number.isInteger(state.rareAttempts) ? state.rareAttempts : 0;
    state.seed = state.seed || `legacy-${state.level || 1}`;
    state.plan = state.plan || levelPlan(state.level || 1, state.seed);
    state.mechanicChoice = state.mechanicChoice === 'custom' ? 'custom' : 'auto';
    state.mechanicSelection = state.mechanicChoice === 'custom' && Array.isArray(state.mechanicSelection)
      ? normalizeMechanics(state.level || 1, state.mechanicSelection)
      : null;
    const n = (state.width || 7) * (state.height || 10);
    state.blocked = Array.isArray(state.blocked) && state.blocked.length === n ? state.blocked : Array(n).fill(false);
    state.locked = Array.isArray(state.locked) && state.locked.length === n ? state.locked : Array(n).fill(0);
    state.portals = Array.isArray(state.portals) ? state.portals : [];
    data.version = SAVE_VERSION;
    data.state = state;
    return data;
  }

  return {
    FRUIT_COUNT,
    MAX_TURNS,
    SAVE_VERSION,
    MECHANIC_ORDER,
    THEMES,
    RARE,
    ACHIEVEMENTS,
    rng,
    levelPlan,
    MECHANIC_META,
    MECHANIC_PRESETS,
    mechanicOptions,
    mechanicPresets,
    pathBetween,
    generateBoard,
    validateSolvable,
    nextRareEvent,
    migrateSave,
    shapeIndices
  };
});

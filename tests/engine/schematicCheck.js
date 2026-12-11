// Geometric checks of a schematic layout, shared by the engine tests. Returns the problems found
// (an empty list for a good layout):
// - every segment is horizontal or vertical and inside the drawing;
// - every gate pin and terminal sits on a wire of its own net, and each net's wire is connected;
// - two different nets never share a line, run closer than SPACING.near side by side, or meet
//   where one of them ends or has a junction dot (that would look like a connection);
// - gates and terminals do not overlap, and no wire crosses a gate or terminal it does not
//   belong to.
import { SPACING } from '../../src/engine/schematic/layout.js';
import { SYMBOL } from '../../src/engine/schematic/symbols.js';

const S = SPACING;

export function checkLayout(c, L) {
  const errors = [];
  const err = (m) => errors.push(m);
  if (L.tooLarge) return errors;
  const name = (n) => c.names[n];
  const segs = [];
  for (const w of L.wires) {
    for (let i = 0; i < w.seg.length; i += 4) {
      let [x1, y1, x2, y2] = w.seg.slice(i, i + 4);
      if (![x1, y1, x2, y2].every(Number.isFinite)) err(`net ${name(w.root)}: not a number`);
      if (x1 !== x2 && y1 !== y2) err(`net ${name(w.root)}: diagonal segment ${[x1, y1, x2, y2]}`);
      if (x1 === x2 && y1 === y2) err(`net ${name(w.root)}: empty segment`);
      if (x1 > x2) [x1, x2] = [x2, x1];
      if (y1 > y2) [y1, y2] = [y2, y1];
      if (x1 < 0 || y1 < 0 || x2 > L.width || y2 > L.height)
        err(`net ${name(w.root)}: segment outside the drawing`);
      segs.push({ r: w.root, x1, y1, x2, y2, h: y1 === y2 });
    }
  }
  const byRoot = new Map();
  for (const s of segs) {
    if (!byRoot.has(s.r)) byRoot.set(s.r, []);
    byRoot.get(s.r).push(s);
  }
  const on = (s, x, y) => x >= s.x1 && x <= s.x2 && y >= s.y1 && y <= s.y2;
  const isEnd = (s, x, y) => (x === s.x1 && y === s.y1) || (x === s.x2 && y === s.y2);
  const endAt = (r, x, y) => (byRoot.get(r) ?? []).some((s) => isEnd(s, x, y));
  const onWire = (r, x, y) => (byRoot.get(r) ?? []).some((s) => on(s, x, y));

  for (const g of L.gates) {
    g.pins.forEach((p, i) => {
      const r = c.stemOf[p.net];
      if (!endAt(r, p.x, p.y)) err(`gate ${name(g.net)} pin ${i + 1}: no wire of ${name(r)}`);
    });
    if (byRoot.has(g.net) && !onWire(g.net, g.out.x, g.out.y))
      err(`gate ${name(g.net)}: output not on its wire`);
  }
  for (const t of L.inputs) {
    if (byRoot.has(t.net) && !endAt(t.net, t.x + S.termWidth, t.y))
      err(`input ${name(t.net)}: wire does not start at the terminal`);
  }
  for (const t of L.outputs) {
    if (!endAt(c.stemOf[t.net], t.x, t.y)) err(`output ${name(t.net)}: no wire to the terminal`);
  }

  for (const [r, list] of byRoot) {
    const parent = list.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        if (on(a, b.x1, b.y1) || on(a, b.x2, b.y2) || on(b, a.x1, a.y1) || on(b, a.x2, a.y2))
          parent[find(i)] = find(j);
      }
    }
    const pieces = new Set(list.map((_, i) => find(i))).size;
    if (pieces > 1) err(`net ${name(r)}: wire in ${pieces} pieces`);
  }

  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      if (a.r === b.r) continue;
      if (a.h === b.h) {
        const overlap = a.h
          ? Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)
          : Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
        const gap = a.h ? Math.abs(a.y1 - b.y1) : Math.abs(a.x1 - b.x1);
        if (overlap > 0 && gap < S.near)
          err(`nets ${name(a.r)} and ${name(b.r)} run ${gap} apart side by side`);
      }
      for (const [p, q] of [
        [a, b],
        [b, a],
      ]) {
        for (const [x, y] of [
          [p.x1, p.y1],
          [p.x2, p.y2],
        ]) {
          if (on(q, x, y)) err(`net ${name(p.r)} ends on net ${name(q.r)} at ${x},${y}`);
        }
      }
    }
  }
  for (const w of L.wires) {
    for (let i = 0; i < w.dots.length; i += 2) {
      const [x, y] = [w.dots[i], w.dots[i + 1]];
      if (!onWire(w.root, x, y)) err(`net ${name(w.root)}: junction dot off its wire`);
      for (const s of segs)
        if (s.r !== w.root && on(s, x, y))
          err(`net ${name(s.r)} crosses a junction of ${name(w.root)}`);
    }
  }

  const half = S.termHeight / 2;
  const boxes = [
    ...L.gates.map((g) => ({
      what: `gate ${name(g.net)}`,
      x1: g.x,
      y1: g.y - S.labelSpace,
      x2: g.x + g.w,
      y2: g.y + g.h,
      g,
    })),
    ...[...L.inputs, ...L.outputs].map((t) => ({
      what: `terminal ${name(t.net)}`,
      x1: t.x,
      y1: t.y - half,
      x2: t.x + S.termWidth,
      y2: t.y + half,
    })),
  ];
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (a.x1 < 0 || a.y1 < 0 || a.x2 > L.width || a.y2 > L.height)
      err(`${a.what} outside the drawing`);
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (a.x1 < b.x2 && b.x1 < a.x2 && a.y1 < b.y2 && b.y1 < a.y2)
        err(`${a.what} overlaps ${b.what}`);
    }
  }
  for (const b of boxes) {
    for (const s of segs) {
      const inside =
        s.x1 < b.x2 &&
        s.x2 > b.x1 &&
        s.y1 < b.y2 &&
        s.y2 > b.y1 &&
        (s.h ? s.y1 > b.y1 && s.y1 < b.y2 : s.x1 > b.x1 && s.x1 < b.x2);
      if (!inside) continue;
      const g = b.g;
      if (g && s.h) {
        const ownPin = g.pins.some(
          (p) => c.stemOf[p.net] === s.r && p.y === s.y1 && s.x1 >= g.x && s.x2 <= g.x + g.w,
        );
        const ownOutput = s.r === g.net && s.y1 === g.out.y && s.x1 >= g.x + g.w - SYMBOL.lead;
        if (ownPin || ownOutput) continue;
      }
      err(`net ${name(s.r)} crosses ${b.what}`);
    }
  }
  return errors;
}

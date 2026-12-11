/** The guided tour: card placement, and every step's text and highlighted element exist. */
import { describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DOCK_WIDTH, EDGE, GAP, placeCard } from '../../src/tour/placement.js';
import { STEPS } from '../../src/tour/steps.js';
import { t } from '../../src/i18n/en.js';

// The steps import the settings store, which persists to localStorage: an in-memory one here
// (Node's own warns unless it is given a file).
vi.hoisted(() => {
  const data = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, String(v)),
      removeItem: (k) => data.delete(k),
    },
  });
});

const VIEW = { width: 1280, height: 800, top: 60 };
const CARD = { width: 352, height: 300 };
const rect = (left, top, width, height) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe('placeCard', () => {
  it('docks the card on narrow screens', () => {
    expect(placeCard(rect(10, 100, 300, 50), CARD, { ...VIEW, width: DOCK_WIDTH - 1 })).toEqual({
      mode: 'dock',
    });
  });

  it('centres the card when nothing is highlighted', () => {
    expect(placeCard(null, CARD, VIEW)).toEqual({ mode: 'center', left: 464, top: 250 });
  });

  it('puts the card beside the element, on the side with more room', () => {
    const leftColumn = rect(16, 130, 420, 200);
    expect(placeCard(leftColumn, CARD, VIEW)).toEqual({
      mode: 'side',
      left: 436 + GAP,
      top: 130,
    });
    const rightColumn = rect(460, 600, 800, 900);
    expect(placeCard(rightColumn, CARD, VIEW)).toEqual({
      mode: 'side',
      left: 460 - GAP - CARD.width,
      top: 800 - CARD.height - EDGE,
    });
  });

  it('stays below the sticky header when the element starts above it', () => {
    expect(placeCard(rect(460, -200, 800, 2000), CARD, VIEW).top).toBe(VIEW.top);
  });

  it('stacks the card below or above a wide element', () => {
    expect(placeCard(rect(10, 80, 1260, 140), CARD, VIEW)).toEqual({
      mode: 'below',
      left: 464,
      top: 220 + GAP,
    });
    expect(placeCard(rect(10, 500, 1260, 140), CARD, VIEW)).toEqual({
      mode: 'above',
      left: 464,
      top: 500 - GAP - CARD.height,
    });
  });

  it('falls back to a bottom corner away from the element', () => {
    const tall = rect(10, 100, 1260, 650);
    expect(placeCard(tall, CARD, VIEW).mode).toBe('corner');
    const rightHeavy = rect(600, 100, 670, 650);
    expect(placeCard(rightHeavy, { ...CARD, width: 700 }, VIEW).left).toBe(EDGE * 2);
  });
});

/** Every data-tour value the components set (`tour="…"` props end up as data-tour too). */
function tourTargets() {
  const found = new Set();
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.jsx?$/.test(e.name)) {
        const text = readFileSync(p, 'utf8');
        for (const m of text.matchAll(/(?:data-tour|tour)="([\w-]+)"/g)) found.add(m[1]);
        if (text.includes('data-tour={`slot-${slotId}`}'))
          for (const id of ['circuit', 'waveform', 'patterns']) found.add(`slot-${id}`);
      }
    }
  };
  walk(join(import.meta.dirname, '../../src'));
  return found;
}

describe('tour steps', () => {
  const targets = tourTargets();

  it.each(STEPS.map((s) => [s.id, s]))('%s has its text, chapter, page and element', (id, s) => {
    const text = t.tour.steps[id];
    expect(text?.title).toBeTruthy();
    expect(text?.body).toBeTruthy();
    expect(t.tour.chapters[s.chapter]).toBeTruthy();
    if (s.page) expect(t.tour.pages[s.page]).toBeTruthy();
    if (s.target) expect(targets.has(s.target), `data-tour="${s.target}"`).toBe(true);
    // A task needs a check, and a check needs a task to show.
    expect(!!text.task).toBe(!!s.done);
    if (s.doIt) expect(s.done).toBeTypeOf('function');
  });

  it('starts with a welcome and ends with a closing step', () => {
    expect(STEPS[0].target).toBeUndefined();
    expect(STEPS.at(-1).target).toBeUndefined();
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  });
});

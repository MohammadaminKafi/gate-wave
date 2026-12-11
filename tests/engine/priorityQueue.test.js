import { describe, expect, test } from 'vitest';
import { EventQueue } from '../../src/engine/priorityQueue.js';
import { mulberry32 } from '../../src/engine/generators.js';

// AT-08: the queue orders by (time, seq) and matches a sorted reference over 1 M random operations.
describe('EventQueue (AT-08)', () => {
  test('pops in (time, seq) order; equal times keep insertion order', () => {
    const q = new EventQueue(4);
    const items = [
      [5, 1],
      [3, 2],
      [5, 3],
      [1, 4],
      [3, 5],
      [5, 6],
    ];
    for (const [t, p] of items) q.push(t, p);
    const out = [];
    while (q.size) out.push(q.pop());
    expect(out).toEqual([4, 2, 5, 1, 3, 6]);
    expect(q.maxSize).toBe(6);
  });

  test('1 M random pushes and pops match a sorted reference', () => {
    const rnd = mulberry32(2026);
    const q = new EventQueue(16);
    // Reference: a sorted array of [time, seq], merged in batches (cheap for a bounded heap).
    let ref = [];
    let head = 0;
    let seq = 0;
    let ops = 0;
    let clock = 0;
    while (ops < 1_000_000) {
      const pushes = Math.floor(rnd() * 64);
      const batch = [];
      for (let i = 0; i < pushes; i++) {
        const time = clock + Math.floor(rnd() * 50);
        q.push(time, seq);
        batch.push([time, seq]);
        seq++;
      }
      ops += pushes;
      if (batch.length) {
        batch.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const live = ref.slice(head);
        const merged = [];
        let i = 0;
        let j = 0;
        while (i < live.length || j < batch.length) {
          const takeLive =
            j >= batch.length ||
            (i < live.length &&
              (live[i][0] < batch[j][0] ||
                (live[i][0] === batch[j][0] && live[i][1] < batch[j][1])));
          merged.push(takeLive ? live[i++] : batch[j++]);
        }
        ref = merged;
        head = 0;
      }
      const pops = Math.min(q.size, Math.floor(rnd() * 64));
      for (let i = 0; i < pops; i++) {
        const payload = q.pop();
        const [t, s] = ref[head++];
        if (q.poppedTime !== t || q.poppedSeq !== s || payload !== s) {
          throw new Error(
            `mismatch at op ${ops}: got (${q.poppedTime}, ${q.poppedSeq}) expected (${t}, ${s})`,
          );
        }
        clock = t;
      }
      ops += pops;
    }
    expect(q.size).toBe(ref.length - head);
  });
});

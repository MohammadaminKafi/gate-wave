// @ts-check
/**
 * Event queue for the gate-delay simulator (spec §6.6): a binary min-heap ordered by
 * (time, seq). `seq` is an insertion counter, so events with equal times leave the queue in
 * the order they were scheduled, which makes every run deterministic.
 *
 * The heap is stored in three parallel typed arrays (time, seq, payload) to avoid allocating
 * an object per event; it grows by doubling.
 */
export class EventQueue {
  /** @param {number} [capacity] */
  constructor(capacity = 1024) {
    const cap = Math.max(16, capacity | 0);
    this.time = new Int32Array(cap);
    this.seq = new Float64Array(cap);
    this.payload = new Int32Array(cap);
    this.size = 0;
    this.nextSeq = 0;
    this.maxSize = 0;
    /** Time and seq of the event returned by the last pop(). */
    this.poppedTime = 0;
    this.poppedSeq = 0;
  }

  /** Time of the earliest event; only valid when size > 0. */
  peekTime() {
    return this.time[0];
  }

  /**
   * @param {number} time
   * @param {number} payload
   * @param {number} [seq] defaults to the insertion counter
   */
  push(time, payload, seq = this.nextSeq++) {
    if (this.size === this.time.length) this.#grow();
    const T = this.time;
    const S = this.seq;
    const P = this.payload;
    let i = this.size++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (T[p] < time || (T[p] === time && S[p] < seq)) break;
      T[i] = T[p];
      S[i] = S[p];
      P[i] = P[p];
      i = p;
    }
    T[i] = time;
    S[i] = seq;
    P[i] = payload;
    if (this.size > this.maxSize) this.maxSize = this.size;
  }

  /** Removes the earliest event and returns its payload (time and seq in poppedTime/poppedSeq). */
  pop() {
    const T = this.time;
    const S = this.seq;
    const P = this.payload;
    const payload = P[0];
    this.poppedTime = T[0];
    this.poppedSeq = S[0];
    const last = --this.size;
    if (last > 0) {
      const t = T[last];
      const s = S[last];
      const p = P[last];
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        if (l >= last) break;
        const r = l + 1;
        let m = l;
        if (r < last && (T[r] < T[l] || (T[r] === T[l] && S[r] < S[l]))) m = r;
        if (T[m] < t || (T[m] === t && S[m] < s)) {
          T[i] = T[m];
          S[i] = S[m];
          P[i] = P[m];
          i = m;
        } else break;
      }
      T[i] = t;
      S[i] = s;
      P[i] = p;
    }
    return payload;
  }

  clear() {
    this.size = 0;
  }

  #grow() {
    const cap = this.time.length * 2;
    const t = new Int32Array(cap);
    t.set(this.time);
    this.time = t;
    const s = new Float64Array(cap);
    s.set(this.seq);
    this.seq = s;
    const p = new Int32Array(cap);
    p.set(this.payload);
    this.payload = p;
  }
}

// @ts-check
/**
 * Gate symbols (ANSI / IEEE 91 distinctive shapes) as SVG path data. The layout, the viewer and
 * the SVG export all use these, so pins line up with the drawn bodies everywhere.
 *
 * A gate occupies a box of width `w` and height `h`: an input lead of `lead` units on the left,
 * the body, the inversion bubble when there is one, and an output lead on the right. Input pins
 * are spread evenly down the left edge; the output is in the middle of the right edge.
 */
import { T_BUF, T_NAND, T_NOR, T_NOT, T_OR, T_XNOR, T_XOR } from '../logic.js';

export const SYMBOL = Object.freeze({
  /** Length of the input and output leads. */
  lead: 10,
  /** Body width of AND / OR gates. */
  body: 40,
  /** Body width of NOT / BUF triangles. */
  buffer: 28,
  /** Radius of the inversion bubble. */
  bubble: 4,
  /** Gap between the extra back curve of XOR / XNOR and the body. */
  xorGap: 6,
  /** Distance between two input pins. */
  pinPitch: 16,
  minHeight: 32,
});

const INVERTING = new Set([T_NOT, T_NAND, T_NOR, T_XNOR]);
const OR_LIKE = new Set([T_OR, T_NOR, T_XOR, T_XNOR]);
const XOR_LIKE = new Set([T_XOR, T_XNOR]);
const BUFFER_LIKE = new Set([T_BUF, T_NOT]);

/** @param {number} type */
export const isInverting = (type) => INVERTING.has(type);

/** Bulge of the curved back of an OR body. @param {number} h */
const backBulge = (h) => Math.min(8, h * 0.15);

/**
 * Box size of a gate (leads included) and the x where its body starts.
 * @param {number} type gate type code (logic.js) @param {number} fanin
 */
export function gateSize(type, fanin) {
  const h = Math.max(SYMBOL.minHeight, fanin * SYMBOL.pinPitch);
  const body = BUFFER_LIKE.has(type) ? SYMBOL.buffer : SYMBOL.body;
  const bodyX = SYMBOL.lead + (XOR_LIKE.has(type) ? SYMBOL.xorGap : 0);
  const outX = bodyX + body + (INVERTING.has(type) ? 2 * SYMBOL.bubble : 0);
  return { w: outX + SYMBOL.lead, h, bodyX, body, outX };
}

/**
 * Offset (from the top of the box) of input pin `pin`; pins are spread evenly.
 * @param {number} h box height @param {number} fanin @param {number} pin
 */
export const pinOffset = (h, fanin, pin) => ((pin + 0.5) * h) / Math.max(1, fanin);

/**
 * Where the input lead at height `y` (from the top) meets the body, measured from the left edge
 * of the box: the flat back of AND / NOT bodies, or the curved back of OR bodies.
 * @param {number} type @param {number} h @param {number} y
 */
export function leadEnd(type, h, y) {
  const { bodyX } = gateSize(type, 1);
  if (!OR_LIKE.has(type)) return bodyX;
  const s = Math.min(1, Math.max(0, y / h));
  return bodyX + 4 * backBulge(h) * s * (1 - s);
}

const f = (/** @type {number} */ n) => String(Math.round(n * 100) / 100);

/**
 * Path data of a gate drawn with its box at (x, y).
 * @param {number} type @param {number} fanin @param {number} x @param {number} y
 * @returns {{ body: string, back: string|null, bubble: { cx: number, cy: number, r: number }|null,
 *   textX: number, textY: number }}
 *   back: the extra back curve of XOR / XNOR (stroke only); text*: where the type name fits
 */
export function gateShape(type, fanin, x, y) {
  const { h, bodyX, body } = gateSize(type, fanin);
  const bx = x + bodyX;
  const mid = y + h / 2;
  let d;
  if (BUFFER_LIKE.has(type)) {
    d = `M${f(bx)} ${f(y)}L${f(bx + body)} ${f(mid)}L${f(bx)} ${f(y + h)}Z`;
  } else if (OR_LIKE.has(type)) {
    const c = 2 * backBulge(h);
    d =
      `M${f(bx)} ${f(y)}Q${f(bx + body * 0.6)} ${f(y)} ${f(bx + body)} ${f(mid)}` +
      `Q${f(bx + body * 0.6)} ${f(y + h)} ${f(bx)} ${f(y + h)}` +
      `Q${f(bx + c)} ${f(mid)} ${f(bx)} ${f(y)}Z`;
  } else {
    // AND / NAND: flat back, elliptical front.
    const straight = body * 0.45;
    d =
      `M${f(bx)} ${f(y)}H${f(bx + straight)}` +
      `A${f(body - straight)} ${f(h / 2)} 0 0 1 ${f(bx + straight)} ${f(y + h)}H${f(bx)}Z`;
  }
  let back = null;
  if (XOR_LIKE.has(type)) {
    const bx2 = bx - SYMBOL.xorGap;
    back = `M${f(bx2)} ${f(y)}Q${f(bx2 + 2 * backBulge(h))} ${f(mid)} ${f(bx2)} ${f(y + h)}`;
  }
  const bubble = INVERTING.has(type)
    ? { cx: bx + body + SYMBOL.bubble, cy: mid, r: SYMBOL.bubble }
    : null;
  const textX = BUFFER_LIKE.has(type)
    ? bx + body * 0.35
    : bx + body * (OR_LIKE.has(type) ? 0.48 : 0.42);
  return { body: d, back, bubble, textX, textY: mid };
}

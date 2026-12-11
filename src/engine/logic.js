// @ts-check
/**
 * Four-valued logic (spec §6.3).
 *
 * Values are small integers: 0 → 0, 1 → 1, U → 2, Z → 3. At a gate input Z is read as U
 * (Verilog primitives / IEEE 1164); gates never output Z.
 */

export const V0 = 0;
export const V1 = 1;
export const VU = 2;
export const VZ = 3;

/** Display character for each value code. */
export const VALUE_CHARS = '01UZ';

/** Net / gate type codes. Gate nets carry one of BUF…XNOR; PI and BRANCH nets are not gates. */
export const T_PI = 0;
export const T_BUF = 1;
export const T_NOT = 2;
export const T_AND = 3;
export const T_NAND = 4;
export const T_OR = 5;
export const T_NOR = 6;
export const T_XOR = 7;
export const T_XNOR = 8;
export const T_BRANCH = 9;

export const TYPE_NAMES = ['PI', 'BUF', 'NOT', 'AND', 'NAND', 'OR', 'NOR', 'XOR', 'XNOR', 'BRANCH'];

/** Gate type names in a stable reporting order. */
export const GATE_TYPE_NAMES = ['NOT', 'BUF', 'AND', 'NAND', 'OR', 'NOR', 'XOR', 'XNOR'];

/** @type {Record<string, number>} */
export const TYPE_CODE = Object.freeze({
  PI: T_PI,
  BUF: T_BUF,
  NOT: T_NOT,
  AND: T_AND,
  NAND: T_NAND,
  OR: T_OR,
  NOR: T_NOR,
  XOR: T_XOR,
  XNOR: T_XNOR,
  BRANCH: T_BRANCH,
});

/** `.isc` type keywords (case-insensitive) → canonical type (spec §6.1 rule 5). */
/** @type {Record<string, string>} */
export const ISC_KEYWORDS = Object.freeze({
  inpt: 'PI',
  input: 'PI',
  inv: 'NOT',
  not: 'NOT',
  buff: 'BUF',
  buf: 'BUF',
  and: 'AND',
  nand: 'NAND',
  or: 'OR',
  nor: 'NOR',
  xor: 'XOR',
  xnor: 'XNOR',
  from: 'FROM',
});

/** Course default gate delays (spec §6.6). PIs and branches (wires) have delay 0. */
export const DEFAULT_DELAYS = Object.freeze({
  NOT: 1,
  BUF: 2,
  AND: 2,
  NAND: 2,
  OR: 2,
  NOR: 2,
  XOR: 3,
  XNOR: 3,
});

/** Delay-table groups used when printing the delay line of reports. */
export const DELAY_GROUPS = [
  { label: 'NOT/INV', members: ['NOT'] },
  { label: 'BUF/AND/NAND/OR/NOR', members: ['BUF', 'AND', 'NAND', 'OR', 'NOR'] },
  { label: 'XOR/XNOR', members: ['XOR', 'XNOR'] },
];

/** @param {number} v */
export const valueChar = (v) => VALUE_CHARS[v] ?? '?';

/**
 * Parses one stimulus value character: 0, 1, U/u/X/x (unknown), Z/z.
 * @param {string} c
 * @returns {number} value code, or -1 when the character is not a value
 */
export function parseValueChar(c) {
  switch (c) {
    case '0':
      return V0;
    case '1':
      return V1;
    case 'U':
    case 'u':
    case 'X':
    case 'x':
      return VU;
    case 'Z':
    case 'z':
      return VZ;
    default:
      return -1;
  }
}

/**
 * Evaluates one gate. This is the hot kernel shared by both simulators.
 * @param {number} type gate type code (T_BUF … T_XNOR)
 * @param {Uint8Array} values current value of every net
 * @param {Int32Array} pins net index of every gate input pin (CSR payload)
 * @param {number} start first pin of this gate
 * @param {number} end one past the last pin
 * @returns {number} output value (never Z)
 */
export function evalGate(type, values, pins, start, end) {
  let x;
  switch (type) {
    case T_BUF:
      x = values[pins[start]];
      return x >= VU ? VU : x;
    case T_NOT:
      x = values[pins[start]];
      return x >= VU ? VU : 1 - x;
    case T_AND:
    case T_NAND: {
      let unknown = false;
      for (let i = start; i < end; i++) {
        x = values[pins[i]];
        if (x === V0) return type === T_AND ? V0 : V1;
        if (x >= VU) unknown = true;
      }
      if (unknown) return VU;
      return type === T_AND ? V1 : V0;
    }
    case T_OR:
    case T_NOR: {
      let unknown = false;
      for (let i = start; i < end; i++) {
        x = values[pins[i]];
        if (x === V1) return type === T_OR ? V1 : V0;
        if (x >= VU) unknown = true;
      }
      if (unknown) return VU;
      return type === T_OR ? V0 : V1;
    }
    case T_XOR:
    case T_XNOR: {
      let parity = 0;
      for (let i = start; i < end; i++) {
        x = values[pins[i]];
        if (x >= VU) return VU;
        parity ^= x;
      }
      return type === T_XOR ? parity : 1 - parity;
    }
    default:
      throw new Error(`evalGate: type ${type} is not a gate`);
  }
}

/**
 * Convenience wrapper: evaluates a gate on a plain list of input values.
 * @param {string|number} type type name ('AND', …) or code
 * @param {ArrayLike<number>} inputs
 */
export function evaluate(type, inputs) {
  const code = typeof type === 'number' ? type : TYPE_CODE[String(type).toUpperCase()];
  const values = Uint8Array.from(inputs);
  const pins = Int32Array.from(values, (_, i) => i);
  return evalGate(code, values, pins, 0, pins.length);
}

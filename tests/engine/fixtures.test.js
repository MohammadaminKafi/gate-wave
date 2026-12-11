import { describe, expect, test } from 'vitest';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { COURSE_FILES } from '../helpers.js';

// Byte-exact copies of nassibehgolizadeh/Test_Project_2025/ProjectFiles (fetched 2026-12-11).
// If git or a formatter ever rewrites them, the quirk tests below would silently lose their CRLFs.
const EXPECTED = {
  b1: [1431, 'aacb2019a2fc541b5acc3f062f09f8526655fcca6e5cf5071f9c9e14f0cfaeab'],
  majority: [1299, '1b9930cb40d12f6b61bb968e2c54d73a1b80f075453b7e30c17bf2a9087fea27'],
  newapla2: [1730, 'd623fcbae88aa8116ad08dd789c6ed68ca3bfb5f80bc07bf6ace8bda7394dbcb'],
  newbyte: [1689, 'c782be5dbebb4628ddbfacae2269dbcfb3661107fd9d499218fef598f76db9b8'],
  newtag: [1748, '6b931d3b66b237f6468875a3f5a9c68b38b912f294830f47fe1ac2aa4d7bab82'],
  newtpla1: [1830, 'e629b5b3bf467bc0d4826371b522eefa768cfef70f8ddb858fb7225e257523f3'],
  t: [1099, '722d0e451aa432d56975d443aa3d46b3b16e9ed978fc88ff16220520d3fc0e12'],
};

describe('course fixtures are byte-exact', () => {
  test.each(COURSE_FILES)('%s.isc', (name) => {
    const bytes = readFileSync(new URL(`../fixtures/course/${name}.isc`, import.meta.url));
    const [size, sha] = EXPECTED[name];
    expect(bytes.length).toBe(size);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(sha);
    expect(bytes.includes('\r\n')).toBe(true);
    expect(bytes.at(-1)).not.toBe(10);
  });
});

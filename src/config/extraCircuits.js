/** Bundled test circuits (spec §8.4), clearly not from the course repository. */
import { t } from '../i18n/en.js';
import c17 from '../assets/extra-circuits/c17.isc?raw';
import fullAdder from '../assets/extra-circuits/full_adder.isc?raw';
import wideGates from '../assets/extra-circuits/wide_gates.isc?raw';
import broken from '../assets/extra-circuits/broken.isc?raw';

const withText = (list) =>
  list.map((x) => ({ ...x, title: t.extras[x.id][0], description: t.extras[x.id][1] }));

export const EXTRA_CIRCUITS = withText([
  {
    id: 'c17',
    name: 'c17.isc',
    text: c17,
  },
  {
    id: 'full_adder',
    name: 'full_adder.isc',
    text: fullAdder,
  },
  {
    id: 'wide_gates',
    name: 'wide_gates.isc',
    text: wideGates,
  },
  {
    id: 'broken',
    name: 'broken.isc',
    text: broken,
  },
]);

export const findExtra = (id) => EXTRA_CIRCUITS.find((x) => x.id === id || x.name === id);

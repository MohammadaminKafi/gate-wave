/** Bundled test circuits (spec §8.4), clearly not from the course repository. */
import c17 from '../assets/extra-circuits/c17.isc?raw';
import fullAdder from '../assets/extra-circuits/full_adder.isc?raw';
import wideGates from '../assets/extra-circuits/wide_gates.isc?raw';
import broken from '../assets/extra-circuits/broken.isc?raw';

export const EXTRA_CIRCUITS = [
  {
    id: 'c17',
    name: 'c17.isc',
    title: 'c17 (ISCAS-85)',
    description: 'Classic ISCAS-85 format: NAND gates and explicit "from" fanout branches.',
    text: c17,
  },
  {
    id: 'full_adder',
    name: 'full_adder.isc',
    title: 'Full adder',
    description: 'One-bit full adder with XOR and XNOR gates.',
    text: fullAdder,
  },
  {
    id: 'wide_gates',
    name: 'wide_gates.isc',
    title: 'Wide gates',
    description: 'Gates with three and four inputs, and every supported gate type.',
    text: wideGates,
  },
  {
    id: 'broken',
    name: 'broken.isc',
    title: 'Broken file',
    description: 'Deliberately broken: shows how GateWave reports problems with line numbers.',
    text: broken,
  },
];

export const findExtra = (id) => EXTRA_CIRCUITS.find((x) => x.id === id || x.name === id);

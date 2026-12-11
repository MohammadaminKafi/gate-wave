/**
 * Puts dropped or uploaded files into the right slots by content (spec §10): `inpt` lines mean a
 * circuit, an `Input:` header means a stimulus, `"app": "gatewave"` JSON is a session.
 */
import { toast } from '@heroui/react';
import { detectKind, readFileText } from '../services/files.js';
import { parseSession } from '../engine/formatters/session.js';
import { applySession, loadIntoSlot } from './actions.js';

const LABEL = { circuit: 'Circuit', waveform: 'Input waveform', patterns: 'Test patterns' };

/**
 * @param {File[]} files
 * @param {'circuit'|'waveform'|'patterns'} target slot the files were dropped on
 */
export async function importFiles(files, target) {
  const read = await Promise.all(
    files.map(async (f) => ({ name: f.name, text: await readFileText(f) })),
  );
  const kinds = read.map((f) => detectKind(f.text, f.name));

  const sessionIndex = kinds.indexOf('session');
  if (sessionIndex >= 0) {
    const f = read[sessionIndex];
    const { session, error } = parseSession(f.text);
    if (error) toast.danger('Could not open the session', { description: error });
    else {
      await applySession(session, { source: `session:${f.name}` });
      toast.success(`Session ${f.name} restored`);
    }
    return;
  }

  const stimulusTargets =
    target === 'circuit'
      ? ['waveform', 'patterns']
      : [target, target === 'waveform' ? 'patterns' : 'waveform'];
  const jobs = [];
  let circuitTaken = false;
  read.forEach((f, i) => {
    let slot;
    if (kinds[i] === 'circuit' && !circuitTaken) {
      slot = 'circuit';
      circuitTaken = true;
    } else if (kinds[i] === 'stimulus' && stimulusTargets.length) {
      slot = stimulusTargets.shift();
    } else if (kinds[i] === 'unknown' && read.length === 1) {
      slot = target;
    } else {
      toast.warning(`Skipped ${f.name}`, {
        description: 'GateWave could not tell where this file belongs.',
      });
      return;
    }
    if (slot !== target && read.length === 1) {
      toast(`${f.name} looks like ${slot === 'circuit' ? 'a circuit' : 'a stimulus'}`, {
        description: `Loaded into the ${LABEL[slot]} slot.`,
      });
    }
    jobs.push([slot, f]);
  });
  // The circuit first, so stimuli are checked against it.
  jobs.sort((a, b) => (a[0] === 'circuit' ? -1 : b[0] === 'circuit' ? 1 : 0));
  for (const [slot, f] of jobs)
    await loadIntoSlot(slot, { text: f.text, name: f.name, source: `upload:${f.name}` });
}

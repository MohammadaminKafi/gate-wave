import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from '@heroui/react';
import { useSim } from '../state/store.js';
import { applySession } from '../state/actions.js';
import { loadLastSession } from '../services/storage.js';
import { useTour } from '../state/tour.js';
import { t } from '../i18n/en.js';

let offered = false;

/** Offers to restore the previous session once per page load (spec §4 "Should", §11). */
export function useSessionRestore() {
  const [params] = useSearchParams();
  const hasDeepLink = params.has('sample') || params.has('stimulus') || params.has('patterns');
  useEffect(() => {
    if (offered || hasDeepLink || useTour.getState().active) return;
    offered = true;
    if (useSim.getState().slots.circuit.text) return;
    loadLastSession()
      .then((session) => {
        if (!session?.circuit?.text || useSim.getState().slots.circuit.text) return;
        const names = [session.circuit, session.waveform, session.patterns]
          .filter(Boolean)
          .map((x) => x.name);
        const id = toast(t.session.restoreTitle, {
          description: names.join(', '),
          timeout: 12000,
          actionProps: {
            children: t.session.restore,
            onPress: () => {
              toast.close(id);
              applySession(session, { source: 'session' });
            },
          },
        });
      })
      .catch(() => {});
  }, [hasDeepLink]);
}

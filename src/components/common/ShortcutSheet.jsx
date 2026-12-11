import { Kbd, Modal } from '@heroui/react';
import { modKey } from '../../hooks/useShortcuts.js';

const ROWS = [
  [['mod', 'Enter'], 'Run the simulation'],
  [['Esc'], 'Cancel a running simulation'],
  [['mod', 'O'], 'Open a circuit file'],
  [['?'], 'Show this list'],
  [['mod', 'Enter'], 'Apply (in the source editor)'],
];

export default function ShortcutSheet({ isOpen, onOpenChange }) {
  const mod = modKey();
  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container size="sm">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>Keyboard shortcuts</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 text-sm">
              {ROWS.map(([keys, what]) => (
                <div key={what} className="contents">
                  <dt className="flex gap-1">
                    {keys.map((k) => (
                      <Kbd key={k}>{k === 'mod' ? mod : k}</Kbd>
                    ))}
                  </dt>
                  <dd>{what}</dd>
                </div>
              ))}
            </dl>
          </Modal.Body>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

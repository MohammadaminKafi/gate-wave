import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Input, Label, Modal, TextField } from '@heroui/react';
import { useSim } from '../../state/store.js';
import { loadIntoSlot } from '../../state/actions.js';
import { DiagnosticList } from '../common/DiagnosticList.jsx';
import { modKey } from '../../hooks/useShortcuts.js';

const LINE_PX = 20;
const TITLES = { circuit: 'Circuit source', waveform: 'Input waveform', patterns: 'Test patterns' };
const DEFAULT_NAMES = {
  circuit: 'pasted.isc',
  waveform: 'pasted_waveform.vec',
  patterns: 'pasted_patterns.vec',
};

function Editor({ slotId, line, onClose }) {
  const slot = useSim((s) => s.slots[slotId]);
  const [text, setText] = useState(slot.text);
  const [name, setName] = useState(slot.name || DEFAULT_NAMES[slotId]);
  const taRef = useRef(null);
  const gutterRef = useRef(null);
  const lineCount = useMemo(() => text.split('\n').length, [text]);
  const numbers = useMemo(
    () => Array.from({ length: lineCount }, (_, i) => i + 1).join('\n'),
    [lineCount],
  );
  const marks = useMemo(() => {
    const m = new Map();
    for (const d of slot.diagnostics) {
      if (d.line == null) continue;
      if (d.severity === 'error' || !m.has(d.line)) m.set(d.line, d.severity);
    }
    return [...m];
  }, [slot.diagnostics]);

  const jumpTo = (n) => {
    const ta = taRef.current;
    if (!ta) return;
    const lines = ta.value.split('\n');
    let start = 0;
    for (let i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
    const end = start + (lines[n - 1]?.length ?? 0);
    ta.focus();
    ta.setSelectionRange(start, end);
    ta.scrollTop = Math.max(0, (n - 1) * LINE_PX - ta.clientHeight / 3);
  };
  useEffect(() => {
    if (line) setTimeout(() => jumpTo(line), 50);
  }, [line]);

  const apply = async () => {
    if (text !== slot.text || name !== slot.name) {
      await loadIntoSlot(slotId, { text, name: name || DEFAULT_NAMES[slotId], source: 'paste' });
    }
    onClose();
  };

  return (
    <Modal.Dialog
      className="sm:max-w-4xl"
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          apply();
        }
      }}
    >
      <Modal.CloseTrigger />
      <Modal.Header>
        <Modal.Heading>{TITLES[slotId]}</Modal.Heading>
      </Modal.Header>
      <Modal.Body className="gap-3">
        <TextField value={name} onChange={setName} className="max-w-sm">
          <Label>File name</Label>
          <Input />
        </TextField>
        <div className="relative flex h-[55vh] overflow-hidden rounded-lg border border-border bg-field font-mono text-[13px]">
          <pre
            ref={gutterRef}
            aria-hidden="true"
            className="relative m-0 shrink-0 overflow-hidden border-e border-separator bg-surface-secondary px-2 py-2 text-end text-muted select-none"
            style={{ lineHeight: `${LINE_PX}px` }}
          >
            {marks.map(([n, sev]) => (
              <span
                key={n}
                className={`absolute inset-x-0 ${sev === 'error' ? 'bg-danger/25' : 'bg-warning/25'}`}
                style={{ top: 8 + (n - 1) * LINE_PX, height: LINE_PX }}
              />
            ))}
            <span className="relative">{numbers}</span>
          </pre>
          <textarea
            ref={taRef}
            aria-label={`${TITLES[slotId]} text`}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onScroll={(e) => {
              if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
            }}
            wrap="off"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            className="min-w-0 flex-1 resize-none bg-transparent px-3 py-2 outline-none"
            style={{ lineHeight: `${LINE_PX}px` }}
            placeholder={
              slotId === 'circuit'
                ? '    1     1gat inpt    1   0\n…'
                : 'Input: 3 1 5 2 4 time\n10110 0\n01001 1'
            }
          />
        </div>
        {slot.diagnostics.length > 0 && (
          <div className="max-h-40 overflow-auto rounded-lg border border-separator">
            <p className="px-2 pt-2 text-xs text-muted">
              Diagnostics of the last applied version; select one to jump to its line.
            </p>
            <DiagnosticList diagnostics={slot.diagnostics} onSelect={(d) => jumpTo(d.line)} />
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <span className="me-auto text-xs text-muted">
          {lineCount} lines · {modKey()}+Enter applies
        </span>
        <Button slot="close" variant="secondary">
          Cancel
        </Button>
        <Button onPress={apply}>Apply</Button>
      </Modal.Footer>
    </Modal.Dialog>
  );
}

/** Paste / edit modal for one slot, opened through the store (`editor: { slot, line }`). */
export default function SourceEditorModal() {
  const editor = useSim((s) => s.editor);
  const close = () => useSim.setState({ editor: null });
  return (
    <Modal.Backdrop isOpen={!!editor} onOpenChange={(open) => !open && close()}>
      <Modal.Container size="lg" scroll="inside">
        {editor && (
          <Editor
            key={`${editor.slot}:${editor.line}`}
            slotId={editor.slot}
            line={editor.line}
            onClose={close}
          />
        )}
      </Modal.Container>
    </Modal.Backdrop>
  );
}

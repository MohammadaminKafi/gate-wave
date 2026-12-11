import { Button, Modal } from '@heroui/react';
import { downloadFile } from '../../services/files.js';
import { t } from '../../i18n/en.js';

/** Read-only source preview with line numbers. */
export default function SourcePreviewModal({ file, onClose }) {
  const lines = file ? file.text.replace(/\r\n?/g, '\n').split('\n') : [];
  return (
    <Modal.Backdrop isOpen={!!file} onOpenChange={(open) => !open && onClose()}>
      <Modal.Container size="lg" scroll="inside">
        {file && (
          <Modal.Dialog>
            <Modal.CloseTrigger />
            <Modal.Header>
              <Modal.Heading>{file.name}</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
              <pre className="max-h-[60vh] overflow-auto rounded-lg border border-separator bg-surface-secondary p-3 font-mono text-xs leading-5">
                {lines.map((l, i) => (
                  <div key={i} className="flex gap-3">
                    <span className="w-8 shrink-0 text-end text-muted select-none">{i + 1}</span>
                    <span className="whitespace-pre">{l}</span>
                  </div>
                ))}
              </pre>
            </Modal.Body>
            <Modal.Footer>
              <Button
                variant="secondary"
                onPress={() => downloadFile(file.text, file.name, 'text/plain')}
              >
                {t.common.download}
              </Button>
              <Button slot="close">{t.common.close}</Button>
            </Modal.Footer>
          </Modal.Dialog>
        )}
      </Modal.Container>
    </Modal.Backdrop>
  );
}

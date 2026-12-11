import { useState } from 'react';
import { Button, Description, FieldError, Input, Label, Modal, TextField } from '@heroui/react';
import { fetchText } from '../../services/files.js';

/** "Load from URL" dialog. GitHub "blob" links are converted to raw file links. */
export default function UrlDialog({ isOpen, onOpenChange, onLoaded, title }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetchText(url);
      await onLoaded(res);
      onOpenChange(false);
      setUrl('');
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal.Backdrop isOpen={isOpen} onOpenChange={onOpenChange}>
      <Modal.Container size="md">
        <Modal.Dialog>
          <Modal.CloseTrigger />
          <Modal.Header>
            <Modal.Heading>{title}</Modal.Heading>
          </Modal.Header>
          <Modal.Body>
            <form
              id="url-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (url.trim()) load();
              }}
            >
              <TextField value={url} onChange={setUrl} isInvalid={!!error} autoFocus>
                <Label>File address</Label>
                <Input type="url" placeholder="https://raw.githubusercontent.com/…/t.isc" />
                <Description>
                  The server must allow other sites to read the file (GitHub and jsDelivr do).
                </Description>
                <FieldError>{error}</FieldError>
              </TextField>
            </form>
          </Modal.Body>
          <Modal.Footer>
            <Button slot="close" variant="secondary">
              Cancel
            </Button>
            <Button type="submit" form="url-form" isPending={busy} isDisabled={!url.trim()}>
              Load
            </Button>
          </Modal.Footer>
        </Modal.Dialog>
      </Modal.Container>
    </Modal.Backdrop>
  );
}

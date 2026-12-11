import { useState } from 'react';
import { Button, Input, Label, TextField } from '@heroui/react';
import { IconChevronLeft, IconChevronRight } from '../common/icons.jsx';

const fmt = (n) => Number(n).toLocaleString('en');

/** Prev / Next pager with a page-number field (page counts can reach the thousands). */
export default function Pager({ page, pageSize, total, onPage, unit = 'rows', extra }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const [draft, setDraft] = useState(null);
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  const go = (p) => onPage(Math.max(0, Math.min(pages - 1, p)));
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted tabular" aria-live="polite">
        {fmt(first)}–{fmt(last)} of {fmt(total)} {unit}
        {extra}
      </span>
      <div className="ms-auto flex items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label="Previous page"
          isDisabled={page === 0}
          onPress={() => go(page - 1)}
        >
          <IconChevronLeft />
        </Button>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(draft);
            if (Number.isInteger(n)) go(n - 1);
            setDraft(null);
          }}
        >
          <TextField
            value={draft ?? String(page + 1)}
            onChange={setDraft}
            onBlur={() => setDraft(null)}
            className="w-16"
            aria-label={`Page (1 to ${pages})`}
          >
            <Label className="sr-only">Page</Label>
            <Input className="h-8 text-center tabular" inputMode="numeric" />
          </TextField>
        </form>
        <span className="text-muted tabular">/ {fmt(pages)}</span>
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label="Next page"
          isDisabled={page >= pages - 1}
          onPress={() => go(page + 1)}
        >
          <IconChevronRight />
        </Button>
      </div>
    </div>
  );
}

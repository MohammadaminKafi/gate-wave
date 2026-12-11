import { useState } from 'react';
import { Button, Input, Label, TextField } from '@heroui/react';
import { IconChevronLeft, IconChevronRight } from '../common/icons.jsx';
import { t } from '../../i18n/en.js';

/** Prev / Next pager with a page-number field (page counts can reach the thousands). */
export default function Pager({ page, pageSize, total, onPage, unit = t.pager.rowsUnit, extra }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const [draft, setDraft] = useState(null);
  const first = total === 0 ? 0 : page * pageSize + 1;
  const last = Math.min(total, (page + 1) * pageSize);
  const go = (p) => onPage(Math.max(0, Math.min(pages - 1, p)));
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted tabular" aria-live="polite">
        {t.pager.range(first, last, total, unit)}
        {extra}
      </span>
      <div className="ms-auto flex items-center gap-1">
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label={t.pager.previous}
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
            aria-label={t.pager.pageAria(pages)}
          >
            <Label className="sr-only">{t.pager.page}</Label>
            <Input className="h-8 text-center tabular" inputMode="numeric" />
          </TextField>
        </form>
        <span className="text-muted tabular">{t.pager.of(pages)}</span>
        <Button
          size="sm"
          variant="ghost"
          isIconOnly
          aria-label={t.pager.next}
          isDisabled={page >= pages - 1}
          onPress={() => go(page + 1)}
        >
          <IconChevronRight />
        </Button>
      </div>
    </div>
  );
}

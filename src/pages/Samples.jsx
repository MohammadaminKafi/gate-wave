import { useMemo, useState } from 'react';
import { Label, ListBox, SearchField, Select } from '@heroui/react';
import { COURSE_SAMPLES, SAMPLES_COPIED_AT } from '../services/samples.js';
import { getSimSession } from '../workers/simClient.js';
import { useAsync } from '../hooks/useAsync.js';
import { EXTRA_CIRCUITS } from '../config/extraCircuits.js';
import { SAMPLE_SOURCE, urls } from '../config/samples.js';
import SampleCard from '../components/samples/SampleCard.jsx';
import SourcePreviewModal from '../components/samples/SourcePreviewModal.jsx';
import BatchRun from '../components/samples/BatchRun.jsx';
import { RichText } from '../components/common/RichText.jsx';
import { t } from '../i18n/en.js';

const P = t.samples;

const SORTS = ['name', 'size', 'gates', 'pis'].map((id) => [id, P.sorts[id]]);

const EXTRAS = EXTRA_CIRCUITS.map((x) => ({
  name: x.name,
  id: x.id,
  title: x.title,
  description: x.description,
  size: x.text.length,
  text: x.text,
}));

/** Statistics of every sample: computed once per visit to the app, in a short-lived worker. */
let statsPromise = null;
function loadStats() {
  statsPromise ??= getSimSession()
    .withDisposableWorker((c) =>
      c.request('inspect', {
        items: [...COURSE_SAMPLES, ...EXTRAS].map(({ name, text }) => ({ name, text })),
      }),
    )
    .then(({ items }) => new Map(items.map((i) => [i.name, i])))
    .catch((e) => {
      statsPromise = null;
      throw e;
    });
  return statsPromise;
}

function sortValue(f, key) {
  if (key === 'size') return f.size;
  if (key === 'gates') return f.info?.stats?.gates ?? -1;
  if (key === 'pis') return f.info?.stats?.pis ?? -1;
  return f.name;
}

const copiedOn = SAMPLES_COPIED_AT
  ? new Date(SAMPLES_COPIED_AT).toLocaleDateString(undefined, { dateStyle: 'medium' })
  : null;

export default function Samples() {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('name');
  const [preview, setPreview] = useState(null);
  const { data: stats, error } = useAsync('sample-stats', loadStats);
  const failed = error ? P.statsUnavailable : undefined;
  const withInfo = (f) => ({ ...f, info: stats?.get(f.name), error: failed });

  const files = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = COURSE_SAMPLES.filter((f) => !q || f.name.toLowerCase().includes(q)).map((f) => ({
      ...f,
      info: stats?.get(f.name),
      error: failed,
    }));
    return list.sort((a, b) => {
      const x = sortValue(a, sort);
      const y = sortValue(b, sort);
      return typeof x === 'string' ? x.localeCompare(y) : y - x;
    });
  }, [stats, failed, query, sort]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-end gap-3">
        <div className="me-auto">
          <h1 className="text-2xl font-semibold tracking-tight">{P.title}</h1>
          <p className="text-sm text-muted">
            {P.intro}{' '}
            <a
              className="underline"
              href={`https://github.com/${SAMPLE_SOURCE.owner}/${SAMPLE_SOURCE.repo}/tree/${SAMPLE_SOURCE.ref}/${SAMPLE_SOURCE.path}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              {SAMPLE_SOURCE.owner}/{SAMPLE_SOURCE.repo}/{SAMPLE_SOURCE.path}
            </a>
            {copiedOn ? P.introCopied(copiedOn) : P.introEnd}
          </p>
        </div>
        <SearchField value={query} onChange={setQuery} className="w-48">
          <Label className="text-xs">{P.search}</Label>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={P.searchPlaceholder} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        <Select value={sort} onChange={(v) => v && setSort(String(v))} className="w-36">
          <Label className="text-xs">{P.sortBy}</Label>
          <Select.Trigger>
            <Select.Value />
            <Select.Indicator />
          </Select.Trigger>
          <Select.Popover>
            <ListBox>
              {SORTS.map(([id, label]) => (
                <ListBox.Item key={id} id={id} textValue={label}>
                  {label}
                  <ListBox.ItemIndicator />
                </ListBox.Item>
              ))}
            </ListBox>
          </Select.Popover>
        </Select>
      </header>
      {error && (
        <p className="-mt-3 text-xs text-danger" role="alert">
          {P.statsFailed(error.message)}
        </p>
      )}

      <section
        aria-label={P.courseAria}
        data-tour="samples-grid"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
      >
        {files.map((f) => (
          <SampleCard
            key={f.name}
            file={f}
            openHref={`/simulate?sample=${encodeURIComponent(f.name.replace(/\.isc$/, ''))}`}
            githubUrl={urls.github(f.name)}
            onPreview={() => setPreview(f)}
          />
        ))}
        {files.length === 0 && <p className="text-sm text-muted">{P.noMatch(query)}</p>}
      </section>

      <BatchRun files={COURSE_SAMPLES} />

      <section aria-labelledby="extras-title" className="flex flex-col gap-3">
        <div>
          <h2 id="extras-title" className="text-lg font-semibold">
            {P.extrasTitle}
          </h2>
          <p className="text-sm text-muted">
            <RichText text={P.extrasBody} />
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {EXTRAS.map((f) => (
            <SampleCard
              key={f.name}
              file={withInfo(f)}
              openHref={`/simulate?sample=extra:${f.id}`}
              onPreview={() => setPreview(f)}
            />
          ))}
        </div>
      </section>

      <SourcePreviewModal file={preview} onClose={() => setPreview(null)} />
    </div>
  );
}

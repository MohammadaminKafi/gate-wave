import { useMemo, useState } from 'react';
import { Button, Label, ListBox, SearchField, Select, toast } from '@heroui/react';
import { listSamples, loadSample } from '../services/samples.js';
import { getSimSession } from '../workers/simClient.js';
import { useAsync } from '../hooks/useAsync.js';
import { EXTRA_CIRCUITS } from '../config/extraCircuits.js';
import { SAMPLE_SOURCE, urls } from '../config/samples.js';
import SampleCard from '../components/samples/SampleCard.jsx';
import SourcePreviewModal from '../components/samples/SourcePreviewModal.jsx';
import BatchRun from '../components/samples/BatchRun.jsx';
import { IconRefresh } from '../components/common/icons.jsx';
import { RichText } from '../components/common/RichText.jsx';
import { t } from '../i18n/en.js';

const P = t.samples;

let lastFallbackToast = -1;

const SORTS = ['name', 'size', 'gates', 'pis'].map((id) => [id, P.sorts[id]]);

/** Listing + contents + statistics (computed in a worker). */
async function loadAll(refresh) {
  const listing = await listSamples({ refresh });
  const files = await Promise.all(
    listing.files.map(async (f) => {
      try {
        const r = await loadSample(f, { refresh });
        return { ...f, text: r.text, origin: r.origin, errors: r.errors };
      } catch (e) {
        return { ...f, error: e.message };
      }
    }),
  );
  const extras = EXTRA_CIRCUITS.map((x) => ({
    name: x.name,
    id: x.id,
    title: x.title,
    description: x.description,
    size: x.text.length,
    text: x.text,
    origin: 'bundled',
  }));
  const items = [...files, ...extras]
    .filter((f) => f.text)
    .map((f) => ({ name: f.name, text: f.text }));
  const { items: info } = await getSimSession().withDisposableWorker((c) =>
    c.request('inspect', { items }),
  );
  const byName = new Map(info.map((i) => [i.name, i]));
  const withInfo = (f) => ({ ...f, info: byName.get(f.name) });
  return { listing, files: files.map(withInfo), extras: extras.map(withInfo) };
}

function sortValue(f, key) {
  if (key === 'size') return f.size;
  if (key === 'gates') return f.info?.stats?.gates ?? -1;
  if (key === 'pis') return f.info?.stats?.pis ?? -1;
  return f.name;
}

export default function Samples() {
  const [refreshes, setRefreshes] = useState(0);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('name');
  const [preview, setPreview] = useState(null);
  const { data, error, loading } = useAsync(`samples:${refreshes}`, async () => {
    const res = await loadAll(refreshes > 0);
    const fallback =
      res.files.some((f) => f.origin === 'snapshot') || res.listing.origin === 'snapshot';
    // Once per refresh (React StrictMode runs this loader twice in development).
    if (fallback && lastFallbackToast !== refreshes) {
      lastFallbackToast = refreshes;
      const id = toast.warning(P.unreachable, {
        description: P.unreachableBody,
        timeout: 8000,
        actionProps: {
          children: t.common.retry,
          onPress: () => (toast.close(id), setRefreshes((n) => n + 1)),
        },
      });
    }
    return res;
  });

  const files = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    const list = data.files.filter((f) => !q || f.name.toLowerCase().includes(q));
    return list.sort((a, b) => {
      const x = sortValue(a, sort);
      const y = sortValue(b, sort);
      return typeof x === 'string' ? x.localeCompare(y) : y - x;
    });
  }, [data, query, sort]);

  const synced = data?.listing.fetchedAt ? new Date(data.listing.fetchedAt) : null;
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
            {P.introEnd}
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
        <Button variant="secondary" onPress={() => setRefreshes((n) => n + 1)} isPending={loading}>
          <IconRefresh /> {P.refresh}
        </Button>
      </header>
      <p className="-mt-3 text-xs text-muted" aria-live="polite">
        {loading && P.loadingList}
        {data &&
          `${P.listing(data.listing.origin)}${synced ? P.lastSynced(synced.toLocaleString()) : ''}`}
        {error && P.loadFailed(error.message)}
      </p>

      <section aria-label={P.courseAria} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {files.map((f) => (
          <SampleCard
            key={f.name}
            file={f}
            openHref={`/simulate?sample=${encodeURIComponent(f.name.replace(/\.isc$/, ''))}`}
            githubUrl={urls.github(f.name)}
            onPreview={() => setPreview(f)}
          />
        ))}
        {data && files.length === 0 && <p className="text-sm text-muted">{P.noMatch(query)}</p>}
      </section>

      {data && <BatchRun files={data.files} />}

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
          {(data?.extras ?? []).map((f) => (
            <SampleCard
              key={f.name}
              file={f}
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

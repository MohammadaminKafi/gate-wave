import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Accordion } from '@heroui/react';
import { SECTIONS } from '../help/sections.jsx';
import { IconLink } from '../components/common/icons.jsx';

/** Help (spec §8.5): one accordion section per topic; #/help/<id> opens and scrolls to it. */
export default function Help() {
  const { section } = useParams();
  const navigate = useNavigate();
  const current = SECTIONS.some((s) => s.id === section) ? section : null;

  useEffect(() => {
    if (current) document.getElementById(`help-${current}`)?.scrollIntoView({ block: 'start' });
  }, [current]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="text-2xl font-semibold tracking-tight">Help</h1>
      <p className="mt-1 text-sm text-muted">
        How GateWave reads circuits and stimuli, and how both simulators work.
      </p>
      <nav aria-label="Help topics" className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {SECTIONS.map((s) => (
          <a
            key={s.id}
            href={`#/help/${s.id}`}
            className={`underline-offset-2 hover:underline ${s.id === current ? 'text-accent' : 'text-muted'}`}
          >
            {s.title}
          </a>
        ))}
      </nav>
      <Accordion
        className="mt-6"
        variant="surface"
        expandedKeys={current ? [current] : []}
        onExpandedChange={(keys) => {
          const next = [...keys].find((k) => k !== current) ?? null;
          navigate(next ? `/help/${next}` : '/help', { replace: true });
        }}
      >
        {SECTIONS.map(({ id, title, Body }) => (
          <Accordion.Item key={id} id={id}>
            <Accordion.Heading id={`help-${id}`} className="scroll-mt-20">
              <Accordion.Trigger>
                {title}
                <Accordion.Indicator />
              </Accordion.Trigger>
            </Accordion.Heading>
            <Accordion.Panel>
              <Accordion.Body className="flex flex-col gap-3 text-sm">
                <Body />
                <a
                  href={`#/help/${id}`}
                  className="inline-flex w-fit items-center gap-1 text-xs text-muted hover:underline"
                >
                  <IconLink className="size-3" /> Link to this section
                </a>
              </Accordion.Body>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion>
    </div>
  );
}

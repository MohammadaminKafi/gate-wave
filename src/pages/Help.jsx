import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Accordion, Button } from '@heroui/react';
import { SECTIONS } from '../help/sections.jsx';
import { IconCompass, IconLink } from '../components/common/icons.jsx';
import { startTour } from '../state/tour.js';
import { t } from '../i18n/en.js';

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
      <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
        <div className="me-auto">
          <h1 className="text-2xl font-semibold tracking-tight">{t.help.title}</h1>
          <p className="mt-1 text-sm text-muted">{t.help.subtitle}</p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Button onPress={startTour}>
            <IconCompass /> {t.tour.start}
          </Button>
          <p className="text-xs text-muted">{t.tour.startHint}</p>
        </div>
      </div>
      <nav
        aria-label={t.help.topics}
        data-tour="help-topics"
        className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-sm"
      >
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
                  <IconLink className="size-3" /> {t.help.sectionLink}
                </a>
              </Accordion.Body>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion>
    </div>
  );
}

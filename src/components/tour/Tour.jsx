import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Button, toast } from '@heroui/react';
import { STEPS } from '../../tour/steps.js';
import { DOCK_WIDTH, EDGE, GAP, placeCard } from '../../tour/placement.js';
import { canRestore, restoreSetAside, setAside } from '../../tour/session.js';
import { endTour, goToStep, useTour } from '../../state/tour.js';
import { RichText } from '../common/RichText.jsx';
import { IconCheck, IconClose, IconCompass, IconPointer } from '../common/icons.jsx';
import { modKey } from '../../hooks/useShortcuts.js';
import { t } from '../../i18n/en.js';

const T = t.tour;
/** Space between the highlighted element and the spotlight's edge. */
const PAD = 6;
const POLL_MS = 200;

const onPage = (step, path) => !step.page || path === step.page || path.startsWith(`${step.page}/`);
/** Route path of the hash router (#/simulate?… → /simulate). */
const currentPath = () => window.location.hash.replace(/^#/, '').split('?')[0] || '/';
const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const headerBottom = () =>
  Math.max(0, document.querySelector('header')?.getBoundingClientRect().bottom ?? 0);

/** Step preparations run one after the other: a later step may rely on an earlier one. */
let chain = Promise.resolve();

/**
 * Scrolls a newly highlighted element into view unless enough of it is visible already. When the
 * card cannot sit beside it, the element goes to the top so that the card fits below it.
 * @returns {boolean} whether it scrolled
 */
function reveal(el, hole, card, view) {
  const docked = view.width < DOCK_WIDTH;
  const top = view.top + 8;
  const bottom = (docked ? view.height * 0.45 : view.height) - 8;
  const height = hole.bottom - hole.top;
  const fits = height <= bottom - top;
  const beside = Math.max(hole.left, view.width - hole.right) >= card.width + GAP + EDGE;
  const stack = !docked && !beside && height + card.height + 2 * GAP <= bottom - top;
  let visible;
  if (fits) visible = hole.top >= top && hole.bottom <= bottom;
  else visible = hole.top >= top && hole.top <= top + (bottom - top) * 0.25;
  // Stacked: the card must also fit above or below without covering the element.
  if (visible && stack) visible = ['below', 'above'].includes(placeCard(hole, card, view).mode);
  if (visible) return false;
  el.scrollIntoView({
    block: fits && !docked && !stack ? 'center' : 'start',
    behavior: reducedMotion() ? 'auto' : 'smooth',
  });
  return true;
}

async function restore() {
  await restoreSetAside();
  toast.success(T.restored);
}

/** After the tour ends early: offers to bring back what the user had. */
async function offerRestore() {
  if (!(await canRestore())) return;
  const id = toast(T.restoreTitle, {
    description: T.restoreBody,
    timeout: 15000,
    actionProps: {
      children: T.restore,
      onPress: () => {
        toast.close(id);
        restore();
      },
    },
  });
}

function leave() {
  endTour();
  offerRestore();
}

/** The card's content for one step (keyed by step, so its state starts fresh). */
function StepCard({ index, here, restorable }) {
  const step = STEPS[index];
  const text = T.steps[step.id];
  const first = index === 0;
  const last = index === STEPS.length - 1;
  const navigate = useNavigate();
  const titleRef = useRef(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(!!step.prepare);
  const [error, setError] = useState(null);

  // Entering the step: its page, its preparation, focus on its title.
  useEffect(() => {
    let live = true;
    if (!onPage(step, currentPath())) navigate(step.page);
    titleRef.current?.focus({ preventScroll: true });
    if (step.prepare) {
      chain = chain.catch(() => {}).then(() => step.prepare());
      chain.then(
        () => live && setBusy(false),
        (e) => {
          if (!live) return;
          setBusy(false);
          setError(e.message);
        },
      );
    }
    return () => {
      live = false;
    };
  }, [navigate, step]);

  // The task: checked a few times a second (some tasks live in a component's state or the DOM).
  useEffect(() => {
    if (!step.done || done) return undefined;
    const id = setInterval(() => {
      try {
        if (step.done()) setDone(true);
      } catch {
        /* not there yet */
      }
    }, POLL_MS);
    return () => clearInterval(id);
  }, [step, done]);

  const doIt = async () => {
    setBusy(true);
    setError(null);
    try {
      await chain.catch(() => {});
      await step.doIt();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const next = () => goToStep(Math.min(index + 1, STEPS.length - 1));
  const back = () => goToStep(Math.max(index - 1, 0));
  const vars = { mod: modKey() };
  const page = step.page && T.pages[step.page];
  const ready = !text.task || done;

  return (
    <>
      <div className="flex items-center gap-2 text-xs text-muted">
        <IconCompass className="size-4 text-accent" />
        <span className="font-medium text-foreground">{T.chapters[step.chapter]}</span>
        <span className="tabular">{T.stepOf(index + 1, STEPS.length)}</span>
        <Button
          isIconOnly
          size="sm"
          variant="ghost"
          aria-label={T.end}
          onPress={leave}
          className="-my-1 -me-2 ms-auto"
        >
          <IconClose />
        </Button>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface-secondary" aria-hidden="true">
        <div
          className="h-full rounded-full bg-accent"
          style={{ width: `${((index + 1) / STEPS.length) * 100}%` }}
        />
      </div>

      <h2
        id="tour-title"
        ref={titleRef}
        tabIndex={-1}
        className="text-base font-semibold tracking-tight outline-none"
      >
        {text.title}
      </h2>
      <p id="tour-body" className="text-sm leading-relaxed text-muted">
        <RichText text={text.body} vars={vars} />
      </p>
      {first && restorable && <p className="text-xs text-muted">{T.setAside}</p>}

      {!here && page && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-secondary p-3 text-sm">
          <span className="me-auto">{T.elsewhere(page)}</span>
          <Button size="sm" variant="secondary" onPress={() => navigate(step.page)}>
            {T.goThere(page)}
          </Button>
        </div>
      )}

      {text.task && (
        <div className="gw-tour-task" data-done={done ? '' : undefined}>
          <div className="flex items-start gap-2">
            {done ? (
              <IconCheck className="gw-tour-label mt-0.5 size-4 shrink-0" />
            ) : (
              <IconPointer className="gw-tour-label mt-0.5 size-4 shrink-0" />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="gw-tour-label text-xs font-semibold">
                {done ? T.done : T.yourTurn}
              </span>
              <span className="text-sm">
                <RichText text={text.task} vars={vars} />
              </span>
            </div>
          </div>
          {!done && step.doIt && (
            <Button
              size="sm"
              variant="tertiary"
              className="self-end"
              onPress={doIt}
              isDisabled={busy}
            >
              {T.doIt}
            </Button>
          )}
        </div>
      )}
      <p className="sr-only" aria-live="polite">
        {done ? T.done : ''}
      </p>
      {busy && (
        <p className="text-xs text-muted" role="status">
          {T.preparing}
        </p>
      )}
      {error && (
        <p className="text-xs text-danger" role="alert">
          {T.prepareFailed(error)}
        </p>
      )}

      <div className="flex items-center gap-2 pt-1">
        {first ? (
          <>
            <Button size="sm" variant="ghost" onPress={leave}>
              {T.notNow}
            </Button>
            <Button size="sm" className="ms-auto" onPress={next}>
              {T.begin}
            </Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="ghost" onPress={back}>
              {T.back}
            </Button>
            <span className="ms-auto" />
            {last && restorable && (
              <Button
                size="sm"
                variant="secondary"
                onPress={() => {
                  endTour();
                  restore();
                }}
              >
                {T.restore}
              </Button>
            )}
            <Button
              size="sm"
              variant={ready ? 'primary' : 'secondary'}
              onPress={last ? endTour : next}
            >
              {last ? T.finish : ready ? T.next : T.skip}
            </Button>
          </>
        )}
      </div>
    </>
  );
}

/**
 * The guided tour: a spotlight on one element of the page and a card that explains it and asks
 * for a small hands-on task. The card is a non-modal dialog, so the page stays usable.
 */
export default function Tour() {
  const index = useTour((s) => s.index);
  const step = STEPS[index];
  const { pathname } = useLocation();
  const here = onPage(step, pathname);
  const [restorable, setRestorable] = useState(false);

  const cardRef = useRef(null);
  const spotRef = useRef(null);
  const revealed = useRef(false);
  const latest = useRef({ step, here });
  useLayoutEffect(() => {
    latest.current = { step, here };
  });
  useLayoutEffect(() => {
    revealed.current = false;
  }, [index]);

  // Start: set the user's work aside. End: focus goes back to where it was.
  useEffect(() => {
    const before = document.activeElement;
    let live = true;
    setAside().then((worth) => live && setRestorable(worth));
    return () => {
      live = false;
      // The element focused before the tour, or the page's main content if it is gone.
      const target =
        before instanceof HTMLElement && before.isConnected && before !== document.body
          ? before
          : document.getElementById('main');
      target?.focus({ preventScroll: true });
    };
  }, []);

  // Spotlight and card follow the highlighted element every frame (scrolling, resizing, loading).
  useEffect(() => {
    let raf = 0;
    let last = '';
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const card = cardRef.current;
      const spot = spotRef.current;
      if (!card || !spot) return;
      const { step: s, here: on } = latest.current;
      const view = {
        width: document.documentElement.clientWidth,
        height: document.documentElement.clientHeight,
        top: headerBottom(),
      };
      const el = s.target && on ? document.querySelector(`[data-tour="${s.target}"]`) : null;
      let r = el?.getBoundingClientRect() ?? null;
      if (r && r.width === 0 && r.height === 0) r = null;
      const hole = r && {
        top: r.top - PAD,
        left: r.left - PAD,
        right: r.right + PAD,
        bottom: r.bottom + PAD,
      };
      const size = { width: card.offsetWidth, height: card.offsetHeight };
      if (hole && !revealed.current) {
        revealed.current = true;
        if (reveal(el, hole, size, view)) return;
      }
      const mode = !s.target ? 'all' : hole ? 'hole' : 'none';
      const place = placeCard(hole, size, view);
      const key = [
        mode,
        hole && [hole.top, hole.left, hole.right, hole.bottom].map(Math.round).join(),
        place.mode,
        place.top,
        place.left,
      ].join('|');
      if (key === last) return;
      last = key;
      spot.dataset.mode = mode;
      if (hole) {
        spot.style.top = `${Math.round(hole.top)}px`;
        spot.style.left = `${Math.round(hole.left)}px`;
        spot.style.width = `${Math.round(hole.right - hole.left)}px`;
        spot.style.height = `${Math.round(hole.bottom - hole.top)}px`;
      }
      card.dataset.place = place.mode;
      card.style.top = place.mode === 'dock' ? '' : `${place.top}px`;
      card.style.left = place.mode === 'dock' ? '' : `${place.left}px`;
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      <div ref={spotRef} className="gw-tour-spot" aria-hidden="true" />
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        className="gw-tour-card"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            leave();
          }
        }}
      >
        <StepCard key={index} index={index} here={here} restorable={restorable} />
      </div>
    </>
  );
}

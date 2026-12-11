import { useEffect, useEffectEvent } from 'react';

/**
 * True while keyboard focus is inside a modal, drawer, menu or listbox (global keys must not fire
 * then). Toasts also use role="alertdialog" but never take focus, so they do not block shortcuts.
 */
const overlayOpen = () =>
  !!document.activeElement?.closest(
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]',
  );

const typing = (el) =>
  !!el &&
  (el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable);

/**
 * Global keyboard shortcuts (spec §8.1): Ctrl/⌘+Enter run, Esc cancel, Ctrl/⌘+O open a circuit,
 * ? shortcut sheet.
 * @param {{ onRun?: () => void, onCancel?: () => boolean|void, onOpen?: () => void, onHelp?: () => void }} handlers
 */
export function useShortcuts(handlers) {
  const handle = useEffectEvent((e) => {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter') {
      if (overlayOpen()) return;
      e.preventDefault();
      handlers.onRun?.();
    } else if (e.key === 'Escape') {
      if (overlayOpen()) return;
      if (handlers.onCancel?.()) e.preventDefault();
    } else if (mod && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      if (!overlayOpen()) handlers.onOpen?.();
    } else if (e.key === '?' && !mod && !e.altKey) {
      if (typing(document.activeElement) || overlayOpen()) return;
      e.preventDefault();
      handlers.onHelp?.();
    }
  });
  useEffect(() => {
    const listener = (e) => handle(e);
    // Capture phase: React Aria buttons stop Enter keydowns from bubbling.
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, []);
}

/** Platform-aware modifier label. */
export const modKey = () =>
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
    ? '⌘'
    : 'Ctrl';

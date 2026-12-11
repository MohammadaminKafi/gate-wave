import { create } from 'zustand';

/**
 * Which simulator overlay is open. A store of its own, so opening the settings drawer or a dialog
 * re-renders only that overlay, not the whole page with its result tables.
 */
export const useUi = create(() => ({
  settingsOpen: false,
  shortcutsOpen: false,
  /** Stimulus slot the generator dialog is open for, or null. */
  generatorSlot: null,
}));

export const setSettingsOpen = (settingsOpen) => useUi.setState({ settingsOpen });
export const setShortcutsOpen = (shortcutsOpen) => useUi.setState({ shortcutsOpen });
export const setGeneratorSlot = (generatorSlot) => useUi.setState({ generatorSlot });

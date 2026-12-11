import { create } from 'zustand';

/** The guided tour: whether it runs and which step it shows (steps: src/tour/steps.js). */
export const useTour = create(() => ({ active: false, index: 0 }));

export const startTour = () => useTour.setState({ active: true, index: 0 });
export const endTour = () => useTour.setState({ active: false, index: 0 });
export const goToStep = (index) => useTour.setState({ index });

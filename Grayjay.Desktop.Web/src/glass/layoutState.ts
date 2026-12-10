// Small shared layout state for the glass build.
import { createSignal } from 'solid-js';

/** True while the main (left) sidebar is open at full width. */
export const [sidebarOpen, setSidebarOpen] = createSignal(false);
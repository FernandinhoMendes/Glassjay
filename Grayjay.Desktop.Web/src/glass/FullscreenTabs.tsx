// Tabs while a video is fullscreen: move the mouse to the left edge and the tab list slides in;
// it slides away again shortly after the mouse leaves it.
import { Component, Show, createSignal, onCleanup } from 'solid-js';
import SideBarTabs from './SideBarTabs';
import { tabs } from './tabs';

const FullscreenTabs: Component = () => {
  const [open, setOpen] = createSignal(false);
  let hideTimer: number | undefined;
  const show = () => { window.clearTimeout(hideTimer); setOpen(true); };
  const hideSoon = () => { window.clearTimeout(hideTimer); hideTimer = window.setTimeout(() => setOpen(false), 450); };
  onCleanup(() => window.clearTimeout(hideTimer));

  return (
    <>
      <Show when={tabs().length}>
        <div class="g-fs-tabs-edge" onMouseEnter={show} onMouseMove={show} />
        <div class="g-fs-tabs" classList={{ 'g-fs-tabs-open': open() }} onMouseEnter={show} onMouseLeave={hideSoon}
          onDblClick={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onMouseMove={(e) => e.stopPropagation()}>
          <div class="g-fs-tabs-head">Tabs<span class="g-sb-count">{tabs().length}</span></div>
          <SideBarTabs />
        </div>
      </Show>
    </>
  );
};

export default FullscreenTabs;

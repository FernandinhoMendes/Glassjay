// "Appearance" section of Settings for the glass skin. Changes apply live.
import { Component, For, JSX, Show } from 'solid-js';
import { ACCENTS, Backdrop, LayoutMode, NavStyle, StartPage, ThemeMode, glass, resetGlass, setGlass } from './settings';
import { focusable } from '../focusable'; void focusable;
import Toggle from '../components/basics/inputs/Toggle';
import grayjayLogo from '../assets/glassjay.svg';
function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="ga-seg" role="radiogroup">
      <For each={props.options}>{(o) => (
        <button role="radio" aria-checked={props.value === o.value} classList={{ 'ga-seg-item': true, 'ga-seg-on': props.value === o.value }}
          onClick={() => props.onChange(o.value)} use:focusable={{ onPress: () => props.onChange(o.value) }}>{o.label}</button>
      )}</For>
    </div>
  );
}

const Row: Component<{ title: string; description?: string; children?: JSX.Element; inline?: boolean }> = (props) => (
  <div classList={{ 'ga-row': true, 'ga-row-inline': !!props.inline }}>
    <div class="ga-row-text">
      <div class="ga-row-title">{props.title}</div>
      {props.description && <div class="ga-row-desc">{props.description}</div>}
    </div>
    <div class="ga-row-control">{props.children}</div>
  </div>
);

const GlassAppearance: Component = () => {
  const ticks = Array.from({ length: 21 }, (_, i) => i * 5);
  return (
    <div class="ga">
      <h2 class="ga-h">Appearance</h2>

      <div class="ga-card">
        <div class="ga-label">Colour</div>
        <div class="ga-swatches">
          <For each={ACCENTS}>{(c) => (
            <button class="ga-swatch" classList={{ 'ga-swatch-on': glass.accent.toLowerCase() === c.toLowerCase() }}
              style={{ background: c }} title={c} onClick={() => setGlass('accent', c)} use:focusable={{ onPress: () => setGlass('accent', c) }}>
              <svg viewBox="0 0 24 24" width="26" height="26"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            </button>
          )}</For>
        </div>

        <Show when={glass.theme === 'original'}><div class="ga-off-note">Not used in Classic: there's no glass to adjust.</div></Show>
        <div class="ga-glass-only" classList={{ 'ga-off': glass.theme === 'original' }} inert={glass.theme === 'original' || undefined}>
        <Row title="Glass clarity" description="How see-through menus and navigation are. Text stays readable either way." />
        <div class="ga-preview">
          <div class="ga-preview-bar g-glass g-glass-refract">
            <img src={grayjayLogo} alt="" />
            <span>Glassjay</span>
            <svg viewBox="0 0 24 24" width="26" height="26"><path d="M8 5.5v13l11-6.5z" fill="currentColor" /></svg>
          </div>
        </div>
        <div class="ga-slider">
          <input type="range" min="0" max="100" step="5" value={glass.clarity}
            style={{ '--ga-fill': `${glass.clarity}%` }}
            onInput={(e) => setGlass('clarity', Number(e.currentTarget.value))}
            use:focusable={{
              onDirection: (_el, dir) => {
                if (dir === 'left' || dir === 'right') { setGlass('clarity', Math.min(100, Math.max(0, glass.clarity + (dir === 'right' ? 5 : -5)))); return true; }
                return false;
              },
              onDirectionLabel: 'Adjust'
            }} />
          <div class="ga-ticks"><For each={ticks}>{(t) => <i classList={{ 'ga-tick-on': t <= glass.clarity }} />}</For></div>
          <div class="ga-slider-ends"><span>Tinted</span><span>Clear</span></div>
        </div>

        <Row inline title="Glass outlines" description="Thin bright edges around glass. Turning this off keeps the blur and refraction.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('outlines', !glass.outlines) }}><Toggle value={glass.outlines} onToggle={(v) => setGlass('outlines', v)} /></div>
        </Row>
        <Row inline title="Refraction" description="Bends what's behind the glass near its edges. Turn off if scrolling feels slow.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('refraction', !glass.refraction) }}><Toggle value={glass.refraction} onToggle={(v) => setGlass('refraction', v)} /></div>
        </Row>
        </div>
      </div>

      <div class="ga-glass-only" classList={{ 'ga-off': glass.theme === 'original' }} inert={glass.theme === 'original' || undefined}>
      <div class="ga-label ga-label-out">Behind the glass</div>
      <div class="ga-card">
        <Segmented<Backdrop> value={glass.backdrop} onChange={(v) => setGlass('backdrop', v)} options={[
          { value: 'thumbnails', label: 'Thumbnails' },
          { value: 'video', label: 'Current video' },
          { value: 'gradient', label: 'Gradient' },
        ]} />
        <div class="ga-hint">
          {glass.backdrop === 'thumbnails' ? 'A soft blur of the thumbnails on screen.'
            : glass.backdrop === 'video' ? 'Colours from the video you are watching. Falls back to thumbnails when nothing is playing.'
            : 'A slowly drifting gradient in your accent colour.'}
        </div>
      </div>
      </div>

      <div class="ga-label ga-label-out">Navigation</div>
      <div class="ga-card">
        <Segmented<NavStyle> value={glass.nav} onChange={(v) => setGlass('nav', v)} options={[
          { value: 'sidebar', label: 'Sidebar' },
          { value: 'pill', label: 'Floating pill' },
        ]} />
        <Show when={glass.nav === 'sidebar'}>
          <Row inline title="Keep sidebar while watching" description="Shows the full sidebar next to a playing video instead of hiding it. The video and comments shrink to fit beside it. Fullscreen still hides it.">
            <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('keepSidebar', !glass.keepSidebar) }}><Toggle value={glass.keepSidebar} onToggle={(v) => setGlass('keepSidebar', v)} /></div>
          </Row>
        </Show>
        <Row inline title="Tabs" description={glass.nav === 'pill'
          ? 'Browser-style tabs for videos, shown in the top bar and in fullscreen. Open one with middle-click or ⋯ → Open in new tab. Turning this off hides them; your tabs are kept.'
          : 'Browser-style tabs for videos, shown in the sidebar and in fullscreen. Open one with middle-click or ⋯ → Open in new tab. Turning this off hides them; your tabs are kept.'}>
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('tabs', !glass.tabs) }}><Toggle value={glass.tabs} onToggle={(v) => setGlass('tabs', v)} /></div>
        </Row>
      </div>

      <div class="ga-label ga-label-out">Layout</div>
      <div class="ga-card">
        <Segmented<LayoutMode> value={glass.layout} onChange={(v) => setGlass('layout', v)} options={[
          { value: 'standard', label: 'Standard' },
          { value: 'tv', label: 'TV' },
        ]} />
        <div class="ga-hint">
          {glass.layout === 'tv'
            ? 'Bigger everything, a clear glow on whatever is selected, and roomier cards. Made for a controller or remote from the couch.'
            : 'The normal desktop layout, for mouse and keyboard.'}
        </div>
      </div>

      <div class="ga-label ga-label-out">Video page</div>
      <div class="ga-card">
        <Row inline title="Hide recommendations" description="Removes the list of other videos next to and under the one you are watching. The video gets the space.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('hideRecommendations', !glass.hideRecommendations) }}><Toggle value={glass.hideRecommendations} onToggle={(v) => setGlass('hideRecommendations', v)} /></div>
        </Row>
        <Row inline title="Hide comments" description="Removes the comments under the video. The description stays.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('hideComments', !glass.hideComments) }}><Toggle value={glass.hideComments} onToggle={(v) => setGlass('hideComments', v)} /></div>
        </Row>
        <Row inline title="Autoplay next video" description="When a video ends and nothing is queued, plays the first recommended video.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('autoplayNext', !glass.autoplayNext) }}><Toggle value={glass.autoplayNext} onToggle={(v) => setGlass('autoplayNext', v)} /></div>
        </Row>
      </div>

      <div class="ga-label ga-label-out">Home and start</div>
      <div class="ga-card">
        <Row inline title="Hide recommendations on Home" description="Home stays empty instead of showing recommended videos. Search and your other pages work as usual.">
          <div class="ga-toggle-wrap" use:focusable={{ onPress: () => setGlass('hideHomeFeed', !glass.hideHomeFeed) }}><Toggle value={glass.hideHomeFeed} onToggle={(v) => setGlass('hideHomeFeed', v)} /></div>
        </Row>
        <Row title="Start page" description="The page Glassjay opens on." />
        <Segmented<StartPage> value={glass.startPage} onChange={(v) => setGlass('startPage', v)} options={[
          { value: 'home', label: 'Home' },
          { value: 'subscriptions', label: 'Subscriptions' },
          { value: 'playlists', label: 'Playlists' },
          { value: 'watchLater', label: 'Watch Later' },
          { value: 'history', label: 'History' },
        ]} />
      </div>

      <div class="ga-label ga-label-out">Language</div>
      <div class="ga-card">
        <div class="g-no-i18n">{/* language names stay in their own language */}
        <Segmented<'en' | 'pt-PT' | 'es'> value={glass.language} onChange={(v) => setGlass('language', v)} options={[
          { value: 'en', label: 'English' },
          { value: 'pt-PT', label: 'Português' },
          { value: 'es', label: 'Español' },
        ]} />
        </div>
        <div class="ga-hint">Changes the app's own text. Video titles, channels and comments stay as they are.</div>
      </div>
      <div class="ga-label ga-label-out">Theme</div>
      <div class="ga-card">
        <Segmented<ThemeMode> value={glass.theme} onChange={(v) => setGlass('theme', v)} options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'amoled', label: 'AMOLED' },
          { value: 'original', label: 'Classic' },
        ]} />
        <div class="ga-hint">AMOLED is near-black, for OLED screens and dark rooms. Classic is Grayjay's normal look without the glass; tabs, the pill, language and the other additions keep working. Light mode is an early preview: some screens are still dark.</div>
      </div>

      <button class="ga-reset" onClick={() => resetGlass()} use:focusable={{ onPress: () => resetGlass() }}>Reset appearance</button>

      <p class="ga-notice">
        Glassjay is a modified version of Grayjay with a glass look. It is not made or endorsed by FUTO.
        Grayjay is made by FUTO Holdings, Inc. and licensed under the Source First License 1.1.
      </p>
    </div>
  );
};

export default GlassAppearance;

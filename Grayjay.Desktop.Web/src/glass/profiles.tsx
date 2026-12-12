// Glass build: profiles. Each profile has its own subscriptions, history, plugins, settings and tabs
// (a separate data folder, see Grayjay.ClientServer/Constants/GlassProfiles.cs). Switching restarts the app.
// UI: a button above the sidebar's Tabs/Subscriptions switch (and in the floating pill's top bar) opens
// a glass panel: the profiles with the active one ticked, "New profile", and right-click to Rename/Delete.
// Settings → Appearance → Profiles has the same list, for the TV layout and the collapsed sidebar.
import { Component, For, Show, createSignal, onCleanup, onMount } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Backend } from '../backend/Backend';
import UIOverlay from '../state/UIOverlay';
import { DialogInputText, IDialogOutput } from '../overlays/OverlayDialog';
import { focusable } from '../focusable'; void focusable;

export interface GlassProfile { id: string; name: string; }

const [profiles$, setProfiles] = createSignal<GlassProfile[]>([]);
const [running$, setRunning] = createSignal<string>('default');
const [switching$, setSwitching] = createSignal<string | undefined>();
export { profiles$, running$ };

export const runningProfile = () => profiles$().find(p => p.id === running$());
export const runningProfileName = () => runningProfile()?.name ?? 'Default';

function errText(e: any, fallback: string): string {
  const m = String(e?.message ?? '');
  const i = m.indexOf('\n');
  const t = (i >= 0 ? m.slice(i + 1) : '').replace(/^"|"$/g, '').trim();
  return t && t.length < 160 ? t : fallback;
}

let loading: Promise<void> | undefined;
export function refreshProfiles(): Promise<void> {
  loading = (async () => {
    try {
      const r = await Backend.GET('/GlassProfiles/List') as { running: string; profiles: GlassProfile[] };
      setProfiles(r?.profiles ?? []);
      setRunning(r?.running ?? 'default');
    } catch (e) { console.error('Glass: profiles failed to load', e); }
  })();
  return loading;
}

function nameDialog(title: string, description: string, button: string, initial: string, onName: (name: string) => void) {
  const input = new DialogInputText('Profile name');
  input.value = initial;
  UIOverlay.overlay({
    dialog: {
      title, description, input,
      buttons: [{
        title: button, style: 'primary',
        onClick: (out: IDialogOutput) => { const n = (out.text ?? initial ?? '').trim(); if (n) onName(n); },
      }],
    },
  });
}

export function newProfile() {
  nameDialog('New profile', 'A profile has its own subscriptions, history, plugins and settings.', 'Create', '', async (name) => {
    try {
      const p = await Backend.GET('/GlassProfiles/Create?name=' + encodeURIComponent(name)) as GlassProfile;
      await refreshProfiles();
      UIOverlay.overlay({
        dialog: {
          title: 'Switch to the new profile?',
          description: 'Glassjay restarts to open the profile.',
          buttons: [
            { title: 'Not now', onClick: () => { } },
            { title: 'Switch', style: 'primary', onClick: () => switchProfile(p.id) },
          ],
        },
      });
    } catch (e) { UIOverlay.toast(errText(e, "Couldn't create the profile")); }
  });
}

export function renameProfile(p: GlassProfile) {
  nameDialog('Rename profile', '', 'Rename', p.name, async (name) => {
    try { await Backend.GET(`/GlassProfiles/Rename?id=${encodeURIComponent(p.id)}&name=${encodeURIComponent(name)}`); await refreshProfiles(); }
    catch (e) { UIOverlay.toast(errText(e, "Couldn't rename the profile")); }
  });
}

export function deleteProfile(p: GlassProfile) {
  if (p.id === 'default') { UIOverlay.toast("The Default profile can't be deleted"); return; }
  if (p.id === running$()) { UIOverlay.toast('Switch to another profile before deleting this one'); return; }
  UIOverlay.overlay({
    dialog: {
      title: 'Delete this profile?',
      description: "Its subscriptions, history, plugins and settings are deleted for good. This can't be undone.",
      buttons: [
        { title: 'Cancel', onClick: () => { } },
        {
          title: 'Delete', style: 'primary', onClick: async () => {
            try { await Backend.GET('/GlassProfiles/Delete?id=' + encodeURIComponent(p.id)); await refreshProfiles(); UIOverlay.toast('Profile deleted'); }
            catch (e) { UIOverlay.toast(errText(e, "Couldn't delete the profile")); }
          },
        },
      ],
    },
  });
}

export async function switchProfile(id: string) {
  if (id === running$() || switching$()) return;
  setSwitching(id);
  try { await Backend.GET('/GlassProfiles/SwitchTo?id=' + encodeURIComponent(id)); }
  catch (e) { setSwitching(undefined); UIOverlay.toast(errText(e, "Couldn't switch profile")); }
}

const PersonIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.9" /><path d="M5 19.5c1.2-3.3 3.9-5 7-5s5.8 1.7 7 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" /></svg>
);
const Chevron = () => (
  <svg viewBox="0 0 24 24" width="14" height="14"><path d="M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
);
const Tick = () => (
  <svg viewBox="0 0 24 24" width="16" height="16"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
);

/** The list of profiles, used in the popover panel and in Settings → Appearance. */
export const ProfileList: Component<{ onDone?: () => void }> = (props) => {
  const [menuFor, setMenuFor] = createSignal<string | undefined>();
  onMount(() => { refreshProfiles(); });
  const close = () => setMenuFor(undefined);
  window.addEventListener('pointerdown', close);
  onCleanup(() => window.removeEventListener('pointerdown', close));
  return (
    <div class="g-prof-list">
      <For each={profiles$()}>{(p) => (
        <div class="g-prof-row-wrap">
          <button class="g-prof-row" classList={{ 'g-prof-on': p.id === running$() }}
            onClick={() => { switchProfile(p.id); if (p.id === running$()) props.onDone?.(); }}
            onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setMenuFor(p.id); }}
            use:focusable={{ onPress: () => switchProfile(p.id), onOptions: () => setMenuFor(p.id), onOptionsLabel: 'Rename or delete' }}>
            <span class="g-prof-avatar">{(p.name || '?').slice(0, 1).toUpperCase()}</span>
            <span class="g-prof-name g-no-i18n">{p.name}</span>
            <Show when={switching$() === p.id}><span class="g-prof-state">Restarting…</span></Show>
            <Show when={p.id === running$()}><span class="g-prof-tick"><Tick /></span></Show>
          </button>
          <Show when={menuFor() === p.id}>
            <div class="g-prof-menu g-glass" onPointerDown={(e) => e.stopPropagation()}>
              <button onClick={() => { close(); props.onDone?.(); renameProfile(p); }} use:focusable={{ onPress: () => { close(); renameProfile(p); } }}>Rename</button>
              <Show when={p.id !== 'default'}>
                <button class="g-prof-danger" onClick={() => { close(); props.onDone?.(); deleteProfile(p); }} use:focusable={{ onPress: () => { close(); deleteProfile(p); } }}>Delete</button>
              </Show>
            </div>
          </Show>
        </div>
      )}</For>
      <button class="g-prof-row g-prof-new" onClick={() => { props.onDone?.(); newProfile(); }} use:focusable={{ onPress: () => newProfile() }}>
        <span class="g-prof-avatar g-prof-plus">+</span>
        <span class="g-prof-name">New profile</span>
      </button>
      <div class="g-prof-hint">Right-click a profile to rename or delete it.</div>
    </div>
  );
};

/** Profile button + glass panel. variant 'sidebar' (full width, above Tabs/Subscriptions) or 'pill' (top bar). */
export const ProfileButton: Component<{ variant: 'sidebar' | 'pill' }> = (props) => {
  const [open, setOpen] = createSignal(false);
  const [pos, setPos] = createSignal({ left: 0, top: 0 });
  let btn: HTMLButtonElement | undefined;
  let panel: HTMLDivElement | undefined;
  onMount(() => { refreshProfiles(); });
  const toggle = () => {
    if (!open() && btn) {
      const r = btn.getBoundingClientRect();
      const width = 260;
      const left = props.variant === 'pill' ? Math.min(window.innerWidth - width - 8, Math.max(8, r.right - width)) : Math.max(8, r.left);
      setPos({ left, top: r.bottom + 6 });
    }
    setOpen(!open());
  };
  const outside = (e: PointerEvent) => {
    if (!open()) return;
    const t = e.target as Node;
    if (panel?.contains(t) || btn?.contains(t)) return;
    setOpen(false);
  };
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && open()) setOpen(false); };
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('keydown', onKey);
  onCleanup(() => { window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', onKey); });

  return (
    <>
      <button ref={btn} class="g-prof-btn" classList={{ 'g-prof-btn-pill': props.variant === 'pill', 'g-prof-btn-open': open() }}
        title="Profiles" onClick={toggle} use:focusable={{ onPress: toggle }}>
        <PersonIcon />
        <span class="g-prof-btn-name g-no-i18n">{runningProfileName()}</span>
        <Chevron />
      </button>
      <Show when={open()}>
        <Portal>
          <div ref={panel} class="g-prof-panel g-glass" style={{ left: pos().left + 'px', top: pos().top + 'px' }}>
            <div class="g-prof-title">Profiles</div>
            <ProfileList onDone={() => setOpen(false)} />
          </div>
        </Portal>
      </Show>
    </>
  );
};

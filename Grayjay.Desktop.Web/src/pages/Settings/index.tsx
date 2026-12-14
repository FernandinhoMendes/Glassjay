import { For, type Component, createResource, createSignal, createEffect, JSX, onCleanup, Show, createMemo, on, untrack } from 'solid-js';
import styles from './index.module.css';
import { SourcesBackend } from '../../backend/SourcesBackend';
import { Backend } from '../../backend/Backend';
import StateGlobal from '../../state/StateGlobal';
import iconThumb from '../../assets/icons/icon_thumb.svg'
import SourceDetails from '../subpages/SourceDetails';
import SettingsContainer, { isGroupVisible } from '../../components/containers/SettingsContainer';
import { SettingsBackend } from '../../backend/SettingsBackend';
import Button from '../../components/buttons/Button';
import { ImportBackend } from '../../backend/ImportBackend';
import UIOverlay from '../../state/UIOverlay';
import { Event0 } from '../../utility/Event';
import { ISettingsField } from '../../backend/models/settings/SettingsObject';
import ScrollContainer from '../../components/containers/ScrollContainer';
import { SyncBackend } from '../../backend/SyncBackend';
import { focusable } from '../../focusable'; void focusable;
import { createResourceDefault } from '../../utility';
import { ISettingsFieldGroup } from '../../backend/models/settings/fields/SettingsFieldGroup';
import Toggle from '../../components/basics/inputs/Toggle';
import GlassAppearance from '../../glass/GlassAppearance';
import { filterSettings } from '../../glass/settingsSearch';
import { glass } from '../../glass/settings';
const GLASS_GROUP = '__glass_appearance';


export interface SettingsPageProps {
  settingsMenuStyle?: JSX.CSSProperties,
  settingsContainerStyle?: JSX.CSSProperties,
  onClosingEvent?: Event0
};

const SettingsPage: Component<SettingsPageProps> = (props) => {

  const [filterGroup$, setFilterGroup] = createSignal<string | undefined>();
  const [settings$] = createResourceDefault(async () => [], async () => await SettingsBackend.settings());

  let lastBoundEvent: Event0 | undefined = undefined;
  createEffect(()=>{
    if(lastBoundEvent != props.onClosingEvent) {
      lastBoundEvent = props.onClosingEvent;
      lastBoundEvent?.registerOne(this, ()=>{
        onClosing();
      });
    }
  })

  let didChange = false;
  function onFieldChanged(setting: ISettingsField, val: any) {
    console.log("Setting [" + setting.title + "] changed", val);
    didChange = true;
  }
  function onClosing(){
    console.log("Settings closing");
    if(didChange){
      console.log("Settings changed before close, saving");
      SettingsBackend.settingsSave(settings$()?.object)
    }
  }

  const globalBack = () => {
    console.info("globalBack");
    onClosing();
    UIOverlay.dismiss();
    return true;
  };

    let [showAdvanced$, setAdvanced] = createSignal(false);
    let hasAdvanced$ = createMemo(()=>{
        const fields = settings$()?.fields;
        if(fields)
            return !!findAdvancedField(fields);
        return false;
    });

    const visibleGroups$ = createMemo(() =>
        (settings$()?.fields ?? [])
            .filter(field => field.type == 'group')
            .filter(field => isGroupVisible(field as ISettingsFieldGroup, showAdvanced$()))
    );

    createEffect(() => {
        const selectedGroup = filterGroup$();
        if (selectedGroup && selectedGroup !== GLASS_GROUP && !visibleGroups$().some(group => group.property == selectedGroup)) {
            setFilterGroup(undefined);
        }
    });

    // Glass build: settings search. Typing shows every group ("All") and hides the rows that don't match.
    let settingsRoot: HTMLDivElement | undefined;
    const [search$, setSearch] = createSignal('');
    const [searchMatches$, setSearchMatches] = createSignal(-1);
    // Typing switches to "All"; picking a group on the left ends the search.
    createEffect(on(search$, (q) => { if (q.trim() && untrack(filterGroup$)) setFilterGroup(undefined); }, { defer: true }));
    createEffect(on(filterGroup$, (g) => { if (g && untrack(search$)) setSearch(''); }, { defer: true }));
    createEffect(() => {
        const q = search$();
        // Re-run when what is listed changes; wait a moment so the rows (and their translation) are on screen.
        filterGroup$(); showAdvanced$(); settings$(); glass.language;
        const timer = window.setTimeout(() => {
            if (!settingsRoot) return;
            const result = filterSettings(settingsRoot, q);
            setSearchMatches(q.trim() ? result.matches : -1);
            if (q.trim()) (result.best ?? settingsRoot).scrollIntoView({ block: 'nearest' });
        }, 40);
        onCleanup(() => window.clearTimeout(timer));
    });

    function findAdvancedField(fields: ISettingsField[]): ISettingsField | undefined {
        if(!fields)
            return undefined;
        for(let field of fields) {
            if(field.type == "group") {
                if(field.advanced) 
                    return field;
                const group = field as ISettingsFieldGroup;
                if(group.fields) {
                    let foundField = findAdvancedField(group.fields);
                    if(foundField)
                        return foundField;
                }
            }
            if(field.advanced)
                return field;
        }
    }
    
  return (
    <div class={styles.container} style="height: calc(100% - 20px); overflow-y: hidden;">
      <div class={styles.settingsMenu} style={props.settingsMenuStyle}>
          <h1 style="flex-shrink: 0">Settings</h1>
          {/* Glass build: search across every setting; typing doesn't have to be exact (glass/settingsSearch.ts). */}
          <div class="g-set-search">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2" /><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>
            <input type="text" placeholder="Search settings" spellcheck={false} value={search$()}
              onInput={(e) => setSearch(e.currentTarget.value)}
              onKeyDown={(e) => { if (e.key === 'Escape' && search$()) { e.stopPropagation(); setSearch(''); } }} />
            <Show when={search$()}><button title="Clear search" onClick={() => setSearch('')}>✕</button></Show>
          </div>
            <ScrollContainer wrapperStyle={{"padding-right": "4px"}}>
              <div classList={{[styles.settingsMenuItem]: true, [styles.active]: !filterGroup$()}} onClick={()=>setFilterGroup(undefined)} use:focusable={{
                onPress: () => setFilterGroup(undefined),
                onBack: globalBack,
                groupRememberLast: true,
                groupType: 'vertical',
                groupId: 'settings-filters',
                groupIndices: [0]
              }}>
                All
              </div>
              <div classList={{[styles.settingsMenuItem]: true, [styles.active]: filterGroup$() === GLASS_GROUP}} onClick={()=>setFilterGroup(GLASS_GROUP)} use:focusable={{
                onPress: () => setFilterGroup(GLASS_GROUP),
                onBack: globalBack,
                groupRememberLast: true,
                groupType: 'vertical',
                groupId: 'settings-filters',
                groupIndices: [1]
              }}>
                Appearance
              </div>
              <For each={visibleGroups$()}>{(item, i) => 
                <div classList={{[styles.settingsMenuItem]: true, [styles.active]: item.property == filterGroup$()}} onClick={()=>setFilterGroup(item.property)} use:focusable={{
                  onPress: () => setFilterGroup(item.property),
                  onBack: globalBack,
                  groupRememberLast: true,
                  groupType: 'vertical',
                  groupId: 'settings-filters',
                  groupIndices: [2 + i()]
                }}>
                  {item.title}
                </div>
              }</For>
            </ScrollContainer>
            <div class={styles.bottomMenu}>
              <Show when={hasAdvanced$()}>
                  <div use:focusable={{
                    onPress: () => { setAdvanced(!showAdvanced$()) },
                    onBack: globalBack
                  }} class={styles.advanced}>
                    <div style="font-size: 16px; color: #999;">
                      Advanced
                    </div>
                    <div style="flex-grow: 1"></div>
                    <div style="flex-shrink: 0; scale: 0.6">
                      <Toggle value={showAdvanced$()} onToggle={(val)=>setAdvanced(val)} />
                    </div>
                  </div>
              </Show>
              <div style="margin-top: 10px;">
                <Button onClick={()=>{UIOverlay.dismiss(); UIOverlay.overlayImportSelect()}} style={{width: '100%'}} text='Import' icon='' focusableOpts={{
                  onPress: () => { UIOverlay.dismiss(); UIOverlay.overlayImportSelect() },
                  onBack: globalBack
                }}></Button>
              </div>
              <Show when={false}>
                <div style="margin-top: 10px; margin-right: 20px;">
                  <Button onClick={()=>Backend.GET('/Dialog/Test')} style={{width: '100%'}} text='Test' icon=''></Button>
                </div>
              </Show>
            </div>
      </div>
      <div class={styles.settingsContainer} style={props.settingsContainerStyle} ref={settingsRoot}>
        <Show when={search$().trim() && searchMatches$() === 0}>
          <div class="g-set-search-empty">No settings match</div>
        </Show>
        <ScrollContainer>
          <Show when={filterGroup$() === GLASS_GROUP} fallback={<>
            <Show when={!filterGroup$()}><GlassAppearance /></Show>
            <SettingsContainer settings={settings$()} showAdvanced={showAdvanced$()} filterGroup={filterGroup$()} onFieldChanged={onFieldChanged} onBack={globalBack} />
          </>}>
            <GlassAppearance />
          </Show>
        </ScrollContainer>
      </div>
    </div>
  );
};

export default SettingsPage;

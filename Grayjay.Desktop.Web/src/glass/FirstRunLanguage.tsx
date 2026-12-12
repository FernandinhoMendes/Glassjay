// Glass build: on the very first start, ask which language to use (same choices as
// Settings → Appearance → Language). People who already used the app are never asked (see settings.ts).
import { Component, For, Show } from 'solid-js';
import { glass, glassLoaded, setGlass } from './settings';
import { focusable } from '../focusable'; void focusable;
import logo from '../assets/glassjay.svg';

const CHOICES: { value: 'en' | 'pt-PT' | 'es'; label: string; hint: string }[] = [
  { value: 'en', label: 'English', hint: 'Use English' },
  { value: 'pt-PT', label: 'Português', hint: 'Usar português' },
  { value: 'es', label: 'Español', hint: 'Usar español' },
];

const FirstRunLanguage: Component = () => {
  const choose = (v: 'en' | 'pt-PT' | 'es') => {
    setGlass('language', v);
    setGlass('languageAsked', true);
  };
  return (
    <Show when={glassLoaded() && !glass.languageAsked}>
      <div class="g-firstlang g-no-i18n" role="dialog" aria-modal="true" aria-label="Choose a language">
        <div class="g-firstlang-card g-glass">
          <img class="g-firstlang-logo" src={logo} alt="" />
          <div class="g-firstlang-title">Choose a language</div>
          <div class="g-firstlang-sub">Escolha um idioma · Elige un idioma</div>
          <div class="g-firstlang-list">
            <For each={CHOICES}>{(c) => (
              <button class="g-firstlang-btn" onClick={() => choose(c.value)} use:focusable={{ onPress: () => choose(c.value) }}>
                <span class="g-firstlang-name">{c.label}</span>
                <span class="g-firstlang-hint">{c.hint}</span>
              </button>
            )}</For>
          </div>
          <div class="g-firstlang-foot">Settings → Appearance → Language</div>
        </div>
      </div>
    </Show>
  );
};

export default FirstRunLanguage;

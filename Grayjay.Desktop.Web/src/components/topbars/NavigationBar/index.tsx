import type { Component, JSX } from 'solid-js';
import { createMemo, Show } from 'solid-js';

import styles from './index.module.css';
import { useNavigate } from '@solidjs/router';
import back from '../../../assets/icons/icon24_back.svg';
import cast from '../../../assets/icons/icon_32_cast.svg';
import SearchBar from '../SearchBar';
import { useCasting } from '../../../contexts/Casting';
import { ContentType } from '../../../backend/models/ContentType';
import { focusable } from '../../../focusable';import { useFocus } from '../../../FocusProvider';
import { Direction } from '../../../nav';
import IconButton from '../../buttons/IconButton';
import iconBuy from '../../../assets/icons/ic_buy.svg';
import StateGlobal from '../../../state/StateGlobal';
import { glass } from '../../../glass/settings';
import SideBarTabs from '../../../glass/SideBarTabs';
import { ProfileButton } from '../../../glass/profiles';
 void focusable;

interface NavigationBarProps {
  initialText?: string;
  isRoot?: boolean;
  style?: JSX.CSSProperties;
  defaultSearchType?: ContentType;
  children?: JSX.Element | undefined;
  childrenAfter?: JSX.Element | undefined;
  suggestionsVisible?: boolean;
  groupEscapeTo?: Partial<Record<Direction, string[]>>;
}

const NavigationBar: Component<NavigationBarProps> = (props) => {
  const focus = useFocus();
  const navigate = useNavigate();
  const casting = useCasting();
  const canGoBack$ = createMemo(() => !props.isRoot && history.length > 0 && focus?.isControllerMode() !== true);

  return (
    <div class={styles.containerTopBar} style={{ "margin-left": "24px", "margin-right": "24px", width: "calc(100% - 48px)", ... props.style}}>
      <Show when={canGoBack$()}>
        <IconButton
          icon={back}
          variant="ghost"
          shape="rounded"
          width="48px"
          height="48px"
          iconInset="12px"
          style={{ "flex-shrink": 0 }}
          onClick={() => navigate(-1)}
        />      
      </Show>
      <SearchBar id="main-search" style={glass.nav === 'pill' ? { flex: "1 1 300px", "min-width": "220px", "max-width": "540px" } : { "flex-grow": 1, "max-width": "700px" }} initialText={props.initialText} inputStyle={{ "margin-left": !canGoBack$() ? "0px" : "24px" }} overlayStyle={{ "margin-left": !canGoBack$() ? "0px" : "24px" }} defaultSearchType={props.defaultSearchType} suggestionsVisible={props.suggestionsVisible} focusableGroupOpts={{
        groupId: 'nav-bar',
        groupIndices: [0],
        groupType: 'horizontal',
        groupEscapeTo: props.groupEscapeTo
      }} />
      {/* Glass build: profile button in the room the narrower search leaves (floating pill only). */}
      <Show when={glass.nav === 'pill'}>
        <ProfileButton variant="pill" />
      </Show>
      <Show when={props.children}>
        {props.children}
      </Show>

      {/* Glass build: with the floating pill there is no sidebar, so the tabs sit in the top bar. */}
      <Show when={glass.nav === 'pill' && glass.tabs} fallback={<div style={{"flex-grow": 1}}></div>}>
        <div class="g-topbar-tabs"><SideBarTabs row focusGroup="glass-tabs-row" /></div>
      </Show>
      <Show when={props.childrenAfter}>
        {props.childrenAfter}
      </Show>

      <IconButton
        icon={cast}
        variant="none"
        style={{ "margin-left": "24px" }}
        onClick={() => casting?.actions.open()}
        focusableOpts={{
          groupId: 'nav-bar',
          groupIndices: [props.childrenAfter ? 2 : 1],
          groupType: 'horizontal',
          groupEscapeTo: props.groupEscapeTo,
          onPress: () => casting?.actions.open(),
        }}
      />
      {/* Glass build: with the floating pill there is no sidebar, so Buy Grayjay lives up here. */}
      <Show when={glass.nav === 'pill' && !StateGlobal.didPurchase$()}>
        <button class="g-topbar-buy" title="Buy Grayjay" aria-label="Buy Grayjay" onClick={() => navigate('/web/buy')} use:focusable={{
          groupId: 'nav-bar',
          groupIndices: [props.childrenAfter ? 3 : 2],
          groupType: 'horizontal',
          groupEscapeTo: props.groupEscapeTo,
          onPress: () => navigate('/web/buy'),
        }}>
          <img src={iconBuy} alt="" />
        </button>
      </Show>
    </div>
  );
};

export default NavigationBar;
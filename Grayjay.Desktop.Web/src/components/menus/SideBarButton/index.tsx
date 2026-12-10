import { JSX, Show, type Component } from 'solid-js';

import styles from './index.module.css';
import iconBuy from '../../../assets/icons/ic_buy.svg';
import type { FocusableOptions } from "../../../nav"; 
import { focusable } from "../../../focusable"; void focusable;

interface SideBarButtonProps {
    icon?: string;
    name: string;
    selected?: boolean;
    collapsed?: boolean;
    onClick?: (event: MouseEvent) => void;
    onRightClick?: (event: MouseEvent) => void;
    focusableOpts?: FocusableOptions;
    onFocus?: () => void;
    onBlur?: () => void;
    style?: JSX.CSSProperties;
    styleText?: JSX.CSSProperties;
}

const SideBarButton: Component<SideBarButtonProps> = (props) => {
  const handleClick = (event: MouseEvent) => {
    if (props.onClick) {
      props.onClick(event);
    }
  };
  const handleRightClick = (event: MouseEvent) => {
    if (props.onRightClick) {
      props.onRightClick(event);
    }
  };

  return (
    <div use:focusable={props.focusableOpts} onClick={handleClick} onContextMenu={handleRightClick} class={styles.sideBarButton} classList={{[styles.selected]: props.selected, [styles.collapsed]: props.collapsed}} onFocus={() => {
      console.info("sidebarbutton onFocus");
      props.onFocus?.();
    }} onBlur={props.onBlur} style={props.style}>
      <Show when={props.icon}>
        <img src={props.icon} class={styles.icon} alt="logo" />
        {/* Glass build: tintable copy of the icon (CSS shows this one and hides the img).
            Full-colour icons (Buy) keep their own colours. */}
        <Show when={props.icon !== iconBuy}>
          <span class="g-icon-wrap g-sb-icon-wrap" style={{ "--gi-url": `url("${props.icon}")` }}>
            <i class="g-sb-icon" style={{ '-webkit-mask-image': `url("${props.icon}")`, 'mask-image': `url("${props.icon}")` }} />
          </span>
        </Show>
        {/* Full-colour icons: keep the colours, add a glass sheen on top. */}
        <Show when={props.icon === iconBuy}>
          <span class="g-icon-wrap g-sb-icon-wrap g-icon-color">
            <img src={props.icon} class="g-sb-img" alt="" />
            <i class="g-sb-sheen" style={{ '-webkit-mask-image': `url("${props.icon}")`, 'mask-image': `url("${props.icon}")` }} />
          </span>
        </Show>
      </Show>
      <Show when={!props.collapsed}>
        <div class={styles.text} style={props.styleText}>{props.name}</div>
      </Show>
    </div>
  );
};

export default SideBarButton;

import { Component, JSX } from "solid-js";
import styles from './index.module.css';
import { smoothWheel } from '../../../glass/smoothWheel';

export interface HorizontalScrollContainerProps {
    ref?: HTMLDivElement;
    children: JSX.Element;
    style?: JSX.CSSProperties;
    subtle?: boolean;
};

const ScrollContainer: Component<HorizontalScrollContainerProps> = (props) => {
        //TODO: Should this use const c = children(() => props.children); ?
    return (
        <>
            {/* Glass build: the mouse wheel scrolls these rows sideways, with the same smooth glide. */}
            <div ref={(el) => { const r = props.ref as unknown; if (typeof r === 'function') (r as (e: HTMLDivElement) => void)(el); smoothWheel(el, { axis: 'x' }); }} class={(props.subtle ? styles.containerScrollSubtle : styles.containerScroll) + " g-hrow"} style={props.style}>
                {props.children}
            </div>
        </>
    );
};

export default ScrollContainer;
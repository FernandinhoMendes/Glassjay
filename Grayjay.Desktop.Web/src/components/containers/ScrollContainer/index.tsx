import { Component, createSignal, onCleanup, onMount, For, JSX, createMemo, Show, mergeProps, createEffect } from "solid-js";
import styles from './index.module.css';
import { Portal } from "solid-js/web";
import Button from "../../buttons/Button";
import IconButton from "../../buttons/IconButton";
import ic_arrowUp from '../../../assets/icons/arrow_upward.svg';
import ic_arrowDown from "../../../assets/icons/arrow_downward.svg";
import { useFocus } from "../../../FocusProvider";
import { smoothWheel } from "../../../glass/smoothWheel";

export interface ScrollContainerProps {
    ref?: HTMLDivElement;
    children: JSX.Element;
    wrapperStyle?: JSX.CSSProperties;
    scrollStyle?: JSX.CSSProperties;
    scrollToTopButton?: boolean;
    scrollToBottomButton?: boolean;
    scrollSmooth?: boolean;
    /** Glass build: show the scroll-to-top button only once scrolled to the end. */
    scrollToTopAtEnd?: boolean;
    onScroll?: (e: Event) => void
};

const ScrollContainer: Component<ScrollContainerProps> = (p) => {
    const focus = useFocus();
    const props = mergeProps({ scrollToTopButton: !p.scrollToBottomButton ? true : false, scrollToBottomButton: false, scrollSmooth: true }, p);
    if (props.scrollToTopButton && props.scrollToBottomButton) {
        throw new Error("Only one of scrollToTopButton or scrollToBottomButton should be true.");
    }

    const [buttonVisible, setButtonVisible] = createSignal(false);
    
    let scrollingElement: HTMLDivElement | undefined;
    const handleScroll = (e: Event) => {
        scrollingElement =  e.target as HTMLDivElement;

        const scrollTop = scrollingElement.scrollTop;
        const scrollHeight = scrollingElement.scrollHeight;
        const clientHeight = scrollingElement.clientHeight;

        if (props.scrollToTopButton) {
            setButtonVisible(props.scrollToTopAtEnd ? scrollTop > 0 && scrollHeight - scrollTop - clientHeight < 4 : scrollTop > 0);
        }

        if (props.scrollToBottomButton) {
            const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
            setButtonVisible(distanceFromBottom > 0);
        }

        props.onScroll?.(e);
    };

    const handleButtonClick = () => {
        if (!scrollingElement) return;

        scrollingElement.scrollTo({
            top: props.scrollToTopButton ? 0 : scrollingElement.scrollHeight,
            behavior: props.scrollSmooth ? "smooth" : "instant",
        });
    };

    //TODO: Should this use const c = children(() => props.children); ?
    return (
        <>
            <div class={styles.scrollWrapper} style={props.wrapperStyle}>
                {/* Glass build: the same spring wheel scrolling as Settings (the engine's own wheel scrolling restarts its jump on every notch). */}
                <div ref={(el) => { const r = props.ref as unknown; if (typeof r === 'function') (r as (e: HTMLDivElement) => void)(el); smoothWheel(el); }} class={styles.containerScroll} onScroll={handleScroll} style={props.scrollStyle}>
                    {props.children}
                    {/* Glass build: always mounted so it can animate in and out (g-stt / g-stt-on). */}
                    <Show when={focus?.isControllerMode() !== true}>
                        <div class={styles.scrollButton + " g-stt"} classList={{ 'g-stt-on': buttonVisible() }} onClick={handleButtonClick} aria-hidden={!buttonVisible()}>
                            <IconButton
                                icon={props.scrollToTopButton ? ic_arrowUp : ic_arrowDown}
                                style={{ border: "1px solid #454545" }}
                            />
                        </div>
                    </Show>
                </div>
            </div>
        </>
    );
};

export default ScrollContainer;

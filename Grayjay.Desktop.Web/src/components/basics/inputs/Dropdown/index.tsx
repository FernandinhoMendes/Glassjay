import { Component, createSignal, onCleanup, Show, Index, JSX, createMemo } from "solid-js";
import { Portal } from "solid-js/web";
import styles from './index.module.css';
import { AnchorStyle } from "../../../../utility/Anchor";
import chevDown from "../../../../assets/icons/icon_chrevron_down.svg"
import check from "../../../../assets/icons/icon_checkmark.svg"
import StateGlobal from "../../../../state/StateGlobal";
import { focusScope } from '../../../../focusScope'; void focusScope;
import { focusable } from '../../../../focusable'; void focusable;
import { Direction, InputSource } from "../../../../nav";

export type DropdownApi = {
    open: (inputSource: InputSource) => void;
    close: (inputSource: InputSource) => void;
    toggle: (inputSource: InputSource) => void;
    isOpen: () => boolean;
};

export interface DropdownProps {
    options: any[];
    value: number;
    onSelectedChanged: (value: number) => void;
    anchorStyle?: AnchorStyle;
    label?: string;
    style?: JSX.CSSProperties;
    selectStyle?: JSX.CSSProperties;
    focusable?: boolean;
    onBack?: () => boolean;
    direction?: "up" | "down";
    focusableGroupOpts?: {
        groupId?: string;
        groupType?: "grid" | "horizontal" | "vertical";
        groupIndices?: (number | undefined)[];
        groupEscapeTo?: Partial<Record<Direction, string[]>>;
    };
    apiRef?: (api: DropdownApi) => void;
};

const Dropdown: Component<DropdownProps> = (props) => {
    const [selectedIndex$, setSelectedIndex] = createSignal(props.value);
    const [showOptions$, setShowOptions] = createSignal<{ show: boolean; inputSource?: InputSource }>({
        show: false,
        inputSource: undefined
    });

    const clickKey = {};

    let optionsElement!: HTMLDivElement;
    let selectElement!: HTMLDivElement;

    function registerGlobalClose() {
        StateGlobal.onGlobalClick.registerOne(clickKey as any, (ev) => {
            const t = ev.target as Node | null;
            if (!t) return;

            if (!optionsElement?.contains(t) && !selectElement?.contains(t)) {
                StateGlobal.onGlobalClick.unregister(clickKey as any);
                setShowOptions((prev) => ({ show: false, inputSource: prev.inputSource }));
            }
        });
    }

    // Glass build: open upwards when the list would not fit below (above the floating pill, if
    // there is one, else the window bottom) and there is more room above.
    // The list is drawn in the page's top layer (Portal) at the button's position, so scrolling
    // panels and sticky bars can't clip or cover it. It opens downwards unless there is more
    // room above, and is capped to the room it has (above the floating pill, if any).
    const [floatStyle$, setFloatStyle] = createSignal<JSX.CSSProperties>({});
    function pickDirection() {
        if (!selectElement) return;
        const r = selectElement.getBoundingClientRect();
        const pill = document.querySelector('.g-pill') as HTMLElement | null;
        const bottomLimit = (pill && pill.offsetParent !== null ? pill.getBoundingClientRect().top : window.innerHeight) - 8;
        const needed = Math.min(props.options.length * 48 + 24, 360);
        const below = bottomLimit - r.bottom - 6, above = r.top - 8 - 6;
        const up = props.direction === "up" || (props.direction !== "down" && below < needed && above > below);
        const room = Math.max(120, Math.min(360, up ? above : below));
        const width = Math.max(r.width, 240);
        const left = Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8));
        setFloatStyle({
            position: "fixed", left: `${left}px`, right: "auto", width: `${width}px`, "max-height": `${room}px`,
            top: up ? "auto" : `${r.bottom + 6}px`,
            bottom: up ? `${window.innerHeight - r.top + 6}px` : "auto",
            "z-index": 100000
        });
    }
    const onScrollOrResize = () => { if (showOptions$().show) pickDirection(); };
    window.addEventListener("scroll", onScrollOrResize, true);
    window.addEventListener("resize", onScrollOrResize);
    onCleanup(() => { window.removeEventListener("scroll", onScrollOrResize, true); window.removeEventListener("resize", onScrollOrResize); });

    function open(inputSource: InputSource) {
        pickDirection();
        setShowOptions({ show: true, inputSource });
        registerGlobalClose();
    }

    function close(inputSource: InputSource) {
        StateGlobal.onGlobalClick.unregister(clickKey as any);
        setShowOptions({ show: false, inputSource });
    }

    function toggle(inputSource: InputSource) {
        setShowOptions((prev) => {
            const nextShow = !prev.show;
            if (nextShow) {
                pickDirection();
                registerGlobalClose();
            } else {
                StateGlobal.onGlobalClick.unregister(clickKey as any);
            }
            return { show: nextShow, inputSource };
        });
    }

    function selectionChanged(index: number) {
        close(showOptions$().inputSource ?? "gamepad");
        setSelectedIndex(index);
        props.onSelectedChanged(index);
    }

    props.apiRef?.({
        open,
        close,
        toggle,
        isOpen: () => showOptions$().show
    });

    onCleanup(() => {
        StateGlobal.onGlobalClick.unregister(clickKey as any);
    });

    return (
        <div
            class={styles.selectContainer}
            classList={{ "g-dd-open": showOptions$().show }}
            onClick={() => toggle("pointer")}
            style={props.style}
            use:focusable={{
                ...(props.focusableGroupOpts ?? {}),
                focusInert: createMemo(() => props.focusable === false),
                onPress: () => toggle("gamepad"),
                onBack: props.onBack
            }}
        >
            <div ref={selectElement} class={styles.select} style={props.selectStyle}>
                <div class={styles.selectText}>
                    <div style={{ display: "flex", "flex-direction": "column" }}>
                        <Show when={props.label}>
                            <div class={styles.labelText}>{props.label}</div>
                        </Show>
                        {props.options[selectedIndex$()]}
                    </div>
                </div>

                <div style={{ "flex-grow": 1 }} />

                <div class={styles.selectArrow}>
                    <img src={chevDown} style={{ transform: showOptions$().show ? "rotate(-180deg)" : undefined }} />
                </div>
            </div>

            <Show when={showOptions$().show}>
              <Portal>
                <div
                    classList={{
                        [styles.optionsContainer]: true,
                        "g-dd-float": true
                    }}
                    style={floatStyle$()}
                    onClick={(e) => e.stopPropagation()}
                    ref={optionsElement}
                    use:focusScope={{
                        id: "dropdown",
                        initialMode: "trap"
                    }}
                >
                    <Index each={props.options}>
                        {(item: any, i: number) => (
                            <div
                                class={styles.option}
                                classList={{ [styles.selected]: selectedIndex$() === i }}
                                onClick={(e) => {
                                    selectionChanged(i);
                                    e.stopPropagation();
                                }}
                                use:focusable={{
                                    focusInert: createMemo(() => showOptions$().inputSource === "pointer"),
                                    onPress: () => selectionChanged(i),
                                    onBack: (el, inputSource) => {
                                        if (showOptions$().show) {
                                            close(inputSource);
                                            return true;
                                        }
                                        return false;
                                    }
                                }}
                            >
                                <Show when={selectedIndex$() === i}>
                                    <img class={styles.selectIcon} src={check} />
                                </Show>
                                {item()}
                            </div>
                        )}
                    </Index>
                </div>
              </Portal>
            </Show>
        </div>
    );
};

export default Dropdown;

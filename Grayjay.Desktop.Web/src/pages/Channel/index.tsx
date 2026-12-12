import { createResource, type Component, type JSX, For, Show, createMemo, createSignal, Switch, Match, createEffect, on, untrack, onMount, onCleanup } from 'solid-js';
import { createResourceDefault, toHumanNumber } from '../../utility';
import { ChannelBackend } from '../../backend/ChannelBackend';
import { useLocation, useParams, useSearchParams } from '@solidjs/router';
import { Event1 } from "../../utility/Event";
import ContentGrid from '../../components/containers/ContentGrid';
import LoaderContainer from '../../components/basics/loaders/LoaderContainer';
import LoaderGrid from '../../components/basics/loaders/LoaderGrid';
import SkeletonDiv from '../../components/basics/loaders/SkeletonDiv';

import styles from './index.module.css';
import StickyShrinkOnScrollContainer from '../../components/containers/StickyShrinkOnScrollContainer';
import { useShrinkProgress } from '../../contexts/ShrinkProgress';
import { easeOutExpo } from '../../animation';
import ButtonGroup from '../../components/ButtonGroup';
import SubscribeButton from '../../components/buttons/SubscribeButton';

import more from '../../assets/icons/more_horiz_FILL0_wght400_GRAD0_opsz24.svg';
import NavigationBar from '../../components/topbars/NavigationBar';
import SettingsMenu, { Menu, MenuItem, ShowEvent } from '../../components/menus/Overlays/SettingsMenu';
import ScrollContainer from '../../components/containers/ScrollContainer';
import ic_search from '../../assets/icons/search.svg';
import InputText from '../../components/basics/inputs/InputText';
import { Pager } from '../../backend/models/pagers/Pager';
import { IPlatformContent } from '../../backend/models/content/IPlatformContent';
import Anchor, { AnchorStyle } from '../../utility/Anchor';
import StateGlobal from '../../state/StateGlobal';
import { SubscriptionsBackend } from '../../backend/SubscriptionsBackend';
import { Menus } from '../../Menus';
import { Portal } from 'solid-js/web';
import UIOverlay from '../../state/UIOverlay';
import { useFocus } from '../../FocusProvider';
import IconButton from '../../components/buttons/IconButton';

interface ChannelTopBarInit {
  hideSubscriptionSettings: () => void;
}

interface ChannelTopBarProps {
  authorUrl?: string;
  bannerUrl?: string;
  thumbnailUrl?: string;
  name?: string;
  metadata?: string;
  description?: string;
  activeTab?: string;
  tabs?: string[];
  onActiveTabChanged?: (tab: string) => void;
  suggestionsVisible?: boolean;
  onInit?: (init: ChannelTopBarInit) => void;
  tabExtra?: JSX.Element;
}

const ChannelTopBar: Component<ChannelTopBarProps> = (props) => {
  const focus = useFocus();

  let moreElement: HTMLDivElement | undefined;

  const [subscriptionMenu$, setSubscriptionMenu] = createSignal<{
    menu: Menu,
    subscription?: ISubscription,
    subscriptionSettings?: ISubscriptionSettings
  }>({ 
    menu: { title: "", items: []  } 
  });
  const [showSettings$, setShowSettings] = createSignal(false);
  const anchor = new Anchor(null, showSettings$, AnchorStyle.BottomRight);
  const showSubscriptionSettings = async (el: HTMLElement, subscription: ISubscription | undefined) => {
    if (!subscription) {
      return;
    }

    const sourceState = StateGlobal.getSourceState(subscription.channel.id.pluginID);
    const subscriptionSettings: ISubscriptionSettings = await SubscriptionsBackend.subscriptionSettings(subscription.channel.url);
    anchor.setElement(el);
    setSubscriptionMenu(Menus.getSubscriptionMenu(subscription, subscriptionSettings, sourceState));
    setShowSettings(true);
  };

  const hideSubscriptionSettings = () => {
    const subscription = subscriptionMenu$().subscription;
    if (!subscription) {
      return;
    }

    const subscriptionSettings = subscriptionMenu$().subscriptionSettings;
    if (!subscriptionSettings) {
      return;
    }

    console.log("subscriptionSettings", subscriptionSettings);

    SubscriptionsBackend.updateSubscriptionSettings(subscription.channel.url, subscriptionSettings);
    setShowSettings(false);
  };
  
  const progress = useShrinkProgress();
  const p = createMemo(() => easeOutExpo(progress()));
  const [subscription$, subscriptionResource] = createResourceDefault(props.authorUrl, async (u) => await SubscriptionsBackend.subscription(u));

  props.onInit({
    hideSubscriptionSettings
  });

  // Glass build: "...more" under the channel name presses the About tab.
  const openAbout = (e: MouseEvent) => {
    const root = (e.currentTarget as HTMLElement).closest('[class*="_containerTopBarControls_"]');
    const buttons = root?.querySelectorAll<HTMLElement>('[class*="_containerTabButtons_"] [class*="_containerButton_"]');
    const index = (props.tabs ?? ["Videos", "About"]).indexOf("About");
    if (buttons && index >= 0) buttons[index]?.click();
  };

  return (
    <div class={styles.containerTopBar}>
      <div class={styles.containerTopBarImage} style={{opacity: 1 - p()}}>
        <div class={styles.containerTopBarGradient}></div>
        <Show when={props.bannerUrl && props.bannerUrl.length}>
          <img
            src={props.bannerUrl} 
            alt="Channel banner"
          />
        </Show>
      </div>
      <div class={styles.containerTopBarControls}>
        <NavigationBar id="" suggestionsVisible={props.suggestionsVisible} />
        {/* Glass build: the banner sits in the flow under the top bar and takes the spare height. */}
        <div class="g-ch-banner" style={{opacity: 1 - p()}}>
          <Show when={props.bannerUrl && props.bannerUrl.length}>
            <img src={props.bannerUrl} alt="" />
          </Show>
        </div>
        <div class={styles.containerActions} style={{opacity: 1 - p()}}>
          <div class={styles.containerCreator}>
            <Show when={props.thumbnailUrl && props.thumbnailUrl.length}>
              <img class={styles.imageCreator} src={props.thumbnailUrl} referrerPolicy='no-referrer' />
            </Show>
            <div class={styles.creatorName}>{props.name}</div>
            <div class={styles.creatorMetadata}>{props.metadata}</div>
            <Show when={props.description}>
              {/* Glass build: one line of the description, then "...more", which opens the About tab (as on YouTube). */}
              <div class={styles.creatorDescription + " g-ch-desc"}>
                <span class="g-ch-desc-text">{props.description}</span>
                <span class="g-ch-more" role="button" onClick={openAbout}>...more</span>
              </div>
            </Show>
          </div>
          <div style="flex-grow: 1"></div>
          <Show when={!focus?.isControllerMode()}>
            <div class={styles.containerChannelButtons}>
              <Show when={subscription$()}>
                <IconButton
                  ref={moreElement}
                  icon={more}
                  variant="ghost"
                  shape="rounded"
                  width="42px"
                  height="42px"
                  iconInset="12px"
                  onClick={(ev) =>
                    showSubscriptionSettings(ev.target as HTMLElement, subscription$()!)
                  }
                />
              </Show>
              <SubscribeButton small={true} author={props.authorUrl} style={{"width": "110px"}} onIsSubscribedChanged={() => subscriptionResource.refetch()} focusable={true} />
            </div>
          </Show>
        </div>
        <Show when={focus?.isControllerMode()}>
          <div class={styles.containerChannelButtons}>
            <Show when={subscription$()}>
              <IconButton
                ref={moreElement}
                icon={more}
                variant="ghost"
                shape="rounded"
                width="42px"
                height="42px"
                iconInset="12px"
                onClick={(ev) =>
                  showSubscriptionSettings(ev.target as HTMLElement, subscription$()!)
                }
                focusableOpts={{
                  onPress: (el) => showSubscriptionSettings(el, subscription$()!)
                }}
              />
            </Show>
            <SubscribeButton small={true} author={props.authorUrl} style={{"width": "300px"}} onIsSubscribedChanged={() => subscriptionResource.refetch()} focusable={true} />
          </div>
        </Show>
        <div class={styles.containerTabButtons}>
          <ButtonGroup defaultSelectedItem={props.activeTab ?? "Videos"} items={props.tabs ?? ["Videos"/*, "Channels", "Support"*/, "About"]}
          style={{opacity: 1 - p(), "flex-shrink": 0}} onItemChanged={(item) => props.onActiveTabChanged?.(item)} focusableOpts={{}} />
          <div class="g-ch-tab-extra">{props.tabExtra}</div>
        </div>
      </div>
      <Portal>
        <SettingsMenu menu={subscriptionMenu$().menu} anchor={anchor} show={showSettings$()} onHide={hideSubscriptionSettings} />
      </Portal>
    </div>
  );
};

const ChannelPage: Component = () => {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const focus = useFocus();

  console.log(location)
  console.log(params);

  const [error$, setError] = createSignal<any>(undefined);
  const [suggestionsVisible$, setSuggestionsVisible] = createSignal(true);


  const authorSummary$ = createMemo(() => {
    const author = (location.state as any)?.author;
    console.log("state changed", author);
    return author;
  });

  const paramUrl$ = createMemo(() => Array.isArray(params.url) ? params.url[0] : params.url);

  const [canSearchChannel$] = createResourceDefault(() => paramUrl$(), async (u) => u ? await ChannelBackend.CanSearchChannel(u) : false, undefined, false);
  const [canGetChannelPlaylists$] = createResourceDefault(() => paramUrl$(), async (u) => u ? await ChannelBackend.canGetChannelPlaylists(u) : false, undefined, false);

  const updatePager = async (query: string, url?: string) => {
    if (!url) {
      setChannelPager(undefined);
      return;
    }

    setChannelPager(undefined);

    if (!query || query.length < 1) {
      setChannelPager(await ChannelBackend.channelContentPager(url));
    } else {
      console.log("Searching for " + query);
      setChannelPager(await ChannelBackend.channelContentSearchPager(url, query));
    }
  };

  
  const [channelPager$, setChannelPager] = createSignal<Pager<IPlatformContent>>();
  //Tab lives in the URL so Back from a playlist restores it (Android parity).
  const tabParam$ = createMemo(() => Array.isArray(params.tab) ? params.tab[0] : params.tab);
  const activeTab$ = createMemo(() => {
    const tab = tabParam$();
    if (tab === "Playlists") {
      return canGetChannelPlaylists$() ? "Playlists" : "Videos";
    }
    if (tab === "About") {
      return "About";
    }
    return "Videos";
  });
  const setActiveTab = (tab: string) => {
    setParams({ tab: tab === "Videos" ? undefined : tab }, { replace: true });
  };

  const [playlistsPager$, setPlaylistsPager] = createSignal<Pager<IPlatformContent>>();
  let playlistsLoading = false;
  const [playlistsEmpty$, setPlaylistsEmpty] = createSignal(false);
  const [playlistsError$, setPlaylistsError] = createSignal<any>(undefined);

  //Playlists sits at index 1 to match the Android channel tab order.
  const tabs$ = createMemo(() => canGetChannelPlaylists$()
    ? ["Videos", "Playlists", "About"]
    : ["Videos", "About"]);
  
  const [query$, setQuery] = createSignal<string>("");
  
  const [channel$, channelResource] = createResourceDefault(()=>params.url, async (u) => {
    console.log("get channel", params.url);

    if (!u) {
      return undefined;
    }

    updatePager(untrack(query$), u);

    try {
      return await UIOverlay.catchDialogExceptions(async ()=>{
        const reqUrl = u;
        const result = await ChannelBackend.channelLoad(u);
        if(reqUrl == u && u != result.url) {
          setParams({
            ...params,
            url: result.url
          })
        }
        setError(undefined);
        return result;
      }, null, ()=>{
        channelResource.refetch();
      });
    }
    catch(ex) {
      setError(ex);
      return undefined;
    }
  });
  let playlistsRequestId = 0;
  const playlistsPagerTag = {};
  const loadPlaylists = async (url: string) => {
    const requestId = ++playlistsRequestId;
    playlistsLoading = true;
    setPlaylistsError(undefined);
    try {
      const pager = await ChannelBackend.channelPlaylistsPager(url);
      //Drop superseded loads.
      if (requestId !== playlistsRequestId) {
        return;
      }
      //Empty only once the pager is exhausted.
      setPlaylistsEmpty(pager.data.length === 0 && !pager.hasMore);
      pager.noFilteredItemsEvent.registerOne(playlistsPagerTag, () => {
        if (requestId === playlistsRequestId) {
          setPlaylistsEmpty(pager.data.length === 0 && !pager.hasMore);
        }
      });
      setPlaylistsError(pager.error);
      setPlaylistsPager(pager);
    } catch (ex) {
      if (requestId !== playlistsRequestId) {
        return;
      }
      setPlaylistsError(ex);
      setPlaylistsPager(undefined);
    } finally {
      if (requestId === playlistsRequestId) {
        playlistsLoading = false;
      }
    }
  };

  createEffect(() => {
    const tab = activeTab$();
    const url = channel$()?.url ?? paramUrl$();
    if (tab !== "Playlists" || !url) {
      return;
    }
    if (untrack(playlistsPager$) || playlistsLoading) {
      return;
    }
    loadPlaylists(url);
  });

  createEffect(on(() => paramUrl$(), () => {
    //Supersede any in-flight load.
    playlistsRequestId++;
    setPlaylistsPager(undefined);
    setPlaylistsEmpty(false);
    setPlaylistsError(undefined);
    playlistsLoading = false;
  }, { defer: true }));

  //createEffect(() => updatePager(untrack(query$), channel$()));
  
  const isReady$ = createMemo(()=>params?.url && (channel$() && channel$()?.url == params?.url || authorSummary$()))
  const isReadyContents$ = createMemo(()=>!!(params?.url && channelPager$()))

  let scrollContainerRef: HTMLDivElement | undefined;
  let topBarInit: ChannelTopBarInit | undefined;

  const handleScroll = () => {
    topBarInit?.hideSubscriptionSettings();
  };

  onMount(() => {
    scrollContainerRef?.addEventListener('scroll', handleScroll);
  });

  onCleanup(() => {
    scrollContainerRef?.removeEventListener('scroll', handleScroll);
  });

  const aboutLinks$ = createMemo(() => {
    const links: any = (channel$() as any)?.links;
    if (!links) return [] as { name: string, url: string }[];
    if (Array.isArray(links)) return links.map((x: any) => typeof x === 'string' ? { name: 'Link', url: x } : { name: x.name ?? x.key ?? 'Link', url: x.url ?? x.value ?? '' }).filter((x: any) => x.url);
    return Object.entries(links).map(([name, url]) => ({ name, url: String(url) })).filter(x => x.url);
  });

  const channelSearch = () => (
                <Show when={canSearchChannel$() && activeTab$() === "Videos"}>
                <InputText icon={ic_search} placeholder={"Search channel"}
                  value={query$()}
                  showClearButton={true}
                  onTextChanged={(v) => setQuery(v)}
                  onSubmit={() => {
                    console.log("Channel Search Submit");
                    updatePager(query$(), channel$()?.url ?? params.url)
                    }} 
                  focusable={true} />
                </Show>
  );

  return (
    <div class={styles.container}>
      <LoaderContainer isLoading={!isReady$()} loadingText={"Loading Channel"} loadingSubText={params.url} loader={
        <div>
          <SkeletonDiv style={{height: "540px"}} />
          <Show when={error$()}>
            <div>
              <div>
                Failed to load channel
              </div>
              <div>
                {error$()}
              </div>
            </div>
          </Show>
          <Show when={!error$()}>
            <LoaderGrid itemCount={18} />
          </Show>
        </div>
      }>
          <ScrollContainer ref={scrollContainerRef}>
            <StickyShrinkOnScrollContainer outerContainerRef={scrollContainerRef}
                minimumHeight={focus?.lastInputSource() === 'pointer' ? 136 : 600} 
                maximumHeight={600}
                heightChanged={(h) => setSuggestionsVisible(h > 500)}>
              <ChannelTopBar bannerUrl={channel$()?.banner ?? authorSummary$()?.banner} 
                thumbnailUrl={channel$()?.thumbnail ?? authorSummary$()?.thumbnail}
                metadata={(((channel$()?.subscribers ?? 0) > 0) ? (toHumanNumber(channel$()?.subscribers) + " subscribers") : "")}
                name={channel$()?.name ?? authorSummary$()?.name}
                description={channel$()?.description}
                tabExtra={channelSearch()}
                authorUrl={channel$()?.url ?? authorSummary$()?.url}
                activeTab={activeTab$()}
                tabs={tabs$()}
                onActiveTabChanged={(tab) => {
                  setActiveTab(tab);
                  scrollContainerRef?.scrollTo({ top: 0 });
                }}
                suggestionsVisible={suggestionsVisible$()}
                onInit={(init) => {
                  topBarInit = init;
                }} />
            </StickyShrinkOnScrollContainer>
            <div class="g-channel-body">
              <Show when={activeTab$() === "Videos"}>

                      
                <Show when={error$()}>
                  <div style="text-align: center;">
                    <div style="color: #555">
                      Failed to load channel
                    </div>
                    <div style="color: #AA0000">
                      {error$()?.message ?? error$()}
                    </div>
                  </div>
                </Show>
                <Show when={!error$()}>
                  <LoaderContainer isLoading={!isReadyContents$()} loader={
                    <div>
                      <LoaderGrid itemCount={18} />
                    </div>
                  }>
                   <ContentGrid pager={channelPager$()} outerContainerRef={scrollContainerRef} />
                  </LoaderContainer>
                </Show>
              </Show>
              <Show when={activeTab$() === "Playlists"}>
                <Show when={playlistsError$()}>
                  <div style="text-align: center;">
                    <div style="color: #555">
                      Failed to load playlists
                    </div>
                    <div style="color: #AA0000">
                      {playlistsError$()?.message ?? playlistsError$()}
                    </div>
                  </div>
                </Show>
                <Show when={!playlistsError$()}>
                  <LoaderContainer isLoading={!playlistsPager$()} loader={
                    <div>
                      <LoaderGrid itemCount={18} />
                    </div>
                  }>
                    <Show when={!playlistsEmpty$()} fallback={
                      <div style="text-align: center; color: #555; padding: 32px;">
                        This channel has no playlists
                      </div>
                    }>
                      <ContentGrid pager={playlistsPager$()} outerContainerRef={scrollContainerRef} />
                    </Show>
                  </LoaderContainer>
                </Show>
              </Show>
              <Show when={activeTab$() === "About"}>
                {/* Glass build: YouTube-style About - wide description card plus a details column. */}
                <div class="g-about">
                  <div class="g-about-card g-about-main">
                    <div class="g-about-h">Description</div>
                    <Show when={channel$()?.description} fallback={<div class="g-about-empty">This channel has no description.</div>}>
                      <div class="g-about-desc">{channel$()?.description}</div>
                    </Show>
                  </div>
                  <div class="g-about-side">
                    <div class="g-about-card">
                      <div class="g-about-h">Details</div>
                      <Show when={channel$()?.subscribers && channel$()!.subscribers > 0}>
                        <div class="g-about-row"><span class="g-about-k">Subscribers</span><span>{toHumanNumber(channel$()?.subscribers)}</span></div>
                      </Show>
                      <Show when={channel$()?.url}>
                        <div class="g-about-row g-about-link" title="Click to copy" onClick={() => { navigator.clipboard.writeText(channel$()!.url); UIOverlay.toast("Channel link copied"); }}>
                          <span class="g-about-k">Channel</span><span class="g-about-url">{channel$()?.url?.replace(/^https?:\/\/(www\.)?/, "")}</span>
                        </div>
                      </Show>
                    </div>
                    <Show when={aboutLinks$().length > 0}>
                      <div class="g-about-card">
                        <div class="g-about-h">Links</div>
                        <For each={aboutLinks$()}>{(l) =>
                          <div class="g-about-row g-about-link" title="Click to copy" onClick={() => { navigator.clipboard.writeText(l.url); UIOverlay.toast("Link copied"); }}>
                            <span class="g-about-k">{l.name}</span><span class="g-about-url">{l.url.replace(/^https?:\/\/(www\.)?/, "")}</span>
                          </div>
                        }</For>
                      </div>
                    </Show>
                  </div>
                </div>
              </Show>
            </div>
          </ScrollContainer>
      </LoaderContainer>
    </div>
  );
};

export default ChannelPage;
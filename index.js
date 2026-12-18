// Static styles live in content.css and bar-glass.css; this script only sets
// classes and data-ymm-* attributes on YouTube Music's own elements. It never
// inserts nodes inside its controls (except the volume label), because YouTube
// Music re-renders them and foreign children broke that.

// The player bar at the bottom of the window. YouTube Music also renders a
// second, usually hidden ytmusic-player-bar inside the player page, which a
// bare "ytmusic-player-bar" selector can match first.
function getPlayerBar() {
    return document.querySelector('ytmusic-player-bar[slot="player-bar"]');
}

function getVolumeSlider() {
    return getPlayerBar()?.querySelector("#volume-slider") ?? null;
}

// The volume slider and the seek bar both contain a #sliderBar.
function getVolumeSliderBar(volumeSlider) {
    return volumeSlider?.querySelector("#sliderBar") ?? null;
}

function styleSlider(volumeSlider) {
    if (volumeSlider) {
        volumeSlider.classList.add("focused", "pressed");
    }
}

function updateSliderTextValue() {
    const volumeSlider = getVolumeSlider();
    const sliderBar = getVolumeSliderBar(volumeSlider);
    if (!sliderBar) return;

    const currentValue = sliderBar.getAttribute("aria-valuenow") + "%";
    let label = volumeSlider.querySelector("#custom-volume-value-data");
    if (!label) {
        label = document.createElement("p");
        label.id = "custom-volume-value-data";
        label.style.width = "30px";
        label.style.fontWeight = "bolder";
        volumeSlider.appendChild(label);
    }
    if (label.textContent !== currentValue) label.textContent = currentValue;
}

// YouTube Music can re-render these elements, so remember which ones already
// have an observer instead of attaching a new one on every DOM change.
const observedElements = new WeakSet();

function modifyVolumeSlider() {
    const volumeSlider = getVolumeSlider();
    const sliderBar = getVolumeSliderBar(volumeSlider);
    if (!sliderBar) return;
    styleSlider(volumeSlider);
    if (observedElements.has(sliderBar)) return;
    observedElements.add(sliderBar);

    new MutationObserver(updateSliderTextValue).observe(sliderBar, {
        attributes: true,
        attributeFilter: ["aria-valuenow"],
    });
    updateSliderTextValue();
}

// YouTube Music's own narrow-layout rules fight the layout in content.css.
// Each stylesheet is scanned once; reading every rule is expensive.
const scannedStyleSheets = new WeakSet();
const NARROW_RULE_SELECTORS = [
    ".thumbnail-image-wrapper.ytmusic-player-bar",
    ".image.ytmusic-player-bar",
    ".time-info.ytmusic-player-bar",
    ".thumbs.ytmusic-player-bar",
];

function removeNarrowLayoutRules() {
    for (const sheet of document.styleSheets) {
        if (scannedStyleSheets.has(sheet)) continue;
        scannedStyleSheets.add(sheet);
        let rules;
        try {
            rules = sheet.cssRules;
        } catch {
            continue; // Cross-origin sheet: not readable, nothing to remove.
        }
        for (let i = rules.length - 1; i >= 0; i--) {
            const rule = rules[i];
            if (rule.media?.mediaText !== "(max-width: 935px)") continue;
            const text = rule.cssText;
            if (NARROW_RULE_SELECTORS.some((selector) => text.includes(selector))) {
                sheet.deleteRule(i);
            }
        }
    }
}

// YouTube Music maps the slider to video.volume as (value / 100)^2 rounded to
// 2 decimals, so 1-4% all round down to 0 and play silently. Below 5% we ramp
// linearly up to YouTube's own 5% level (0.01) so every step stays audible.
const LOW_VOLUME_THRESHOLD = 5;
const VOLUME_AT_THRESHOLD = 0.01;

function getSliderVolumePercent() {
    const volumeSlider = getVolumeSlider();
    if (!volumeSlider) return null;

    const percent = Number(
        volumeSlider.getAttribute("aria-valuenow") ?? volumeSlider.value,
    );
    return Number.isFinite(percent) ? percent : null;
}

function applyLowVolumeFix() {
    const video = document.querySelector("video");
    const percent = getSliderVolumePercent();
    if (!video || percent === null) return;
    if (percent <= 0 || percent >= LOW_VOLUME_THRESHOLD) return;

    const target = (VOLUME_AT_THRESHOLD * percent) / LOW_VOLUME_THRESHOLD;
    if (Math.abs(video.volume - target) > 1e-6) {
        video.volume = target;
    }
}

let observedVolumeSlider = null;

function observeVolumeSliderForLowVolume() {
    const volumeSlider = getVolumeSlider();
    if (!volumeSlider || volumeSlider === observedVolumeSlider) return;

    observedVolumeSlider = volumeSlider;
    new MutationObserver(applyLowVolumeFix).observe(volumeSlider, {
        attributes: true,
        attributeFilter: ["aria-valuenow", "value"],
    });
    applyLowVolumeFix();
}

function setupLowVolumeFix() {
    // volumechange/play/loadedmetadata don't bubble, so listen in capture phase
    // to catch YouTube Music resetting the volume on any <video> element.
    ["volumechange", "play", "loadedmetadata"].forEach((eventName) => {
        document.addEventListener(eventName, applyLowVolumeFix, true);
    });

    observeVolumeSliderForLowVolume();
    applyLowVolumeFix();
}

// ---- Player bar style ("classic" or "glass"), chosen in the popup ----

const BAR_STYLE_KEY = "barStyle";
// Glass is the default since 1.3.1. Only an explicit "classic" choice,
// saved by the popup or the notice below, keeps the classic look.
const DEFAULT_BAR_STYLE = "glass";

// Last style seen, cached in the page's localStorage so the right style is
// on from the first frame; chrome.storage only answers asynchronously.
const BAR_STYLE_CACHE_KEY = "ymm-bar-style";

function readCachedBarStyle() {
    try {
        return localStorage.getItem(BAR_STYLE_CACHE_KEY);
    } catch {
        return null;
    }
}

function applyBarStyle(style) {
    const next = style === "classic" ? "classic" : DEFAULT_BAR_STYLE;
    document.documentElement.dataset.ymmBarStyle = next;
    try {
        localStorage.setItem(BAR_STYLE_CACHE_KEY, next);
    } catch {
        // Storage blocked: only the first frame can show the wrong style.
    }
    // Text widths change with the style: measure the marquee again.
    marqueeKey = null;
    scheduleUpdate();
}

// ---- One-time notice: Glass is the new default ----
//
// Shown once to everyone who never picked a style themselves. It says how
// to go back to Classic and that the volume and slider fixes stay on.
// This is our own node on <body>, outside YouTube Music's components.

const NOTICE_SEEN_KEY = "glassNoticeSeen";
const NOTICE_ID = "ymm-notice";
const NOTICE_DELAY_MS = 1500;
const NOTICE_CONFIRM_MS = 6000;

function createNoticeButton(label, className, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
}

function closeNotice(notice) {
    notice.classList.remove("ymm-notice-visible");
    setTimeout(() => notice.remove(), 300);
}

// Brand row, so it is clear the notice comes from the extension and not
// from YouTube Music itself.
function createNoticeBrand() {
    const brand = document.createElement("div");
    brand.className = "ymm-notice-brand";
    const logo = document.createElement("img");
    logo.src = chrome.runtime.getURL("icon.png");
    logo.alt = "";
    const name = document.createElement("span");
    name.textContent = "YouTube Music Manager";
    const tag = document.createElement("span");
    tag.className = "ymm-notice-tag";
    tag.textContent = "Extension";
    brand.append(logo, name, tag);
    return brand;
}

function renderNotice(notice, { title, text, actions }) {
    const heading = document.createElement("p");
    heading.className = "ymm-notice-title";
    heading.textContent = title;
    const body = document.createElement("p");
    body.className = "ymm-notice-text";
    body.textContent = text;
    const row = document.createElement("div");
    row.className = "ymm-notice-actions";
    row.append(...actions);
    notice.replaceChildren(createNoticeBrand(), heading, body, row);
}

function showGlassNotice() {
    if (document.getElementById(NOTICE_ID)) return;
    // Seen once it appears: it is not shown again on the next page load.
    chrome.storage.sync.set({ [NOTICE_SEEN_KEY]: true });

    const notice = document.createElement("div");
    notice.id = NOTICE_ID;
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-label", "YouTube Music Manager extension");

    const showIntro = () =>
        renderNotice(notice, {
            title: "New look: Glass player bar",
            text: "Prefer the original look? Switch back to Classic anytime. Volume percentages and the more responsive slider stay on either way.",
            actions: [
                createNoticeButton(
                    "Switch to Classic",
                    "ymm-notice-secondary",
                    switchToClassic,
                ),
                createNoticeButton("Keep Glass", "ymm-notice-primary", () => {
                    chrome.storage.sync.set({ [BAR_STYLE_KEY]: "glass" });
                    closeNotice(notice);
                }),
            ],
        });

    let closeTimeoutId = null;
    function switchToClassic() {
        chrome.storage.sync.set({ [BAR_STYLE_KEY]: "classic" });
        renderNotice(notice, {
            title: "Switched to Classic",
            text: "You can change the style anytime in the extension popup.",
            actions: [
                createNoticeButton("Undo", "ymm-notice-secondary", () => {
                    clearTimeout(closeTimeoutId);
                    chrome.storage.sync.remove(BAR_STYLE_KEY);
                    showIntro();
                }),
                createNoticeButton("Done", "ymm-notice-primary", () => {
                    clearTimeout(closeTimeoutId);
                    closeNotice(notice);
                }),
            ],
        });
        closeTimeoutId = setTimeout(() => closeNotice(notice), NOTICE_CONFIRM_MS);
    }

    showIntro();
    document.body.appendChild(notice);
    requestAnimationFrame(() =>
        requestAnimationFrame(() => notice.classList.add("ymm-notice-visible")),
    );
}

function setupBarStyle() {
    applyBarStyle(readCachedBarStyle());
    chrome.storage.sync.get([BAR_STYLE_KEY, NOTICE_SEEN_KEY], (res) => {
        applyBarStyle(res[BAR_STYLE_KEY]);
        if (!res[BAR_STYLE_KEY] && !res[NOTICE_SEEN_KEY]) {
            setTimeout(showGlassNotice, NOTICE_DELAY_MS);
        }
    });
    // Switching in the popup restyles open tabs without a reload.
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === "sync" && changes[BAR_STYLE_KEY]) {
            applyBarStyle(changes[BAR_STYLE_KEY].newValue);
        }
    });
}

// Sets or removes an attribute, writing only on change.
function setData(element, name, value) {
    if (!element) return;
    if (value) {
        if (element.getAttribute(name) !== value) {
            element.setAttribute(name, value);
        }
    } else if (element.hasAttribute(name)) {
        element.removeAttribute(name);
    }
}

// ---- Time labels: "0:05 / 4:42" split to both ends of the seek bar ----

function syncTimeLabels(playerBar, timeInfo) {
    const [elapsed = "", duration = ""] = timeInfo.textContent
        .split("/")
        .map((part) => part.trim());
    const progressBar = playerBar.querySelector("#progress-bar");
    setData(progressBar, "data-ymm-elapsed", elapsed);
    setData(progressBar, "data-ymm-duration", duration);
}

function setupTimeLabels() {
    const playerBar = getPlayerBar();
    const timeInfo = playerBar?.querySelector(".time-info");
    if (!timeInfo || observedElements.has(timeInfo)) return;
    observedElements.add(timeInfo);

    new MutationObserver(() => syncTimeLabels(playerBar, timeInfo)).observe(
        timeInfo,
        { childList: true, characterData: true, subtree: true },
    );
    syncTimeLabels(playerBar, timeInfo);
}

// ---- Track change animations (glass style) ----
//
// YouTube Music swaps the cover and the text abruptly, and while the next
// cover loads its <img> shows a broken-image icon. The glass style instead
// keeps the previous cover under the new one and fades the new one in,
// shows a shimmering placeholder while text is loading, and slides the new
// title in. Only attributes and Web Animations are used; no nodes are added.

const ART_CROSSFADE_MS = 450;
const TEXT_ENTER_MS = 420;
const GLOW_FADE_MS = 700;
const EASE_OUT = "cubic-bezier(0.2, 0.8, 0.2, 1)";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

function isGlassStyle() {
    return document.documentElement.dataset.ymmBarStyle === "glass";
}

function shouldAnimate() {
    return isGlassStyle() && !reducedMotion.matches;
}

function cssUrl(source) {
    return `url("${source.replace(/["\\]/g, "\\$&")}")`;
}

let shownArt = null;
let underlayTimeoutId = null;

function syncArtwork(playerBar, image) {
    const wrapper = image.closest(".thumbnail-image-wrapper");
    // An empty src attribute resolves to the page URL, so check the raw one.
    const rawSource = image.getAttribute("src") ?? "";
    const source = image.currentSrc || image.src;
    const isReal = Boolean(rawSource) && !rawSource.startsWith("data:");
    const isReady = isReal && image.complete && image.naturalWidth > 0;
    // bar-glass.css hides the image until it is ready: no broken icon.
    setData(wrapper, "data-ymm-art", isReady ? "ready" : "loading");
    if (!isReady || source === shownArt) return;

    const isFirst = shownArt === null;
    shownArt = source;
    playerBar.style.setProperty("--ymm-art", cssUrl(source));
    // Animated here rather than by a CSS transition, so a cover that comes
    // from the cache (ready within the same frame) still fades in.
    if (!isFirst && shouldAnimate()) {
        image.animate(
            [
                { opacity: 0, transform: "scale(1.08)", filter: "blur(4px)" },
                { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
            ],
            { duration: ART_CROSSFADE_MS, easing: EASE_OUT },
        );
        playerBar.animate([{ opacity: 0 }, { opacity: 0.26 }], {
            duration: GLOW_FADE_MS,
            easing: "ease-out",
            pseudoElement: "::before",
        });
    }
    // The wrapper paints the previous cover under the image, so the new
    // one fades in over the old. Swap it once the fade has finished.
    clearTimeout(underlayTimeoutId);
    underlayTimeoutId = setTimeout(() => {
        wrapper?.style.setProperty("--ymm-art-under", cssUrl(source));
    }, ART_CROSSFADE_MS);
}

function setupArtwork() {
    const playerBar = getPlayerBar();
    const image = playerBar?.querySelector(".thumbnail-image-wrapper .image");
    if (!image || observedElements.has(image)) return;
    observedElements.add(image);

    const sync = () => syncArtwork(playerBar, image);
    new MutationObserver(sync).observe(image, {
        attributes: true,
        attributeFilter: ["src"],
    });
    image.addEventListener("load", sync);
    image.addEventListener("error", sync);
    sync();
}

let shownTitle = null;

// Loading: YouTube Music empties the title and byline between tracks (during
// an ad only the title, and the byline says why). Then: the new title and
// byline slide up into place.
function animateTrackText(playerBar, info, title, byline) {
    const text = title.textContent.trim();
    const isLoading = !text && !byline.textContent.trim();
    setData(
        playerBar.querySelector(".middle-controls"),
        "data-ymm-loading",
        isLoading ? "true" : "",
    );
    if (!text || text === shownTitle) return;
    const isFirst = shownTitle === null;
    shownTitle = text;
    if (isFirst || !shouldAnimate()) return;
    info.animate(
        [
            { opacity: 0, transform: "translateY(8px)", filter: "blur(6px)" },
            { opacity: 1, transform: "translateY(0)", filter: "blur(0)" },
        ],
        { duration: TEXT_ENTER_MS, easing: EASE_OUT },
    );
}

// ---- View and like counts ----
//
// Videos read "Artist • 9.2B views • 56M likes" in the byline; the counts
// move next to the like buttons. Album tracks read "Artist • Album • 2017"
// with no counts, so those come from YouTube's own watch data for the same
// video: one request per track, cached.

const STAT_CLASS = "ymm-stat";
const COUNTS_CACHE_LIMIT = 50;
// The regular YouTube web client: its "next" response has both counts.
const WEB_CLIENT = { clientName: "WEB", clientVersion: "2.20251201.01.00" };
const countsCache = new Map(); // videoId -> { views, likes } or a Promise

// Byline runs are links and spans with " • " spans between segments.
function splitBylineRuns(byline) {
    const segments = [{ separator: null, runs: [] }];
    for (const run of byline.children) {
        if (run.textContent.trim() === "•") {
            segments.push({ separator: run, runs: [] });
        } else {
            segments[segments.length - 1].runs.push(run);
        }
    }
    return segments;
}

function segmentText(segment) {
    return segment.runs
        .map((run) => run.textContent)
        .join("")
        .trim();
}

function findBylineStats(segments) {
    if (segments.length !== 3) return null;
    const [, views, likes] = segments;
    const viewsText = segmentText(views);
    const likesText = segmentText(likes);
    if (!/\d/.test(viewsText) || !/\d/.test(likesText)) return null;
    // A year: "Album • 2017", or with a suffix as in Korean: "2017년".
    if (/^\d{4}[년年]?$/.test(likesText)) return null;
    return { views, likes, viewsText, likesText };
}

// Moves the counts out of the byline by class; toggles only what differs,
// since this runs on every update.
function markBylineStats(byline, stats) {
    const marked = new Set();
    if (stats) {
        for (const segment of [stats.views, stats.likes]) {
            marked.add(segment.separator);
            segment.runs.forEach((run) => marked.add(run));
        }
    }
    for (const run of byline.children) {
        const shouldMark = marked.has(run);
        if (run.classList.contains(STAT_CLASS) !== shouldMark) {
            run.classList.toggle(STAT_CLASS, shouldMark);
        }
    }
}

function getCurrentVideoId() {
    const fromUrl = new URLSearchParams(location.search).get("v");
    if (fromUrl) return fromUrl;
    // Off the player page the URL has no id; the player's title link does.
    const link = document.querySelector("#movie_player .ytp-title-link");
    const href = link?.getAttribute("href");
    if (!href) return null;
    try {
        return new URL(href, location.href).searchParams.get("v");
    } catch {
        return null;
    }
}

function findCounts(node, found = {}) {
    if (!node || typeof node !== "object") return found;
    if (!found.views && node.videoViewCountRenderer) {
        const renderer = node.videoViewCountRenderer;
        found.views =
            renderer.shortViewCount?.simpleText ||
            renderer.viewCount?.simpleText;
    }
    const button = node.buttonViewModel;
    if (!found.likes && button?.iconName === "LIKE" && button.title) {
        found.likes = button.title;
    }
    if (found.views && found.likes) return found;
    for (const key in node) {
        findCounts(node[key], found);
        if (found.views && found.likes) break;
    }
    return found;
}

async function fetchCounts(videoId) {
    const response = await fetch("/youtubei/v1/next?prettyPrint=false", {
        method: "POST",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            context: {
                client: { ...WEB_CLIENT, hl: document.documentElement.lang },
            },
            videoId,
        }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { views = "", likes = "" } = findCounts(await response.json());
    return { views, likes };
}

// Returns cached counts, or null while they load (updates again when done).
function getCounts(videoId) {
    const cached = countsCache.get(videoId);
    if (cached && !(cached instanceof Promise)) return cached;
    if (!cached) {
        const request = fetchCounts(videoId)
            .then((counts) => countsCache.set(videoId, counts))
            .catch(() => countsCache.delete(videoId)) // Retried next update.
            .finally(scheduleUpdate);
        countsCache.set(videoId, request);
        if (countsCache.size > COUNTS_CACHE_LIMIT) {
            countsCache.delete(countsCache.keys().next().value);
        }
    }
    return null;
}

function updateCounts(playerBar, byline) {
    const stats = findBylineStats(splitBylineRuns(byline));
    markBylineStats(byline, stats);

    let views = "";
    let likes = "";
    if (stats) {
        views = stats.viewsText;
        // "56 mln polubień" -> "56 mln": the thumb icon already says "likes".
        likes = stats.likesText.replace(/\s+\S+$/, "");
    } else if (
        // An ad has its own byline; the URL already names the next track.
        !playerBar.hasAttribute("is-advertisement") &&
        byline.textContent.trim()
    ) {
        const videoId = getCurrentVideoId();
        const counts = videoId ? getCounts(videoId) : null;
        views = counts?.views ?? "";
        likes = counts?.likes ?? "";
    }
    setData(
        playerBar.querySelector(".middle-controls-buttons"),
        "data-ymm-views",
        views,
    );
    setData(
        playerBar.querySelector("#like-button-renderer"),
        "data-ymm-likes",
        likes,
    );
}

// ---- Title and byline scroll when too long (glass style) ----

const MARQUEE_CLASS = "ymm-marquee";
const MARQUEE_SPEED_PX_PER_S = 30;
const MARQUEE_MIN_DURATION_S = 6;
// Smaller overflows would only jitter; the clip hides part of a letter.
const MARQUEE_MIN_OVERFLOW_PX = 4;
let marqueeKey = null;

function updateMarquee(text, clip) {
    const distance = Math.ceil(text.scrollWidth - clip.clientWidth);
    if (distance <= MARQUEE_MIN_OVERFLOW_PX) {
        text.classList.remove(MARQUEE_CLASS);
        return;
    }
    const duration = Math.max(
        MARQUEE_MIN_DURATION_S,
        (distance * 2) / MARQUEE_SPEED_PX_PER_S,
    );
    text.style.setProperty("--ymm-marquee-distance", `-${distance}px`);
    text.style.setProperty("--ymm-marquee-duration", `${duration}s`);
    text.classList.add(MARQUEE_CLASS);
}

// Measuring forces a layout, so only when the text or the window changed.
function updateMarquees(info, title, byline) {
    const key = [
        title.textContent,
        byline.textContent,
        window.innerWidth,
        document.documentElement.dataset.ymmBarStyle,
    ].join("\n");
    if (key === marqueeKey) return;
    marqueeKey = key;
    updateMarquee(title, info);
    updateMarquee(byline, info);
}

function updateNowPlaying() {
    const playerBar = getPlayerBar();
    const info = playerBar?.querySelector(".content-info-wrapper");
    const title = info?.querySelector(".title");
    const byline = info?.querySelector(".byline");
    if (!title || !byline) return;
    animateTrackText(playerBar, info, title, byline);
    updateCounts(playerBar, byline);
    updateMarquees(info, title, byline);
}

// ---- Instant play/pause icon (glass style) ----
//
// YouTube Music swaps the play/pause icon only once the player answers,
// about 250 ms after the click. Show the new state at once (bar-glass.css
// draws it from data-ymm-pending) and drop it when YouTube catches up.
const PENDING_ATTR = "data-ymm-pending";
const PENDING_TIMEOUT_MS = 1500;

function setupInstantPlayPause() {
    const button = getPlayerBar()?.querySelector("#play-pause-button");
    if (!button || observedElements.has(button)) return;
    observedElements.add(button);

    let timeoutId = null;
    const clearPending = () => {
        clearTimeout(timeoutId);
        if (button.hasAttribute(PENDING_ATTR)) {
            button.removeAttribute(PENDING_ATTR);
        }
    };
    button.addEventListener(
        "click",
        () => {
            const video = document.querySelector("video");
            if (!video) return;
            button.setAttribute(PENDING_ATTR, video.paused ? "pause" : "play");
            clearTimeout(timeoutId);
            timeoutId = setTimeout(clearPending, PENDING_TIMEOUT_MS);
        },
        true,
    );
    // YouTube Music retitles the button ("Play" / "Pause") with the icon.
    new MutationObserver(clearPending).observe(button, {
        attributes: true,
        attributeFilter: ["title"],
    });
}

// ---- One update per frame ----
//
// YouTube Music changes the DOM many times a second. Every change only asks
// for an update; the work runs once in the next frame. Each step is guarded
// so one failure cannot stop the others or break the page.

// The ad flag is an attribute change, which the body observer does not see.
function observeAdFlag() {
    const playerBar = getPlayerBar();
    if (!playerBar || observedElements.has(playerBar)) return;
    observedElements.add(playerBar);
    new MutationObserver(scheduleUpdate).observe(playerBar, {
        attributes: true,
        attributeFilter: ["is-advertisement"],
    });
}

const UPDATE_STEPS = [
    observeAdFlag,
    modifyVolumeSlider,
    observeVolumeSliderForLowVolume,
    setupTimeLabels,
    setupArtwork,
    setupInstantPlayPause,
    updateNowPlaying,
];
let updateScheduled = false;

function runUpdate() {
    updateScheduled = false;
    for (const step of UPDATE_STEPS) {
        try {
            step();
        } catch (error) {
            console.warn("YouTube Music Manager:", step.name, error);
        }
    }
}

function scheduleUpdate() {
    if (updateScheduled) return;
    updateScheduled = true;
    requestAnimationFrame(runUpdate);
}

// New stylesheets arrive rarely; scanning waits for the DOM to settle.
const RULE_CLEANUP_DELAY_MS = 500;
let ruleCleanupTimeoutId = null;

function scheduleRuleCleanup() {
    if (ruleCleanupTimeoutId !== null) return;
    ruleCleanupTimeoutId = setTimeout(() => {
        ruleCleanupTimeoutId = null;
        removeNarrowLayoutRules();
    }, RULE_CLEANUP_DELAY_MS);
}

removeNarrowLayoutRules();
setupLowVolumeFix();
setupBarStyle();
runUpdate();

// characterData: YouTube Music may change a title's text node in place.
new MutationObserver(() => {
    scheduleUpdate();
    scheduleRuleCleanup();
}).observe(document.body, { childList: true, characterData: true, subtree: true });

window.addEventListener("resize", scheduleUpdate);

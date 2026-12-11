// Static styles live in content.css; only class changes need JavaScript.
function styleSlider(volumeSlider) {
    if (volumeSlider) {
        volumeSlider.classList.add("focused", "pressed");
    }
}

function updateSliderTextValue() {
    let sliderBar = document.getElementById("sliderBar");
    let volumeSlider = document.querySelector("#volume-slider");

    if (sliderBar && volumeSlider) {
        let existingValue = document.getElementById("custom-volume-value-data");
        let currentValue = sliderBar.getAttribute("aria-valuenow") + "%";

        if (!existingValue) {
            let p = document.createElement("p");
            p.id = "custom-volume-value-data";
            p.style.width = "30px";
            p.style.fontWeight = "bolder";
            p.textContent = currentValue;
            volumeSlider.appendChild(p);
        } else {
            existingValue.textContent = currentValue;
        }
    } else {
        console.error("Slider bar or volume slider not found");
    }
}

function modifyVolumeSlider() {
    const volumeSlider = document.querySelector("#volume-slider");
    styleSlider(volumeSlider);

    if (volumeSlider) {
        observeSlider();
    }
}

// YouTube Music can re-render these elements, so remember which ones already
// have an observer instead of attaching a new one on every DOM change.
const observedElements = new WeakSet();

function observeSlider() {
    let sliderBar = document.getElementById("sliderBar");

    if (sliderBar) {
        if (observedElements.has(sliderBar)) return;
        observedElements.add(sliderBar);

        var observer = new MutationObserver(function (mutationsList) {
            for (var mutation of mutationsList) {
                if (
                    mutation.type === "attributes" &&
                    mutation.attributeName === "aria-valuenow"
                ) {
                    updateSliderTextValue();
                }
            }
        });

        observer.observe(sliderBar, { attributes: true });
        updateSliderTextValue();
    } else {
        console.error("Slider bar not found for observation");
    }
}

// YouTube Music's own narrow-layout rules fight the layout in content.css.
// Scanning every stylesheet is expensive, so this runs throttled.
function removeNarrowLayoutRules() {
    const styleSheets = document.styleSheets;

    for (let i = 0; i < styleSheets.length; i++) {
        try {
            const rules = styleSheets[i].cssRules || styleSheets[i].rules;

            for (let j = 0; j < rules.length; j++) {
                if (
                    rules[j].media &&
                    rules[j].media.mediaText === "(max-width: 935px)"
                ) {
                    const cssText = rules[j].cssText;

                    if (
                        cssText.includes(
                            ".thumbnail-image-wrapper.ytmusic-player-bar",
                        ) ||
                        cssText.includes(".image.ytmusic-player-bar") ||
                        cssText.includes(".time-info.ytmusic-player-bar") ||
                        cssText.includes(".thumbs.ytmusic-player-bar")
                    ) {
                        styleSheets[i].deleteRule(j);
                        j--;
                    }
                }
            }
        } catch (e) {
            console.log("Could not access stylesheet: ", e);
        }
    }
}

// YouTube Music maps the slider to video.volume as (value / 100)^2 rounded to
// 2 decimals, so 1-4% all round down to 0 and play silently. Below 5% we ramp
// linearly up to YouTube's own 5% level (0.01) so every step stays audible.
const LOW_VOLUME_THRESHOLD = 5;
const VOLUME_AT_THRESHOLD = 0.01;

function getSliderVolumePercent() {
    const volumeSlider = document.querySelector("#volume-slider");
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
    const volumeSlider = document.querySelector("#volume-slider");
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

function addEventListeners() {
    const playerBar = document.querySelector(".ytmusic-player-bar");
    if (playerBar) {
        playerBar.addEventListener("mouseover", modifyVolumeSlider);
    }
}

modifyVolumeSlider();
addEventListeners();
updateSliderTextValue();
removeNarrowLayoutRules();
setupLowVolumeFix();

// The stylesheet scan is throttled with a timer; the rest is cheap and runs
// directly in the observer callback.
const RULE_CLEANUP_DELAY_MS = 500;
let ruleCleanupTimeoutId = null;

function scheduleRuleCleanup() {
    if (ruleCleanupTimeoutId !== null) return;
    ruleCleanupTimeoutId = setTimeout(() => {
        ruleCleanupTimeoutId = null;
        removeNarrowLayoutRules();
    }, RULE_CLEANUP_DELAY_MS);
}

const observer = new MutationObserver(() => {
    addEventListeners();
    modifyVolumeSlider();
    observeVolumeSliderForLowVolume();
    scheduleRuleCleanup();
});

observer.observe(document.body, { childList: true, subtree: true });

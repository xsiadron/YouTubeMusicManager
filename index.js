function styleSlider(volumeSlider) {
    if (volumeSlider) {
        volumeSlider.style.opacity = "1";
        volumeSlider.style.width = "300px";

        volumeSlider.classList.add("focused", "pressed");
    } else {
        console.error("Volume slider not found");
    }
}

function styleProgressBar(progressBar) {
    if (progressBar) {
        progressBar.style.background = "#fff";
    } else {
        console.error("Progress bar not found");
    }
}

function styleKnob(knob) {
    if (knob) {
        knob.style.backgroundColor = "#fff";
        knob.style.borderColor = "#fff";
    } else {
        console.error("Slider knob not found");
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

    const knob = document.querySelector(
        ".slider-knob-inner.style-scope.tp-yt-paper-slider",
    );
    styleKnob(knob);

    const progressBar = document.getElementById("primaryProgress");
    styleProgressBar(progressBar);

    if (volumeSlider && knob && progressBar) {
        observeSlider();
    } else {
        console.error(
            "Cannot observe: missing volume slider, knob, or progress bar",
        );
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
    } else {
        console.error("Slider bar not found for observation");
    }
}

function modifyLeftControls() {
    const targetNode = document.getElementById("left-controls");
    if (!targetNode) return;

    targetNode.style.width = "";
    if (observedElements.has(targetNode)) return;
    observedElements.add(targetNode);

    const observer = new MutationObserver(function (mutationsList) {
        for (let mutation of mutationsList) {
            if (
                mutation.attributeName === "style" &&
                targetNode.style.width !== ""
            ) {
                targetNode.style.width = "";
            }
        }
    });

    observer.observe(targetNode, {
        attributes: true,
        attributeFilter: ["style"],
    });
}

function modifyExpand() {
    const expandVolumeSlider = document.getElementById("expand-volume-slider");
    const expandingMenu = document.getElementById("expanding-menu");
    const arrowIconButton = document.querySelector(
        ".expand-button.style-scope.ytmusic-player-bar",
    );

    if (expandVolumeSlider) expandVolumeSlider.style.display = "none";
    if (expandingMenu) expandingMenu.style.top = "-10%";
    if (arrowIconButton) {
        arrowIconButton.style.setProperty(
            "transform",
            "rotate(180deg)",
            "important",
        );
    }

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

    applyExpandStyles();
}

function applyExpandStyles() {
    const elements = document.querySelectorAll(
        ".thumbnail-image-wrapper.ytmusic-player-bar, .image.ytmusic-player-bar, .time-info.ytmusic-player-bar, .thumbs.ytmusic-player-bar",
    );

    const imageElements = document.querySelectorAll(
        ".image.ytmusic-player-bar",
    );
    const thumbsElements = document.querySelectorAll(
        ".thumbs.ytmusic-player-bar",
    );

    if (window.innerWidth <= 935) {
        elements.forEach((element) => {
            element.style.position = "absolute";
            element.style.marginBottom = "100px";
            element.style.padding = "10px";
            element.style.backgroundColor = "#202020";
            element.style.width = "100vw";
            element.style.left = "0";
        });

        imageElements.forEach((imageElement) => {
            imageElement.style.width = "52px";
            imageElement.style.height = "52px";
            imageElement.style.padding = "";
            imageElement.style.transform = "translate(0px, -18px)";
        });

        thumbsElements.forEach((thumbsElement) => {
            thumbsElement.style.marginLeft = "52px";
            thumbsElement.style.transform = "translateY(-10px)";
        });
    } else {
        const elements = document.querySelectorAll(
            ".thumbnail-image-wrapper.ytmusic-player-bar, .image.ytmusic-player-bar, .time-info.ytmusic-player-bar, .thumbs.ytmusic-player-bar",
        );

        elements.forEach((element) => {
            element.style.position = "";
            element.style.marginBottom = "";
            element.style.padding = "";
            element.style.backgroundColor = "";
            element.style.width = "";
            element.style.left = "";
        });

        imageElements.forEach((imageElement) => {
            imageElement.style.width = "";
            imageElement.style.height = "";
            imageElement.style.padding = "";
            imageElement.style.transform = "";
        });

        thumbsElements.forEach((thumbsElement) => {
            thumbsElement.style.marginLeft = "";
            thumbsElement.style.transform = "";
        });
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
    } else {
        console.error("Player bar not found for adding event listeners");
    }
}

modifyVolumeSlider();
addEventListeners();
updateSliderTextValue();
modifyLeftControls();
modifyExpand();
setupLowVolumeFix();
window.addEventListener("resize", applyExpandStyles);

// The page mutates constantly (progress bar, lyrics, queue), so batch all
// changes from a short window into a single pass instead of one per mutation.
const REAPPLY_DELAY_MS = 200;
let reapplyTimeoutId = null;

function reapplyModifications() {
    reapplyTimeoutId = null;
    addEventListeners();
    modifyVolumeSlider();
    modifyLeftControls();
    modifyExpand();
    observeVolumeSliderForLowVolume();
}

const observer = new MutationObserver(() => {
    if (reapplyTimeoutId === null) {
        reapplyTimeoutId = setTimeout(reapplyModifications, REAPPLY_DELAY_MS);
    }
});

observer.observe(document.body, { childList: true, subtree: true });

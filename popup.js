const toggle = document.getElementById("workerToggle");
const statusDiv = document.getElementById("status");

const message = "Auto-Pause Manager: ";

function renderFooter() {
    document.getElementById("footer-year").textContent =
        "©" + new Date().getFullYear();
    document.getElementById("footer-version").textContent =
        "v" + chrome.runtime.getManifest().version;
}

// Loaded via "Load unpacked" = development; Chrome Web Store = normal.
function showDevBadgeIfUnpacked() {
    chrome.management.getSelf((info) => {
        if (info.installType === "development") {
            document.getElementById("dev-badge").hidden = false;
        }
    });
}

// Player bar style: the content script listens for this key and restyles
// open YouTube Music tabs as soon as it changes.
const BAR_STYLE_KEY = "barStyle";
// Glass is the default since 1.3.1; matches index.js.
const DEFAULT_BAR_STYLE = "glass";

function setupBarStylePicker() {
    const radios = document.querySelectorAll('input[name="barStyle"]');

    chrome.storage.sync.get([BAR_STYLE_KEY], (res) => {
        const current = res[BAR_STYLE_KEY] || DEFAULT_BAR_STYLE;
        radios.forEach((radio) => {
            radio.checked = radio.value === current;
        });
    });

    radios.forEach((radio) => {
        radio.addEventListener("change", () => {
            if (radio.checked) {
                chrome.storage.sync.set({ [BAR_STYLE_KEY]: radio.value });
            }
        });
    });
}

renderFooter();
showDevBadgeIfUnpacked();
setupBarStylePicker();

toggle.addEventListener("change", () => {
    const isEnabled = toggle.checked;
    chrome.storage.sync.set({ workerEnabled: isEnabled }, () => {
        console.log("workerEnabled set to:", isEnabled);
        statusDiv.textContent = isEnabled
            ? message + "ON"
            : message + "OFF";
    });
});

document.addEventListener("DOMContentLoaded", () => {
    chrome.storage.sync.get(["workerEnabled"], (res) => {
        const enabled = !!res.workerEnabled;
        toggle.checked = enabled;
        statusDiv.textContent = enabled
            ? message + "ON"
            : message + "OFF";
    });
});
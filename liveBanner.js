import cacheManager from "./cacheManager.js";

const SNOOZE_MS = 10 * 60 * 1000;
const LIVE_POLL_MS = 5000;

function formatNewPostsLabel(count) {
  const noun = count === 1 ? "post" : "posts";
  return `🔴 ${count} new ${noun}`;
}

function ensureLiveBanner() {
  let banner = document.querySelector(".live-banner");

  if (banner) return banner;

  banner = document.createElement("div");
  banner.className = "live-banner";
  banner.setAttribute("role", "status");
  banner.setAttribute("aria-live", "polite");
  banner.hidden = true;
  banner.innerHTML = `
    <span class="live-banner-label"></span>
    <div class="live-banner-actions">
      <button type="button" class="live-banner-scroll">🢁 load new posts</button>
      <button type="button" class="live-banner-snooze" title="Snooze for 10 minutes">💤</button>
    </div>
  `;
  document.querySelector(".filters").appendChild(banner);

  return banner;
}

function setLiveBannerCount(count) {
  const banner = ensureLiveBanner();
  banner.querySelector(".live-banner-label").textContent =
    formatNewPostsLabel(count);
}

function setLiveBannerVisibility(visible) {
  ensureLiveBanner().hidden = !visible;
}

/**
 * @param {Object} options
 * @param {() => { anchorId?: number, loadedIds: number[] }} options.getAnchorState
 * @param {(posts: object[], ids: number[]) => Promise<void>} options.onNewPostsLoaded
 */
export function createLiveBannerController({
  getAnchorState,
  onNewPostsLoaded,
}) {
  let newPostsBuffer = [];
  let liveInterval = null;
  let snoozeTimeout = null;
  let hideUntilNextPoll = false;

  function dismissBannerUntilNextPoll() {
    hideUntilNextPoll = true;
    setLiveBannerVisibility(false);
  }

  async function checkForNewPosts() {
    if (snoozeTimeout) return;

    const skipShow = hideUntilNextPoll;
    hideUntilNextPoll = false;

    try {
      const { anchorId, loadedIds } = getAnchorState();
      if (!anchorId) return;

      const freshIds = await cacheManager.fetchFeedIds();
      const newIds = cacheManager.findNewFeedIds(freshIds, anchorId, loadedIds);

      newPostsBuffer = newIds;

      if (newIds.length === 0) {
        setLiveBannerVisibility(false);
        return;
      }

      setLiveBannerCount(newIds.length);

      if (!skipShow) {
        setLiveBannerVisibility(true);
      } else {
        setLiveBannerVisibility(false);
      }
    } catch (err) {
      console.error("Live update failed", err);
    }
  }

  async function loadNewPosts() {
    if (newPostsBuffer.length === 0) return;

    dismissBannerUntilNextPoll();

    const ids = [...newPostsBuffer];
    const newPosts = await Promise.all(
      ids.map((id) => cacheManager.getItem(id)),
    );
    const sorted = newPosts.sort((a, b) => b.time - a.time);

    const scrollY = window.scrollY;
    const scrollHeightBefore = document.documentElement.scrollHeight;

    await onNewPostsLoaded(sorted, ids);

    const heightAdded =
      document.documentElement.scrollHeight - scrollHeightBefore;
    window.scrollTo(0, scrollY + heightAdded);

    newPostsBuffer = [];
  }

  function stop() {
    if (liveInterval) {
      clearInterval(liveInterval);
      liveInterval = null;
    }
  }

  function start() {
    stop();
    liveInterval = setInterval(checkForNewPosts, LIVE_POLL_MS);
  }

  function snooze() {
    dismissBannerUntilNextPoll();
    stop();
    newPostsBuffer = [];

    clearTimeout(snoozeTimeout);
    snoozeTimeout = setTimeout(() => {
      snoozeTimeout = null;
      start();
    }, SNOOZE_MS);
  }

  function bindEvents() {
    document.addEventListener("click", async (e) => {
      if (e.target.closest(".live-banner-scroll")) {
        await loadNewPosts();
        return;
      }

      if (e.target.closest(".live-banner-snooze")) {
        snooze();
        return;
      }
    });
  }

  bindEvents();

  return { start, stop, snooze };
}

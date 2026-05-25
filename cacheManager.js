"use strict";

/**
 * @typedef {Object} HNItem
 *
 * @property {number} id - The item's unique ID.
 * @property {boolean} [deleted] - True if the item is deleted.
 * @property {"job"|"story"|"comment"|"poll"|"pollopt"} type - The type of item.
 * @property {string} by - The username of the item's author.
 * @property {number} time - Creation date of the item, in Unix Time.
 * @property {string} [text] - The comment, story or poll text. HTML.
 * @property {boolean} [dead] - True if the item is dead.
 * @property {number} [parent] - The comment's parent: either another comment or the relevant story.
 * @property {number} [poll] - The pollopt's associated poll.
 * @property {number[]} [kids] - The ids of the item's comments, in ranked display order.
 * @property {string} [url] - The URL of the story.
 * @property {number} [score] - The story's score, or the votes for a pollopt.
 * @property {string} [title] - The title of the story, poll or job.
 * @property {number[]} [parts] - A list of related pollopts, in display order.
 * @property {number} [descendants] - In the case of stories or polls, the total comment count.
 */

class HackerNewsCacheManager {
  static #instance = null;
  static #STORAGE_KEY = "hn_cache";
  static #BASE_URL = "https://hacker-news.firebaseio.com/v0";

  /** @type {Map<number, HNItem>} */
  #memoryCache = new Map();
  /** @type {number[]} */
  #currentFeedIds = [];
  /** @type {"topstories"|"newstories"|"jobstories"} */
  #currentFeedType = "newstories";
  /** @type {number} */
  #currentIndex = 0;
  /** @type {number} */
  #limit = 20;
  /** @type {boolean} */
  #isFetching = false;

  constructor() {
    if (HackerNewsCacheManager.#instance) {
      throw new Error(
        "Use HackerNewsCacheManager.getInstance() to access this class.",
      );
    }
  }

  static getInstance() {
    if (!HackerNewsCacheManager.#instance) {
      HackerNewsCacheManager.#instance = new HackerNewsCacheManager();
    }

    return HackerNewsCacheManager.#instance;
  }

  init() {
    if (typeof sessionStorage === "undefined") return;

    const stored = sessionStorage.getItem(HackerNewsCacheManager.#STORAGE_KEY);
    if (!stored) return;

    try {
      const parsed = /** @type {Record<string, HNItem>} */ (JSON.parse(stored));
      for (const [id, item] of Object.entries(parsed)) {
        this.#memoryCache.set(Number(id), item);
      }
    } catch {
      sessionStorage.removeItem(HackerNewsCacheManager.#STORAGE_KEY);
    }
  }

  #persistToSession() {
    if (typeof sessionStorage === "undefined") return;

    const serialized = JSON.stringify(Object.fromEntries(this.#memoryCache));

    sessionStorage.setItem(HackerNewsCacheManager.#STORAGE_KEY, serialized);
  }

  /**
   * @typedef {Object} FetchJsonOptions
   *
   * @property {RequestCache} [cache] - When set, passed to fetch; otherwise browser default.
   */

  /**
   * Internal wrapper for fetch requests.
   * @param {string} url
   * @param {FetchJsonOptions} [options]
   * @returns {Promise<any>}
   */
  async #getJson(url, options = {}) {
    const opts = options.cache ? { cache: options.cache } : {};
    const response = await fetch(url, opts);
    const res = await response.json();

    if (!res) throw new Error("Error fetching data");

    return res;
  }

  /**
   * Internal retry logic for resilient fetching.
   * @param {string} url
   * @param {number} [retries=3]
   * @param {number} [delay=200]
   * @param {FetchJsonOptions} [options]
   * @returns {Promise<any>}
   */
  async #retryFetch(url, retries = 3, delay = 200, options = {}) {
    for (let i = 0; i < retries; i++) {
      try {
        return await this.#getJson(url, options);
      } catch (err) {
        if (i === retries - 1) throw err;

        await new Promise((res) => setTimeout(res, delay * 2 ** i));
      }
    }
  }

  /**
   * Initializes a feed (e.g., topstories) and resets pagination state.
   * @param {"topstories"|"newstories"|"jobstories"} feedType
   * @returns {Promise<void>}
   */
  async setFeed(feedType) {
    this.#currentFeedType = feedType;
    this.#currentFeedIds = await this.#getJson(
      `${HackerNewsCacheManager.#BASE_URL}/${feedType}.json`,
    );

    this.#currentIndex = 0;
  }

  /**
   * Fetches an individual item using caching and retries.
   * @param {number} id
   * @param {FetchJsonOptions} [options]
   * @returns {Promise<HNItem>}
   */
  async getItem(id, options = {}) {
    if (this.#memoryCache.has(id)) {
      return /** @type {HNItem} */ (this.#memoryCache.get(id));
    }

    if (typeof sessionStorage !== "undefined") {
      const stored = sessionStorage.getItem(
        HackerNewsCacheManager.#STORAGE_KEY,
      );

      if (stored) {
        try {
          const parsed = /** @type {Record<string, HNItem>} */ (
            JSON.parse(stored)
          );
          if (parsed[id]) {
            this.#memoryCache.set(id, parsed[id]);
            return parsed[id];
          }
        } catch {
          sessionStorage.removeItem(HackerNewsCacheManager.#STORAGE_KEY);
        }
      }
    }

    const item = await this.#retryFetch(
      `${HackerNewsCacheManager.#BASE_URL}/item/${id}.json`,
      3,
      200,
      options,
    );

    if (item) {
      this.#memoryCache.set(id, item);
      this.#persistToSession();
    }

    return item;
  }

  /**
   * Slices the next batch of IDs and fetches their data.
   * @returns {Promise<HNItem[]>} An array of sorted items for the next page.
   */
  async fetchNextBatch() {
    if (this.#isFetching) return [];

    this.#isFetching = true;
    try {
      const batch = this.#currentFeedIds.slice(
        this.#currentIndex,
        this.#currentIndex + this.#limit,
      );

      this.#currentIndex += this.#limit;
      const items = await Promise.all(batch.map((id) => this.getItem(id)));

      return items.sort((a, b) => b.time - a.time);
    } finally {
      this.#isFetching = false;
    }
  }

  /**
   * Fetches valid comments for a given array of comment IDs.
   * @param {number[]} ids - The 'kids' array from a parent item.
   * @returns {Promise<HNItem[]>} An array of valid, sorted comments.
   */
  async getComments(ids) {
    if (!ids || ids.length === 0) return [];

    const comments = await Promise.all(ids.map((id) => this.getItem(id)));

    return comments
      .filter((c) => c && !c.deleted && !c.dead)
      .sort((a, b) => b.time - a.time);
  }

  /**
   * Whether a batch fetch is currently in progress.
   * @returns {boolean}
   */
  isFetching() {
    return this.#isFetching;
  }

  /**
   * Fetches the latest feed ID list without altering pagination state.
   * Uses reload cache mode for live-update polling.
   * @returns {Promise<number[]>}
   */
  async fetchFeedIds() {
    return this.#getJson(
      `${HackerNewsCacheManager.#BASE_URL}/${this.#currentFeedType}.json`,
      { cache: "reload" },
    );
  }

  /**
   * Sets feed by filter type, handles poll scanning internally
   * @param {"all"|"story"|"job"|"poll"} filterType
   */
  async setFeedByFilter(filterType) {
    const feedMap = {
      all: "topstories",
      story: "topstories",
      job: "jobstories",
      poll: "topstories", // polls are mixed in here
    };

    const feed = feedMap[filterType] ?? "topstories";

    if (filterType === "poll") {
      // Merge top + new for better poll coverage
      const [top, fresh] = await Promise.all([
        this.#getJson(`${HackerNewsCacheManager.#BASE_URL}/topstories.json`),
        this.#getJson(`${HackerNewsCacheManager.#BASE_URL}/newstories.json`),
      ]);
      this.#currentFeedIds = [...new Set([...top, ...fresh])];
    } else {
      this.#currentFeedIds = await this.#getJson(
        `${HackerNewsCacheManager.#BASE_URL}/${feed}.json`,
      );
    }

    this.#currentIndex = 0;
  }

  /**
   * Scans batches until it finds polls or exhausts all IDs
   * @returns {Promise<HNItem[]>}
   */
  async fetchPollBatch() {
    const SCAN_SIZE = 60;
    const found = [];

    while (
      found.length < 5 &&
      this.#currentIndex < this.#currentFeedIds.length
    ) {
      const batch = this.#currentFeedIds.slice(
        this.#currentIndex,
        this.#currentIndex + SCAN_SIZE,
      );
      this.#currentIndex += SCAN_SIZE;

      const posts = await Promise.all(batch.map((id) => this.getItem(id)));
      found.push(...posts.filter((p) => p && p.type === "poll"));
    }

    return found.sort((a, b) => b.time - a.time);
  }

  /**
   * IDs not yet present in the loaded feed.
   * @param {number[]} freshIds
   * @param {number} anchorId - ID of the first item currently shown in the feed.
   * @param {number[]} [loadedIds=[]]
   * @returns {number[]}
   */
  findNewFeedIds(freshIds, anchorId, loadedIds = []) {
    if (!anchorId) return [];

    const anchorIndex = freshIds.indexOf(anchorId);
    if (anchorIndex > 0) return freshIds.slice(0, anchorIndex);
    if (anchorIndex === 0) return [];

    const loaded = new Set(loadedIds);
    return freshIds.filter((id) => !loaded.has(id));
  }

  /**
   * Prepends newly loaded IDs to the tracked feed list.
   * @param {number[]} ids
   */
  prependToFeed(ids) {
    const unique = ids.filter((id) => !this.#currentFeedIds.includes(id));
    this.#currentFeedIds = [...unique, ...this.#currentFeedIds];
  }

  /**
   * Checks if there are more items to load in the current feed.
   * @returns {boolean}
   */
  hasMoreItems() {
    return this.#currentIndex < this.#currentFeedIds.length;
  }
}

const cacheManager = HackerNewsCacheManager.getInstance();
cacheManager.init();

export default cacheManager;

import { getJson } from "./helper.js";

const BASE_URL = "https://hacker-news.firebaseio.com/v0";

let allIds = [];
let currentIndex = 0;
const PAGE_SIZE = 20;
let isLoading = false;

/**
 * Load all story IDs once
 */
const loadIds = async function () {
  allIds = await getJson(`${BASE_URL}/topstories.json`);
};

/**
 * Fetch next batch of posts
 */
const fetchPostsBatch = async function () {
  const batch = allIds.slice(currentIndex, currentIndex + PAGE_SIZE);
  currentIndex += PAGE_SIZE;

  const posts = await Promise.all(
    batch.map((id) =>
      getJson(`${BASE_URL}/item/${id}.json`)
    )
  );

  return posts;
};

/**
 * Render posts into DOM
 */
const renderPosts = async function () {
  if (isLoading) return;
  isLoading = true;

  const posts = await fetchPostsBatch();
  const container = document.querySelector(".data");

  const html = posts
    .map((post) => {
      return `
        <div class="post">
          <h4>${post.by ?? "unknown"}</h4>
          <a href="${post.url ?? "#"}" target="_blank">
            ${post.title ?? "no title"}
          </a>
        </div>
      `;
    })
    .join("");

  container.insertAdjacentHTML("beforeend", html);

  isLoading = false;
};

/**
 * Setup infinite scroll using IntersectionObserver
 */
const setupLazyLoading = function () {
  const observerTarget = document.querySelector(".observer");

  const observer = new IntersectionObserver(
    async (entries) => {
      const entry = entries[0];

      if (entry.isIntersecting && currentIndex < allIds.length) {
        await renderPosts();
      }
    },
    {
      root: null,
      threshold: 0.1,
    }
  );

  observer.observe(observerTarget);
};

/**
 * Init app
 */
const init = async function () {
  await loadIds();
  await renderPosts();
  setupLazyLoading();
};

init();
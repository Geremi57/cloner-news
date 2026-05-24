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
const getPostType = function (post) {
  if (post.type === "job") return "Job";
  if (post.type === "poll") return "Poll";
  return "Story";
};

const renderPosts = async function () {
  if (isLoading) return;
  isLoading = true;

  const posts = await fetchPostsBatch();
  const container = document.querySelector(".data");

  const html = posts
    .map((post) => {
      const type = getPostType(post);

      return `
        <div class="post-card ${type.toLowerCase()}">
          <div class="post-header">
            <span class="badge ${type.toLowerCase()}">${type}</span>
            <span class="author">by ${post.by ?? "unknown"}</span>
          </div>

          <h3 class="title">
            ${post.title ?? "No title"}
          </h3>

          ${
            post.url
              ? `<a class="link" href="${post.url}" target="_blank">
                  Read more
                </a>`
              : ""
          }

          <div class="meta">
            <small>${new Date(post.time * 1000).toLocaleString()}</small>
          </div>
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
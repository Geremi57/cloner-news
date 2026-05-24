import { getJson } from "./helper.js";

const BASE_URL = "https://hacker-news.firebaseio.com/v0";

let allIds = [];
let currentIndex = 0;
const PAGE_SIZE = 20;

/**
 * Load initial list of story IDs
 */
const loadIds = async function () {
  allIds = await getJson(`${BASE_URL}/topstories.json`);
};

/**
 * Fetch a batch of posts using pagination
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
 * Fetch comments for a post (kept for later use)
 */
const fetchComments = async function (kids = []) {
  if (!kids.length) return [];

  const comments = await Promise.all(
    kids.map((id) =>
      getJson(`${BASE_URL}/item/${id}.json`)
    )
  );

  return comments
    .filter((c) => c && !c.deleted && !c.dead)
    .sort((a, b) => b.time - a.time);
};

/**
 * Get posts only (no merging yet)
 */
const getPosts = async function () {
  return await fetchPostsBatch();
};

/**
 * Render posts to DOM
 */
const renderPosts = async function () {
  const posts = await getPosts();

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

  container.innerHTML = html;
};


// INIT FLOW (single source)
const init = async function () {
  await loadIds();
  await renderPosts();
};

init();
import { getJson } from "./helper.js";

const BASE_URL = "https://hacker-news.firebaseio.com/v0";

let allIds = [];
let currentIndex = 0;
const PAGE_SIZE = 20;

let isLoading = false;
let cachedPosts = [];

/* 
   LOAD IDS
*/
const loadIds = async function () {
  allIds = await getJson(`${BASE_URL}/topstories.json`);
};

/* 
   FETCH POSTS BATCH
*/
const fetchPostsBatch = async function () {
  const batch = allIds.slice(currentIndex, currentIndex + PAGE_SIZE);
  currentIndex += PAGE_SIZE;

  const posts = await Promise.all(
    batch.map((id) =>
      getJson(`${BASE_URL}/item/${id}.json`)
    )
  );

  cachedPosts.push(...posts);

  return posts;
};

/* 
   POST TYPE
*/
const getPostType = function (post) {
  if (post.type === "job") return "Job";
  if (post.type === "poll") return "Poll";
  return "Story";
};

/* 
   RENDER POSTS
*/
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

          <h3 class="title">${post.title ?? "No title"}</h3>

          ${
            post.url
              ? `<a class="link" href="${post.url}" target="_blank">Read more</a>`
              : ""
          }

          <button class="comment-btn" data-id="${post.id}">
            Load comments (${post.descendants ?? 0})
          </button>

          <div class="comments" id="comments-${post.id}"></div>
        </div>
      `;
    })
    .join("");

  container.insertAdjacentHTML("beforeend", html);

  isLoading = false;
};

/* 
   FETCH COMMENTS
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

/* 
   RENDER COMMENTS
*/
const renderComments = function (comments, container) {
  const html = comments
    .map((c) => {
      return `
        <div class="comment">
          <div class="comment-meta">
            <strong>${c.by ?? "unknown"}</strong>
            <small>${new Date(c.time * 1000).toLocaleString()}</small>
          </div>

          <p class="comment-text">
            ${c.text ?? ""}
          </p>
        </div>
      `;
    })
    .join("");

  container.innerHTML = html;
};

/* 
   COMMENT CLICK HANDLER
*/
document.addEventListener("click", async function (e) {
  const btn = e.target.closest(".comment-btn");
  if (!btn) return;

  const postId = Number(btn.dataset.id);
  const container = document.getElementById(`comments-${postId}`);

  const post = cachedPosts.find((p) => p.id === postId);

  if (!post || !post.kids) {
    container.innerHTML = "<p>No comments</p>";
    return;
  }

  if (container.dataset.open === "true") {
    container.innerHTML = "";
    container.dataset.open = "false";
    return;
  }

  container.dataset.open = "true";
  container.innerHTML = "<p>Loading comments...</p>";

  const comments = await fetchComments(post.kids);

  renderComments(comments, container);
});

/*
   LAZY LOADING*/
const setupLazyLoading = function () {
  const observerTarget = document.querySelector(".observer");

  const observer = new IntersectionObserver(
    async (entries) => {
      const entry = entries[0];

      if (entry.isIntersecting && currentIndex < allIds.length) {
        await renderPosts();
      }
    },
    { threshold: 0.1 }
  );

  observer.observe(observerTarget);
};

/* INIT*/
const init = async function () {
  await loadIds();
  await renderPosts();
  setupLazyLoading();
};

init();
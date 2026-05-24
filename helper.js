import { getJson } from "./helper.js";

const BASE_URL = "https://hacker-news.firebaseio.com/v0";

let allIds = [];
let currentIndex = 0;
const PAGE_SIZE = 20;

let cachedPosts = [];
let isLoading = false;

let activeFilter = "all";

let newPostsBuffer = [];
let liveInterval = null;

/* 
   INIT IDS
*/
const loadIds = async () => {
  allIds = await getJson(`${BASE_URL}/topstories.json`);
};

/* 
   POST TYPE
*/
const getPostType = (post) => {
  if (post.type === "job") return "job";
  if (post.type === "poll") return "poll";
  return "story";
};

/* 
   FETCH POSTS
*/
const fetchPostsBatch = async () => {
  const batch = allIds.slice(currentIndex, currentIndex + PAGE_SIZE);
  currentIndex += PAGE_SIZE;

  const posts = await Promise.all(
    batch.map(id => getJson(`${BASE_URL}/item/${id}.json`))
  );

  cachedPosts.push(...posts);

  return posts;
};

/* 
   RENDER POSTS
*/
const renderPosts = async () => {
  if (isLoading) return;
  isLoading = true;

  const container = document.querySelector(".data");

  const posts = (await fetchPostsBatch()).filter(post => {
    if (activeFilter === "all") return true;
    return getPostType(post) === activeFilter;
  });

  const html = posts.map(post => {
    const type = getPostType(post);

    return `
      <div class="post-card ${type}">
        <div class="post-header">
          <span class="badge ${type}">${type}</span>
          <span class="author">by ${post.by ?? "unknown"}</span>
        </div>

        <h3 class="title">${post.title ?? ""}</h3>

        ${post.url ? `<a class="link" href="${post.url}" target="_blank">Read</a>` : ""}

        <button class="comment-btn" data-id="${post.id}">
          Comments (${post.descendants ?? 0})
        </button>

        <div class="comments" id="comments-${post.id}"></div>
      </div>
    `;
  }).join("");

  container.insertAdjacentHTML("beforeend", html);

  isLoading = false;
};

/* 
   COMMENTS
*/
const fetchComments = async (kids = []) => {
  if (!kids.length) return [];

  const comments = await Promise.all(
    kids.map(id => getJson(`${BASE_URL}/item/${id}.json`))
  );

  return comments
    .filter(c => c && !c.deleted && !c.dead)
    .sort((a, b) => b.time - a.time);
};

const renderComments = (comments, container) => {
  const build = (items, level = 0) =>
    items.map(c => {
      if (!c) return "";

      return `
        <div class="comment" style="margin-left:${level * 15}px">
          <div class="comment-meta">
            <strong>${c.by ?? "unknown"}</strong>
            <small>${new Date(c.time * 1000).toLocaleString()}</small>
          </div>

          <p class="comment-text">${c.text ?? ""}</p>

          ${c.kids ? `<div data-parent="${c.id}"></div>` : ""}
        </div>
      `;
    }).join("");

  container.innerHTML = build(comments);

  comments.forEach(async c => {
    if (c.kids?.length) {
      const childContainer = container.querySelector(`[data-parent="${c.id}"]`);
      const children = await fetchComments(c.kids);
      renderComments(children, childContainer);
    }
  });
};

/* 
   CLICK HANDLERS
*/
document.addEventListener("click", async (e) => {

  /* FILTERS */
  const filterBtn = e.target.closest(".filters button");
  if (filterBtn) {
    activeFilter = filterBtn.dataset.filter;

    document.querySelector(".data").innerHTML = "";
    currentIndex = 0;

    await renderPosts();
    return;
  }

  /* COMMENTS */
  const btn = e.target.closest(".comment-btn");
  if (!btn) return;

  const id = Number(btn.dataset.id);
  const container = document.getElementById(`comments-${id}`);

  const post = cachedPosts.find(p => p.id === id);

  if (!post?.kids) {
    container.innerHTML = "<p>No comments</p>";
    return;
  }

  if (container.dataset.open === "true") {
    container.innerHTML = "";
    container.dataset.open = "false";
    return;
  }

  container.dataset.open = "true";
  container.innerHTML = "<p>Loading...</p>";

  const comments = await fetchComments(post.kids);
  renderComments(comments, container);
});

/* 
   LAZY LOAD
-*/
const setupLazyLoading = () => {
  const target = document.querySelector(".observer");

  const observer = new IntersectionObserver(async (entries) => {
    if (entries[0].isIntersecting) {
      await renderPosts();
    }
  });

  observer.observe(target);
};

/* -
-
-
-
-
-
-
-
   LIVE UPDATES
*/
const checkForNewPosts = async () => {
  const fresh = await getJson(`${BASE_URL}/topstories.json`);

  const newIds = fresh.filter(id => !allIds.includes(id));

  if (!newIds.length) return;

  newPostsBuffer = newIds;
  showLiveBanner(newIds.length);
};

const showLiveBanner = (count) => {
  let banner = document.querySelector(".live-banner");

  if (!banner) {
    banner = document.createElement("div");
    banner.className = "live-banner";
    document.body.prepend(banner);
  }

  banner.innerHTML = `
    🔴 ${count} new posts available
    <button id="load-new">Load</button>
  `;
};

document.addEventListener("click", async (e) => {
  if (e.target.id !== "load-new") return;

  const newPosts = await Promise.all(
    newPostsBuffer.map(id => getJson(`${BASE_URL}/item/${id}.json`))
  );

  cachedPosts.unshift(...newPosts);

  const container = document.querySelector(".data");

  const html = newPosts.map(post => {
    const type = getPostType(post);

    return `
      <div class="post-card ${type}">
        <div class="post-header">
          <span class="badge ${type}">${type}</span>
          <span class="author">by ${post.by ?? ""}</span>
        </div>

        <h3>${post.title ?? ""}</h3>

        ${post.url ? `<a href="${post.url}" target="_blank">Read</a>` : ""}

        <button class="comment-btn" data-id="${post.id}">
          Comments (${post.descendants ?? 0})
        </button>

        <div class="comments" id="comments-${post.id}"></div>
      </div>
    `;
  }).join("");

  container.insertAdjacentHTML("afterbegin", html);

  newPostsBuffer = [];
  document.querySelector(".live-banner")?.remove();
});

const startLiveUpdates = () => {
  liveInterval = setInterval(checkForNewPosts, 5000);
};

/* 
   INIT
*/
const init = async () => {
  await loadIds();
  await renderPosts();
  setupLazyLoading();
  startLiveUpdates();
};

init();
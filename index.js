import { getJson } from "./helper.js";



const BASE_URL = "https://hacker-news.firebaseio.com/v0";

let allIds = [];
let curr = 0;
const PAGE_SIZE = 20;

let isLoading = false;
let cachedPosts = [];
let cache = []
let newPostsBuffer = [];
let liveInterval = null;

const loadIds = async function () {
  const ids = await getJson(`${BASE_URL}/topstories.json`);
  allIds = ids;
};

const retryFetch = async function (url, retries = 3, delay = 500) {
    for (let i = 0; i < retries; i++) {
        try {
            return await getJson(url)
        }catch (err){
            if (i === retries - 1) throw err
            await new Promise((res) => setTimeout(res, delay * 2 ** i))
        }
    }
}

const itemFetch = async function (id) {
    if (cache[id]) return cache[id]
    const item = await retryFetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)

    cache[id] = item
    return item
}


const fetchPostsBatch = async function () {
  const batch = allIds.slice(curr, curr + PAGE_SIZE);
  curr += PAGE_SIZE;

  const posts = await Promise.all(
    batch.map((id) =>
      itemFetch(id)
    )
  );

  cachedPosts.push(...posts);

  return posts.sort((a,b) => b.time - a.time)
};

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


const renderComments = function (comments, container) {
  const build = function (items, level = 0) {
    return items
      .map((c) => {
        if (!c) return "";

        return `
          <div class="comment" style="margin-left:${level * 15}px">
            <div class="comment-meta">
              <strong>${c.by ?? "unknown"}</strong>
              <small>${new Date(c.time * 1000).toLocaleString()}</small>
            </div>

            <p class="comment-text">${c.text ?? ""}</p>

            ${
              c.kids
                ? `<div class="child-comments" data-parent="${c.id}"></div>`
                : ""
            }
          </div>
        `;
      })
      .join("");
  };

  container.innerHTML = build(comments);


  comments.forEach(async (c) => {
    if (c.kids && c.kids.length) {
      const childContainer = container.querySelector(
        `[data-parent="${c.id}"]`
      );

      const children = await fetchComments(c.kids);

      renderComments(children, childContainer);
    }
  });
};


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


const setupLazyLoading = function () {
  const observerTarget = document.querySelector(".observer");

  const observer = new IntersectionObserver(
    async (entries) => {
    const entry = entries[0];
      if (!entry.isIntersecting || isLoading) return; 

      if (curr >= allIds.length) {
        observerTarget.textContent = "No more posts";
        observer.unobserve(observerTarget);
        return;
      }else {
          observerTarget.textContent = "Loading"
      }

      try {
        const posts = await fetchPostsBatch();
        appendMore(posts);
      } catch (err) {
        observerTarget.textContent = "Failed to load. Scroll to retry.";
      }
    },
    { threshold: 0.1 }
  );
  observer.observe(observerTarget);
};


const checkForNewPosts = async function () {
  try {
    const freshIds = await getJson(`${BASE_URL}/topstories.json`);

    const newIds = freshIds.filter((id) => !allIds.includes(id));

    if (newIds.length === 0) return;

    newPostsBuffer = newIds;
    showLiveBanner(newIds.length);
  } catch (err) {
    console.error("Live update failed", err);
  }
};


const showLiveBanner = function (count) {
  let banner = document.querySelector(".live-banner");

  if (!banner) {
    banner = document.createElement("div");
    banner.className = "live-banner";
    document.body.prepend(banner);
  }

  banner.innerHTML = `
    🔴 ${count} new post(s) available
    <button id="load-new">Load</button>
  `;
};


document.addEventListener("click", async function (e) {
  if (e.target.id !== "load-new") return;

  const newPosts = await Promise.all(
    newPostsBuffer.map((id) =>
      getJson(`${BASE_URL}/item/${id}.json`)
    )
  );

  cachedPosts.unshift(...newPosts);

  const container = document.querySelector(".data");

  const html = newPosts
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

  container.insertAdjacentHTML("afterbegin", html);

  newPostsBuffer = [];

  const banner = document.querySelector(".live-banner");
  if (banner) banner.remove();
});



const startLiveUpdates = function () {
  liveInterval = setInterval(checkForNewPosts, 5000);
};

const appendMore = function(posts) {
    const cont = document.querySelector(".data")
    const postObj = {}
    
    
    const html = posts.sort((a, b) => b.time - a.time).map((post) => {
      postObj[post.id] = post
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
    }).join("")

    cont.insertAdjacentHTML("beforeend", html)
}




// const observer = new IntersectionObserver(async (entries) => {
//     const entry = entries[0]

//     if (entry.isIntersecting) {
//         await loadMore()
//     }
// }, {
//     threshold: 1.0
// })

// observer.observe(checkScroll)



const init = async function () {
  await loadIds();
  await renderPosts();
  setupLazyLoading();
  startLiveUpdates();
};

init()
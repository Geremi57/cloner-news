import cacheManager from "./cacheManager.js";
import { createLiveBannerController } from "./liveBanner.js";

let cachedPosts = [];

const getPostType = function (post) {
  if (post.type === "job") return "Job";

  if (post.type === "poll") return "Poll";

  return "Story";
};

const buildPostCardHtml = function (post) {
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
};

const liveBanner = createLiveBannerController({
  getAnchorState: () => ({
    anchorId: cachedPosts[0]?.id,
    loadedIds: cachedPosts.map((post) => post.id),
  }),
  onNewPostsLoaded: async (posts, ids) => {
    cachedPosts.unshift(...posts);
    cacheManager.prependToFeed(ids);

    document
      .querySelector(".data")
      .insertAdjacentHTML("afterbegin", posts.map(buildPostCardHtml).join(""));
  },
});

const renderPosts = async function () {
  if (cacheManager.isFetching()) return;

  const posts = await cacheManager.fetchNextBatch();

  cachedPosts.push(...posts);
  const container = document.querySelector(".data");
  container.insertAdjacentHTML(
    "beforeend",
    posts.map(buildPostCardHtml).join(""),
  );
};

function renderComments(comments, container) {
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
      const childContainer = container.querySelector(`[data-parent="${c.id}"]`);

      const children = await cacheManager.getComments(c.kids);

      renderComments(children, childContainer);
    }
  });
}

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

  const comments = await cacheManager.getComments(post.kids);
  renderComments(comments, container);
});

function setupLazyLoading() {
  const observerTarget = document.querySelector(".observer");

  const observer = new IntersectionObserver(
    async (entries) => {
      const entry = entries[0];
      if (!entry.isIntersecting || cacheManager.isFetching()) return;

      if (!cacheManager.hasMoreItems()) {
        observerTarget.textContent = "No more posts";
        observer.unobserve(observerTarget);
        return;
      } else {
        observerTarget.textContent = "Loading";
      }

      try {
        const posts = await cacheManager.fetchNextBatch();
        cachedPosts.push(...posts);
        appendMore(posts);
      } catch (err) {
        observerTarget.textContent = "Failed to load. Scroll to retry.";
      }
    },
    { threshold: 0.1 },
  );

  observer.observe(observerTarget);
}

function appendMore(posts) {
  const cont = document.querySelector(".data");
  cont.insertAdjacentHTML(
    "beforeend",
    posts
      .sort((a, b) => b.time - a.time)
      .map(buildPostCardHtml)
      .join(""),
  );
}

const init = async function () {
  await cacheManager.setFeed("topstories");
  await renderPosts();
  setupLazyLoading();
  liveBanner.start();
};

init();

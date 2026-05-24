import { getJson } from "./helper.js";
import cacheManager from "./cacheManager.js";

let allIds = [];
let curr = 0;
const range = 10;
const cache = {};
let isLoading = false;

const getIds = async function () {
  const batch = allIds.slice(curr, curr + range);

  allIds = await getJson(
    `https://hacker-news.firebaseio.com/v0/topstories.json`,
  );
};

const retryFetch = async function (url, retries = 3, delay = 500) {
  for (let i = 0; i < retries; i++) {
    try {
      return await getJson(url);
    } catch (err) {
      if (i === retries - 1) throw err;
      await new Promise((res) => setTimeout(res, delay * 2 ** i));
    }
  }
};

const itemFetch = async function (id) {
  if (cache[id]) return cache[id];
  const item = await retryFetch(
    `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
  );

  cache[id] = item;
  return item;
};

const fetch = async function () {
  //    let  data = await getJson(`https://hacker-news.firebaseio.com/v0/topstories.json`)

  //    const arr = data.map((el => {

  //     let dt = fetch(`https://hacker-news.firebaseio.com/v0/item/${el}.json?print=pretty
  //    `).then(response => {
  //     if (!response.ok) {
  //       throw new Error('Network response was not ok');
  //     }
  //     return response.json();
  //   })
  //   .then(data => {
  //     console.log(data);
  //   })
  //   .catch(error => {
  //     console.error('There was a problem:', error);
  //    } )

  //     return dt
  //     }))

  // //    const actData = arr.map(())
  //     console.log(arr)

  const batch = allIds.slice(curr, curr + range);
  curr += range;

  const items = await Promise.all(batch.map((id) => itemFetch(id)));

  return items.sort((a, b) => b.time - a.time);
};

const fetchComments = async function (ids) {
  if (!ids || ids.length === 0) return [];

  const comments = await Promise.all(
    ids.map((id) =>
      getJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`),
    ),
  );

  return comments
    .filter((c) => c && !c.deleted && !c.dead)
    .sort((a, b) => b.time - a.time);
};

const fetchAll = async function () {
  const posts = await fetch();

  //   const merged = await Promise.all(
  //     posts.map(async (post) => {
  //       const comments = await fetchComments(post.kids);
  //       return { ...post, kids: comments };
  //     })
  //   );

  return posts;
};

const renderData = async function () {
  const all = await fetchAll();
  const onPage = document.querySelector(".data");
  const data = all
    .map((el) => {
      return `
        <div>
            <h4>${el.by}</h4>
            <a target="new" href=${el.url}>${el.url}</a>
            <button>show comments</button>
        </div>
        `;
    })
    .join("");

  onPage.innerHTML = data;
};

const appendMore = function (posts) {
  const cont = document.querySelector(".data");
  const postObj = {};

  const html = posts
    .sort((a, b) => b.time - a.time)
    .map((post) => {
      postObj[post.id] = post;

      return `
        <div>
            <h4>${post.by}</h4>
            <a target="new" href=${post.url}>${post.url}</a>
            <button>show comments</button>
        </div>
        `;
    })
    .join("");

  cont.insertAdjacentHTML("beforeend", html);
};

const checkScroll = document.createElement("div");
checkScroll.id = "checkScroll";

document.querySelector(".data").after(checkScroll);

const observer = new IntersectionObserver(
  async (entries) => {
    const entry = entries[0];

    if (entry.isIntersecting) {
      await loadMore();
    }
  },
  {
    threshold: 1.0,
  },
);

observer.observe(checkScroll);

async function loadMore() {
  if (!cacheManager.hasMoreItems()) {
    checkScroll.textContent = "No more Posts";
    observer.unobserve(checkScroll);
    return;
  }

  checkScroll.textContent = "Loading";
  const posts = await fetch();
  appendMore(posts);
  checkScroll.textContent = "";
}

await getIds();

await fetchAll();

const res = await fetchAll();

console.log(res);

renderData();
// console.log(await fetch())
fetch();

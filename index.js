import { getJson } from "./helper.js";


let allIds = []
let curr = 0
const range = 10
const cache = {}
let isLoading = false


const getIds = async function(){  const batch = allIds.slice(curr, curr + range);

   allIds = await getJson(`https://hacker-news.firebaseio.com/v0/topstories.json`)
}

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


const fetch = async function(){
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

  const items = await Promise.all(
    batch.map(id => 
     itemFetch(id)))

  return items.sort((a,b) => b.time - a.time)
}

const fetchComments = async function(ids){
    if (!ids || ids.length === 0) return [];

    const comments = await Promise.all(
    ids.map(id =>
      getJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)
    )
  );

  return comments
    .filter(c => c && !c.deleted && !c.dead)
    .sort((a, b) => b.time - a.time);
}

const fetchAll = async function(){
    const posts = await fetch(); 

//   const merged = await Promise.all(
//     posts.map(async (post) => {
//       const comments = await fetchComments(post.kids);
//       return { ...post, kids: comments }; 
//     })
//   );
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
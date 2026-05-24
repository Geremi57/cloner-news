import { getJson } from "./helper.js";


let allIds = []
let curr = 0
const range = 20

const getIds = async function(){  const batch = allIds.slice(curr, curr + range);

   allIds = await getJson(`https://hacker-news.firebaseio.com/v0/topstories.json`)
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
    batch.map((id => {
     return getJson(`https://hacker-news.firebaseio.com/v0/item/${id}.json`)
      
}))
  );

  return items;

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

  return posts;
}


const renderData = async function(){
    const all = await fetchAll()
    const onPage = document.querySelector(".data")
    const data = all.map((el => {
        return `
        <div>
            <h4>${el.by}</h4>
            <a target="new" href=${el.url}>${el.url}</a>
        </div>
        `
    }))

    onPage.innerHTML = data
}

await getIds();

await fetchAll()

const res = await fetchAll()

console.log(res)


renderData()
// console.log(await fetch())
fetch()
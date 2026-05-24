export const getJson = async function (url) {
  try {
    const response = await fetch(url);
    const data = await response.json();

    if (!data) throw new Error("Error fetching data");

    return data;
  } catch (err) {
    console.error(err);
    throw err;
  }
};
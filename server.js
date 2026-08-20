const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;
const POKE_API = "https://pokeapi.co/api/v2";
const cache = new Map();

app.use(express.static(path.join(__dirname, "dist")));

async function pokeFetch(endpoint) {
  const url = `${POKE_API}${endpoint}`;
  if (cache.has(url)) return cache.get(url);

  const response = await fetch(url);
  if (!response.ok) {
    const error = new Error(`PokéAPI a répondu ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  cache.set(url, data);
  return data;
}

function pokemonSummary(pokemon) {
  return {
    id: pokemon.id,
    name: pokemon.name,
    image:
      pokemon.sprites.other?.["official-artwork"]?.front_default ||
      pokemon.sprites.front_default,
    types: pokemon.types.map(({ type }) => type.name),
  };
}

async function hydrate(results) {
  return Promise.all(
    results.map(async ({ url }) =>
      pokemonSummary(
        await pokeFetch(new URL(url).pathname.replace("/api/v2", "")),
      ),
    ),
  );
}

app.get("/api/pokemon", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 30);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const page = await pokeFetch(`/pokemon?limit=${limit}&offset=${offset}`);
    res.json({
      count: page.count,
      limit,
      offset,
      results: await hydrate(page.results),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/type/:type", async (req, res, next) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 30);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const type = await pokeFetch(
      `/type/${encodeURIComponent(req.params.type)}`,
    );
    const results = type.pokemon
      .slice(offset, offset + limit)
      .map(({ pokemon }) => pokemon);
    res.json({
      count: type.pokemon.length,
      limit,
      offset,
      results: await hydrate(results),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/pokemon/:id", async (req, res, next) => {
  try {
    res.json(
      await pokeFetch(
        `/pokemon/${encodeURIComponent(req.params.id.toLowerCase())}`,
      ),
    );
  } catch (error) {
    next(error);
  }
});

app.use("/api", (error, req, res, next) => {
  const status = error.status === 404 ? 404 : 502;
  res
    .status(status)
    .json({
      message:
        status === 404
          ? "Pokémon introuvable."
          : "Impossible de récupérer les données PokéAPI.",
    });
});

app.get("*splat", (req, res) =>
  res.sendFile(path.join(__dirname, "dist", "index.html")),
);

app.listen(PORT, () =>
  console.log(`Serveur démarré sur http://localhost:${PORT}`),
);

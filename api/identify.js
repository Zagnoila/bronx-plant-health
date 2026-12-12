module.exports = async function identify(req, res) {
  const key = process.env.PLANT_ID_API_KEY;
  res.setHeader("Cache-Control", "no-store");

  if (req.method === "GET") return res.json({ ready: Boolean(key) });
  if (req.method !== "POST") return res.status(405).end();
  if (!key) return res.status(503).json({ error: "Live identification is not connected yet." });

  const image = req.body?.image;
  if (!req.headers["content-type"]?.startsWith("application/json") ||
      typeof image !== "string" || image.length > 4000000 ||
      !image.startsWith("/9j/") || !/^[A-Za-z0-9+/]+=*$/.test(image)) {
    return res.status(400).json({ error: "Choose a valid photo and try again." });
  }

  const details = "common_names,description,treatment,cause";
  const url = "https://plant.id/api/v3/identification?language=en&details=" + details;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Api-Key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ images: [image], similar_images: true, health: "all" }),
      signal: AbortSignal.timeout(25000),
      redirect: "error"
    });

    if (!response.ok) throw new Error("Identification failed");
    const { result } = await response.json();
    if (typeof result?.is_plant?.binary !== "boolean") throw new Error("No result");
    res.json(result);
  } catch {
    res.status(502).json({ error: "Kindwise could not check this photo. Please try again later." });
  }
};

const CMA_BASE = "https://weather.cma.cn";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") ?? "").trim().slice(0, 30);
  if (!query) return Response.json({ results: [] });

  try {
    const response = await fetch(
      `${CMA_BASE}/api/autocomplete?q=${encodeURIComponent(query)}&limit=10&timestamp=${Date.now()}`,
      {
        headers: {
          Accept: "application/json, text/javascript, */*; q=0.01",
          Referer: `${CMA_BASE}/`,
          "User-Agent": "Mozilla/5.0 (compatible; YunHouWeather/1.0)",
        },
      },
    );
    if (!response.ok) throw new Error("search unavailable");
    const payload = await response.json();
    const results = (payload.data ?? [])
      .map((item: string) => {
        const [id, name, pinyin, country] = item.split("|");
        return { id, name, pinyin, country };
      })
      .filter((item: { country: string }) => item.country === "中国")
      .slice(0, 8);
    return Response.json({ results }, { headers: { "Cache-Control": "public, max-age=3600" } });
  } catch {
    return Response.json({ results: [] }, { status: 200 });
  }
}

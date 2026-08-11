const SOURCES = {
  satellite: "https://www.nmc.cn/publish/tianqishikuang/weixingyuntu/FY4C/index.html",
  radar: "https://www.nmc.cn/publish/radar/chinaall.html",
} as const;

function decodeHtml(value: string) {
  return value.replaceAll("&amp;", "&").replaceAll("&#34;", '"');
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const layer = searchParams.get("layer") === "radar" ? "radar" : "satellite";

  try {
    const response = await fetch(SOURCES[layer], {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; YunHouWeather/1.0)" },
    });
    if (!response.ok) throw new Error(`NMC returned ${response.status}`);
    const html = await response.text();
    const pattern = /data-img="([^"]+)"[^>]*data-time="([^"]+)"/g;
    const frames: Array<{ url: string; time: string }> = [];
    const seen = new Set<string>();
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(html)) !== null && frames.length < 24) {
      const url = decodeHtml(match[1]);
      if (!seen.has(url)) {
        seen.add(url);
        frames.push({ url, time: match[2] });
      }
    }
    if (!frames.length) throw new Error("No NMC frames found");
    return Response.json(
      { layer, frames, source: SOURCES[layer] },
      { headers: { "Cache-Control": "public, max-age=180, s-maxage=180" } },
    );
  } catch {
    return Response.json({ error: "官方影像服务暂时不可用", frames: [] }, { status: 502 });
  }
}

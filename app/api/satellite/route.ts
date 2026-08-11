const SOURCES = {
  satellite: "https://www.nmc.cn/publish/tianqishikuang/weixingyuntu/FY4C/index.html",
  radar: "https://www.nmc.cn/publish/radar/chinaall.html",
  "forecast-cloud": "https://www.nmc.cn/publish/area/idl/11_um_bright_temperature_0000.html",
} as const;

function decodeHtml(value: string) {
  return value.replaceAll("&amp;", "&").replaceAll("&#34;", '"');
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const requestedLayer = searchParams.get("layer");
  const layer = requestedLayer === "radar" || requestedLayer === "forecast-cloud"
    ? requestedLayer
    : "satellite";

  try {
    const response = await fetch(SOURCES[layer], {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; YunHouWeather/1.0)" },
    });
    if (!response.ok) throw new Error(`NMC returned ${response.status}`);
    const html = await response.text();
    const currentPattern = /data-img="([^"]+)"[^>]*data-time="([^"]+)"/g;
    const forecastPattern = /data-time="([^"]+)"[^>]*data-img="([^"]+)"/g;
    const frames: Array<{ url: string; time: string; baseTime?: string; leadHour?: number }> = [];
    const seen = new Set<string>();
    let match: RegExpExecArray | null;

    if (layer === "forecast-cloud") {
      while ((match = forecastPattern.exec(html)) !== null && frames.length < 49) {
        const rawTime = match[1];
        const url = decodeHtml(match[2]);
        const timeMatch = rawTime.match(/^(\d{4})(\d{2})(\d{2})\s+(\d{2}):(\d{2})(?:\s+(\d+)小时)?$/);
        if (!timeMatch || seen.has(url)) continue;
        const leadHour = Number(timeMatch[6] ?? 0);
        if (leadHour > 48) continue;
        const baseUtc = Date.UTC(
          Number(timeMatch[1]), Number(timeMatch[2]) - 1, Number(timeMatch[3]),
          Number(timeMatch[4]) - 8, Number(timeMatch[5]),
        );
        const validDate = new Date(baseUtc + leadHour * 60 * 60 * 1000);
        const validTime = new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai",
          month: "2-digit",
          day: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).format(validDate).replaceAll("/", "/");
        seen.add(url);
        frames.push({
          url,
          time: validTime,
          baseTime: `${timeMatch[2]}/${timeMatch[3]} ${timeMatch[4]}:${timeMatch[5]}`,
          leadHour,
        });
      }
      frames.sort((a, b) => (a.leadHour ?? 0) - (b.leadHour ?? 0));
    } else {
      while ((match = currentPattern.exec(html)) !== null && frames.length < 24) {
        const url = decodeHtml(match[1]);
        if (!seen.has(url)) {
          seen.add(url);
          frames.push({ url, time: match[2] });
        }
      }
      frames.reverse();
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

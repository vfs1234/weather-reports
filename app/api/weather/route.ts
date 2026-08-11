const CMA_BASE = "https://weather.cma.cn";

function cmaHeaders() {
  return {
    Accept: "application/json, text/javascript, */*; q=0.01",
    Referer: `${CMA_BASE}/`,
    "User-Agent": "Mozilla/5.0 (compatible; YunHouWeather/1.0)",
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const stationId = searchParams.get("stationid") ?? "54511";
  if (!/^[A-Za-z0-9]{4,12}$/.test(stationId)) {
    return Response.json({ error: "无效的气象站编号" }, { status: 400 });
  }

  try {
    const response = await fetch(`${CMA_BASE}/api/weather/view?stationid=${encodeURIComponent(stationId)}`, {
      headers: cmaHeaders(),
    });
    if (!response.ok) throw new Error(`CMA returned ${response.status}`);
    const payload = await response.json();
    if (payload.code !== 0 || !payload.data) throw new Error("CMA payload unavailable");
    return Response.json(payload, {
      headers: { "Cache-Control": "public, max-age=300, s-maxage=300" },
    });
  } catch {
    return Response.json({ error: "官方天气服务暂时不可用" }, { status: 502 });
  }
}

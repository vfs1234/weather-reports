const CMA_MODEL_API = "https://api.open-meteo.com/v1/cma";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const latitude = Number(searchParams.get("latitude") ?? "39.9042");
  const longitude = Number(searchParams.get("longitude") ?? "116.4074");

  if (
    !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
    latitude < 3 || latitude > 54 || longitude < 73 || longitude > 135
  ) {
    return Response.json({ error: "请选择中国境内的位置" }, { status: 400 });
  }

  const params = new URLSearchParams({
    latitude: latitude.toFixed(4),
    longitude: longitude.toFixed(4),
    hourly: "temperature_2m,precipitation,cloud_cover,relative_humidity_2m,wind_speed_10m",
    forecast_hours: "48",
    timezone: "Asia/Shanghai",
  });

  try {
    const response = await fetch(`${CMA_MODEL_API}?${params.toString()}`, {
      headers: { "User-Agent": "YunHouWeather/2.0" },
    });
    if (!response.ok) throw new Error(`Model API returned ${response.status}`);
    const payload = await response.json();
    const hourly = payload.hourly;
    if (!hourly?.time?.length) throw new Error("No hourly forecast returned");

    const points = hourly.time.map((time: string, index: number) => ({
      time,
      temperature: hourly.temperature_2m[index],
      precipitation: hourly.precipitation[index],
      cloudCover: hourly.cloud_cover[index],
      humidity: hourly.relative_humidity_2m[index],
      windSpeed: hourly.wind_speed_10m[index],
    }));

    return Response.json({
      requestedPoint: { latitude, longitude },
      modelGridPoint: { latitude: payload.latitude, longitude: payload.longitude, elevation: payload.elevation },
      model: "CMA-GFS GRAPES 0.125°",
      resolution: "约 15 公里，原生 3 小时，按小时插值展示",
      points,
    }, { headers: { "Cache-Control": "public, max-age=900, s-maxage=900" } });
  } catch {
    return Response.json({ error: "CMA 模式逐小时预报暂时不可用" }, { status: 502 });
  }
}

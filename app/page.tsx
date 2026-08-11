"use client";

import {
  AlertTriangle,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  Compass,
  Cpu,
  Droplets,
  ExternalLink,
  Gauge,
  LocateFixed,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sun,
  ThermometerSun,
  Umbrella,
  Wind,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ForecastChart, type HourlyPoint } from "./components/ForecastChart";
import { InteractiveMap } from "./components/InteractiveMap";

type DailyWeather = {
  date: string;
  high: number;
  low: number;
  dayText: string;
  dayCode: number;
  nightText: string;
  nightCode: number;
  dayWindDirection: string;
  dayWindScale: string;
};

type WeatherData = {
  location: { id: string; name: string; path: string; longitude: number; latitude: number };
  daily: DailyWeather[];
  now: {
    precipitation: number;
    temperature: number;
    pressure: number;
    humidity: number;
    windDirection: string;
    windSpeed: number;
    windScale: string;
    feelst: number;
  };
  alarm: Array<{
    id: string;
    title: string;
    signaltype: string;
    signallevel: string;
    effective: string;
  }>;
  lastUpdate: string;
};

type SearchResult = { id: string; name: string; pinyin: string; country: string };
type Point = { latitude: number; longitude: number };
type PointForecast = {
  requestedPoint: Point;
  modelGridPoint: Point & { elevation: number };
  model: string;
  resolution: string;
  points: HourlyPoint[];
};
type Frame = { url: string; time: string; baseTime?: string; leadHour?: number };
type Layer = "satellite" | "radar" | "forecast-cloud";

const DEFAULT_STATION = { id: "54511", name: "北京" };
const BEIJING: Point = { latitude: 39.9042, longitude: 116.4074 };
const RAIN_WORDS = ["雨", "雷", "雪", "冰雹"];

const layerMeta: Record<Layer, { label: string; short: string; source: string; forecast: boolean }> = {
  "forecast-cloud": {
    label: "模式云图 · 未来 48h",
    short: "CMA 区域模式 FY-4A 红外亮温模拟",
    source: "https://www.nmc.cn/publish/area/idl/11_um_bright_temperature_0000.html",
    forecast: true,
  },
  satellite: {
    label: "FY-4C 卫星实况",
    short: "风云四号C观测云图",
    source: "https://www.nmc.cn/publish/tianqishikuang/weixingyuntu/FY4C/index.html",
    forecast: false,
  },
  radar: {
    label: "全国雷达实况",
    short: "雷达组合反射率",
    source: "https://www.nmc.cn/publish/radar/chinaall.html",
    forecast: false,
  },
};

function WeatherGlyph({ text, size = 24 }: { text: string; size?: number }) {
  if (text.includes("雷")) return <CloudLightning size={size} />;
  if (text.includes("雨")) return <CloudRain size={size} />;
  if (text.includes("云") || text.includes("阴")) return <Cloud size={size} />;
  return <Sun size={size} />;
}

function weekday(date: string, index: number) {
  if (index === 0) return "今天";
  if (index === 1) return "明天";
  const parsed = new Date(date.replaceAll("/", "-"));
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][parsed.getDay()];
}

function shortDate(date: string) {
  const parts = date.split("/");
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}

function rainSummary(weather: WeatherData | null) {
  if (!weather || !weather.daily[0]) return { title: "正在判断降雨", detail: "等待官方数据", level: "loading" };
  const today = weather.daily[0];
  const forecastText = `${today.dayText}${today.nightText}`;
  if (weather.now.precipitation > 0) {
    return { title: "此刻正在下雨", detail: `近时段降水 ${weather.now.precipitation} mm，请带伞`, level: "raining" };
  }
  if (RAIN_WORDS.some((word) => forecastText.includes(word))) {
    return { title: "今天预计有雨", detail: `白天${today.dayText}，夜间${today.nightText}，建议带伞`, level: "likely" };
  }
  return { title: "今天降雨信号较弱", detail: `白天${today.dayText}，夜间${today.nightText}`, level: "low" };
}

function formatForecastTime(time: string) {
  const date = new Date(time);
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export default function Home() {
  const [station, setStation] = useState(DEFAULT_STATION);
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(true);
  const [weatherError, setWeatherError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [selectedPoint, setSelectedPoint] = useState<Point>(BEIJING);
  const [pointLabel, setPointLabel] = useState("北京周边");
  const [pointForecast, setPointForecast] = useState<PointForecast | null>(null);
  const [pointLoading, setPointLoading] = useState(true);
  const [pointError, setPointError] = useState("");

  const [layer, setLayer] = useState<Layer>("forecast-cloud");
  const [framesByLayer, setFramesByLayer] = useState<Partial<Record<Layer, Frame[]>>>({});
  const [frameIndex, setFrameIndex] = useState(0);
  const [imageryLoading, setImageryLoading] = useState(true);
  const [imageryError, setImageryError] = useState("");
  const [playing, setPlaying] = useState(false);

  const frames = framesByLayer[layer] ?? [];
  const currentFrame = frames[frameIndex];
  const today = weather?.daily[0];
  const summary = useMemo(() => rainSummary(weather), [weather]);
  const cloudOverlayOptions = useMemo(() => {
    const options: Array<{ id: string; label: string; url: string; time: string }> = [];
    const liveFrame = framesByLayer.satellite?.at(-1);
    if (liveFrame) options.push({ id: "live", label: "FY-4C 实况", url: liveFrame.url, time: liveFrame.time });
    const forecastFrames = framesByLayer["forecast-cloud"] ?? [];
    for (const leadHour of [6, 12, 24, 48]) {
      const forecastFrame = forecastFrames.find((frame) => frame.leadHour === leadHour);
      if (forecastFrame) {
        options.push({
          id: `forecast-${leadHour}`,
          label: `模式预测 +${leadHour}h`,
          url: forecastFrame.url,
          time: forecastFrame.time,
        });
      }
    }
    return options;
  }, [framesByLayer]);

  const pointSummary = useMemo(() => {
    const points = pointForecast?.points ?? [];
    if (!points.length) return null;
    const rainPoints = points.filter((point) => point.precipitation >= .1);
    const firstRain = rainPoints[0];
    return {
      rainTotal: points.reduce((sum, point) => sum + point.precipitation, 0),
      rainyHours: rainPoints.length,
      firstRain,
      minTemp: Math.min(...points.map((point) => point.temperature)),
      maxTemp: Math.max(...points.map((point) => point.temperature)),
      maxRain: Math.max(...points.map((point) => point.precipitation)),
    };
  }, [pointForecast]);

  const loadWeather = useCallback(async (stationId: string) => {
    setWeatherLoading(true);
    setWeatherError("");
    try {
      const response = await fetch(`/api/weather?stationid=${encodeURIComponent(stationId)}`);
      if (!response.ok) throw new Error("weather unavailable");
      const payload = await response.json();
      setWeather(payload.data);
    } catch {
      setWeatherError("暂时无法连接官方天气服务，请稍后刷新");
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const loadFrames = useCallback(async (nextLayer: Layer, background = false) => {
    if (!background) {
      setImageryLoading(true);
      setImageryError("");
    }
    try {
      const response = await fetch(`/api/satellite?layer=${nextLayer}`);
      if (!response.ok) throw new Error("imagery unavailable");
      const payload = await response.json();
      const nextFrames: Frame[] = payload.frames;
      setFramesByLayer((current) => ({ ...current, [nextLayer]: nextFrames }));
      if (!background) setFrameIndex(layerMeta[nextLayer].forecast ? 0 : Math.max(0, nextFrames.length - 1));
    } catch {
      if (!background) setImageryError("官方影像暂时没有返回，请稍后重试");
    } finally {
      if (!background) setImageryLoading(false);
    }
  }, []);

  useEffect(() => {
    loadWeather(station.id);
  }, [loadWeather, station.id]);

  useEffect(() => {
    if (!weather || weather.location.id !== station.id) return;
    setSelectedPoint({ latitude: weather.location.latitude, longitude: weather.location.longitude });
    setPointLabel(`${weather.location.name}周边`);
  }, [station.id, weather]);

  useEffect(() => {
    const controller = new AbortController();
    setPointLoading(true);
    setPointError("");
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/point-forecast?latitude=${selectedPoint.latitude}&longitude=${selectedPoint.longitude}`,
          { signal: controller.signal },
        );
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error ?? "forecast unavailable");
        setPointForecast(payload);
      } catch (error) {
        if ((error as Error).name !== "AbortError") {
          setPointError(error instanceof Error ? error.message : "逐小时预报暂时不可用");
        }
      } finally {
        if (!controller.signal.aborted) setPointLoading(false);
      }
    }, 180);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [selectedPoint.latitude, selectedPoint.longitude]);

  useEffect(() => {
    if (!framesByLayer[layer]) void loadFrames(layer);
  }, [framesByLayer, layer, loadFrames]);

  useEffect(() => {
    if (!framesByLayer.satellite) void loadFrames("satellite", true);
  }, [framesByLayer.satellite, loadFrames]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current + 1) % frames.length);
    }, 720);
    return () => window.clearInterval(timer);
  }, [frames.length, playing]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!searchBoxRef.current?.contains(event.target as Node)) setSearchOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, []);

  useEffect(() => {
    if (query.trim().length < 1) {
      setResults([]);
      setSearchLoading(false);
      return;
    }
    setSearchLoading(true);
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, { signal: controller.signal });
        const payload = await response.json();
        setResults(payload.results ?? []);
      } catch (error) {
        if ((error as Error).name !== "AbortError") setResults([]);
      } finally {
        setSearchLoading(false);
      }
    }, 260);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  function selectStation(result: SearchResult) {
    setStation({ id: result.id, name: result.name });
    setQuery("");
    setResults([]);
    setSearchOpen(false);
  }

  function selectMapPoint(point: Point) {
    setSelectedPoint(point);
    setPointLabel("地图选点");
  }

  function switchLayer(nextLayer: Layer) {
    setPlaying(false);
    setLayer(nextLayer);
    const cached = framesByLayer[nextLayer] ?? [];
    setFrameIndex(layerMeta[nextLayer].forecast ? 0 : Math.max(0, cached.length - 1));
  }

  return (
    <main>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#top" aria-label="云候首页">
            <span className="brand-mark"><CloudDrizzle size={22} /></span>
            <span>云候</span>
          </a>
          <div className="source-pill"><ShieldCheck size={14} /> CMA 官方模式 · 本地可运行</div>
          <div className="location-search" ref={searchBoxRef}>
            <Search size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setSearchOpen(true); }}
              onFocus={() => setSearchOpen(true)}
              placeholder="搜索国内城市"
              aria-label="搜索国内城市"
              aria-expanded={searchOpen}
            />
            {query ? (
              <button className="icon-button compact" onClick={() => setQuery("")} aria-label="清空搜索"><X size={15} /></button>
            ) : <span className="search-shortcut">城市</span>}
            {searchOpen && query && (
              <div className="search-results" role="listbox">
                {searchLoading ? (
                  <div className="search-state"><RefreshCw className="spin" size={15} /> 正在查询官方站点</div>
                ) : results.length ? results.map((result) => (
                  <button key={result.id} onClick={() => selectStation(result)} role="option">
                    <span><MapPin size={15} /> {result.name}</span>
                    <small>{result.country} · 站号 {result.id}</small>
                  </button>
                )) : <div className="search-state">没有找到对应气象站</div>}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="page-shell" id="top">
        <section className="location-row">
          <div>
            <p className="eyebrow"><LocateFixed size={15} /> 交互式降雨预报</p>
            <h1>北京周边，未来会下雨吗？</h1>
            <p className="location-path">缩放、拖动并点击地图任意位置，查看该点未来 48 小时趋势</p>
          </div>
          <div className="updated-at">
            <span className={pointError ? "status-dot error" : "status-dot"} />
            {pointError || (pointLoading ? "正在计算选点预报" : "CMA-GFS GRAPES 已更新")}
          </div>
        </section>

        <section className="point-explorer" aria-label="地图点选与48小时预报">
          <div className="explorer-main">
            <InteractiveMap center={selectedPoint} onSelect={selectMapPoint} cloudOptions={cloudOverlayOptions} />
            <aside className="point-panel">
              <div className="point-panel-title">
                <div>
                  <p className="eyebrow"><MapPin size={14} /> 当前选点</p>
                  <h2>{pointLabel}</h2>
                  <span>{selectedPoint.latitude.toFixed(4)}°N　{selectedPoint.longitude.toFixed(4)}°E</span>
                </div>
                {pointLoading && <RefreshCw className="spin" size={19} />}
              </div>

              {pointError ? (
                <div className="point-error"><AlertTriangle size={21} />{pointError}</div>
              ) : pointSummary ? (
                <>
                  <div className={pointSummary.rainyHours ? "point-verdict rain" : "point-verdict"}>
                    <span>{pointSummary.rainyHours ? <CloudRain size={27} /> : <Sun size={27} />}</span>
                    <div>
                      <small>未来 48 小时</small>
                      <strong>{pointSummary.rainyHours ? "预计会有降雨" : "暂无明显降雨"}</strong>
                      <p>{pointSummary.firstRain ? `${formatForecastTime(pointSummary.firstRain.time)} 左右开始出现降水` : "模式降水量接近 0 mm"}</p>
                    </div>
                  </div>
                  <div className="point-stats">
                    <div><ThermometerSun size={17} /><span>温度范围</span><strong>{pointSummary.minTemp.toFixed(0)}°—{pointSummary.maxTemp.toFixed(0)}°</strong></div>
                    <div><Droplets size={17} /><span>累计降水</span><strong>{pointSummary.rainTotal.toFixed(1)} mm</strong></div>
                    <div><CloudRain size={17} /><span>最大小时雨量</span><strong>{pointSummary.maxRain.toFixed(1)} mm</strong></div>
                    <div><Gauge size={17} /><span>模式格点</span><strong>约 15 km</strong></div>
                  </div>
                  <div className="model-note"><Cpu size={14} />{pointForecast?.model} · 原生 3 小时数据，逐小时插值</div>
                </>
              ) : <div className="point-loading"><RefreshCw className="spin" size={24} />读取逐小时模式预报</div>}
            </aside>
          </div>
          <div className="chart-section">
            <div className="chart-heading">
              <div><p className="eyebrow">逐小时趋势</p><h2>温度与降水 · 未来 48 小时</h2></div>
              <p>鼠标或手指滑过图表查看具体时刻</p>
            </div>
            {pointForecast?.points?.length ? <ForecastChart points={pointForecast.points} /> : <div className="chart-skeleton" />}
          </div>
        </section>

        {weather?.alarm?.length ? (
          <section className="warning-banner" aria-label="气象预警">
            <span className="warning-icon"><AlertTriangle size={19} /></span>
            <div><strong>{weather.alarm[0].signaltype}{weather.alarm[0].signallevel}预警</strong><p>{weather.alarm[0].title}</p></div>
            <span className="warning-time">{weather.alarm[0].effective.slice(5)}</span>
          </section>
        ) : null}

        <section className="map-card" aria-label="官方实况与预测云图">
          <div className="map-header">
            <div>
              <p className="eyebrow"><Compass size={15} /> 中央气象台影像产品</p>
              <h2>{layerMeta[layer].label}</h2>
              <p>{layerMeta[layer].short} · {layerMeta[layer].forecast ? "逐小时预测至 +48h" : "最新实况观测"}</p>
            </div>
            <div className="map-actions">
              <div className="layer-switch wide" role="tablist" aria-label="切换影像图层">
                <button className={layer === "forecast-cloud" ? "active" : ""} onClick={() => switchLayer("forecast-cloud")} role="tab">预测云图</button>
                <button className={layer === "satellite" ? "active" : ""} onClick={() => switchLayer("satellite")} role="tab">卫星实况</button>
                <button className={layer === "radar" ? "active" : ""} onClick={() => switchLayer("radar")} role="tab">雷达实况</button>
              </div>
              <button className="secondary-button" onClick={() => loadFrames(layer)}><RefreshCw size={15} className={imageryLoading ? "spin" : ""} /> 刷新</button>
            </div>
          </div>

          <div className="map-viewport">
            {currentFrame && !imageryError ? (
              <img src={currentFrame.url} alt={`${layerMeta[layer].label}，产品时间 ${currentFrame.time}`} />
            ) : (
              <div className="map-placeholder">
                {imageryLoading ? <><RefreshCw className="spin" size={24} /> 正在获取官方影像</> : <><Cloud size={26} /> {imageryError}</>}
              </div>
            )}
            <div className="map-status"><span className={layerMeta[layer].forecast ? "forecast-dot" : "live-dot"} />{layerMeta[layer].forecast ? `模式预测 +${String(currentFrame?.leadHour ?? 0).padStart(2, "0")}h` : "实况"}</div>
            <div className="map-time">有效时间 {currentFrame?.time ?? "--/-- --:--"}</div>
            <a href={layerMeta[layer].source} target="_blank" rel="noreferrer" className="source-link">在中央气象台查看原图 <ExternalLink size={13} /></a>
          </div>

          <div className="timeline-panel">
            <button className="play-button" onClick={() => setPlaying((current) => !current)} disabled={frames.length < 2} aria-label={playing ? "暂停影像动画" : "播放影像动画"}>
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            <div className="timeline-wrap">
              <input
                type="range"
                min="0"
                max={Math.max(0, frames.length - 1)}
                value={frameIndex}
                onChange={(event) => { setPlaying(false); setFrameIndex(Number(event.target.value)); }}
                aria-label="影像时间轴"
              />
              <div className="timeline-labels"><span>{frames[0]?.time ?? "较早"}</span><strong>{currentFrame?.time ?? "载入中"}</strong><span>{frames.at(-1)?.time ?? "较新"}</span></div>
            </div>
            <span className="frame-count">{frames.length ? `${frameIndex + 1} / ${frames.length}` : "—"}</span>
          </div>
          {layerMeta[layer].forecast && currentFrame?.baseTime && (
            <div className="forecast-run-note"><Cpu size={13} /> 起报时间 {currentFrame.baseTime}（北京时间） · 当前显示 +{currentFrame.leadHour} 小时</div>
          )}
        </section>

        <section className="overview-grid compact-overview" aria-label="北京今日天气概览">
          <article className={`rain-card ${summary.level}`}>
            <div className="rain-card-top"><div className="weather-badge"><WeatherGlyph text={today?.dayText ?? "多云"} size={25} /></div><span>{weather?.location.name ?? station.name} · 今日降雨判断</span></div>
            <div className="rain-main"><h2>{summary.title}</h2><p>{summary.detail}</p></div>
            <div className="rain-card-bottom">
              <div><span>当前降水</span><strong>{weather?.now.precipitation ?? "—"}<small> mm</small></strong></div>
              <div><span>官方天气现象</span><strong className="weather-text">{today ? `${today.dayText} → ${today.nightText}` : "载入中"}</strong></div>
              <Umbrella size={31} />
            </div>
          </article>
          <article className="current-card">
            <div className="current-main">
              <div><span className="card-kicker">气象站实时观测</span><div className="temperature">{weatherLoading && !weather ? <span className="temperature-loading">—</span> : weather?.now.temperature}<sup>°</sup></div></div>
              <div className="current-condition"><WeatherGlyph text={today?.dayText ?? "多云"} size={40} /><strong>{today?.dayText ?? "读取中"}</strong><span>{today ? `${today.low}° / ${today.high}°` : "— / —"}</span></div>
            </div>
            <div className="metrics-grid">
              <div><Droplets size={17} /><span>湿度</span><strong>{weather?.now.humidity ?? "—"}%</strong></div>
              <div><Wind size={17} /><span>{weather?.now.windDirection ?? "风速"}</span><strong>{weather?.now.windSpeed ?? "—"} m/s</strong></div>
              <div><ThermometerSun size={17} /><span>体感</span><strong>{weather?.now.feelst ?? "—"}°</strong></div>
              <div><Gauge size={17} /><span>气压</span><strong>{weather?.now.pressure ?? "—"} hPa</strong></div>
            </div>
          </article>
        </section>

        <section className="forecast-section" aria-label="七日预报">
          <div className="section-heading"><div><p className="eyebrow">气象站趋势</p><h2>{weather?.location.name ?? station.name} · 7 日天气</h2></div><p>{weather ? `官方更新 ${weather.lastUpdate}` : "正在读取中国气象局预报"}</p></div>
          <div className="forecast-grid">
            {weather?.daily.map((day, index) => {
              const rainy = RAIN_WORDS.some((word) => `${day.dayText}${day.nightText}`.includes(word));
              return (
                <article className={index === 0 ? "forecast-day active" : "forecast-day"} key={day.date}>
                  <div className="forecast-date"><strong>{weekday(day.date, index)}</strong><span>{shortDate(day.date)}</span></div>
                  <span className={rainy ? "day-icon rainy" : "day-icon"}><WeatherGlyph text={day.dayText} size={25} /></span>
                  <strong className="day-weather">{day.dayText}</strong>
                  <div className="day-temp"><strong>{day.high}°</strong><span>{day.low}°</span></div>
                  <p>{day.dayWindDirection} {day.dayWindScale}</p>
                  {rainy && <span className="rain-tag"><Droplets size={12} /> 有雨信号</span>}
                </article>
              );
            }) ?? Array.from({ length: 7 }).map((_, index) => <div className="forecast-skeleton" key={index} />)}
          </div>
        </section>

        <section className="data-note">
          <div className="note-icon"><ShieldCheck size={22} /></div>
          <div>
            <h3>数据说明</h3>
            <p>实况、7日预报和预警来自中国气象局；实况与预测云图来自国家气象中心。地图点选的48小时预报采用 CMA-GFS GRAPES 模式，经 Open-Meteo 提供坐标查询与逐小时插值。模式格点约15公里，适合看趋势，不替代本地气象台预警。</p>
          </div>
          <div className="official-links">
            <a href="https://weather.cma.cn/" target="_blank" rel="noreferrer">中国气象局 <ExternalLink size={13} /></a>
            <a href="https://www.nmc.cn/" target="_blank" rel="noreferrer">中央气象台 <ExternalLink size={13} /></a>
          </div>
        </section>
      </div>

      <footer>
        <div><span className="brand mini"><span className="brand-mark"><CloudDrizzle size={17} /></span>云候</span><p>看见云，也看懂雨。</p></div>
        <p>支持本机、局域网与国内服务器部署；重要出行请以当地气象台最新预警为准。</p>
      </footer>
    </main>
  );
}

"use client";

import {
  AlertTriangle,
  ChevronDown,
  Cloud,
  CloudDrizzle,
  CloudLightning,
  CloudRain,
  Compass,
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
  location: {
    id: string;
    name: string;
    path: string;
    longitude: number;
    latitude: number;
  };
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

type SearchResult = {
  id: string;
  name: string;
  pinyin: string;
  country: string;
};

type Frame = { url: string; time: string };
type Layer = "satellite" | "radar";

const DEFAULT_STATION = { id: "54511", name: "北京" };
const RAIN_WORDS = ["雨", "雷", "雪", "冰雹"];

const layerMeta: Record<Layer, { label: string; short: string; source: string }> = {
  satellite: {
    label: "FY-4C 云图",
    short: "风云四号C",
    source: "https://www.nmc.cn/publish/tianqishikuang/weixingyuntu/FY4C/index.html",
  },
  radar: {
    label: "全国雷达",
    short: "雷达组合反射率",
    source: "https://www.nmc.cn/publish/radar/chinaall.html",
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
  if (!weather || !weather.daily[0]) {
    return { title: "正在判断降雨", detail: "等待官方数据", level: "loading" };
  }

  const today = weather.daily[0];
  const forecastText = `${today.dayText}${today.nightText}`;
  if (weather.now.precipitation > 0) {
    return {
      title: "此刻正在下雨",
      detail: `近时段降水 ${weather.now.precipitation} mm，请带伞`,
      level: "raining",
    };
  }
  if (RAIN_WORDS.some((word) => forecastText.includes(word))) {
    return {
      title: "今天预计有雨",
      detail: `白天${today.dayText}，夜间${today.nightText}，建议带伞`,
      level: "likely",
    };
  }
  return {
    title: "今天降雨信号较弱",
    detail: `白天${today.dayText}，夜间${today.nightText}`,
    level: "low",
  };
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

  const [layer, setLayer] = useState<Layer>("satellite");
  const [framesByLayer, setFramesByLayer] = useState<Partial<Record<Layer, Frame[]>>>({});
  const [frameIndex, setFrameIndex] = useState(0);
  const [mapLoading, setMapLoading] = useState(true);
  const [mapError, setMapError] = useState("");
  const [playing, setPlaying] = useState(false);

  const frames = framesByLayer[layer] ?? [];
  const currentFrame = frames[frameIndex];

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

  const loadFrames = useCallback(async (nextLayer: Layer, force = false) => {
    if (!force && framesByLayer[nextLayer]?.length) return;
    setMapLoading(true);
    setMapError("");
    try {
      const response = await fetch(`/api/satellite?layer=${nextLayer}`);
      if (!response.ok) throw new Error("imagery unavailable");
      const payload = await response.json();
      setFramesByLayer((current) => ({ ...current, [nextLayer]: payload.frames }));
      setFrameIndex(0);
    } catch {
      setMapError("最新图像暂时没有返回，请稍后重试");
    } finally {
      setMapLoading(false);
    }
  }, [framesByLayer]);

  useEffect(() => {
    loadWeather(station.id);
  }, [loadWeather, station.id]);

  useEffect(() => {
    loadFrames(layer);
  }, [layer, loadFrames]);

  useEffect(() => {
    if (!playing || frames.length < 2) return;
    const timer = window.setInterval(() => {
      setFrameIndex((current) => (current - 1 + frames.length) % frames.length);
    }, 750);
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
        const response = await fetch(`/api/search?q=${encodeURIComponent(query.trim())}`, {
          signal: controller.signal,
        });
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

  const summary = useMemo(() => rainSummary(weather), [weather]);
  const today = weather?.daily[0];

  function selectStation(result: SearchResult) {
    setStation({ id: result.id, name: result.name });
    setQuery("");
    setResults([]);
    setSearchOpen(false);
  }

  function switchLayer(nextLayer: Layer) {
    setPlaying(false);
    setFrameIndex(0);
    setLayer(nextLayer);
  }

  return (
    <main>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#top" aria-label="云候首页">
            <span className="brand-mark"><CloudDrizzle size={22} /></span>
            <span>云候</span>
          </a>

          <div className="source-pill"><ShieldCheck size={14} /> 中国气象局官方数据</div>

          <div className="location-search" ref={searchBoxRef}>
            <Search size={17} aria-hidden="true" />
            <input
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="搜索国内城市"
              aria-label="搜索国内城市"
              aria-expanded={searchOpen}
            />
            {query ? (
              <button className="icon-button compact" onClick={() => setQuery("")} aria-label="清空搜索">
                <X size={15} />
              </button>
            ) : (
              <span className="search-shortcut">城市</span>
            )}
            {searchOpen && query && (
              <div className="search-results" role="listbox">
                {searchLoading ? (
                  <div className="search-state"><RefreshCw className="spin" size={15} /> 正在查询官方站点</div>
                ) : results.length ? (
                  results.map((result) => (
                    <button key={result.id} onClick={() => selectStation(result)} role="option">
                      <span><MapPin size={15} /> {result.name}</span>
                      <small>{result.country} · 站号 {result.id}</small>
                    </button>
                  ))
                ) : (
                  <div className="search-state">没有找到对应气象站</div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="page-shell" id="top">
        <section className="location-row">
          <div>
            <p className="eyebrow"><LocateFixed size={15} /> 当前地点</p>
            <h1>{weather?.location.name ?? station.name}</h1>
            <p className="location-path">{weather?.location.path ?? "中国, 北京, 北京"}</p>
          </div>
          <div className="updated-at">
            <span className={weatherError ? "status-dot error" : "status-dot"} />
            {weatherError || (weather ? `更新于 ${weather.lastUpdate.slice(5)}` : "正在连接数据")}
            <button className="icon-button" onClick={() => loadWeather(station.id)} aria-label="刷新天气">
              <RefreshCw size={16} className={weatherLoading ? "spin" : ""} />
            </button>
          </div>
        </section>

        {weather?.alarm?.length ? (
          <section className="warning-banner" aria-label="气象预警">
            <span className="warning-icon"><AlertTriangle size={19} /></span>
            <div>
              <strong>{weather.alarm[0].signaltype}{weather.alarm[0].signallevel}预警</strong>
              <p>{weather.alarm[0].title}</p>
            </div>
            <span className="warning-time">{weather.alarm[0].effective.slice(5)}</span>
          </section>
        ) : null}

        <section className="overview-grid" aria-label="今日天气概览">
          <article className={`rain-card ${summary.level}`}>
            <div className="rain-card-top">
              <div className="weather-badge"><WeatherGlyph text={today?.dayText ?? "多云"} size={25} /></div>
              <span>今日降雨判断</span>
            </div>
            <div className="rain-main">
              <h2>{summary.title}</h2>
              <p>{summary.detail}</p>
            </div>
            <div className="rain-card-bottom">
              <div>
                <span>当前降水</span>
                <strong>{weather?.now.precipitation ?? "—"}<small> mm</small></strong>
              </div>
              <div>
                <span>官方天气现象</span>
                <strong className="weather-text">{today ? `${today.dayText} → ${today.nightText}` : "载入中"}</strong>
              </div>
              <Umbrella size={31} />
            </div>
          </article>

          <article className="current-card">
            <div className="current-main">
              <div>
                <span className="card-kicker">实时观测</span>
                <div className="temperature">
                  {weatherLoading && !weather ? <span className="temperature-loading">—</span> : weather?.now.temperature}
                  <sup>°</sup>
                </div>
              </div>
              <div className="current-condition">
                <WeatherGlyph text={today?.dayText ?? "多云"} size={40} />
                <strong>{today?.dayText ?? "读取中"}</strong>
                <span>{today ? `${today.low}° / ${today.high}°` : "— / —"}</span>
              </div>
            </div>
            <div className="metrics-grid">
              <div><Droplets size={17} /><span>湿度</span><strong>{weather?.now.humidity ?? "—"}%</strong></div>
              <div><Wind size={17} /><span>{weather?.now.windDirection ?? "风速"}</span><strong>{weather?.now.windSpeed ?? "—"} m/s</strong></div>
              <div><ThermometerSun size={17} /><span>体感</span><strong>{weather?.now.feelst ?? "—"}°</strong></div>
              <div><Gauge size={17} /><span>气压</span><strong>{weather?.now.pressure ?? "—"} hPa</strong></div>
            </div>
          </article>
        </section>

        <section className="map-card" aria-label="官方云图与雷达图">
          <div className="map-header">
            <div>
              <p className="eyebrow"><Compass size={15} /> 全国实况影像</p>
              <h2>{layerMeta[layer].label}</h2>
              <p>{layerMeta[layer].short} · 中央气象台最新产品</p>
            </div>
            <div className="map-actions">
              <div className="layer-switch" role="tablist" aria-label="切换影像图层">
                <button className={layer === "satellite" ? "active" : ""} onClick={() => switchLayer("satellite")} role="tab">云图</button>
                <button className={layer === "radar" ? "active" : ""} onClick={() => switchLayer("radar")} role="tab">雷达</button>
              </div>
              <button className="secondary-button" onClick={() => loadFrames(layer, true)}>
                <RefreshCw size={15} className={mapLoading ? "spin" : ""} /> 刷新
              </button>
            </div>
          </div>

          <div className="map-viewport">
            {currentFrame && !mapError ? (
              <img src={currentFrame.url} alt={`${layerMeta[layer].label}，产品时间 ${currentFrame.time}`} />
            ) : (
              <div className="map-placeholder">
                {mapLoading ? <><RefreshCw className="spin" size={24} /> 正在获取最新官方影像</> : <><Cloud size={26} /> {mapError}</>}
              </div>
            )}
            <div className="map-status"><span className="live-dot" /> 实况</div>
            <div className="map-time">北京时间 {currentFrame?.time ?? "--/-- --:--"}</div>
            <a href={layerMeta[layer].source} target="_blank" rel="noreferrer" className="source-link">
              在中央气象台查看原图 <ExternalLink size={13} />
            </a>
          </div>

          <div className="timeline-panel">
            <button
              className="play-button"
              onClick={() => setPlaying((current) => !current)}
              disabled={frames.length < 2}
              aria-label={playing ? "暂停云图动画" : "播放云图动画"}
            >
              {playing ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            <div className="timeline-wrap">
              <input
                type="range"
                min="0"
                max={Math.max(0, frames.length - 1)}
                value={frameIndex}
                onChange={(event) => {
                  setPlaying(false);
                  setFrameIndex(Number(event.target.value));
                }}
                aria-label="影像时间轴"
              />
              <div className="timeline-labels">
                <span>{frames.at(-1)?.time ?? "较早"}</span>
                <strong>{currentFrame?.time ?? "载入中"}</strong>
                <span>{frames[0]?.time ?? "最新"}</span>
              </div>
            </div>
            <span className="frame-count">{frames.length ? `${frameIndex + 1} / ${frames.length}` : "—"}</span>
          </div>
        </section>

        <section className="forecast-section" aria-label="七日预报">
          <div className="section-heading">
            <div>
              <p className="eyebrow">未来趋势</p>
              <h2>7 日天气</h2>
            </div>
            <p>每日 08 / 20 时前后关注最新结论</p>
          </div>
          <div className="forecast-grid">
            {weather?.daily.map((day, index) => {
              const rainy = RAIN_WORDS.some((word) => `${day.dayText}${day.nightText}`.includes(word));
              return (
                <article className={index === 0 ? "forecast-day active" : "forecast-day"} key={day.date}>
                  <div className="forecast-date">
                    <strong>{weekday(day.date, index)}</strong>
                    <span>{shortDate(day.date)}</span>
                  </div>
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
            <h3>数据从哪里来？</h3>
            <p>实时观测、天气预报和预警来自中国气象局；云图与雷达影像来自国家气象中心（中央气象台）。“是否下雨”由本站依据官方天气现象与实时降水做直观归纳，不是官方发布的降水概率。</p>
          </div>
          <div className="official-links">
            <a href="https://weather.cma.cn/" target="_blank" rel="noreferrer">中国气象局 <ExternalLink size={13} /></a>
            <a href="https://www.nmc.cn/" target="_blank" rel="noreferrer">中央气象台 <ExternalLink size={13} /></a>
          </div>
        </section>
      </div>

      <footer>
        <div><span className="brand mini"><span className="brand-mark"><CloudDrizzle size={17} /></span>云候</span><p>看见云，也看懂雨。</p></div>
        <p>气象信息会持续更新，重要出行请以当地气象台最新预警为准。</p>
      </footer>
    </main>
  );
}

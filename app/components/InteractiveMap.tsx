"use client";

import { Cloud, Crosshair, Eye, EyeOff, LoaderCircle, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { CircleMarker, ImageOverlay, Map as LeafletMap } from "leaflet";

type Point = { latitude: number; longitude: number };

type Props = {
  center: Point;
  onSelect: (point: Point) => void;
  cloudOptions: Array<{ id: string; label: string; url: string; time: string }>;
};

const BEIJING_WGS84: Point = { latitude: 39.9042, longitude: 116.4074 };
const PI = Math.PI;
const A = 6378245;
const EE = 0.006693421622965943;

function outsideChina(latitude: number, longitude: number) {
  return longitude < 72.004 || longitude > 137.8347 || latitude < 0.8293 || latitude > 55.8271;
}

function transformLatitude(x: number, y: number) {
  let result = -100 + 2 * x + 3 * y + .2 * y * y + .1 * x * y + .2 * Math.sqrt(Math.abs(x));
  result += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  result += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3;
  result += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3;
  return result;
}

function transformLongitude(x: number, y: number) {
  let result = 300 + x + 2 * y + .1 * x * x + .1 * x * y + .1 * Math.sqrt(Math.abs(x));
  result += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3;
  result += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3;
  result += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3;
  return result;
}

function wgs84ToGcj02(point: Point): Point {
  const { latitude, longitude } = point;
  if (outsideChina(latitude, longitude)) return point;
  let dLat = transformLatitude(longitude - 105, latitude - 35);
  let dLon = transformLongitude(longitude - 105, latitude - 35);
  const radLat = latitude / 180 * PI;
  let magic = Math.sin(radLat);
  magic = 1 - EE * magic * magic;
  const sqrtMagic = Math.sqrt(magic);
  dLat = (dLat * 180) / ((A * (1 - EE)) / (magic * sqrtMagic) * PI);
  dLon = (dLon * 180) / (A / sqrtMagic * Math.cos(radLat) * PI);
  return { latitude: latitude + dLat, longitude: longitude + dLon };
}

function gcj02ToWgs84(point: Point): Point {
  if (outsideChina(point.latitude, point.longitude)) return point;
  const converted = wgs84ToGcj02(point);
  return {
    latitude: point.latitude * 2 - converted.latitude,
    longitude: point.longitude * 2 - converted.longitude,
  };
}

export function InteractiveMap({ center, onSelect, cloudOptions }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const markerRef = useRef<CircleMarker | null>(null);
  const cloudOverlayRef = useRef<ImageOverlay | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [cloudVisible, setCloudVisible] = useState(true);
  const [cloudOpacity, setCloudOpacity] = useState(.58);
  const [selectedCloudId, setSelectedCloudId] = useState("live");

  const selectedCloud = cloudOptions.find((option) => option.id === selectedCloudId) ?? cloudOptions[0];

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    let cancelled = false;

    void import("leaflet").then((module) => {
      if (cancelled || !containerRef.current) return;
      const L = module.default;
      const initial = wgs84ToGcj02(center);
      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: true,
        minZoom: 4,
        maxZoom: 15,
      }).setView([initial.latitude, initial.longitude], 8);

      const cloudPane = map.createPane("cloudPane");
      cloudPane.style.zIndex = "350";
      cloudPane.style.pointerEvents = "none";

      L.tileLayer(
        "https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}",
        {
          subdomains: ["1", "2", "3", "4"],
          maxZoom: 18,
          attribution: "地图 © 高德",
        },
      ).addTo(map);

      L.circleMarker([initial.latitude, initial.longitude], {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#0e77b7",
        fillOpacity: 1,
      }).addTo(map);

      const beijing = wgs84ToGcj02(BEIJING_WGS84);
      L.circle([beijing.latitude, beijing.longitude], {
        radius: 35000,
        color: "#1aa5d8",
        weight: 1,
        opacity: .65,
        fillColor: "#25a9d8",
        fillOpacity: .06,
      }).addTo(map);

      markerRef.current = L.circleMarker([initial.latitude, initial.longitude], {
        radius: 8,
        color: "#ffffff",
        weight: 3,
        fillColor: "#f05d4f",
        fillOpacity: 1,
      }).addTo(map);

      map.on("click", (event) => {
        const gcjPoint = { latitude: event.latlng.lat, longitude: event.latlng.lng };
        const wgsPoint = gcj02ToWgs84(gcjPoint);
        markerRef.current?.setLatLng(event.latlng);
        onSelectRef.current({
          latitude: Number(wgsPoint.latitude.toFixed(4)),
          longitude: Number(wgsPoint.longitude.toFixed(4)),
        });
      });

      mapRef.current = map;
      setReady(true);
      window.setTimeout(() => map.invalidateSize(), 0);
    });

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !selectedCloud?.url) return;
    let cancelled = false;
    void import("leaflet").then((module) => {
      if (cancelled || !mapRef.current) return;
      cloudOverlayRef.current?.remove();
      cloudOverlayRef.current = module.default.imageOverlay(
        selectedCloud.url,
        [[-5, 50], [60, 150]],
        {
          pane: "cloudPane",
          opacity: cloudVisible ? cloudOpacity : 0,
          crossOrigin: true,
          interactive: false,
        },
      ).addTo(mapRef.current);
    });
    return () => { cancelled = true; };
  }, [cloudOpacity, cloudVisible, selectedCloud?.url]);

  useEffect(() => {
    if (cloudOptions.some((option) => option.id === selectedCloudId)) return;
    if (cloudOptions[0]) setSelectedCloudId(cloudOptions[0].id);
  }, [cloudOptions, selectedCloudId]);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    const next = wgs84ToGcj02(center);
    markerRef.current.setLatLng([next.latitude, next.longitude]);
    mapRef.current.flyTo([next.latitude, next.longitude], Math.max(mapRef.current.getZoom(), 8), {
      duration: .8,
    });
  }, [center.latitude, center.longitude]);

  function zoom(delta: number) {
    if (delta > 0) mapRef.current?.zoomIn();
    else mapRef.current?.zoomOut();
  }

  function resetToBeijing() {
    const beijing = wgs84ToGcj02(BEIJING_WGS84);
    mapRef.current?.flyTo([beijing.latitude, beijing.longitude], 8, { duration: .8 });
    markerRef.current?.setLatLng([beijing.latitude, beijing.longitude]);
    onSelect(BEIJING_WGS84);
  }

  return (
    <div className="interactive-map-shell">
      <div className="interactive-map" ref={containerRef} aria-label="可缩放并点选位置的地图" />
      {!ready && <div className="map-loader"><LoaderCircle className="spin" size={22} /> 正在载入地图</div>}
      <div className="map-zoom-controls">
        <button onClick={() => zoom(1)} aria-label="放大地图"><Plus size={18} /></button>
        <button onClick={() => zoom(-1)} aria-label="缩小地图"><Minus size={18} /></button>
      </div>
      <button className="map-reset" onClick={resetToBeijing}><Crosshair size={15} /> 回到北京</button>
      <div className="map-tip">点击地图任意位置 · 获取 48 小时预报</div>
      <div className="cloud-map-controls">
        <div className="cloud-control-row">
          <span><Cloud size={15} /> 云图叠加</span>
          <button onClick={() => setCloudVisible((visible) => !visible)} aria-label={cloudVisible ? "隐藏云图" : "显示云图"}>
            {cloudVisible ? <Eye size={16} /> : <EyeOff size={16} />}
          </button>
        </div>
        <select
          value={selectedCloud?.id ?? ""}
          onChange={(event) => setSelectedCloudId(event.target.value)}
          disabled={!cloudOptions.length}
          aria-label="选择云图时效"
        >
          {!cloudOptions.length && <option>正在获取云图</option>}
          {cloudOptions.map((option) => <option value={option.id} key={option.id}>{option.label} · {option.time}</option>)}
        </select>
        <label>
          <span>透明度</span>
          <input
            type="range"
            min="20"
            max="90"
            value={Math.round(cloudOpacity * 100)}
            onChange={(event) => setCloudOpacity(Number(event.target.value) / 100)}
            disabled={!cloudVisible}
          />
        </label>
      </div>
    </div>
  );
}

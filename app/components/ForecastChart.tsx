"use client";

import { useEffect, useRef, useState } from "react";

export type HourlyPoint = {
  time: string;
  temperature: number;
  precipitation: number;
  cloudCover: number;
  humidity: number;
  windSpeed: number;
};

export function ForecastChart({ points }: { points: HourlyPoint[] }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !points.length) return;
    const parent = canvas.parentElement;
    if (!parent) return;

    const draw = () => {
      const width = parent.clientWidth;
      const height = 278;
      const ratio = window.devicePixelRatio || 1;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.scale(ratio, ratio);
      context.clearRect(0, 0, width, height);

      const left = 42;
      const right = 14;
      const top = 24;
      const bottom = 46;
      const chartWidth = width - left - right;
      const chartHeight = height - top - bottom;
      const tempMin = Math.floor(Math.min(...points.map((point) => point.temperature)) - 2);
      const tempMax = Math.ceil(Math.max(...points.map((point) => point.temperature)) + 2);
      const rainMax = Math.max(2, Math.max(...points.map((point) => point.precipitation)));
      const x = (index: number) => left + index / Math.max(1, points.length - 1) * chartWidth;
      const tempY = (value: number) => top + (tempMax - value) / Math.max(1, tempMax - tempMin) * chartHeight * .68;
      const rainY = (value: number) => top + chartHeight - value / rainMax * chartHeight * .48;

      context.strokeStyle = "#dfe8ed";
      context.lineWidth = 1;
      context.font = "10px system-ui";
      context.fillStyle = "#8494a0";
      context.textAlign = "right";
      for (let step = 0; step <= 3; step += 1) {
        const y = top + step / 3 * chartHeight;
        context.beginPath();
        context.moveTo(left, y);
        context.lineTo(width - right, y);
        context.stroke();
        const label = Math.round(tempMax - step / 3 * (tempMax - tempMin));
        context.fillText(`${label}°`, left - 8, y + 3);
      }

      const barWidth = Math.max(2, chartWidth / points.length * .58);
      points.forEach((point, index) => {
        if (point.precipitation <= 0) return;
        const barTop = rainY(point.precipitation);
        const gradient = context.createLinearGradient(0, barTop, 0, top + chartHeight);
        gradient.addColorStop(0, "rgba(21,155,193,.78)");
        gradient.addColorStop(1, "rgba(113,212,242,.22)");
        context.fillStyle = gradient;
        context.fillRect(x(index) - barWidth / 2, barTop, barWidth, top + chartHeight - barTop);
      });

      const area = context.createLinearGradient(0, top, 0, top + chartHeight);
      area.addColorStop(0, "rgba(240,147,74,.18)");
      area.addColorStop(1, "rgba(240,147,74,0)");
      context.beginPath();
      points.forEach((point, index) => {
        if (index === 0) context.moveTo(x(index), tempY(point.temperature));
        else context.lineTo(x(index), tempY(point.temperature));
      });
      context.lineTo(x(points.length - 1), top + chartHeight);
      context.lineTo(x(0), top + chartHeight);
      context.closePath();
      context.fillStyle = area;
      context.fill();

      context.beginPath();
      points.forEach((point, index) => {
        if (index === 0) context.moveTo(x(index), tempY(point.temperature));
        else context.lineTo(x(index), tempY(point.temperature));
      });
      context.strokeStyle = "#ef8845";
      context.lineWidth = 2.5;
      context.lineJoin = "round";
      context.stroke();

      context.textAlign = "center";
      points.forEach((point, index) => {
        const hour = point.time.slice(11, 13);
        if (index % 6 !== 0 && hour !== "00") return;
        const date = point.time.slice(5, 10).replace("-", "/");
        context.fillStyle = "#81919c";
        context.font = "10px system-ui";
        context.fillText(`${hour}:00`, x(index), height - 24);
        if (hour === "00" || index === 0) {
          context.fillStyle = "#344e60";
          context.font = "600 9px system-ui";
          context.fillText(date, x(index), height - 9);
        }
      });

      if (hovered !== null && points[hovered]) {
        const point = points[hovered];
        const hoverX = x(hovered);
        context.strokeStyle = "#244e67";
        context.setLineDash([3, 3]);
        context.beginPath();
        context.moveTo(hoverX, top);
        context.lineTo(hoverX, top + chartHeight);
        context.stroke();
        context.setLineDash([]);
        context.fillStyle = "#ffffff";
        context.strokeStyle = "#ef8845";
        context.lineWidth = 2;
        context.beginPath();
        context.arc(hoverX, tempY(point.temperature), 4, 0, Math.PI * 2);
        context.fill();
        context.stroke();
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [hovered, points]);

  function handlePointer(event: React.PointerEvent<HTMLCanvasElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const left = 42;
    const right = 14;
    const relative = Math.max(0, Math.min(rect.width - left - right, event.clientX - rect.left - left));
    const index = Math.round(relative / Math.max(1, rect.width - left - right) * (points.length - 1));
    setHovered(index);
  }

  const selected = hovered !== null ? points[hovered] : null;

  return (
    <div className="forecast-chart-wrap">
      <div className="chart-legend">
        <span><i className="legend-line" /> 温度</span>
        <span><i className="legend-bar" /> 降水量</span>
        {selected && (
          <strong>{selected.time.slice(5).replace("T", " ")}　{selected.temperature.toFixed(1)}°　降水 {selected.precipitation.toFixed(1)} mm</strong>
        )}
      </div>
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointer}
        onPointerLeave={() => setHovered(null)}
        aria-label="未来48小时温度折线与降水柱状图"
      />
    </div>
  );
}

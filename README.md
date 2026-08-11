# 云候

面向国内使用的本地天气服务。默认聚焦北京，支持地图缩放、拖动和点选，展示任意位置未来 48 小时温度与降水趋势，并提供中央气象台实况云图、全国雷达和 CMA 模式未来 48 小时预测云图。

## 最简单：Docker 启动

电脑装好 Docker 后，在项目目录运行：

```bash
docker compose up -d --build
```

浏览器打开 `http://localhost:3000`。同一局域网的朋友可以打开 `http://你的局域网IP:3000`。

停止服务：

```bash
docker compose down
```

## 不用 Docker

需要 Node.js 22 或更新版本：

```bash
npm install
npm run dev:lan
```

然后打开 `http://localhost:3000`。生产模式可运行：

```bash
npm run build
npm run start:lan
```

## 部署到国内服务器

在国内云服务器安装 Docker，拉取本仓库后执行 `docker compose up -d --build`，再在安全组中开放 TCP 3000 端口。若需要域名和 HTTPS，可在前面配置 Nginx 或 Caddy 反向代理。

## 数据来源

- 中国气象局：气象站实况、7 日预报、气象预警
- 国家气象中心（中央气象台）：FY-4C 卫星云图、全国雷达、CMA 区域模式预测云图
- CMA-GFS GRAPES：地图点选的 48 小时温度、降水与云量；通过 Open-Meteo CMA 接口查询坐标并做逐小时插值

模式格点约 15 公里，适合判断趋势。强对流和重要出行请以当地气象台最新预警为准。

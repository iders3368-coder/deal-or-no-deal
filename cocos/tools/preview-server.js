/**
 * 3D 灰盒版本地试玩服务器（仅开发使用）
 * - 只监听 127.0.0.1
 * - `/` 显示 390×844 手机外框，内嵌 web-mobile 构建产物
 * - `/game/*` 提供 cocos/build/web-mobile 下的静态文件
 *
 * 用法：node tools/preview-server.js（默认 http://127.0.0.1:3010/）
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(ROOT, 'build', 'web-mobile');
const PORT = Number(process.env.PORT || 3010);
const HOST = '127.0.0.1';

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.wasm': 'application/wasm',
    '.bin': 'application/octet-stream',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav'
};

function playPage() {
    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>一掷千金 · 3D 灰盒试玩</title>
<style>
  html, body { margin: 0; height: 100%; background: #05060d; color: #c2c2d8;
    font-family: "PingFang SC", "Microsoft YaHei", sans-serif; overflow: hidden; }
  .wrap { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
  .phone { width: 390px; height: 844px; max-height: calc(100vh - 90px); aspect-ratio: 390 / 844;
    border-radius: 28px; overflow: hidden; border: 2px solid rgba(255, 212, 94, 0.35);
    box-shadow: 0 24px 80px rgba(0, 0, 0, 0.7), 0 0 0 6px #101225; background: #07070f; }
  .phone iframe { width: 100%; height: 100%; border: 0; display: block; }
  .hint { font-size: 13px; letter-spacing: 0.5px; opacity: 0.85; }
  .hint b { color: #ffd45e; font-weight: 600; }
  .hint a { color: #4fa8ff; text-decoration: none; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="phone"><iframe src="/game/index.html" allow="autoplay; fullscreen"></iframe></div>
    <div class="hint">M2 灰盒 3D 舞台 · 点 <b>使用门票开始</b> → 选一个箱子 → 点其他箱子开箱 · <a href="/game/index.html" target="_blank">全屏打开</a></div>
  </div>
</body>
</html>`;
}

function safeResolve(urlPath) {
    let pathname;
    try {
        pathname = decodeURIComponent(urlPath.split('?')[0]);
    } catch (error) {
        return null;
    }
    if (!pathname.startsWith('/game/')) return null;
    const relative = pathname.slice('/game/'.length);
    if (!relative || relative.indexOf('\0') !== -1) return null;
    if (relative.split('/').some((seg) => seg === '..')) return null;
    const absolute = path.resolve(BUILD, relative);
    if (absolute !== BUILD && !absolute.startsWith(BUILD + path.sep)) return null;
    return absolute;
}

const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
    }

    const urlPath = req.url || '/';
    if (urlPath === '/' || urlPath === '/play' || urlPath === '/play/') {
        const html = playPage();
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(req.method === 'HEAD' ? undefined : html);
        return;
    }

    const filePath = safeResolve(urlPath);
    if (!filePath) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Forbidden');
        return;
    }

    fs.stat(filePath, (statError, stat) => {
        if (statError || !stat.isFile()) {
            res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
            res.end('Not Found');
            return;
        }
        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': 'no-store'
        });
        if (req.method === 'HEAD') {
            res.end();
            return;
        }
        fs.createReadStream(filePath).on('error', () => {
            if (!res.headersSent) res.writeHead(500);
            res.end();
        }).pipe(res);
    });
});

server.on('error', (error) => {
    if (error.code === 'EADDRINUSE') {
        console.error('端口 ' + PORT + ' 已被占用，请改用其他端口：PORT=3011 node tools/preview-server.js');
    } else {
        console.error(error);
    }
    process.exit(1);
});

if (!fs.existsSync(path.join(BUILD, 'index.html'))) {
    console.error('未找到构建产物：' + BUILD + '，请先用 Cocos CLI 构建 web-mobile。');
    process.exit(1);
}

server.listen(PORT, HOST, () => {
    console.log('3D 试玩地址：http://' + HOST + ':' + PORT + '/');
    console.log('按 Ctrl+C 停止服务器。');
});

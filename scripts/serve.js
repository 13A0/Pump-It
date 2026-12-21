import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
const root = process.cwd();
const publicFolders = new Set([
  "assets",
  "img",
  "data",
  "scripts",
  "styles",
  "ui",
]);

const contentTypes = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".ttf": "font/ttf",
};

async function serve(req, res) {
  try {
    const file = path.resolve(
      root,
      "." + decodeURIComponent(new URL(req.url, "http://localhost").pathname),
    );
    const target = file === root ? path.join(root, "index.html") : file;
    const relative = path.relative(root, target);
    const folder = relative.split(path.sep)[0];
    const type = contentTypes[path.extname(target).toLowerCase()];
    if (!type || (relative !== "index.html" && !publicFolders.has(folder))) {
      throw Error("Unknown game file");
    }
    res.setHeader("Content-Type", type);
    res.end(await readFile(target));
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

http
  .createServer(serve)
  .listen(5173, "127.0.0.1", () =>
    console.log("Pump It! http://127.0.0.1:5173"),
  );

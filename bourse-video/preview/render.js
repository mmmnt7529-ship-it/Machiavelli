// Renders preview/stage.html frame by frame (deterministic) into an MP4.
// usage: node render.js [workers=3] [fps=30]
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const HERE = __dirname;
const TL = JSON.parse(fs.readFileSync(path.join(HERE, "..", "timeline.json"), "utf8"));
const WORKERS = parseInt(process.argv[2] || "3", 10);
const FPS = parseInt(process.argv[3] || String(TL.fps), 10);
const TOTAL = Math.round(TL.duration * FPS);
const OUT = path.join(HERE, "out"); fs.mkdirSync(OUT, { recursive: true });

async function renderChunk(k, f0, f1) {
  const browser = await chromium.launch({ args: ["--allow-file-access-from-files", "--disable-web-security", "--font-render-hinting=none"] });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.addInitScript((tl) => { window.TIMELINE = tl; }, TL);
  await page.goto("file://" + path.join(HERE, "stage.html"));
  await page.evaluate(() => window.stageReady);
  const file = path.join(OUT, `chunk_${k}.mp4`);
  const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), file], { stdio: ["pipe", "inherit", "inherit"] });
  for (let f = f0; f < f1; f++) {
    await page.evaluate((t) => window.renderFrame(t), f / FPS);
    const buf = await page.screenshot({ type: "jpeg", quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    if ((f - f0) % 150 === 0) console.log(`worker ${k}: frame ${f - f0}/${f1 - f0}`);
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  await browser.close();
  return file;
}

(async () => {
  const t0 = Date.now();
  const per = Math.ceil(TOTAL / WORKERS);
  const jobs = [];
  for (let k = 0; k < WORKERS; k++) jobs.push(renderChunk(k, k * per, Math.min(TOTAL, (k + 1) * per)));
  const files = await Promise.all(jobs);
  const list = path.join(OUT, "list.txt");
  fs.writeFileSync(list, files.map((f) => `file '${f}'`).join("\n"));
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", path.join(OUT, "video_silent.mp4")]);
  console.log(`rendered ${TOTAL} frames in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
})();

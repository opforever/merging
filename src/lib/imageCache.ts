import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import https from 'node:https';

export function urlToLocalFilename(remoteUrl: string): string {
  const hash = crypto.createHash('sha256').update(remoteUrl).digest('hex').slice(0, 20);
  const cleanPath = remoteUrl.split('?')[0].split('#')[0];
  const extMatch = cleanPath.match(/\.(jpg|jpeg|png|webp|gif|svg)$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
  return `${hash}.${ext}`;
}

function downloadFile(url: string, destPath: string, timeoutMs = 25000): Promise<void> {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https://') ? https : http;
    const req = client.get(
      url,
      {
        timeout: timeoutMs,
        headers: {
          'User-Agent': 'StudyPlusPlus-BookBuilder/1.0',
        },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          downloadFile(res.headers.location, destPath, timeoutMs).then(resolve, reject);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode} for ${url}`));
          return;
        }
        const tmpPath = `${destPath}.tmp-${process.pid}-${Math.random().toString(36).slice(2, 7)}`;
        const out = fs.createWriteStream(tmpPath);
        let bytes = 0;
        res.on('data', (chunk: Buffer) => {
          bytes += chunk.length;
        });
        res.pipe(out);
        out.on('finish', () => {
          out.close(() => {
            if (bytes === 0) {
              fs.rmSync(tmpPath, { force: true });
              reject(new Error(`Zero-byte image from ${url}`));
              return;
            }
            fs.renameSync(tmpPath, destPath);
            resolve();
          });
        });
        out.on('error', (err) => {
          fs.rmSync(tmpPath, { force: true });
          reject(err);
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout downloading ${url}`));
    });
    req.on('error', reject);
  });
}

async function downloadWithRetries(url: string, destPath: string, retries = 4): Promise<boolean> {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await downloadFile(url, destPath);
      return true;
    } catch {
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }
  return false;
}

export interface ImageCacheReport {
  total: number;
  alreadyCached: number;
  downloaded: number;
  failed: string[];
}

export async function ensureImagesDownloaded(
  urls: string[],
  imagesDir: string,
  concurrency = 14
): Promise<ImageCacheReport> {
  fs.mkdirSync(imagesDir, { recursive: true });
  const uniqueUrls = [...new Set(urls.filter(Boolean))];
  const toDownload: { url: string; dest: string }[] = [];
  let alreadyCached = 0;

  for (const url of uniqueUrls) {
    const filename = urlToLocalFilename(url);
    const dest = path.join(imagesDir, filename);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
      alreadyCached++;
    } else {
      toDownload.push({ url, dest });
    }
  }

  let downloaded = 0;
  const failed: string[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < toDownload.length) {
      const idx = cursor++;
      const item = toDownload[idx];
      const ok = await downloadWithRetries(item.url, item.dest);
      if (ok) downloaded++;
      else failed.push(item.url);
    }
  }

  const workers = Array.from(
    { length: Math.min(concurrency, toDownload.length) },
    () => worker()
  );
  await Promise.all(workers);

  return {
    total: uniqueUrls.length,
    alreadyCached,
    downloaded,
    failed,
  };
}

// Интернэтгүй ангид: `npm run build` хийсэн dist/ хавтсыг нэмэлт сангүйгээр серверлэнэ.
// Ажиллуулах: node serve.mjs   (порт өөрчлөх: node serve.mjs 8080)
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, normalize, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(fileURLToPath(new URL('./dist', import.meta.url)))
const port = Number(process.argv[2]) || 4173
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.json': 'application/json',
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    let p = normalize(join(root, decodeURIComponent(url.pathname)))
    if (!p.startsWith(root)) throw new Error('forbidden')
    if ((await stat(p).catch(() => null))?.isDirectory()) p = join(p, 'index.html')
    const body = await readFile(p)
    res.writeHead(200, { 'Content-Type': types[extname(p)] ?? 'application/octet-stream' })
    res.end(body)
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end('Олдсонгүй')
  }
}).listen(port, () => {
  console.log(`Илтгэл бэлэн: http://localhost:${port}/`)
  console.log('Зогсоох: Ctrl+C')
})

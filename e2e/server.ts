import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join } from 'node:path'

const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}

/** Poslužuje izgrađenu aplikaciju kao GitHub Pages, uz mogućnost "nove objave" usred testa. */
export async function serveApp(root: string) {
  const state = { root, swSuffix: '' }
  const server = createServer(async (request, response) => {
    const path = new URL(request.url!, 'http://x').pathname.replace('/planer-2027/', '') || 'index.html'
    try {
      const body = await readFile(join(state.root, path))
      response.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'text/plain', 'cache-control': 'no-store' })
      response.end(path === 'sw.js' ? body + state.swSuffix : body)
    } catch {
      response.writeHead(404).end()
    }
  })
  await new Promise<void>((resolve) => server.listen(0, resolve))
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}/planer-2027/`,
    /** Od sada poslužuje drugu mapu ili istu aplikaciju s promijenjenim sw.js. */
    publish: (next: Partial<typeof state>) => Object.assign(state, next),
    close: () => { server.closeAllConnections(); server.close() },
  }
}

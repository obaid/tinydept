import { createServer } from 'node:http'
import { once } from 'node:events'

// Bind the actual socket before deriving the local Host and cookie policy.
// Two projects starting together must never probe and reuse the same port.
export async function localListener(preferred = 4173) {
  let handler = (_req, res) => res.writeHead(503, { 'Cache-Control': 'no-store' }).end()
  const server = createServer((req, res) => handler(req, res))
  async function bind(port) {
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
  }
  try {
    await bind(preferred)
  } catch (error) {
    if (error.code !== 'EADDRINUSE') throw error
    await bind(0)
  }
  return {
    port: server.address().port,
    serve(app) {
      handler = app
      return server
    },
    server,
  }
}

// No network interface outside loopback. The parent independently checks
// every destination before opening an outbound connection.
import http from 'node:http'
import net from 'node:net'
import { createInterface } from 'node:readline'
import { once } from 'node:events'
const sockets = new Map()
let seq = 0
function send(frame) {
  if (!process.stdout.write(JSON.stringify(frame) + '\n')) {
    for (const s of sockets.values()) s.pause()
  }
}
process.stdout.on('drain', () => {
  for (const s of sockets.values()) s.resume()
})
function bridge(socket, destination, head) {
  const id = ++seq
  sockets.set(id, socket)
  socket.on('error', () => socket.destroy())
  socket.on('close', () => {
    sockets.delete(id)
    send({ id, end: true })
  })
  socket.on('data', (chunk) => send({ id, data: chunk.toString('base64') }))
  send({ id, destination })
  if (head?.length) send({ id, data: head.toString('base64') })
}
const proxy = http.createServer((req, res) => res.writeHead(403).end())
proxy.on('connect', (req, socket, head) => {
  if (!/^[a-z0-9.-]+:443$/.test(req.url)) return socket.destroy()
  bridge(socket, req.url, head)
})
const mcp = net.createServer((socket) => bridge(socket, 'mcp'))
for (const [server, port] of [
  [proxy, 8760],
  [mcp, 8761],
]) {
  server.listen(port, '127.0.0.1')
  await once(server, 'listening')
}
const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const { id, open, data, end } = JSON.parse(line)
  const socket = sockets.get(id)
  if (!socket) return
  if (open) socket.write('HTTP/1.1 200 Connection Established\r\n\r\n')
  if (data) socket.write(Buffer.from(data, 'base64'))
  if (end) socket.end()
})
lines.once('close', () => process.exit())
setTimeout(() => process.exit(1), 33 * 60 * 1000).unref()
send({ ready: true })

import { WebSocketServer } from 'ws'
import { randomUUID } from 'node:crypto'

// RFB 3.8 for the embedded noVNC client. The framebuffer is one Playwright
// viewport. There is no system display, shell, clipboard, or listening VNC port.
const version = Buffer.from('RFB 003.008\n')
const keys = new Map([
  [0xff08, 'Backspace'],
  [0xff09, 'Tab'],
  [0xff0d, 'Enter'],
  [0xff1b, 'Escape'],
  [0xffff, 'Delete'],
  [0xff50, 'Home'],
  [0xff51, 'ArrowLeft'],
  [0xff52, 'ArrowUp'],
  [0xff53, 'ArrowRight'],
  [0xff54, 'ArrowDown'],
  [0xff55, 'PageUp'],
  [0xff56, 'PageDown'],
  [0xff57, 'End'],
  [0xffe1, 'Shift'],
  [0xffe2, 'Shift'],
])
function key(symbol) {
  if (keys.has(symbol)) return keys.get(symbol)
  const code = symbol >= 0x1000000 ? symbol - 0x1000000 : symbol
  if (
    code >= 32 &&
    (code <= 255 || symbol >= 0x1000000) &&
    code <= 0x10ffff &&
    !(code >= 0xd800 && code <= 0xdfff)
  )
    return String.fromCodePoint(code)
}
function init(width, height) {
  const name = Buffer.from('Tiny Dept. browser')
  const b = Buffer.alloc(24)
  b.writeUInt16BE(width)
  b.writeUInt16BE(height, 2)
  b.set([32, 24, 0, 1, 0, 255, 0, 255, 0, 255, 16, 8, 0], 4)
  b.writeUInt32BE(name.length, 20)
  return Buffer.concat([b, name])
}
export function attachRfb(socket, peer, room) {
  const { width, height } = room.viewport
  let state = 0,
    buffer = Buffer.alloc(0),
    requested = false,
    jpeg = false,
    sent,
    count = 0
  const interval = setInterval(() => {
    count = 0
  }, 1000).unref()
  socket.once('close', () => clearInterval(interval))
  socket.on('error', () => socket.terminate())
  const send = (data) => {
    if (socket.readyState === 1) socket.send(data)
  }
  // Coalesce changed frames until the client asks for another update.
  peer.update = () => {
    if (!peer.alive()) return socket.terminate()
    if (socket.bufferedAmount > 2048 * 1024) return socket.terminate()
    if (!requested || !room.frame || sent === room.frame || !jpeg) return
    const rect = Buffer.alloc(16)
    rect[3] = 1
    rect.writeUInt16BE(width, 8)
    rect.writeUInt16BE(height, 10)
    rect.writeUInt32BE(21, 12) // JPEG rectangle
    requested = false
    sent = room.frame
    send(Buffer.concat([rect, sent]))
  }
  send(version)
  socket.on('message', (chunk, binary) => {
    if (!binary || buffer.length + chunk.length > 8192) return socket.terminate()
    buffer = Buffer.concat([buffer, chunk])
    while (buffer.length) {
      const type = buffer[0]
      let length = [12, 1, 1][state]
      if (state === 3) {
        if (type === 2 && buffer.length < 4) return
        length =
          type === 0
            ? 20
            : type === 2
              ? 4 + buffer.readUInt16BE(2) * 4
              : type === 3
                ? 10
                : type === 4
                  ? 8
                  : type === 5
                    ? 6
                    : 0
      }
      if (!length || length > 4096) return socket.terminate()
      if (buffer.length < length) return
      if (++count > 600) return socket.terminate()
      const b = buffer.subarray(0, length)
      buffer = buffer.subarray(length)
      if (state === 0) {
        if (!b.equals(version)) return socket.terminate()
        send(Buffer.from([1, 1])) // Authentication already completed by the HTTPS upgrade.
        state++
      } else if (state === 1) {
        if (type !== 1) return socket.terminate()
        send(Buffer.alloc(4))
        state++
      } else if (state === 2) {
        send(init(width, height))
        state++
      } else if (type === 2) {
        for (let i = 4; i < b.length; i += 4) if (b.readInt32BE(i) === 21) jpeg = true
      } else if (type === 3) {
        if (!b[1]) sent = null
        requested = true
        peer.update()
      } else if (type === 4) {
        const name = key(b.readUInt32BE(4))
        if (name) room.input(peer, { key: name, down: !!b[1] })
      } else if (type === 5) {
        const x = b.readUInt16BE(2),
          y = b.readUInt16BE(4)
        if (x < width && y < height) room.input(peer, { x, y, mask: b[1] })
      }
    }
  })
}

const tickets = new Map()
export function ticket(room, actor) {
  if (!room.viewport || room.ended || room.peers.size >= 8)
    throw Error('Browser unavailable or at capacity.')
  if ([...tickets.values()].filter((t) => t.actor === actor).length >= 12)
    throw Error('Too many pending connections.')
  if (tickets.size >= 128) throw Error('Too many connection requests.')
  const protocol = 'tinydept.' + randomUUID()
  const peer = randomUUID()
  tickets.set(protocol, { room, actor, peer })
  setTimeout(() => tickets.delete(protocol), 15000).unref()
  return { protocol, peer }
}
export function installBrowserSockets(server, authorize) {
  const ws = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 8192 })
  server.on('upgrade', (req, socket, head) => {
    const protocol = req.headers['sec-websocket-protocol']
    const t = tickets.get(protocol)
    if (
      req.url !== '/api/browser/watch' ||
      !t ||
      !authorize(req, t.actor) ||
      !t.room.viewport ||
      t.room.signal.aborted ||
      t.room.ended ||
      t.room.peers.size >= 8
    )
      return socket.destroy()
    tickets.delete(protocol)
    ws.handleUpgrade(req, socket, head, (client) => {
      const peer = { id: t.peer, actor: t.actor, socket: client }
      const alive = () =>
        client.readyState === 1 && authorize(req, t.actor) && !t.room.closing && !t.room.signal.aborted
      let pong = true
      const heartbeat = setInterval(() => {
        if (!pong || !alive()) return client.terminate()
        pong = false
        client.ping()
      }, 5000).unref()
      client.on('pong', () => {
        pong = true
      })
      client.on('close', () => {
        clearInterval(heartbeat)
        t.room.leave(peer)
      })
      peer.alive = alive
      t.room.peers.add(peer)
      attachRfb(client, peer, t.room)
    })
  })
}

import { editableAreas } from './preview-browser.js'
import { randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { ticket } from './browser-rfb.js'

const rooms = new Map()
export function roomsFor(run) {
  return [...rooms.values()].filter((room) => room.run === run.id).map((room) => room.status())
}
export function hasReview(run) {
  return [...rooms.values()].some((room) => room.run === run.id && room.guided)
}

export class BrowserRoom {
  constructor({ run, name, step, guided = false, pause = false, log, signal }) {
    this.id = randomUUID()
    this.run = run
    this.step = step
    this.name = name
    this.guided = guided
    this.pause = pause
    this.log = log
    this.peers = new Set()
    this.phase = guided ? 'planning' : 'opening'
    this.abort = new AbortController()
    this.signal = AbortSignal.any([signal, this.abort.signal, AbortSignal.timeout(12 * 60000)])
    this.queue = Promise.resolve()
    this.inputs = 0
    this.held = new Set()
    this.notes = []
    this.events = []
    rooms.set(this.id, this)
  }
  status() {
    const { id, name, step, guided, phase, index, total, label, expires, viewport, started } = this
    return {
      id,
      name,
      step,
      guided,
      phase,
      index,
      total,
      label,
      expires,
      viewport,
      started,
      controller: this.controller?.actor.name,
      assisted: this.assisted,
      events: this.events.slice(-6),
    }
  }
  event(text) {
    this.events.push({ at: Date.now(), text })
    this.log(text)
  }
  async open(page, viewport, path) {
    this.page = page
    this.viewport = viewport
    this.started = Date.now()
    this.phase = 'opening'
    await page.screencast.start({
      path,
      size: viewport,
      quality: 82,
      fps: 12,
      onFrame: ({ data }) => {
        if (this.frame?.equals(data)) return
        this.frame = data
        for (const peer of this.peers) peer.update?.()
      },
    })
  }
  leave(peer) {
    this.peers.delete(peer)
    if (this.request === peer) this.request = null
    if (this.controller === peer && !this.closing) this.release('disconnected')
  }
  release(reason, note) {
    const peer = this.controller
    this.controller = null
    this.phase = 'returning'
    this.expires = undefined
    this.note = note
    this.event(peer.actor.name + ' ' + reason + ' · returning control to ' + this.name)
  }
  async perform(event) {
    const page = this.page
    if (event.key) {
      if (event.key.codePointAt(0) > 126)
        return event.down ? page.keyboard.insertText(event.key) : undefined
      if (event.down) {
        this.held.add(event.key)
        await page.keyboard.down(event.key)
      } else if (this.held.delete(event.key)) await page.keyboard.up(event.key)
      return
    }
    await page.mouse.move(event.x, event.y)
    const down = !!(event.mask & 1)
    if (down !== !!this.down) {
      this.down = down
      if (down) await page.mouse.down()
      else await page.mouse.up()
    }
    if (event.mask & 120)
      await page.mouse.wheel(
        event.mask & 32 ? -100 : event.mask & 64 ? 100 : 0,
        event.mask & 8 ? -100 : event.mask & 16 ? 100 : 0,
      )
  }
  input(peer, event) {
    if (this.controller !== peer || !peer.alive() || this.signal.aborted) return
    // Bound bursts from touch keyboards while retaining a full paste.
    if (this.inputs >= 544) {
      peer.socket.terminate()
      return
    }
    this.inputs++
    this.queue = this.queue
      .then(async () => {
        if (this.controller !== peer || !peer.alive()) return
        await this.perform(event)
      })
      .catch(() => {})
      .finally(() => this.inputs--)
  }
  async checkpoint(index, lines) {
    this.signal.throwIfAborted()
    this.index = index
    this.total = lines.length
    // Show the operation but never mirror text entered into a field.
    this.label =
      index === lines.length ? 'Finishing check' : lines[index].replace(/^(fill|value) .+/, '$1 field')
    const hold = this.guided && this.pause && index === Math.min(2, lines.length)
    const ready = this.guided && index === 0
    this.phase = ready ? 'ready' : hold ? 'waiting' : 'working'
    const until = Date.now() + (ready || hold ? 300000 : this.guided ? 1800 : 650)
    if (ready || hold) this.expires = until
    while (true) {
      this.signal.throwIfAborted()
      if (this.request && !this.controller) {
        if (!this.request.alive()) {
          this.request = null
          continue
        }
        this.controller = this.request
        this.request = null
        this.assisted = true
        this.phase = 'human'
        this.expires = Date.now() + 180000
        this.event(
          this.controller.actor.name +
            ' took control before ' +
            (index === lines.length ? 'the final capture' : 'step ' + (index + 1)),
        )
      }
      if (this.controller && Date.now() >= this.expires) this.release('timed out')
      if (this.phase === 'returning') {
        await this.queue
        if (this.down) await this.page.mouse.up()
        this.down = false
        for (const k of this.held) await this.page.keyboard.up(k)
        this.held.clear()
        if (this.note && this.notes.length < 12) this.notes.push(this.note)
        this.note = ''
        this.event(this.name + ' resumed the same browser')
        break
      }
      if (!this.controller && (this.advance || Date.now() >= until)) {
        if (ready && !this.advance) throw Error('No one started the walkthrough in time.')
        break
      }
      await delay(90, undefined, { signal: this.signal })
    }
    this.advance = false
    this.expires = undefined
    this.phase = index === lines.length ? 'finishing' : 'working'
  }
  closeScreen() {
    this.closing = true
    this.viewport = undefined
    this.phase = 'reviewing'
    this.expires = undefined
    this.frame = null
    for (const peer of this.peers) peer.socket.close(1000)
    this.peers.clear()
    this.controller = null
    this.request = null
  }
  finish() {
    this.ended = true
    rooms.delete(this.id)
    this.closeScreen()
  }
}

export function roomAction(r, actor, body) {
  const room = rooms.get(body.room)
  if (
    !room ||
    room.run !== r.id ||
    room.signal.aborted ||
    actor.control ||
    !['admin', 'operator'].includes(actor.role)
  )
    throw Error('This browser session has ended.')
  const { action } = body
  if (action === 'connect') return ticket(room, actor)
  if (action === 'end-session' && room.guided && !room.controller && !room.request) {
    room.abort.abort()
    return {}
  }
  const peer = [...room.peers].find((p) => p.id === body.peer && p.actor === actor && p.alive())
  if (!peer) throw Error('Reconnect to the browser first.')
  if (action === 'begin' && ['ready', 'waiting'].includes(room.phase) && !room.request) {
    room.advance = true
  } else if (
    action === 'take' &&
    !room.request &&
    !room.controller &&
    ['working', 'waiting'].includes(room.phase)
  ) {
    room.request = peer
  } else if (action === 'return' && room.controller === peer) {
    if (body.note != null && (typeof body.note !== 'string' || body.note.length > 800))
      throw Error('Use a shorter note.')
    room.release('handed back control', room.guided ? body.note?.trim() : '')
  } else throw Error('The browser is already in use or control has changed.')
  return describe(room, peer)
}
function describe(room, peer) {
  return { ...room.status(), mine: room.controller === peer, requested: room.request === peer }
}
export async function roomInfo(r, actor, id, client) {
  const room = rooms.get(id)
  if (!room || room.run !== r.id) return null
  const peer = [...room.peers].find((p) => p.id === client && p.actor === actor)
  if (!peer) return room.status()
  const areas = room.controller === peer && room.page ? await editableAreas(room.page) : undefined
  return { ...describe(room, peer), areas: room.controller === peer ? areas : undefined }
}

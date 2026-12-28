// Runs inside the private network and PID namespaces. One request from the
// parent creates one reverse connection to a read-only Unix socket, never
// a host TCP listener. The app has no access to the parent's stdin/stdout.
const net = require('node:net')
const { spawn } = require('node:child_process')
const app = spawn('sh', ['-c', process.argv[2]], { stdio: ['ignore', 2, 2] })
app.on('exit', (code) => process.exit(code || 1))
const connect = () => net.connect(Number(process.env.PORT), '127.0.0.1')
function ready() {
  const probe = connect()
  probe.once('error', () => setTimeout(ready, 150))
  probe.once('connect', () => {
    probe.destroy()
    process.stdout.write('ready\n')
    process.stdin.on('data', (requests) => {
      for (const _ of requests) {
        const socket = net.connect('/gateway/control')
        const backend = connect()
        for (const [a, b] of [
          [socket, backend],
          [backend, socket],
        ]) {
          a.on('error', () => a.destroy())
          a.on('close', () => b.destroy())
          a.pipe(b)
        }
      }
    })
  })
}
process.stdin.on('end', () => process.exit())
ready()

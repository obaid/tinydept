// The supervisor starts this entry in a fresh process for each installed build.
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'

process.umask(0o077)
process.once('disconnect', () => process.kill(process.pid, 'SIGTERM'))
const { server, project } = await import(pathToFileURL(join(process.argv[2], 'server/index.js')))
if (!server.listening) await once(server, 'listening')
process.send({
  type: 'ready',
  port: server.address().port,
  project: { branch: project.branch, head: project.head, github: project.github, login: project.login },
})
process.channel?.unref()

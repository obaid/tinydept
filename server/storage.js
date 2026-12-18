import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { upgrade } from './schema.js'
import { finishDiscussion } from './inbox.js'

// One scheduler owns the database. Fail fast if another process holds it.
export function storage(home) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(home, 'foundry.sqlite'))
  db.exec(`PRAGMA locking_mode=EXCLUSIVE;
 PRAGMA synchronous=FULL;
 BEGIN EXCLUSIVE;
 CREATE TABLE IF NOT EXISTS factories(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, factory TEXT NOT NULL, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS resources(id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL);
 DELETE FROM runs WHERE factory IN (SELECT id FROM factories WHERE json_extract(data,'$.demo')=1);
 DELETE FROM factories WHERE json_extract(data,'$.demo')=1;
 CREATE INDEX IF NOT EXISTS by_factory ON runs(factory);
 COMMIT;`)
  const put = db.prepare('INSERT OR REPLACE INTO factories(id,data) VALUES(?,?)')
  const saveRun = db.prepare('INSERT OR REPLACE INTO runs VALUES(?,?,?)')
  const load = db.prepare('SELECT data FROM runs WHERE factory=?')
  const factories = db
    .prepare('SELECT data FROM factories')
    .all()
    .map((row) => {
      const f = JSON.parse(row.data)
      f.runs = load.all(f.id).map((row) => JSON.parse(row.data))
      f.workspace ||= 'default'
      f.config = upgrade(f.config)
      for (const r of f.runs) {
        if (r.shipping) {
          delete r.shipping
          r.shipError = 'Publication interrupted. Check GitHub before retrying.'
        }
        r.config = upgrade(r.config)
        r.workspace ||= f.workspace
      }
      f.runs.sort((a, b) => b.created - a.created)
      return f
    })
  function save(f, r) {
    f.revision = randomUUID()
    const { runs, ...data } = f
    db.exec('BEGIN IMMEDIATE')
    try {
      put.run(f.id, JSON.stringify(data))
      for (const item of [r].flat()) if (item) saveRun.run(item.id, f.id, JSON.stringify(item))
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      console.error('Persistence failure. Runner shutting down.', e)
      process.exit(1)
    }
  }
  const resources = new Map(
    db
      .prepare('SELECT data FROM resources')
      .all()
      .map((row) => {
        const x = JSON.parse(row.data)
        return [x.id, x]
      }),
  )
  function store(item) {
    db.prepare('INSERT OR REPLACE INTO resources VALUES(?,?,?)').run(
      item.id,
      item.type,
      JSON.stringify(item),
    )
    resources.set(item.id, item)
    return item
  }
  function remove(id) {
    db.prepare('DELETE FROM resources WHERE id=?').run(id)
    resources.delete(id)
  }
  if (!resources.has('default')) store({ id: 'default', type: 'workspace', name: 'Personal' })
  const all = (type) => Array.from(resources.values()).filter((x) => x.type === type)
  for (const f of factories)
    for (const r of f.runs)
      if (r.asking) {
        finishDiscussion(r, { error: 'Follow-up interrupted by restart. Ask again to retry.' })
        save(f, r)
      } else if (r.status === 'Running') {
        r.status = 'Failed'
        r.error = 'Runner interrupted. Review the checkout before retrying this stage.'
        delete r.activeSteps
        r.progress = null
        r.started = null
        save(f, r)
      }
  return { factories, save, all, store, remove, resources }
}

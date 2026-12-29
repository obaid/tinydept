import { recover } from './recovery.js'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { upgrade } from './schema.js'
import { finishDiscussion } from './inbox.js'

// One scheduler owns the database. Fail fast if another process holds it.
export function storage(home, onSave) {
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(home, 'foundry.sqlite'))
  db.exec(`PRAGMA locking_mode=EXCLUSIVE;
 PRAGMA synchronous=FULL;
 BEGIN EXCLUSIVE;
 CREATE TABLE IF NOT EXISTS factories(id TEXT PRIMARY KEY, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS runs(id TEXT PRIMARY KEY, factory TEXT NOT NULL, data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS reference_pages(id TEXT, page INTEGER, data BLOB, content TEXT, PRIMARY KEY(id,page));
 CREATE TABLE IF NOT EXISTS resources(id TEXT PRIMARY KEY, type TEXT NOT NULL, data TEXT NOT NULL);
 DELETE FROM runs WHERE factory IN (SELECT id FROM factories WHERE json_extract(data,'$.demo')=1);
 DELETE FROM factories WHERE json_extract(data,'$.demo')=1;
 CREATE INDEX IF NOT EXISTS by_factory ON runs(factory);
 COMMIT;`)
  const put = db.prepare(
    'INSERT INTO factories(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
  )
  const saveRun = db.prepare('INSERT OR REPLACE INTO runs VALUES(?,?,?)')
  const load = db.prepare('SELECT data FROM runs WHERE factory=?')
  const factories = db
    .prepare('SELECT data FROM factories ORDER BY rowid')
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
      // Batch runs can share a millisecond. Keep the newest run first for
      // the dashboard and for "logs" with no explicit run number.
      f.runs.sort((a, b) => b.created - a.created || b.number - a.number)
      return f
    })
  const addPage = db.prepare('INSERT INTO reference_pages VALUES(?,?,?,?)')
  const getPage = db.prepare('SELECT data,content FROM reference_pages WHERE id=? AND page=?')
  function reference(id, page) {
    return getPage.get(id, page)
  }
  function save(f, r, uploads = []) {
    f.revision = randomUUID()
    const { runs, ...data } = f
    db.exec('BEGIN IMMEDIATE')
    try {
      put.run(f.id, JSON.stringify(data))
      for (const item of [r].flat()) if (item) saveRun.run(item.id, f.id, JSON.stringify(item))
      for (const { meta, data, pages } of uploads) {
        addPage.run(meta.id, 0, data, null)
        pages.forEach(({ image, text }, i) => addPage.run(meta.id, i + 1, image ?? null, text ?? null))
      }
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      console.error('Persistence failure. Runner shutting down.', e)
      process.exit(1)
    }
    onSave?.(f)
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
        if (!recover(r, 'restart')) {
          r.status = 'Failed'
          r.error =
            'Runner interrupted. Review the checkout and external actions before retrying this stage.'
        }
        if (r.started) r.elapsed += Math.max(r.started, r.activity?.at(-2)?.at || 0) - r.started
        delete r.activeSteps
        r.progress = null
        r.started = null
        save(f, r)
      }
  return { factories, save, reference, all, store, remove, resources }
}

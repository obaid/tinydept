import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pack, stageRelease } from './stage.mjs'

const output = resolve(process.argv[2] || 'release')
mkdirSync(output, { recursive: true })
const dir = mkdtempSync(join(tmpdir(), 'tinydept-release-'))
try {
  const { cwd } = stageRelease(dir)
  console.log(pack(cwd, output))
} finally {
  rmSync(dir, { recursive: true, force: true })
}

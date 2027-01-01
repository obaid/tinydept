import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'

export async function exportSnapshot(repo, tree, stream, signal) {
  if (!/^[a-f0-9]{40,64}$/.test(tree)) throw Error('Invalid Git snapshot.')
  // Export only committed/staged Git objects. Never bind-mount a project, home or Docker socket.
  const archive = spawn(
    'git',
    [
      '-C',
      repo,
      '-c',
      'core.hooksPath=/dev/null',
      'archive',
      '--format=tar',
      tree,
      '--',
      '.',
      // Git's glob pathspec matches the directory entry and its contents separately.
      ...[
        '.env*',
        '.factory',
        '.tinydept',
        '.npmrc',
        '.netrc',
        '*.pem',
        '*.key',
        '.git-credentials',
        '.ssh',
        '.aws',
        '.mola',
        '.claude',
        '.codex',
        '.pypirc',
        '*.p12',
        '*.pfx',
        'id_ed25519',
        'id_rsa',
      ].flatMap((s) => [':(exclude,glob,icase)**/' + s, ':(exclude,glob,icase)**/' + s + '/**']),
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], signal },
  )

  const [[exit]] = await Promise.all([
    once(archive, 'close'),
    pipeline(archive.stdout, stream, { signal }),
  ])
  if (exit !== 0) throw Error('Could not export the Git snapshot.')
}

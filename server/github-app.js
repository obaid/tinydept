import { sign } from 'node:crypto'

// Mint an installation token scoped to this repository. Only the App ID and
// PEM live in the OS vault. Neither token nor signing key enters run state.
const cached = new WeakMap()
export async function installation(f, keys, request = fetch) {
  const previous = cached.get(f)
  if (
    previous?.expires > Date.now() &&
    previous.link === f.integrations?.GitHub &&
    previous.repo === f.github &&
    previous.id === keys.appId &&
    request === fetch
  )
    return previous.value
  if (!/^[\w.-]+\/[\w.-]+$/.test(f.github)) throw Error('Check the GitHub origin.')
  try {
    const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url')
    const now = Math.floor(Date.now() / 1000)
    const message =
      encode({ alg: 'RS256', typ: 'JWT' }) +
      '.' +
      encode({ iat: now - 60, exp: now + 480, iss: keys.appId })
    const jwt = message + '.' + sign('RSA-SHA256', Buffer.from(message), keys.pem).toString('base64url')
    async function api(path, body) {
      const response = await request('https://api.github.com/' + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: 'Bearer ' + jwt,
          Accept: 'application/vnd.github+json',
          'Content-Type': 'application/json',
        },
        body: body && JSON.stringify(body),
      })
      if (!response.ok) throw Error()
      return response.json()
    }
    const info = await api('repos/' + f.github + '/installation')
    if (!Number.isSafeInteger(info.id) || !info.app_slug) throw Error()
    const { token, expires_at } = await api('app/installations/' + info.id + '/access_tokens', {
      repositories: [f.github.split('/')[1]],
      permissions: { issues: 'write' },
    })
    if (!token || !Date.parse(expires_at)) throw Error()
    const value = {
      token,
      app: { id: 'installation-' + info.id + '@' + f.github, name: info.app_slug + '[bot]' },
    }
    if (request === fetch && f.integrations?.GitHub?.app)
      cached.set(f, {
        repo: f.github,
        link: f.integrations.GitHub,
        id: keys.appId,
        value,
        expires: Date.parse(expires_at) - 120000,
      })
    return value
  } catch {
    throw Error('Verify the GitHub App ID, private key, installation and Issues write permission.')
  }
}

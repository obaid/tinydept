// Preloaded only in the isolated setup-browser server.
const request = globalThis.fetch
globalThis.fetch = (url, options) =>
  url === 'https://registry.npmjs.org/tinydept/latest'
    ? Promise.resolve(
        Response.json({
          name: 'tinydept',
          version: '99.10.0',
          dist: { integrity: 'sha512-' + Buffer.alloc(64).toString('base64') },
        }),
      )
    : request(url, options)

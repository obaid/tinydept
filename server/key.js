import { issueKey } from './auth.js'
const { token, record } = issueKey(...process.argv.slice(2))
console.log(
  'Save this access key privately. It is shown once.\n' +
    token +
    '\n\nAppend this object to your accounts JSON array.\n' +
    JSON.stringify(record),
)

/*
 * The same count (agent-log.ts) for an agent that looks like a browser but
 * signs its requests, as ChatGPT's own browser does. People's browsers send
 * no such header, so they never set this off either.
 */
export { default } from './agent-log.ts'

export const config = {
  path: '/*',
  excludedPath: '/assets/*',
  method: 'GET',
  header: { 'netlify-agent-category': '^browser', 'signature-agent': true },
  onError: 'bypass',
}

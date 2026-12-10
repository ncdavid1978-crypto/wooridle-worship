import { handleApiRequest } from '../server/apiHandler.js'

export default async function handler(req, res) {
  const parsed = new URL(req.url || '/', 'http://localhost')
  const forwardedPath = parsed.searchParams.get('__path')
  if (forwardedPath) {
    parsed.searchParams.delete('__path')
    const qs = parsed.searchParams.toString()
    req.url = `${forwardedPath}${qs ? `?${qs}` : ''}`
  }
  const handled = await handleApiRequest(req, res)
  if (!handled) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: 'Not Found' }))
  }
}

import jwt from 'jsonwebtoken'
import { env } from '../config.js'
export function requireAuth(req, res, next) {
  if (!env.JWT_SECRET) return res.status(503).json({ error: 'Authentication is not configured.' })
  const token = req.header('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'Missing authentication token.' })
  try { req.auth = jwt.verify(token, env.JWT_SECRET); next() } catch { res.status(401).json({ error: 'Invalid authentication token.' }) }
}
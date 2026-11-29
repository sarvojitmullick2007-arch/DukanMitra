import { Router, type Request, type Response, type NextFunction } from 'express'
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { z } from 'zod'
import { env } from '../config.js'
import { prisma } from '../lib/prisma.js'

export const authRouter = Router()

const hits = new Map<string, { count: number; reset: number }>()
function rateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip ?? 'unknown'
  const now = Date.now()
  const entry = hits.get(key)
  if (!entry || entry.reset < now) { hits.set(key, { count: 1, reset: now + 15 * 60 * 1000 }); return next() }
  entry.count += 1
  if (entry.count > 20) return res.status(429).json({ error: 'Too many attempts. Please try again later.' })
  next()
}
authRouter.use(rateLimit)

const credentials = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().trim().min(1).optional(),
  shopName: z.string().trim().min(1).optional(),
})

function sign(userId: string, shopId: string) {
  if (!env.JWT_SECRET) throw new Error('Authentication is not configured.')
  return jwt.sign({ userId, shopId }, env.JWT_SECRET, { expiresIn: '7d' })
}

authRouter.post('/register', async (req, res, next) => {
  try {
    if (!env.JWT_SECRET) return res.status(503).json({ error: 'Authentication is not configured.' })
    const parsed = credentials.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'A valid email and a password of at least 6 characters are required.' })
    const { email, password, name, shopName } = parsed.data
    const existing = await prisma.user.findUnique({ where: { email } })
    if (existing) return res.status(409).json({ error: 'An account with this email already exists.' })
    const passwordHash = await bcrypt.hash(password, 10)
    const user = await prisma.$transaction(async tx => {
      const created = await tx.user.create({ data: { email, passwordHash, name: name || email.split('@')[0] } })
      const shop = await tx.shop.create({ data: { name: shopName || `${created.name}'s Store`, ownerId: created.id } })
      return { ...created, shopId: shop.id }
    })
    const token = sign(user.id, user.shopId)
    res.json({ token, user: { id: user.id, email: user.email, name: user.name }, shopId: user.shopId })
  } catch (error) { next(error) }
})

authRouter.post('/login', async (req, res, next) => {
  try {
    if (!env.JWT_SECRET) return res.status(503).json({ error: 'Authentication is not configured.' })
    const parsed = credentials.pick({ email: true, password: true }).safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Email and password are required.' })
    const { email, password } = parsed.data
    const user = await prisma.user.findUnique({ where: { email }, include: { shops: true } })
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) return res.status(401).json({ error: 'Invalid email or password.' })
    const shop = user.shops[0]
    if (!shop) return res.status(409).json({ error: 'This account has no shop yet.' })
    const token = sign(user.id, shop.id)
    res.json({ token, user: { id: user.id, email: user.email, name: user.name }, shopId: shop.id })
  } catch (error) { next(error) }
})
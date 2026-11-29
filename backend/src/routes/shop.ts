import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'

export const shopRouter = Router()
shopRouter.use(requireAuth)

shopRouter.get('/', async (req, res, next) => {
  try {
    const shop = await prisma.shop.findFirst({ where: { ownerId: req.auth!.userId }, include: { owner: true } })
    if (!shop) return res.status(404).json({ error: 'Shop not found.' })
    res.json({ id: shop.id, name: shop.name, currency: shop.currency, ownerName: shop.owner.name, ownerEmail: shop.owner.email })
  } catch (error) { next(error) }
})

shopRouter.patch('/', async (req, res, next) => {
  try {
    const patch = z.object({ name: z.string().trim().min(1).optional(), currency: z.string().trim().min(1).optional(), ownerName: z.string().trim().min(1).optional() }).safeParse(req.body)
    if (!patch.success) return res.status(400).json({ error: 'Invalid shop update.' })
    const p = patch.data
    const shop = await prisma.shop.update({
      where: { id: req.auth!.shopId },
      data: {
        ...(p.name === undefined ? {} : { name: p.name }),
        ...(p.currency === undefined ? {} : { currency: p.currency }),
        ...(p.ownerName === undefined ? {} : { owner: { update: { name: p.ownerName } } }),
      },
      include: { owner: true },
    })
    res.json({ id: shop.id, name: shop.name, currency: shop.currency, ownerName: shop.owner.name, ownerEmail: shop.owner.email })
  } catch (error) { next(error) }
})
import { Router } from 'express'
import { Prisma, TransactionType } from '@prisma/client'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'

export const productsRouter = Router()
productsRouter.use(requireAuth)

const unitEnum = z.enum(['PIECE', 'PACKET', 'BOTTLE', 'BOX', 'GRAM', 'KILOGRAM', 'MILLILITRE', 'LITRE'])
const createSchema = z.object({
  name: z.string().trim().min(1),
  brand: z.string().trim().optional(),
  variant: z.string().trim().optional(),
  baseUnit: unitEnum,
  sellingPrice: z.number().nonnegative().optional(),
  purchaseCost: z.number().nonnegative().optional(),
  lowStockThreshold: z.number().nonnegative().default(0),
  quantityBase: z.number().nonnegative().default(0),
})
const dec = (n: number) => new Prisma.Decimal(n)

productsRouter.get('/', async (req, res, next) => {
  try {
    const products = await prisma.product.findMany({
      where: { shopId: req.auth!.shopId },
      include: { inventory: true },
      orderBy: { name: 'asc' },
    })
    res.json(products)
  } catch (error) { next(error) }
})

productsRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Please provide a name and a base unit.' })
    const d = parsed.data
    const product = await prisma.product.create({
      data: {
        shopId: req.auth!.shopId,
        name: d.name,
        brand: d.brand || null,
        variant: d.variant || null,
        baseUnit: d.baseUnit,
        sellingPrice: d.sellingPrice === undefined ? null : dec(d.sellingPrice),
        purchaseCost: d.purchaseCost === undefined ? null : dec(d.purchaseCost),
        lowStockThreshold: dec(d.lowStockThreshold),
        inventory: { create: { quantityBase: dec(d.quantityBase) } },
      },
      include: { inventory: true },
    })
    res.status(201).json(product)
  } catch (error) { next(error) }
})

productsRouter.patch('/:id', async (req, res, next) => {
  try {
    const id = req.params.id
    const product = await prisma.product.findFirst({ where: { id, shopId: req.auth!.shopId }, include: { inventory: true } })
    if (!product) return res.status(404).json({ error: 'Product not found.' })
    const patch = z.object({
      name: z.string().trim().min(1).optional(),
      brand: z.string().trim().optional(),
      variant: z.string().trim().optional(),
      sellingPrice: z.number().nonnegative().optional(),
      purchaseCost: z.number().nonnegative().optional(),
      lowStockThreshold: z.number().nonnegative().optional(),
      quantityBase: z.number().nonnegative().optional(),
    }).safeParse(req.body)
    if (!patch.success) return res.status(400).json({ error: 'Invalid update payload.' })
    const p = patch.data
    const quantityDelta = p.quantityBase === undefined ? 0 : p.quantityBase - (product.inventory?.quantityBase.toNumber() ?? 0)
    const updated = await prisma.$transaction(async tx => {
      if (quantityDelta !== 0) {
        await tx.transaction.create({
          data: {
            shopId: req.auth!.shopId,
            type: TransactionType.ADJUSTMENT,
            idempotencyKey: `adjust-${id}-${Date.now()}`,
            source: 'manual',
            note: 'Stock adjusted via inventory update',
            adjustment: { create: { productId: id, quantityDeltaBase: dec(quantityDelta), reason: 'manual adjustment' } },
          },
        })
        await tx.inventory.update({ where: { productId: id }, data: { quantityBase: { increment: dec(quantityDelta) } } })
      }
      return tx.product.update({
        where: { id },
        data: {
          ...(p.name === undefined ? {} : { name: p.name }),
          ...(p.brand === undefined ? {} : { brand: p.brand || null }),
          ...(p.variant === undefined ? {} : { variant: p.variant || null }),
          ...(p.sellingPrice === undefined ? {} : { sellingPrice: dec(p.sellingPrice) }),
          ...(p.purchaseCost === undefined ? {} : { purchaseCost: dec(p.purchaseCost) }),
          ...(p.lowStockThreshold === undefined ? {} : { lowStockThreshold: dec(p.lowStockThreshold) }),
        },
        include: { inventory: true },
      })
    })
    res.json(updated)
  } catch (error) { next(error) }
})

productsRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = req.params.id
    const product = await prisma.product.findFirst({ where: { id, shopId: req.auth!.shopId } })
    if (!product) return res.status(404).json({ error: 'Product not found.' })
    await prisma.product.delete({ where: { id } })
    res.json({ status: 'deleted', id })
  } catch (error) { next(error) }
})
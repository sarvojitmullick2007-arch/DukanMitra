import { Router } from 'express'
import { TransactionType } from '@prisma/client'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'

export const insightsRouter = Router()
insightsRouter.use(requireAuth)

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d }
const daysAgo = (n: number) => { const d = startOfToday(); d.setDate(d.getDate() - n); return d }

insightsRouter.get('/summary', async (req, res, next) => {
  try {
    const shopId = req.auth!.shopId
    const today = startOfToday()
    const [sales, purchases, products, low] = await Promise.all([
      prisma.transaction.aggregate({ where: { shopId, type: TransactionType.SALE, createdAt: { gte: today } }, _sum: { amount: true } }),
      prisma.transaction.aggregate({ where: { shopId, type: TransactionType.PURCHASE, createdAt: { gte: today } }, _sum: { amount: true } }),
      prisma.product.findMany({ where: { shopId }, include: { inventory: true } }),
      prisma.product.findMany({ where: { shopId }, include: { inventory: true } }),
    ])
    const inventoryValue = products.reduce((sum, p) => sum + (p.inventory?.quantityBase.toNumber() ?? 0) * (p.purchaseCost?.toNumber() ?? 0), 0)
    const lowStock = low.filter(p => p.inventory && p.inventory.quantityBase.lessThanOrEqualTo(p.lowStockThreshold)).length
    res.json({
      todaySales: sales._sum.amount?.toNumber() ?? 0,
      todayPurchases: purchases._sum.amount?.toNumber() ?? 0,
      inventoryValue,
      lowStock,
    })
  } catch (error) { next(error) }
})

insightsRouter.get('/sales', async (req, res, next) => {
  try {
    const shopId = req.auth!.shopId
    const period = req.query.period === 'week' ? 'week' : req.query.period === 'month' ? 'month' : 'today'
    const since = period === 'week' ? daysAgo(6) : period === 'month' ? daysAgo(29) : startOfToday()
    const sales = await prisma.transaction.findMany({
      where: { shopId, type: TransactionType.SALE, createdAt: { gte: since } },
      select: { amount: true, createdAt: true },
    })
    const buckets = new Map<string, number>()
    for (const s of sales) {
      const key = s.createdAt.toISOString().slice(0, 10)
      buckets.set(key, (buckets.get(key) ?? 0) + (s.amount?.toNumber() ?? 0))
    }
    const series = [...buckets.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, v]) => ({ d, v }))
    const total = series.reduce((sum, x) => sum + x.v, 0)
    res.json({ period, total, series })
  } catch (error) { next(error) }
})

insightsRouter.get('/top-movers', async (req, res, next) => {
  try {
    const shopId = req.auth!.shopId
    const since = daysAgo(6)
    const items = await prisma.saleItem.findMany({
      where: { sale: { transaction: { shopId, type: TransactionType.SALE, createdAt: { gte: since } } } },
      include: { product: true },
    })
    const tally = new Map<string, { name: string; brand: string | null; variant: string | null; qty: number }>()
    for (const it of items) {
      const key = it.productId
      const entry = tally.get(key) ?? { name: it.product.name, brand: it.product.brand, variant: it.product.variant, qty: 0 }
      entry.qty += it.quantityBase.toNumber()
      tally.set(key, entry)
    }
    const ranked = [...tally.values()].sort((a, b) => b.qty - a.qty)
    const top = ranked.slice(0, 5)
    const all = await prisma.product.findMany({ where: { shopId }, include: { inventory: true } })
    const soldIds = new Set(tally.keys())
    const slow = all.filter(p => !soldIds.has(p.id)).slice(0, 5).map(p => ({ name: p.name, brand: p.brand, variant: p.variant, qty: 0 }))
    res.json({ top, slow })
  } catch (error) { next(error) }
})

insightsRouter.get('/transactions', async (req, res, next) => {
  try {
    const shopId = req.auth!.shopId
    const transactions = await prisma.transaction.findMany({
      where: { shopId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { sale: { include: { items: { include: { product: true } } } }, purchase: { include: { items: { include: { product: true } } } } },
    })
    res.json(transactions)
  } catch (error) { next(error) }
})
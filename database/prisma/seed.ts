import { PrismaClient, Unit, TransactionType } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

const TEST_EMAIL = process.env.TEST_EMAIL ?? 'test@dukaanmitra.in'
const TEST_PASSWORD = process.env.TEST_PASSWORD ?? 'test1234'
const SHOP_NAME = process.env.TEST_SHOP_NAME ?? 'Sharma Kirana'

type SeedProduct = { name: string; brand: string; variant: string; category: string; baseUnit: Unit; sellingPrice: number; purchaseCost: number; lowStockThreshold: number; quantityBase: number }
const products: SeedProduct[] = [
  { name: 'Parle-G', brand: 'Parle', variant: '800g pack', category: 'Biscuits', baseUnit: Unit.PACKET, sellingPrice: 72, purchaseCost: 58, lowStockThreshold: 10, quantityBase: 4 },
  { name: 'Maggi Noodles', brand: 'Nestlé', variant: '70g pack', category: 'Noodles', baseUnit: Unit.PACKET, sellingPrice: 14, purchaseCost: 11, lowStockThreshold: 12, quantityBase: 28 },
  { name: 'Amul Taaza Milk', brand: 'Amul', variant: '500ml', category: 'Dairy', baseUnit: Unit.PACKET, sellingPrice: 29, purchaseCost: 25, lowStockThreshold: 12, quantityBase: 6 },
  { name: 'Tata Salt', brand: 'Tata', variant: '1kg', category: 'Staples', baseUnit: Unit.PACKET, sellingPrice: 30, purchaseCost: 25, lowStockThreshold: 8, quantityBase: 18 },
  { name: 'Aashirvaad Atta', brand: 'ITC', variant: '5kg', category: 'Staples', baseUnit: Unit.BOX, sellingPrice: 285, purchaseCost: 245, lowStockThreshold: 5, quantityBase: 9 },
  { name: 'Sugar', brand: 'Loose', variant: 'per kilogram', category: 'Staples', baseUnit: Unit.KILOGRAM, sellingPrice: 48, purchaseCost: 42, lowStockThreshold: 10, quantityBase: 22 },
  { name: 'Rice', brand: 'Loose', variant: 'per kilogram', category: 'Staples', baseUnit: Unit.KILOGRAM, sellingPrice: 55, purchaseCost: 45, lowStockThreshold: 8, quantityBase: 30 },
  { name: 'Fortune Sunflower Oil', brand: 'Fortune', variant: '1 litre', category: 'Oils', baseUnit: Unit.BOTTLE, sellingPrice: 155, purchaseCost: 141, lowStockThreshold: 8, quantityBase: 14 },
  { name: 'Tata Tea', brand: 'Tata', variant: '250g', category: 'Beverages', baseUnit: Unit.BOX, sellingPrice: 140, purchaseCost: 120, lowStockThreshold: 6, quantityBase: 12 },
  { name: 'Haldiram Bhujia', brand: 'Haldiram', variant: '200g', category: 'Snacks', baseUnit: Unit.PACKET, sellingPrice: 55, purchaseCost: 45, lowStockThreshold: 10, quantityBase: 7 },
]

type SeedTx = { key: string; type: TransactionType; daysAgo: number; hour: number; items: { product: string; quantityBase: number; unitPrice: number }[] }
const transactions: SeedTx[] = [
  { key: 'seed-sale-1', type: TransactionType.SALE, daysAgo: 0, hour: 10, items: [{ product: 'Maggi Noodles', quantityBase: 5, unitPrice: 14 }, { product: 'Parle-G', quantityBase: 2, unitPrice: 72 }] },
  { key: 'seed-purchase-1', type: TransactionType.PURCHASE, daysAgo: 0, hour: 9, items: [{ product: 'Sugar', quantityBase: 10, unitPrice: 42 }] },
  { key: 'seed-sale-2', type: TransactionType.SALE, daysAgo: 1, hour: 19, items: [{ product: 'Fortune Sunflower Oil', quantityBase: 2, unitPrice: 155 }] },
  { key: 'seed-sale-3', type: TransactionType.SALE, daysAgo: 1, hour: 16, items: [{ product: 'Rice', quantityBase: 5, unitPrice: 55 }] },
  { key: 'seed-purchase-2', type: TransactionType.PURCHASE, daysAgo: 2, hour: 11, items: [{ product: 'Aashirvaad Atta', quantityBase: 5, unitPrice: 245 }, { product: 'Tata Tea', quantityBase: 6, unitPrice: 120 }] },
  { key: 'seed-sale-4', type: TransactionType.SALE, daysAgo: 3, hour: 13, items: [{ product: 'Tata Salt', quantityBase: 4, unitPrice: 30 }, { product: 'Haldiram Bhujia', quantityBase: 3, unitPrice: 55 }] },
]

function at(daysAgo: number, hour: number) { const d = new Date(); d.setDate(d.getDate() - daysAgo); d.setHours(hour, 0, 0, 0); return d }

async function main() {
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10)
  const user = await prisma.user.upsert({ where: { email: TEST_EMAIL }, update: {}, create: { email: TEST_EMAIL, passwordHash, name: 'Test Owner' } })

  let shop = await prisma.shop.findFirst({ where: { ownerId: user.id } })
  if (!shop) shop = await prisma.shop.create({ data: { name: SHOP_NAME, currency: 'INR', address: '12 Market Road, Sector 14, Gurugram', preferredLanguage: 'Hinglish', ownerId: user.id } })

  const byName = new Map<string, string>()
  for (const p of products) {
    const existing = await prisma.product.findFirst({ where: { shopId: shop.id, name: p.name } })
    if (existing) { byName.set(p.name, existing.id); continue }
    const created = await prisma.product.create({
      data: {
        shopId: shop.id, name: p.name, brand: p.brand, variant: p.variant, category: p.category, baseUnit: p.baseUnit,
        sellingPrice: p.sellingPrice, purchaseCost: p.purchaseCost, lowStockThreshold: p.lowStockThreshold,
        inventory: { create: { quantityBase: p.quantityBase } },
      },
    })
    byName.set(p.name, created.id)
  }

  for (const t of transactions) {
    const existing = await prisma.transaction.findUnique({ where: { idempotencyKey: t.key } })
    if (existing) continue
    const amount = t.items.reduce((a, i) => a + i.quantityBase * i.unitPrice, 0)
    const isSale = t.type === TransactionType.SALE
    await prisma.transaction.create({
      data: {
        shopId: shop.id, type: t.type, idempotencyKey: t.key, amount, source: 'seed', createdAt: at(t.daysAgo, t.hour),
        ...(isSale
          ? { sale: { create: { items: { create: t.items.map(i => ({ productId: byName.get(i.product)!, quantityBase: i.quantityBase, unitPrice: i.unitPrice, lineTotal: i.quantityBase * i.unitPrice })) } } } }
          : { purchase: { create: { items: { create: t.items.map(i => ({ productId: byName.get(i.product)!, quantityBase: i.quantityBase, unitCost: i.unitPrice, lineTotal: i.quantityBase * i.unitPrice })) } } } }),
      },
    })
  }

  const reminders = [
    { text: 'Reorder Parle-G and Amul milk', dueAt: at(-1, 10), frequency: 'ONCE' as const },
    { text: 'Check wholesale rice prices', dueAt: at(-2, 9), frequency: 'WEEKLY' as const },
  ]
  for (const r of reminders) {
    const existing = await prisma.reminder.findFirst({ where: { shopId: shop.id, text: r.text } })
    if (!existing) await prisma.reminder.create({ data: { shopId: shop.id, text: r.text, dueAt: r.dueAt, frequency: r.frequency } })
  }

  console.log(`Seed complete. Test login: ${TEST_EMAIL} / ${TEST_PASSWORD} · Shop: ${shop.name}`)
}

main().catch(e => { console.error(e); process.exit(1) }).finally(() => prisma.$disconnect())
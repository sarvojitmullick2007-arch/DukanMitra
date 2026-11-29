import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()
const hasDb = Boolean(process.env.DATABASE_URL)
const run = Date.now().toString(36)

test('business: sale decrements stock, oversell rejected, idempotent, undo reverses', { skip: !hasDb && 'DATABASE_URL not set' }, async () => {
  const email = `it-${Date.now()}@test.local`
  const passwordHash = 'x'
  const user = await prisma.user.create({ data: { email, passwordHash, name: 'IT' } })
  const shop = await prisma.shop.create({ data: { name: 'IT Shop', ownerId: user.id } })
  const product = await prisma.product.create({
    data: { shopId: shop.id, name: 'Test Rice', baseUnit: 'KILOGRAM', sellingPrice: 50, purchaseCost: 40, lowStockThreshold: 2, inventory: { create: { quantityBase: 10 } } },
  })
  const { executeCommand } = await import('../backend/src/services/business.js')
  const cmd = { intent: 'record_sale' as const, product: 'Test Rice', quantity: 3, unit: 'KILOGRAM' as const, requiresConfirmation: false, confidence: 1, missing: [] }

  const sale = await executeCommand(shop.id, cmd, `it-${run}-1`)
  assert.equal((sale as { status: string }).status, 'executed')
  const inv = await prisma.inventory.findUniqueOrThrow({ where: { productId: product.id } })
  assert.equal(inv.quantityBase.toNumber(), 7)

  const dup = await executeCommand(shop.id, cmd, `it-${run}-1`)
  assert.equal((dup as { status: string }).status, 'already_processed')

  await assert.rejects(() => executeCommand(shop.id, { ...cmd, quantity: 999 }, `it-${run}-2`))

  const undo = await executeCommand(shop.id, { intent: 'undo_transaction', requiresConfirmation: false, confidence: 1, missing: [] }, `it-${run}-undo`)
  assert.equal((undo as { status: string }).status, 'executed')
  const inv2 = await prisma.inventory.findUniqueOrThrow({ where: { productId: product.id } })
  assert.equal(inv2.quantityBase.toNumber(), 10)

  await prisma.transaction.deleteMany({ where: { shopId: shop.id } })
  await prisma.product.delete({ where: { id: product.id } })
  await prisma.shop.delete({ where: { id: shop.id } })
  await prisma.user.delete({ where: { id: user.id } })
})

test('voice: interpret returns a structured command', { skip: !process.env.OPENAI_API_KEY && 'OPENAI_API_KEY not set' }, async () => {
  const { interpretCommand } = await import('../backend/src/services/interpreter.js')
  const cmd = await interpretCommand('I sold 2 packets of Maggi')
  assert.equal(cmd.intent, 'record_sale')
})
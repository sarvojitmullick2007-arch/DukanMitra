import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma.js'
import { requireAuth } from '../middleware/auth.js'
import { frequencySchema } from '../validators/common.js'

export const remindersRouter = Router()
remindersRouter.use(requireAuth)

const createSchema = z.object({
  text: z.string().trim().min(1),
  dueAt: z.string().datetime(),
  frequency: frequencySchema.default('ONCE'),
})

remindersRouter.get('/', async (req, res, next) => {
  try {
    const reminders = await prisma.reminder.findMany({ where: { shopId: req.auth.shopId }, orderBy: { dueAt: 'asc' } })
    res.json(reminders)
  } catch (error) { next(error) }
})

remindersRouter.post('/', async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body)
    if (!parsed.success) return res.status(400).json({ error: 'Reminder text and a valid due date are required.' })
    const reminder = await prisma.reminder.create({ data: { shopId: req.auth.shopId, text: parsed.data.text, dueAt: new Date(parsed.data.dueAt), frequency: parsed.data.frequency } })
    res.status(201).json(reminder)
  } catch (error) { next(error) }
})

remindersRouter.patch('/:id', async (req, res, next) => {
  try {
    const id = req.params.id
    const existing = await prisma.reminder.findFirst({ where: { id, shopId: req.auth.shopId } })
    if (!existing) return res.status(404).json({ error: 'Reminder not found.' })
    const patch = z.object({ text: z.string().trim().min(1).optional(), dueAt: z.string().datetime().optional(), frequency: frequencySchema.optional(), completed: z.boolean().optional() }).safeParse(req.body)
    if (!patch.success) return res.status(400).json({ error: 'Invalid update.' })
    const p = patch.data
    const reminder = await prisma.reminder.update({
      where: { id },
      data: {
        ...(p.text === undefined ? {} : { text: p.text }),
        ...(p.dueAt === undefined ? {} : { dueAt: new Date(p.dueAt) }),
        ...(p.frequency === undefined ? {} : { frequency: p.frequency }),
        ...(p.completed === undefined ? {} : { completedAt: p.completed ? new Date() : null }),
      },
    })
    res.json(reminder)
  } catch (error) { next(error) }
})

remindersRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = req.params.id
    const existing = await prisma.reminder.findFirst({ where: { id, shopId: req.auth.shopId } })
    if (!existing) return res.status(404).json({ error: 'Reminder not found.' })
    await prisma.reminder.delete({ where: { id } })
    res.json({ status: 'deleted', id })
  } catch (error) { next(error) }
})
import { z } from 'zod'
export const commandSchema = z.object({
  intent: z.enum(['record_sale','record_purchase','add_inventory','remove_inventory','inventory_query','sales_query','purchases_query','low_stock_query','top_product_query','slow_movers_query','create_reminder','undo_transaction','unknown']),
  product: z.string().trim().min(1).optional(), brand: z.string().trim().optional(), variant: z.string().trim().optional(),
  quantity: z.number().positive().optional(), unit: z.enum(['PIECE','PACKET','BOTTLE','BOX','GRAM','KILOGRAM','MILLILITRE','LITRE']).optional(),
  price: z.number().nonnegative().optional(), period: z.enum(['today','yesterday','week','month']).optional(),
  requiresConfirmation: z.boolean(), confidence: z.number().min(0).max(1), missing: z.array(z.string()).default([]),
})
export type StructuredCommand = z.infer<typeof commandSchema>

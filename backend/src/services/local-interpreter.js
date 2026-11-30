import { commandSchema } from '../types.js'

const NUMBER_WORDS = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
  thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100,
  ek: 1, do: 2, teen: 3, chaar: 4, paanch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  pandrah: 15, bees: 20, pachas: 50, sau: 100,
}

const UNIT_WORDS = [
  [/^(kilograms?|kilos?|kgs?|kg|kilo)$/i, 'KILOGRAM'],
  [/^(grams?|gms?|gm|g)$/i, 'GRAM'],
  [/^(millilitres?|milliliters?|mls?|ml)$/i, 'MILLILITRE'],
  [/^(litres?|liters?|litre|liter|l)$/i, 'LITRE'],
  [/^(packets?|packet|pkt)$/i, 'PACKET'],
  [/^(bottles?|bottle|btl)$/i, 'BOTTLE'],
  [/^(pieces?|piece|pc|pcs)$/i, 'PIECE'],
  [/^(boxes?|box)$/i, 'BOX'],
]

const UNIT_PATTERN = '(kilograms?|kilos?|kgs?|kg|kilo|grams?|gms?|gm|g|millilitres?|milliliters?|mls?|ml|litres?|liters?|litre|liter|l|packets?|pkt|bottles?|btl|pieces?|pcs|boxes?|box)'

const FILLERS = /\b(please|kindly|for|me|my|the|a|an|some|of|to|in|on|today|now|just|want|need|i|we|you|shop|inventory|stock|add|added|adds|sell|sold|sells|selling|purchase|purchased|buy|bought|restock|restocked|record|entry|delivered|received|what|is|are|was|were|how|much|many|left|remain|available|have|has|do|does|did|there|any|all|list|show|get|tell|items?|item)\b/gi

function findQuantity(text) {
  let m = text.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?`, 'i'))
  if (!m) m = text.match(new RegExp(`\\b(${Object.keys(NUMBER_WORDS).join('|')})\\b\\s*(${UNIT_PATTERN})?`, 'i'))
  return m
}

function parseQuantity(text) {
  const m = findQuantity(text)
  if (!m) return { quantity: undefined, unit: undefined, match: undefined }
  const raw = m[1].trim().toLowerCase()
  const n = Number(raw)
  const quantity = Number.isFinite(n) ? n : NUMBER_WORDS[raw]
  let unit
  if (m[2]) for (const [re, u] of UNIT_WORDS) if (re.test(m[2])) { unit = u; break }
  return { quantity, unit, match: m }
}

function extractProduct(text, match) {
  let p = text
    .replace(/^\s*(please\s+)?(can you\s+)?(i\s+)?(want to\s+|need to\s+)?/i, '')
    .replace(/\b(add|added|sell|sold|purchase|purchased|buy|bought|restock|restocked|record|remove|delete)\b/gi, ' ')
  if (match?.[0]) p = p.replace(match[0], ' ')
  p = p.replace(/\b\d+(?:\.\d+)?\b/g, ' ')
  if (match?.[1] && Number.isNaN(Number(match[1]))) p = p.replace(new RegExp(`\\b${match[1]}\\b`, 'gi'), ' ')
  p = p.replace(FILLERS, ' ').replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').replace(/^[\s.,!?;:]+|[\s.,!?;:]+$/g, '').trim()
  return p || undefined
}

export function interpretLocal(rawText) {
  const text = String(rawText ?? '').trim()
  if (!text) throw new Error('A transcript is required.')
  const lower = text.toLowerCase()
  const { quantity, unit, match } = parseQuantity(text)
  const product = extractProduct(text, match)

  const base = { requiresConfirmation: false, confidence: 0.8, missing: [] }
  const needsProduct = !product
  const needsQty = quantity === undefined || !unit

  if (/low[ -]?stock|running low|reorder|out of stock/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'low_stock_query', confidence: 0.9 })
  }
  if (/fast[ -]?mov|best[ -]?sell|top[ -]?sell|selling the fastest/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'top_product_query', confidence: 0.9 })
  }
  if (/slow[ -]?mov|not selling/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'slow_movers_query', confidence: 0.9 })
  }
  if (/today'?s? sales|sales today|how much (?:did i|we) sell|revenue today/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'sales_query', period: 'today', confidence: 0.9 })
  }
  if (/yesterday/.test(lower) && /sales|sold|revenue/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'sales_query', period: 'yesterday', confidence: 0.9 })
  }
  if (/this (?:week|month)|weekly|monthly/.test(lower) && /sales|sold|revenue/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'sales_query', period: /month/.test(lower) ? 'month' : 'week', confidence: 0.9 })
  }
  if (/how much .*stock|stock of|how many .* (?:left|remain|available)|inventory of/.test(lower) && product) {
    return commandSchema.parse({ ...base, intent: 'inventory_query', product, confidence: 0.85 })
  }
  if (/undo|revert|cancel last/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'undo_transaction', confidence: 0.85 })
  }
  if (/remind|reminder/.test(lower)) {
    return commandSchema.parse({ ...base, intent: 'create_reminder', product, confidence: 0.7 })
  }

  let intent
  if (/sell|sold|selling|purchase|purchased|buy|bought|restock|restocked|add|added|remove|delete/.test(lower)) {
    if (/restock|restocked|add|added/.test(lower)) intent = 'add_inventory'
    else if (/purchase|purchased|buy|bought/.test(lower)) intent = 'record_purchase'
    else if (/remove|delete/.test(lower)) intent = 'remove_inventory'
    else intent = 'record_sale'
  }

  if (!intent) return commandSchema.parse({ ...base, intent: 'unknown', confidence: 0.3, missing: ['intent'] })
  if (!product || quantity === undefined) {
    return commandSchema.parse({ ...base, intent, product, quantity, unit, requiresConfirmation: true, confidence: 0.6, missing: [...(needsProduct ? ['product'] : []), ...(needsQty ? ['quantity'] : [])] })
  }
  return commandSchema.parse({ ...base, intent, product, quantity, unit, requiresConfirmation: true, confidence: 0.8 })
}
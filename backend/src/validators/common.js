import { z } from 'zod'

// Shared, runtime-validated enums used across routes and the command schema.
export const unitSchema = z.enum(['PIECE', 'PACKET', 'BOTTLE', 'BOX', 'GRAM', 'KILOGRAM', 'MILLILITRE', 'LITRE'])
export const frequencySchema = z.enum(['ONCE', 'DAILY', 'WEEKLY'])
export const periodSchema = z.enum(['today', 'yesterday', 'week', 'month'])
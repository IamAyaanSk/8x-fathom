import { z } from 'zod/v4'

function createNameSchema(name: string) {
  return z.string({ error: `${name} is required` })
}

const emailSchema = z.email({ error: 'Email is required' })

const trimmedStringWithMinLengthOneSchema = z.string().trim().min(1)
const numericStringSchema = trimmedStringWithMinLengthOneSchema.transform(
  (val, ctx) => {
    const parsed = parseInt(val)
    if (isNaN(parsed)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Not a valid number'
      })
      return z.NEVER
    }
    return parsed
  }
)

/** An IANA time zone name the runtime knows, such as `Asia/Kolkata`. */
const timeZoneSchema = z
  .string()
  .trim()
  .min(1)
  .refine(_isKnownTimeZone, { error: 'Unknown time zone' })

function _isKnownTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export {
  createNameSchema,
  emailSchema,
  trimmedStringWithMinLengthOneSchema,
  numericStringSchema,
  timeZoneSchema
}

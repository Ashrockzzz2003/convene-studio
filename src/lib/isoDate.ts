import type { ISODateString } from '@astryxdesign/core/Calendar'
import type { ISODateTimeString } from '@astryxdesign/core/DateTimeInput'

/** Cast a plain "YYYY-MM-DD" string into Astryx's branded ISODateString for DateInput. */
export function toISODate(value: string): ISODateString | undefined {
  return value ? (value as ISODateString) : undefined
}

/** Cast a plain ISO datetime string into Astryx's branded ISODateTimeString for DateTimeInput. */
export function toISODateTime(value: string): ISODateTimeString | undefined {
  return value ? (value as ISODateTimeString) : undefined
}

import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { ko } from 'date-fns/locale'

/** 주 시작 요일: 월요일 */
export const WEEK_STARTS_ON = 1 as const

export const toISO = (d: Date) => format(d, 'yyyy-MM-dd')

export const todayISO = () => toISO(new Date())

export const shiftDays = (iso: string, days: number) => toISO(addDays(parseISO(iso), days))

export const weekRangeOf = (iso: string) => {
  const start = startOfWeek(parseISO(iso), { weekStartsOn: WEEK_STARTS_ON })
  return { startDate: toISO(start), endDate: toISO(addDays(start, 6)) }
}

/** YYYY-MM-DD 문자열은 사전순 비교가 날짜순과 같다 */
export const isWithin = (iso: string, start: string, end: string) => iso >= start && iso <= end

export const formatLong = (iso: string) => format(parseISO(iso), 'yyyy년 M월 d일 (EEE)', { locale: ko })

export const formatShort = (iso: string) => format(parseISO(iso), 'M/d (EEE)', { locale: ko })

export type Status = 'todo' | 'doing' | 'done'

export const STATUSES: Status[] = ['todo', 'doing', 'done']

export const STATUS_LABEL: Record<Status, string> = {
  todo: '할 일',
  doing: '진행 중',
  done: '완료',
}

export interface Todo {
  id: string
  title: string
  /** YYYY-MM-DD */
  date: string
  status: Status
  weeklyPlanId?: string
  /** 같은 컬럼 안에서의 순서 */
  order: number
}

export interface WeeklyPlan {
  id: string
  title: string
  /** YYYY-MM-DD */
  startDate: string
  /** YYYY-MM-DD */
  endDate: string
  yearlyGoalId?: string
}

export interface YearlyGoal {
  id: string
  title: string
  year: number
}

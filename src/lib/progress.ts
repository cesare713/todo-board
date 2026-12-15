import type { Todo, WeeklyPlan } from '../types'

/** 주간 진행률(0~100): 연결된 할 일 중 done 개수 ÷ 연결된 할 일 전체 개수 × 100. 0개면 0 */
export function calcWeeklyProgress(planId: string, todos: Todo[]): number {
  const linked = todos.filter((t) => t.weeklyPlanId === planId)
  if (linked.length === 0) return 0
  const done = linked.filter((t) => t.status === 'done').length
  return Math.round((done / linked.length) * 100)
}

/** 1년 목표 진행률(0~100): 연결된 주간 계획 진행률의 평균. 연결된 계획이 없으면 0 */
export function calcYearlyProgress(goalId: string, plans: WeeklyPlan[], todos: Todo[]): number {
  const linked = plans.filter((p) => p.yearlyGoalId === goalId)
  if (linked.length === 0) return 0
  const sum = linked.reduce((acc, p) => acc + calcWeeklyProgress(p.id, todos), 0)
  return Math.round(sum / linked.length)
}

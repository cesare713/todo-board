import { useState } from 'react'
import { formatShort, isWithin, todayISO } from '../lib/date'
import { calcWeeklyProgress } from '../lib/progress'
import { useStore } from '../store'
import { STATUSES } from '../types'
import { ProgressBar } from './ProgressBar'
import { TodoCard } from './TodoCard'
import { usePlanDialogs } from './usePlanDialogs'
import { useTodoDialogs } from './useTodoDialogs'

export function PlansView() {
  const plans = useStore((s) => s.plans)
  const goals = useStore((s) => s.goals)
  const todos = useStore((s) => s.todos)
  const today = todayISO()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const planDialogs = usePlanDialogs()
  const todoDialogs = useTodoDialogs()

  const sorted = [...plans].sort((a, b) => b.startDate.localeCompare(a.startDate))

  return (
    <div className="view">
      <div className="toolbar">
        <h2 className="view-title">주간 계획</h2>
        <button type="button" className="btn btn-primary" onClick={planDialogs.openCreate}>
          + 새 주간 계획
        </button>
      </div>

      {sorted.length === 0 && <p className="empty-state">아직 주간 계획이 없습니다. 이번 주 계획을 만들어 보세요.</p>}

      <ul className="plain-list stack">
        {sorted.map((p) => {
          const goal = goals.find((g) => g.id === p.yearlyGoalId)
          const linked = todos
            .filter((t) => t.weeklyPlanId === p.id)
            .sort((a, b) => a.date.localeCompare(b.date) || STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status))
          const done = linked.filter((t) => t.status === 'done').length
          const isCurrent = isWithin(today, p.startDate, p.endDate)
          const expanded = open[p.id] ?? isCurrent
          return (
            <li key={p.id} className={`panel${isCurrent ? ' panel-current' : ''}`}>
              <div className="panel-head">
                <div>
                  <h3 className="panel-title">
                    {p.title}
                    {isCurrent && <span className="chip chip-doing">이번 주</span>}
                  </h3>
                  <p className="panel-sub">
                    {formatShort(p.startDate)} ~ {formatShort(p.endDate)}
                    {goal ? ` · 목표: ${goal.year} ${goal.title}` : ' · 1년 목표 미연결'}
                  </p>
                </div>
                <div className="panel-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    aria-label={`${p.title} 계획 수정`}
                    onClick={() => planDialogs.openEdit(p)}
                  >
                    수정
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    aria-label={`${p.title} 계획 삭제`}
                    onClick={() => planDialogs.openDelete(p)}
                  >
                    삭제
                  </button>
                </div>
              </div>
              <ProgressBar value={calcWeeklyProgress(p.id, todos)} label={`${p.title} 진행률`} />
              <div className="panel-foot">
                <button
                  type="button"
                  className="link-btn"
                  aria-expanded={expanded}
                  onClick={() => setOpen((o) => ({ ...o, [p.id]: !expanded }))}
                >
                  {expanded ? '▾' : '▸'} 할 일 {done}/{linked.length}
                </button>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => todoDialogs.openCreate(isCurrent ? today : p.startDate, p.id)}
                >
                  + 이 계획에 할 일 추가
                </button>
              </div>
              {expanded && (
                <ul className="plain-list nested">
                  {linked.length === 0 && <li className="empty">연결된 할 일이 없습니다.</li>}
                  {linked.map((t) => (
                    <li key={t.id}>
                      <TodoCard
                        todo={t}
                        today={today}
                        showDate
                        showStatus
                        onEdit={todoDialogs.openEdit}
                        onDelete={todoDialogs.openDelete}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>

      {planDialogs.element}
      {todoDialogs.element}
    </div>
  )
}

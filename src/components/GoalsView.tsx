import { useState, type FormEvent } from 'react'
import { formatShort } from '../lib/date'
import { calcWeeklyProgress, calcYearlyProgress } from '../lib/progress'
import { useStore } from '../store'
import type { YearlyGoal } from '../types'
import { ConfirmDialog, Modal } from './Modal'
import { ProgressBar } from './ProgressBar'
import { usePlanDialogs } from './usePlanDialogs'

function GoalForm({ goal, onClose }: { goal?: YearlyGoal; onClose: () => void }) {
  const addGoal = useStore((s) => s.addGoal)
  const updateGoal = useStore((s) => s.updateGoal)
  const [title, setTitle] = useState(goal?.title ?? '')
  const [year, setYear] = useState(() => String(goal?.year ?? new Date().getFullYear()))
  const [error, setError] = useState<string | null>(null)

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = { title, year: Number(year) }
    const err = goal ? updateGoal(goal.id, input) : addGoal(input)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Modal title={goal ? '1년 목표 수정' : '새 1년 목표'} onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="예: 하프 마라톤 완주" />
        </label>
        <label className="field">
          <span>연도 *</span>
          <input type="number" value={year} onChange={(e) => setYear(e.target.value)} min={1900} max={2999} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>
            취소
          </button>
          <button type="submit" className="btn btn-primary">
            저장
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function GoalsView() {
  const goals = useStore((s) => s.goals)
  const plans = useStore((s) => s.plans)
  const todos = useStore((s) => s.todos)
  const deleteGoal = useStore((s) => s.deleteGoal)
  const [editing, setEditing] = useState<YearlyGoal | 'new' | null>(null)
  const [deleting, setDeleting] = useState<YearlyGoal | null>(null)
  const planDialogs = usePlanDialogs()

  const sorted = [...goals].sort((a, b) => b.year - a.year || a.title.localeCompare(b.title))

  return (
    <div className="view">
      <div className="toolbar">
        <h2 className="view-title">1년 목표</h2>
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          + 새 1년 목표
        </button>
      </div>

      {sorted.length === 0 && <p className="empty-state">아직 1년 목표가 없습니다. 올해 이루고 싶은 목표부터 적어 보세요.</p>}

      <ul className="plain-list goal-grid">
        {sorted.map((g) => {
          const linked = plans
            .filter((p) => p.yearlyGoalId === g.id)
            .sort((a, b) => a.startDate.localeCompare(b.startDate))
          return (
            <li key={g.id} className="panel">
              <div className="panel-head">
                <div>
                  <p className="panel-eyebrow">{g.year}</p>
                  <h3 className="panel-title">{g.title}</h3>
                </div>
                <div className="panel-actions">
                  <button type="button" className="icon-btn" onClick={() => setEditing(g)}>
                    수정
                  </button>
                  <button type="button" className="icon-btn icon-btn-danger" onClick={() => setDeleting(g)}>
                    삭제
                  </button>
                </div>
              </div>
              <ProgressBar value={calcYearlyProgress(g.id, plans, todos)} label={`${g.title} 진행률`} />
              <p className="panel-sub">주간 계획 {linked.length}개의 진행률 평균</p>
              {linked.length > 0 && (
                <ul className="plain-list mini-list">
                  {linked.map((p) => (
                    <li key={p.id}>
                      <span className="mini-label">
                        {p.title} <small>({formatShort(p.startDate)}~)</small>
                      </span>
                      <span className="mini-right">
                        <span className="mini-value">{calcWeeklyProgress(p.id, todos)}%</span>
                        <button type="button" className="icon-btn" aria-label={`${p.title} 계획 수정`} onClick={() => planDialogs.openEdit(p)}>
                          수정
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          aria-label={`${p.title} 계획 삭제`}
                          onClick={() => planDialogs.openDelete(p)}
                        >
                          삭제
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          )
        })}
      </ul>

      {editing && <GoalForm goal={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && (
        <ConfirmDialog
          message={`"${deleting.title}"을(를) 삭제할까요? 연결된 주간 계획은 지워지지 않고 연결만 해제됩니다.`}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            deleteGoal(deleting.id)
            setDeleting(null)
          }}
        />
      )}
      {planDialogs.element}
    </div>
  )
}

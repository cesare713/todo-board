import { differenceInCalendarDays, parseISO } from 'date-fns'
import { useState, type FormEvent } from 'react'
import { shiftDays, todayISO, weekRangeOf } from '../lib/date'
import { useStore } from '../store'
import type { WeeklyPlan } from '../types'
import { ConfirmDialog, Modal } from './Modal'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function PlanForm({ plan, onClose }: { plan?: WeeklyPlan; onClose: () => void }) {
  const goals = useStore((s) => s.goals)
  const addPlan = useStore((s) => s.addPlan)
  const updatePlan = useStore((s) => s.updatePlan)
  const [title, setTitle] = useState(plan?.title ?? '')
  const [startDate, setStartDate] = useState(() => plan?.startDate ?? weekRangeOf(todayISO()).startDate)
  const [endDate, setEndDate] = useState(() => plan?.endDate ?? weekRangeOf(todayISO()).endDate)
  const [goalId, setGoalId] = useState(plan?.yearlyGoalId ?? '')
  const [error, setError] = useState<string | null>(null)

  // 시작일을 바꾸면 기간 길이를 유지한 채 종료일도 함께 옮긴다.
  // (수정 화면에서 시작일만 다음 주로 바꾸면 "종료일이 시작일보다 빠름" 오류로 저장이 막히던 문제)
  const changeStart = (next: string) => {
    if (DATE_RE.test(next) && DATE_RE.test(startDate) && DATE_RE.test(endDate)) {
      const length = Math.max(0, differenceInCalendarDays(parseISO(endDate), parseISO(startDate)))
      setEndDate(shiftDays(next, length))
    }
    setStartDate(next)
    setError(null)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = { title, startDate, endDate, yearlyGoalId: goalId || undefined }
    const err = plan ? updatePlan(plan.id, input) : addPlan(input)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Modal title={plan ? '주간 계획 수정' : '새 주간 계획'} onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="예: 12월 3주차 운동 루틴" />
        </label>
        <div className="field-row">
          <label className="field">
            <span>시작일 *</span>
            <input type="date" value={startDate} onChange={(e) => changeStart(e.target.value)} />
          </label>
          <label className="field">
            <span>종료일 *</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </label>
        </div>
        <label className="field">
          <span>1년 목표</span>
          <select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="">연결 안 함</option>
            {[...goals]
              .sort((a, b) => b.year - a.year)
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.year} · {g.title}
                </option>
              ))}
          </select>
        </label>
        {plan && <small className="hint">기간을 옮기거나 줄이면 기간 밖 날짜의 할 일은 연결이 해제됩니다.</small>}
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

type Dialog = { kind: 'create' } | { kind: 'edit'; plan: WeeklyPlan } | { kind: 'delete'; plan: WeeklyPlan } | null

/** 주간 계획 생성·수정·삭제 다이얼로그. 주간 계획 탭, 일일 보드, 1년 목표 탭에서 같이 쓴다 */
export function usePlanDialogs() {
  const [dialog, setDialog] = useState<Dialog>(null)
  const deletePlan = useStore((s) => s.deletePlan)
  const linkedCount = useStore((s) =>
    dialog?.kind === 'delete' ? s.todos.filter((t) => t.weeklyPlanId === dialog.plan.id).length : 0,
  )
  const close = () => setDialog(null)

  const element =
    dialog?.kind === 'create' ? (
      <PlanForm onClose={close} />
    ) : dialog?.kind === 'edit' ? (
      <PlanForm key={dialog.plan.id} plan={dialog.plan} onClose={close} />
    ) : dialog?.kind === 'delete' ? (
      <ConfirmDialog
        message={`"${dialog.plan.title}"을(를) 삭제할까요?${
          linkedCount > 0 ? ` 연결된 할 일 ${linkedCount}개는 지워지지 않고 연결만 해제됩니다.` : ''
        }`}
        onCancel={close}
        onConfirm={() => {
          deletePlan(dialog.plan.id)
          close()
        }}
      />
    ) : null

  return {
    openCreate: () => setDialog({ kind: 'create' }),
    openEdit: (plan: WeeklyPlan) => setDialog({ kind: 'edit', plan }),
    openDelete: (plan: WeeklyPlan) => setDialog({ kind: 'delete', plan }),
    element,
  }
}

import { useMemo, useState, type FormEvent } from 'react'
import { formatShort, isWithin } from '../lib/date'
import { useStore } from '../store'
import { STATUSES, STATUS_LABEL, type Status, type Todo } from '../types'
import { Modal } from './Modal'

interface Props {
  /** 수정할 할 일. 없으면 새로 만들기 */
  todo?: Todo
  defaultDate: string
  defaultPlanId?: string
  onClose: () => void
}

export function TodoForm({ todo, defaultDate, defaultPlanId, onClose }: Props) {
  const plans = useStore((s) => s.plans)
  const addTodo = useStore((s) => s.addTodo)
  const updateTodo = useStore((s) => s.updateTodo)

  const [title, setTitle] = useState(todo?.title ?? '')
  const [date, setDate] = useState(todo?.date ?? defaultDate)
  const [status, setStatus] = useState<Status>(todo?.status ?? 'todo')
  const [planId, setPlanId] = useState(todo?.weeklyPlanId ?? defaultPlanId ?? '')
  const [error, setError] = useState<string | null>(null)

  // 날짜가 기간 안에 있는 주간 계획만 연결 후보로 보여줌
  const candidates = useMemo(
    () =>
      plans
        .filter((p) => isWithin(date, p.startDate, p.endDate))
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [plans, date],
  )
  const selectedPlanId = candidates.some((p) => p.id === planId) ? planId : ''

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const input = { title, date, weeklyPlanId: selectedPlanId || undefined }
    const err = todo ? updateTodo(todo.id, { ...input, status }) : addTodo(input)
    if (err) setError(err)
    else onClose()
  }

  return (
    <Modal title={todo ? '할 일 수정' : '새 할 일'} onClose={onClose}>
      <form onSubmit={submit} className="form" noValidate>
        <label className="field">
          <span>제목 *</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus placeholder="무엇을 할까요?" />
        </label>
        <label className="field">
          <span>날짜 *</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {todo && (
          <label className="field">
            <span>상태</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as Status)}>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>주간 계획</span>
          <select value={selectedPlanId} onChange={(e) => setPlanId(e.target.value)}>
            <option value="">연결 안 함</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title} ({formatShort(p.startDate)}~{formatShort(p.endDate)})
              </option>
            ))}
          </select>
          <small className="hint">
            {candidates.length === 0 ? '이 날짜를 포함하는 주간 계획이 없습니다.' : '이 날짜를 포함하는 계획만 보입니다.'}
          </small>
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

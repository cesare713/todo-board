import { formatShort } from '../lib/date'
import { useStore } from '../store'
import { STATUS_LABEL, type Todo } from '../types'

interface Props {
  todo: Todo
  today: string
  showDate?: boolean
  showStatus?: boolean
  onEdit: (t: Todo) => void
  onDelete: (t: Todo) => void
}

export function TodoCard({ todo, today, showDate, showStatus, onEdit, onDelete }: Props) {
  const plan = useStore((s) => s.plans.find((p) => p.id === todo.weeklyPlanId))
  const overdue = todo.status !== 'done' && todo.date < today

  return (
    <div className={`card card-${todo.status}`}>
      <div className="card-main">
        <span className="card-title">{todo.title}</span>
        <div className="card-meta">
          {showStatus && <span className={`chip chip-${todo.status}`}>{STATUS_LABEL[todo.status]}</span>}
          {showDate && <span className="chip">{formatShort(todo.date)}</span>}
          {plan && <span className="chip chip-plan">{plan.title}</span>}
          {overdue && <span className="chip chip-overdue">기한 지남</span>}
        </div>
      </div>
      <div className="card-actions">
        <button
          type="button"
          className="icon-btn"
          aria-label={`${todo.title} 수정`}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={() => onEdit(todo)}
        >
          수정
        </button>
        <button
          type="button"
          className="icon-btn icon-btn-danger"
          aria-label={`${todo.title} 삭제`}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={() => onDelete(todo)}
        >
          삭제
        </button>
      </div>
    </div>
  )
}

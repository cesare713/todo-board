import { todayISO } from '../lib/date'
import { useStore } from '../store'
import { STATUSES } from '../types'
import { TodoCard } from './TodoCard'
import { useTodoDialogs } from './useTodoDialogs'

export function UnlinkedView() {
  const todos = useStore((s) => s.todos)
  const today = todayISO()
  const { openEdit, openDelete, element } = useTodoDialogs()

  const unlinked = todos
    .filter((t) => !t.weeklyPlanId)
    .sort((a, b) => b.date.localeCompare(a.date) || STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status))

  return (
    <div className="view">
      <div className="toolbar">
        <h2 className="view-title">연결 안 된 할 일</h2>
      </div>
      <p className="panel-sub">주간 계획에 연결되지 않은 할 일입니다. 수정에서 주간 계획을 선택하면 연결됩니다.</p>
      {unlinked.length === 0 && <p className="empty-state">모든 할 일이 주간 계획에 연결되어 있습니다.</p>}
      <ul className="plain-list stack">
        {unlinked.map((t) => (
          <li key={t.id}>
            <TodoCard todo={t} today={today} showDate showStatus onEdit={openEdit} onDelete={openDelete} />
          </li>
        ))}
      </ul>
      {element}
    </div>
  )
}

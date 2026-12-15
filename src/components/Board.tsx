import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useMemo, useState } from 'react'
import { formatLong, formatShort, isWithin, shiftDays, todayISO } from '../lib/date'
import { calcWeeklyProgress } from '../lib/progress'
import { sortByOrder, useStore } from '../store'
import { STATUSES, STATUS_LABEL, type Status, type Todo } from '../types'
import { ProgressBar } from './ProgressBar'
import { TodoCard } from './TodoCard'
import { usePlanDialogs } from './usePlanDialogs'
import { useTodoDialogs } from './useTodoDialogs'

const COLUMN_PREFIX = 'col:'

function SortableCard(props: { todo: Todo; today: string; onEdit: (t: Todo) => void; onDelete: (t: Todo) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.todo.id,
    data: { status: props.todo.status },
  })
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`sortable${isDragging ? ' is-dragging' : ''}`}
      {...attributes}
      {...listeners}
      aria-roledescription="드래그할 수 있는 할 일"
    >
      <TodoCard {...props} />
    </li>
  )
}

function Column(props: {
  status: Status
  todos: Todo[]
  today: string
  onAdd?: () => void
  onEdit: (t: Todo) => void
  onDelete: (t: Todo) => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: COLUMN_PREFIX + props.status, data: { status: props.status } })
  return (
    <section className={`column column-${props.status}${isOver ? ' is-over' : ''}`} aria-label={STATUS_LABEL[props.status]}>
      <header className="column-header">
        <span className={`dot dot-${props.status}`} />
        <h3>{STATUS_LABEL[props.status]}</h3>
        <span className="count">{props.todos.length}</span>
        {props.onAdd && (
          <button type="button" className="icon-btn add-inline" onClick={props.onAdd} aria-label="할 일 추가">
            + 추가
          </button>
        )}
      </header>
      <SortableContext items={props.todos.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="column-list">
          {props.todos.map((t) => (
            <SortableCard key={t.id} todo={t} today={props.today} onEdit={props.onEdit} onDelete={props.onDelete} />
          ))}
          {props.todos.length === 0 && <li className="empty">여기로 끌어다 놓으세요</li>}
        </ul>
      </SortableContext>
    </section>
  )
}

export function Board() {
  const todos = useStore((s) => s.todos)
  const plans = useStore((s) => s.plans)
  const moveTodo = useStore((s) => s.moveTodo)
  const today = todayISO()
  const [date, setDate] = useState(today)
  const [activeId, setActiveId] = useState<string | null>(null)
  const { openCreate, openEdit, openDelete, element } = useTodoDialogs()
  const planDialogs = usePlanDialogs()

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const columns = useMemo(() => {
    const ofDay = todos.filter((t) => t.date === date)
    return Object.fromEntries(
      STATUSES.map((s) => [s, ofDay.filter((t) => t.status === s).sort(sortByOrder)]),
    ) as Record<Status, Todo[]>
  }, [todos, date])

  const overdue = useMemo(
    () => todos.filter((t) => t.status !== 'done' && t.date < today).sort((a, b) => a.date.localeCompare(b.date)),
    [todos, today],
  )

  const plansOfDay = plans.filter((p) => isWithin(date, p.startDate, p.endDate))
  const activeTodo = activeId ? todos.find((t) => t.id === activeId) : undefined

  const onDragStart = (e: DragStartEvent) => setActiveId(String(e.active.id))

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setActiveId(null)
    if (!over) return
    const id = String(active.id)
    const from = active.data.current?.status as Status
    const overId = String(over.id)
    const to = (over.data.current?.status ??
      (overId.startsWith(COLUMN_PREFIX) ? overId.slice(COLUMN_PREFIX.length) : from)) as Status

    const target = columns[to].map((t) => t.id)
    let ordered: string[]
    if (from === to) {
      const oldIndex = target.indexOf(id)
      const newIndex = overId.startsWith(COLUMN_PREFIX) ? target.length - 1 : target.indexOf(overId)
      if (oldIndex === newIndex || newIndex < 0) return
      ordered = arrayMove(target, oldIndex, newIndex)
    } else {
      const index = overId.startsWith(COLUMN_PREFIX) ? target.length : Math.max(0, target.indexOf(overId))
      ordered = [...target.slice(0, index), id, ...target.slice(index)]
    }
    moveTodo(id, to, ordered)
  }

  return (
    <div className="view">
      <div className="toolbar">
        <div className="date-nav">
          <button type="button" className="btn" onClick={() => setDate(shiftDays(date, -1))} aria-label="전날">
            ←
          </button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="날짜" />
          <button type="button" className="btn" onClick={() => setDate(shiftDays(date, 1))} aria-label="다음 날">
            →
          </button>
          {date !== today && (
            <button type="button" className="btn btn-ghost" onClick={() => setDate(today)}>
              오늘
            </button>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => openCreate(date)}>
          + 새 할 일
        </button>
      </div>

      <h2 className="view-title">{formatLong(date)}</h2>

      {plansOfDay.length > 0 && (
        <div className="week-strip">
          {plansOfDay.map((p) => (
            <div key={p.id} className="week-strip-item">
              <span className="week-strip-label">
                이번 주 계획 · <strong>{p.title}</strong>
              </span>
              <ProgressBar value={calcWeeklyProgress(p.id, todos)} label={`${p.title} 진행률`} />
              <div className="panel-actions">
                <button type="button" className="btn btn-sm" aria-label={`${p.title} 계획 수정`} onClick={() => planDialogs.openEdit(p)}>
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
          ))}
        </div>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveId(null)}
      >
        <div className="board">
          {STATUSES.map((s) => (
            <Column
              key={s}
              status={s}
              todos={columns[s]}
              today={today}
              onAdd={s === 'todo' ? () => openCreate(date) : undefined}
              onEdit={openEdit}
              onDelete={openDelete}
            />
          ))}
        </div>
        <DragOverlay>
          {activeTodo && (
            <div className="overlay-card">
              <TodoCard todo={activeTodo} today={today} onEdit={() => {}} onDelete={() => {}} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {overdue.length > 0 && (
        <section className="overdue" aria-label="지난 미완료 할 일">
          <h3>
            지난 미완료 <span className="count">{overdue.length}</span>
          </h3>
          <ul className="plain-list">
            {overdue.map((t) => (
              <li key={t.id}>
                <button type="button" className="link-btn" onClick={() => setDate(t.date)}>
                  {formatShort(t.date)}
                </button>
                <TodoCard todo={t} today={today} showStatus onEdit={openEdit} onDelete={openDelete} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {element}
      {planDialogs.element}
    </div>
  )
}

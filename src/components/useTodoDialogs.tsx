import { useState } from 'react'
import { useStore } from '../store'
import type { Todo } from '../types'
import { ConfirmDialog } from './Modal'
import { TodoForm } from './TodoForm'

type Dialog =
  | { kind: 'create'; date: string; planId?: string }
  | { kind: 'edit'; todo: Todo }
  | { kind: 'delete'; todo: Todo }
  | null

/** 할 일 생성·수정·삭제 다이얼로그를 여러 화면에서 같이 쓰기 위한 훅 */
export function useTodoDialogs() {
  const [dialog, setDialog] = useState<Dialog>(null)
  const deleteTodo = useStore((s) => s.deleteTodo)
  const close = () => setDialog(null)

  const element =
    dialog?.kind === 'create' ? (
      <TodoForm defaultDate={dialog.date} defaultPlanId={dialog.planId} onClose={close} />
    ) : dialog?.kind === 'edit' ? (
      <TodoForm todo={dialog.todo} defaultDate={dialog.todo.date} onClose={close} />
    ) : dialog?.kind === 'delete' ? (
      <ConfirmDialog
        message={`"${dialog.todo.title}"을(를) 삭제할까요? 되돌릴 수 없습니다.`}
        onCancel={close}
        onConfirm={() => {
          deleteTodo(dialog.todo.id)
          close()
        }}
      />
    ) : null

  return {
    openCreate: (date: string, planId?: string) => setDialog({ kind: 'create', date, planId }),
    openEdit: (todo: Todo) => setDialog({ kind: 'edit', todo }),
    openDelete: (todo: Todo) => setDialog({ kind: 'delete', todo }),
    element,
  }
}

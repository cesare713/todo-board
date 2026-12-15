import session from 'express-session'
import type { DB } from './db'

const DAY = 24 * 60 * 60 * 1000

/** express-session 세션을 SQLite sessions 테이블에 저장하는 스토어 */
export class SqliteSessionStore extends session.Store {
  private db: DB

  constructor(db: DB) {
    super()
    this.db = db
    // 만료된 세션 정리
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now())
  }

  private expiresAt(sess: session.SessionData) {
    const exp = sess.cookie?.expires
    return exp ? new Date(exp).getTime() : Date.now() + DAY
  }

  get(sid: string, cb: (err: unknown, session?: session.SessionData | null) => void) {
    try {
      const row = this.db.prepare('SELECT sess, expires_at FROM sessions WHERE sid = ?').get(sid) as
        | { sess: string; expires_at: number }
        | undefined
      if (!row) return cb(null, null)
      if (row.expires_at <= Date.now()) {
        this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid)
        return cb(null, null)
      }
      cb(null, JSON.parse(row.sess))
    } catch (err) {
      cb(err)
    }
  }

  set(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void) {
    try {
      this.db
        .prepare(
          `INSERT INTO sessions (sid, sess, expires_at) VALUES (?, ?, ?)
           ON CONFLICT(sid) DO UPDATE SET sess = excluded.sess, expires_at = excluded.expires_at`,
        )
        .run(sid, JSON.stringify(sess), this.expiresAt(sess))
      cb?.()
    } catch (err) {
      cb?.(err)
    }
  }

  touch(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void) {
    try {
      this.db.prepare('UPDATE sessions SET expires_at = ? WHERE sid = ?').run(this.expiresAt(sess), sid)
      cb?.()
    } catch (err) {
      cb?.(err)
    }
  }

  destroy(sid: string, cb?: (err?: unknown) => void) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid)
      cb?.()
    } catch (err) {
      cb?.(err)
    }
  }
}

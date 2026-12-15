import Database from 'better-sqlite3'
import fs from 'node:fs'
import path from 'node:path'
import { runMigrations } from './db'

try {
  process.loadEnvFile('.env')
} catch {
  // .env 없음
}

const file = process.env.DATABASE_PATH ?? './data/app.db'
fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true })
const db = new Database(file)
db.pragma('foreign_keys = ON')
const ran = runMigrations(db)
console.log(ran.length ? `적용한 마이그레이션: ${ran.join(', ')}` : '적용할 마이그레이션이 없습니다.')
db.close()

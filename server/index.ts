import path from 'node:path'
import { createApp } from './app'
import { loadConfig } from './config'
import { openDb } from './db'

try {
  process.loadEnvFile('.env')
} catch {
  // .env가 없으면 이미 설정된 환경 변수만 사용한다
}

const config = loadConfig()
const db = openDb(config.databasePath)
const app = createApp(config, db, { staticDir: path.resolve('dist') })

app.listen(config.port, () => {
  console.log(`[server] http://localhost:${config.port} (DB: ${config.databasePath})`)
})

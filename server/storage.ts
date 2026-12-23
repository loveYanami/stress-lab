import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { StoredRun } from '../shared/types.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const dataDir = path.join(root, 'data')
export const runsDir = path.join(dataDir, 'runs')
const privateDir = path.join(dataDir, 'private')
const settingsPath = path.join(privateDir, 'settings.json')

export async function ensureStorage() {
  await Promise.all([
    mkdir(runsDir, { recursive: true }),
    mkdir(privateDir, { recursive: true }),
  ])
}

export async function saveApiKey(apiKey: string) {
  await ensureStorage()
  await writeFile(settingsPath, JSON.stringify({ apiKey }, null, 2), {
    encoding: 'utf8',
    mode: 0o600,
  })
  process.env.DEEPSEEK_API_KEY = apiKey
}

export async function loadApiKey() {
  if (process.env.DEEPSEEK_API_KEY) return
  try {
    const saved = JSON.parse(await readFile(settingsPath, 'utf8')) as { apiKey?: string }
    if (saved.apiKey) process.env.DEEPSEEK_API_KEY = saved.apiKey
  } catch {
    // First run or unreadable local settings: the UI will ask for a key.
  }
}

export function runDirectory(id: string) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error('Invalid run id')
  return path.join(runsDir, id)
}

export async function persistRun(run: StoredRun) {
  const dir = runDirectory(run.id)
  await mkdir(dir, { recursive: true })
  const resultPath = path.join(dir, 'result.json')
  await writeFile(resultPath, JSON.stringify(run, null, 2), 'utf8')
  await Promise.all([
    writeFile(path.join(dir, 'candidate.cpp'), run.candidateCode, 'utf8'),
    writeFile(path.join(dir, 'reference.cpp'), run.referenceCode, 'utf8'),
    writeFile(path.join(dir, 'generator.cpp'), run.generatorCode, 'utf8'),
    run.counterexample
      ? writeFile(path.join(dir, 'counterexample.txt'), run.counterexample.input, 'utf8')
      : Promise.resolve(),
  ])
}

export async function getStoredRun(id: string): Promise<StoredRun> {
  const resultPath = path.join(runDirectory(id), 'result.json')
  let lastError: unknown
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return JSON.parse(await readFile(resultPath, 'utf8'))
    } catch (error) {
      lastError = error
      await new Promise((resolve) => setTimeout(resolve, 15))
    }
  }
  throw lastError
}

export async function listStoredRuns(): Promise<StoredRun[]> {
  await ensureStorage()
  const entries = await readdir(runsDir, { withFileTypes: true })
  const runs = await Promise.all(
    entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
      try {
        return await getStoredRun(entry.name)
      } catch {
        return null
      }
    }),
  )
  return runs
    .filter((run): run is StoredRun => Boolean(run))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 30)
}

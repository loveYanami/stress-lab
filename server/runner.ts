import { spawn } from 'node:child_process'
import { access, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { writeFile } from 'node:fs/promises'
import type { Counterexample, StoredRun } from '../shared/types.js'
import { persistRun, runDirectory } from './storage.js'

interface ProcessResult {
  code: number | null
  stdout: string
  stderr: string
  durationMs: number
  timedOut: boolean
  outputExceeded: boolean
  spawnError?: string
}

async function exists(file: string) {
  try {
    await access(file)
    return true
  } catch {
    return false
  }
}

export async function findCompiler() {
  let compiler = process.env.CXX || ''
  if (!compiler) {
    const candidates = process.platform === 'win32'
      ? [
          'C:\\msys64\\ucrt64\\bin\\g++.exe',
          'C:\\msys64\\mingw64\\bin\\g++.exe',
          'C:\\msys64\\clang64\\bin\\clang++.exe',
          'C:\\mingw64\\bin\\g++.exe',
        ]
      : ['/usr/bin/g++', '/usr/local/bin/g++', '/usr/bin/clang++']
    for (const candidate of candidates) if (await exists(candidate)) {
      compiler = candidate
      break
    }
  }
  if (!compiler) compiler = 'g++'
  if (path.isAbsolute(compiler)) process.env.STRESS_COMPILER_BIN = path.dirname(compiler)
  return compiler
}

function killTree(pid: number | undefined) {
  if (!pid) return
  if (process.platform === 'win32') {
    const killer = spawn('taskkill', ['/pid', String(pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' })
    killer.on('error', () => undefined)
  } else {
    try { process.kill(-pid, 'SIGKILL') } catch { /* Process already exited. */ }
  }
}

export function runProcess(
  command: string,
  args: string[],
  options: { input?: string; timeoutMs: number; outputLimitKb?: number; cwd?: string },
): Promise<ProcessResult> {
  return new Promise((resolve) => {
    const started = performance.now()
    const outputLimit = (options.outputLimitKb || 1024) * 1024
    const child = spawn(command, args, {
      cwd: options.cwd,
      windowsHide: true,
      detached: process.platform !== 'win32',
      env: process.platform === 'win32' && process.env.STRESS_COMPILER_BIN
        ? { ...process.env, PATH: `${process.env.STRESS_COMPILER_BIN};${process.env.PATH || ''}` }
        : process.env,
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let stdoutSize = 0
    let stderrSize = 0
    let timedOut = false
    let outputExceeded = false
    let spawnError: string | undefined
    let resolved = false

    const finish = (code: number | null) => {
      if (resolved) return
      resolved = true
      clearTimeout(timer)
      resolve({
        code,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        durationMs: Math.round(performance.now() - started),
        timedOut,
        outputExceeded,
        spawnError,
      })
    }

    const timer = setTimeout(() => {
      timedOut = true
      killTree(child.pid)
    }, options.timeoutMs)

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdoutSize < outputLimit) {
        stdout.push(chunk.subarray(0, Math.max(0, outputLimit - stdoutSize)))
      }
      stdoutSize += chunk.length
      if (stdoutSize > outputLimit && !outputExceeded) {
        outputExceeded = true
        killTree(child.pid)
      }
    })
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderrSize < 64 * 1024) {
        stderr.push(chunk.subarray(0, Math.max(0, 64 * 1024 - stderrSize)))
        stderrSize += chunk.length
      }
    })
    child.on('error', (error) => {
      spawnError = error.message
      finish(null)
    })
    child.stdin.on('error', () => undefined)
    child.on('close', finish)
    if (options.input) child.stdin.write(options.input)
    child.stdin.end()
  })
}

export async function compileSource(source: string, name: string, directory: string, standard: string) {
  const absoluteDirectory = path.resolve(directory)
  await mkdir(absoluteDirectory, { recursive: true })
  const sourcePath = path.join(absoluteDirectory, `${name}.cpp`)
  const binaryPath = path.join(absoluteDirectory, process.platform === 'win32' ? `${name}.exe` : name)
  await writeFile(sourcePath, source, 'utf8')
  const compiler = await findCompiler()
  const result = await runProcess(compiler, [
    `-std=${standard}`,
    '-O2',
    '-pipe',
    sourcePath,
    '-o',
    binaryPath,
  ], { timeoutMs: 30_000, outputLimitKb: 1024, cwd: absoluteDirectory })
  return { compiler, sourcePath, binaryPath, result }
}

export function tokenEqual(a: string, b: string) {
  const tokensA = a.trim() ? a.trim().split(/\s+/) : []
  const tokensB = b.trim() ? b.trim().split(/\s+/) : []
  return tokensA.length === tokensB.length && tokensA.every((token, index) => token === tokensB[index])
}

function processFailure(result: ProcessResult): 'TLE' | 'RE' | null {
  if (result.timedOut) return 'TLE'
  if (result.outputExceeded || result.spawnError || result.code !== 0) return 'RE'
  return null
}

export async function executeStress(
  run: StoredRun,
  hooks: { isCancelled: () => boolean; update: () => Promise<void> },
) {
  const dir = runDirectory(run.id)
  const referenceLabel = run.mode === 'brute' ? '暴力程序' : '正解程序'
  const buildDir = path.join(dir, 'build')
  const touch = async (message?: string) => {
    run.updatedAt = new Date().toISOString()
    if (message) {
      run.logs.push(message)
      run.logs = run.logs.slice(-120)
    }
    await hooks.update()
  }

  try {
    run.status = 'compiling'
    run.message = `正在编译待测、${referenceLabel}和数据生成器…`
    await touch(run.message)
    const [candidate, reference, generator] = await Promise.all([
      compileSource(run.candidateCode, 'candidate', buildDir, run.config.standard),
      compileSource(run.referenceCode, 'reference', buildDir, run.config.standard),
      compileSource(run.generatorCode, 'generator', buildDir, run.config.standard),
    ])
    run.compilerPath = candidate.compiler
    for (const [label, compiled] of [['待测程序', candidate], [referenceLabel, reference], ['数据生成器', generator]] as const) {
      if (compiled.result.code !== 0 || compiled.result.spawnError) {
        throw new Error(`${label}编译失败：\n${compiled.result.stderr || compiled.result.spawnError || '未知编译错误'}`)
      }
    }
    await touch('三份代码编译完成。')

    run.status = 'sample_testing'
    run.message = '正在执行样例预检…'
    await touch(run.message)
    for (let index = 0; index < run.problem.samples.length; index++) {
      const sample = run.problem.samples[index]
      if (!sample.input || !sample.output) continue
      const ref = await runProcess(reference.binaryPath, [], {
        input: sample.input,
        timeoutMs: run.config.timeLimitMs,
        outputLimitKb: run.config.outputLimitKb,
      })
      const candidateResult = await runProcess(candidate.binaryPath, [], {
        input: sample.input,
        timeoutMs: run.config.timeLimitMs,
        outputLimitKb: run.config.outputLimitKb,
      })
      if (processFailure(ref) || !tokenEqual(ref.stdout, sample.output)) {
        throw new Error(`${referenceLabel}未通过样例 ${index + 1}，已停止。请检查样例识别结果或${referenceLabel}代码。`)
      }
      const candidateFailure = processFailure(candidateResult)
      if (candidateFailure || !tokenEqual(candidateResult.stdout, sample.output)) {
        run.status = 'failed'
        run.message = `待测程序未通过样例 ${index + 1}。`
        run.counterexample = {
          round: 0,
          seed: run.config.startSeed,
          kind: candidateFailure || 'SAMPLE_WA',
          input: sample.input,
          expected: sample.output,
          actual: candidateResult.stdout,
          referenceTimeMs: ref.durationMs,
          candidateTimeMs: candidateResult.durationMs,
          stderr: candidateResult.stderr,
        }
        await touch(run.message)
        return run
      }
    }
    await touch(run.problem.samples.length ? '样例预检通过。' : '没有可执行的完整样例，跳过样例预检。')

    run.status = 'running'
    run.message = '正在进行随机对拍…'
    await touch(run.message)
    const startSeed = BigInt(run.config.startSeed)
    for (let round = 1; round <= run.config.rounds; round++) {
      if (hooks.isCancelled()) {
        run.status = 'cancelled'
        run.message = `已在第 ${round} 轮前停止。`
        await touch(run.message)
        return run
      }
      const seed = (startSeed + BigInt(round - 1)).toString()
      const generated = await runProcess(generator.binaryPath, [seed], {
        timeoutMs: Math.max(2000, run.config.timeLimitMs),
        outputLimitKb: run.config.outputLimitKb,
      })
      if (processFailure(generated)) {
        throw new Error(`数据生成器在第 ${round} 轮运行失败：${generated.stderr || (generated.timedOut ? '生成超时' : '退出码异常')}`)
      }
      if (!generated.stdout.trim()) throw new Error(`数据生成器在第 ${round} 轮没有输出数据。`)
      const input = generated.stdout
      const ref = await runProcess(reference.binaryPath, [], {
        input,
        timeoutMs: run.config.timeLimitMs,
        outputLimitKb: run.config.outputLimitKb,
      })
      const referenceFailure = processFailure(ref)
      if (referenceFailure) {
        throw new Error(`${referenceLabel}在第 ${round} 轮出现 ${referenceFailure}，请检查数据生成器或${referenceLabel}。\n${ref.stderr}`)
      }
      const candidateResult = await runProcess(candidate.binaryPath, [], {
        input,
        timeoutMs: run.config.timeLimitMs,
        outputLimitKb: run.config.outputLimitKb,
      })
      const candidateFailure = processFailure(candidateResult)
      if (candidateFailure || !tokenEqual(ref.stdout, candidateResult.stdout)) {
        run.status = 'failed'
        run.message = `第 ${round} 轮发现${candidateFailure ? candidateFailure : '输出不一致'}，反例已保存。`
        const counterexample: Counterexample = {
          round,
          seed,
          kind: candidateFailure || 'WA',
          input,
          expected: ref.stdout,
          actual: candidateResult.stdout,
          referenceTimeMs: ref.durationMs,
          candidateTimeMs: candidateResult.durationMs,
          stderr: candidateResult.stderr,
        }
        run.counterexample = counterexample
        await touch(run.message)
        return run
      }
      run.progress = round
      if (round === 1 || round % 5 === 0 || round === run.config.rounds) {
        run.message = `已通过 ${round} / ${run.config.rounds} 轮。`
        await touch()
      }
    }
    run.status = 'passed'
    run.message = `全部 ${run.config.rounds} 轮输出一致。`
    await touch(run.message)
    return run
  } catch (error) {
    run.status = 'error'
    run.error = error instanceof Error ? error.message : String(error)
    run.message = run.error
    await touch()
    return run
  }
}

export async function replayCounterexample(stored: StoredRun) {
  if (!stored.counterexample) throw new Error('该任务没有可复现的反例。')
  const dir = path.join(runDirectory(stored.id), 'replay')
  const [candidate, reference] = await Promise.all([
    compileSource(stored.candidateCode, 'candidate', dir, stored.config.standard),
    compileSource(stored.referenceCode, 'reference', dir, stored.config.standard),
  ])
  if (candidate.result.code !== 0 || reference.result.code !== 0) throw new Error('复现代码编译失败。')
  const input = stored.counterexample.input
  const [actual, expected] = await Promise.all([
    runProcess(candidate.binaryPath, [], { input, timeoutMs: stored.config.timeLimitMs, outputLimitKb: stored.config.outputLimitKb }),
    runProcess(reference.binaryPath, [], { input, timeoutMs: stored.config.timeLimitMs, outputLimitKb: stored.config.outputLimitKb }),
  ])
  return {
    reproduced: !tokenEqual(actual.stdout, expected.stdout) || Boolean(processFailure(actual)) || Boolean(processFailure(expected)),
    actual: actual.stdout,
    expected: expected.stdout,
    candidateStatus: processFailure(actual) || 'OK',
    referenceStatus: processFailure(expected) || 'OK',
    candidateTimeMs: actual.durationMs,
    referenceTimeMs: expected.durationMs,
  }
}

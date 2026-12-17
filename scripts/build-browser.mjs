// 浏览器版构建脚本：用 esbuild 把 Cordis 内核 + plugins/*.js 打包成纯静态站点 browser/dist/。
// 产物：
//   browser/dist/index.html
//   browser/dist/style.css               （public/style.css + browser/extra.css）
//   browser/dist/assets/app.js           （浏览器入口 + Cordis 内核 + 全部游戏插件）
//   browser/dist/assets/mods/chaos.js    （live-mods 运行中动态 import 的 chaos 模组，路径与 import.meta.url 对齐）
// 不使用任何 CDN 或外部资源，可离线/任意静态服务器托管。

import { build } from 'esbuild'
import { mkdir, readFile, writeFile, rm, cp, stat, readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
export const repoRoot = path.resolve(here, '..')
export const distDir = path.join(repoRoot, 'browser', 'dist')

const minify = !process.argv.includes('--no-minify')

async function size(file) {
  const info = await stat(file)
  return `${(info.size / 1024).toFixed(1)} KB`
}

export async function buildBrowser({ outDir = distDir, quiet = false } = {}) {
  const out = path.resolve(outDir)
  await rm(out, { recursive: true, force: true })
  await mkdir(path.join(out, 'assets', 'mods'), { recursive: true })

  // 1) 入口：browser/main.js → 打包 cordis + @cordisjs/timer + plugins/*
  await build({
    absWorkingDir: repoRoot,
    entryPoints: ['browser/main.js'],
    outfile: path.join(out, 'assets', 'app.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    charset: 'utf8',
    minify,
    legalComments: 'none',
    logLevel: 'silent',
  })

  // 2) chaos 模组单独成块：plugins/live-mods.js 在运行中按
  //    new URL('./mods/chaos.js', import.meta.url) 动态 import 它。
  //    app.js 在 assets/ 下，所以它必须位于 assets/mods/chaos.js。
  await build({
    absWorkingDir: repoRoot,
    entryPoints: ['plugins/mods/chaos.js'],
    outfile: path.join(out, 'assets', 'mods', 'chaos.js'),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    charset: 'utf8',
    minify,
    legalComments: 'none',
    logLevel: 'silent',
  })

  // 3) 页面与样式（复用服务端版样式 + 浏览器版补充样式）
  await cp(path.join(repoRoot, 'browser', 'index.html'), path.join(out, 'index.html'))
  const baseCss = await readFile(path.join(repoRoot, 'public', 'style.css'), 'utf8')
  const extraCss = await readFile(path.join(repoRoot, 'browser', 'extra.css'), 'utf8')
  await writeFile(path.join(out, 'style.css'), `${baseCss}\n${extraCss}`)

  // 4) 静态美术素材（标题页主视觉 hero.webp / 头像 avatar.webp 等），按原文件名放进 assets/
  const assetDir = path.join(repoRoot, 'browser', 'public-assets')
  const assetFiles = []
  try {
    for (const name of await readdir(assetDir)) {
      const src = path.join(assetDir, name)
      const info = await stat(src)
      if (!info.isFile()) continue
      await cp(src, path.join(out, 'assets', name))
      assetFiles.push(`assets/${name}`)
    }
  } catch {}

  if (!quiet) {
    console.log('[build-browser] 产物已写入', path.relative(repoRoot, out) + '/')
    for (const rel of ['index.html', 'style.css', 'assets/app.js', 'assets/mods/chaos.js', ...assetFiles]) {
      console.log(`  - ${rel}  ${await size(path.join(out, rel))}`)
    }
  }

  return out
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await buildBrowser()
}

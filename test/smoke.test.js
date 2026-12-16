import test from 'node:test'
import assert from 'node:assert/strict'
import { Context } from 'cordis'
import Fs from '@cordisjs/fs'
import NodeFs from '@cordisjs/fs-node'
import Include from '@cordisjs/include'
import { Spec } from '@cordisjs/spec'

test('配置树装载 → 服务可用 → 卸载清空', async () => {
  const ctx = new Context()
  await ctx.use(Fs)
  await ctx.use(NodeFs)

  const fiber = await ctx.use(Include, { path: './cordis.test.yml' })
  await fiber.ctx[Spec.hostKey].settle()

  assert.ok(ctx.get('std:logger'), 'logger 服务应已提供')
  assert.ok(ctx.get('std:env'), 'env 服务应已提供')

  const hello = ctx.get('hello')
  assert.ok(hello, 'hello 服务应已提供')
  assert.equal(hello.greet('world'), 'Cheems, world!')
  assert.equal(typeof hello.stats().ticks, 'number')

  await fiber.ctx.fiber.dispose()
  assert.equal(ctx.get('hello'), undefined, '卸载后服务应消失')
})

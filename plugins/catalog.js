// 插件目录：可逆的插件登记表。
// 每个插件在 apply 里用 ctx.effect(() => catalog.register(...)) 登记自己，
// 卸载时登记自动撤销；HUD / 网页插件面板 / /api/status 都从这份目录读数据。

const KIND_RANK = { core: 0, system: 1, mod: 2 }

export const name = 'game:catalog'

export function apply(ctx) {
  const entries = new Map()

  const catalog = {
    register(id, meta = {}) {
      if (typeof id !== 'string' || !id) throw new Error('catalog.register: id required')
      if (entries.has(id)) throw new Error(`catalog: duplicate plugin id "${id}"`)
      const entry = {
        id,
        name: meta.name ?? id,
        kind: meta.kind ?? 'system',
        description: meta.description ?? '',
      }
      entries.set(id, entry)
      return () => {
        if (entries.get(id) === entry) entries.delete(id)
      }
    },
    has(id) { return entries.has(id) },
    get(id) { return entries.get(id) },
    get count() { return entries.size },
    list() {
      return [...entries.values()]
        .map(entry => ({ ...entry }))
        .sort((a, b) => (KIND_RANK[a.kind] ?? 9) - (KIND_RANK[b.kind] ?? 9)
          || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    },
  }

  ctx.provide('game:catalog', catalog)

  ctx.effect(() => catalog.register('catalog', {
    name: '插件目录',
    kind: 'core',
    description: '可逆的插件登记表：HUD 与网页插件面板的数据来源',
  }))
}

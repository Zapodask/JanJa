import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { canPlay } from '../src/shared/games/ultima/cards'
import type { UltimaView } from '../src/shared/games/ultima/types'
import { GAMES } from '../src/shared/games/registry'
import { seededRng } from '../src/shared/games/types'
import type { ServerMessage } from '../src/shared/protocol'
import { RoomCore, type Conn, type ConnData, type RoomConfig } from '../src/worker/core'
import type { GameSnapshot } from '../src/worker/game/host'

/** Integração: servidor (RoomCore + GameHost) com a Última Carta real (vez conferida pelo `ref`, aviso e denúncia fora da vez), por mensagens. */
const HOST_KEY = 'chave'
class C implements Conn {
  inbox: ServerMessage[] = []
  d: ConnData = {}
  constructor(public r: Room) {}
  send(m: ServerMessage) {
    this.inbox.push(m)
  }
  close() {}
  data() {
    return this.d
  }
  setData(d: ConnData) {
    this.d = d
  }
  view(): UltimaView | undefined {
    return this.inbox.filter((m) => m.type === 'game-view').at(-1)?.view as UltimaView | undefined
  }
  seq(): number {
    return this.inbox.filter((m) => m.type === 'game-view').at(-1)?.seq ?? 0
  }
  async say(msg: unknown) {
    await this.r.core.onMessage(this, JSON.stringify(msg))
  }
}
class Room {
  conns: C[] = []
  now = 5_000_000
  stored: GameSnapshot | null = null
  n = 0
  core = new RoomCore({
    conns: () => this.conns,
    config: (): RoomConfig => ({ hostKeyHash: createHash('sha256').update(HOST_KEY).digest('hex'), requireApproval: false }),
    hash: async (t) => createHash('sha256').update(t).digest('hex'),
    newId: () => `id${++this.n}`,
    iceServers: async () => [],
    now: () => this.now,
    rng: () => seededRng(42),
    loadGame: () => this.stored ?? undefined,
    saveGame: (s) => {
      this.stored = s ? (JSON.parse(JSON.stringify(s)) as GameSnapshot) : null
    },
    registry: GAMES
  })
  async join(name: string, key?: string) {
    const c = new C(this)
    this.conns.push(c)
    await c.say({ type: 'join', name, clientId: `cid-${name}-000000`, hostKey: key })
    return c
  }
}

const errors = (c: C) => c.inbox.filter((m) => m.type === 'game-error')

describe('servidor + Última Carta', () => {
  it('10 pessoas sentam (a 11ª não), as opções valem e cada um recebe só a própria mão', async () => {
    const r = new Room()
    const ps = [await r.join('P0', HOST_KEY)]
    for (let i = 1; i <= 10; i++) ps.push(await r.join(`P${i}`))
    await ps[0].say({ type: 'game-open', gameId: 'ultima', options: { sevenSwap: true, zeroRotate: true, drawMode: 'ate-achar' } })
    for (const p of ps) await p.say({ type: 'game-sit' })
    expect(errors(ps[10])).toHaveLength(1)
    await ps[0].say({ type: 'game-start' })
    const v = ps[0].view()!
    expect(v.players).toHaveLength(10)
    expect(v.options).toEqual({ sevenSwap: true, zeroRotate: true, drawMode: 'ate-achar' })
    expect(v.hand).toHaveLength(7)
    expect(ps[10].view()!.hand).toEqual([])
    for (const p of ps.slice(1, 10)) for (const c of p.view()!.hand) expect(JSON.stringify(v)).not.toContain(`"${c}"`)

    // quem é da vez compra; o mesmo clique de novo (ref velho) não compra duas vezes
    const t = ps[v.turn!]
    const before = t.view()!
    const msg = { type: 'game-action', seq: t.seq(), action: { type: 'draw', ref: before.ref } }
    await t.say(msg)
    const after = t.view()!
    expect(after.hand.length).toBeGreaterThan(7)
    expect(after.drawn && canPlay(after.drawn, after.top, after.color, after.hand)).toBe(true)
    await t.say(msg)
    expect(t.view()!.hand).toHaveLength(after.hand.length)
    expect(errors(t)).toHaveLength(1)
  })
})

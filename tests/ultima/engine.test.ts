import { describe, expect, it } from 'vitest'
import { canPlay, cardName, fullDeck, isNumber } from '../../src/shared/games/ultima/cards'
import { apply, parseAction, parseOptions, setPresence, setup, tick, view, type UltimaState } from '../../src/shared/games/ultima/engine'
import { AWAY_MS, DECIDE_MS, DEFAULT_ULTIMA_OPTIONS, type UltimaAction, type UltimaIntent, type UltimaOptions } from '../../src/shared/games/ultima/types'
import { isGameError, seededRng, type GameCtx } from '../../src/shared/games/types'

const T0 = 1_000_000
const ctx = (now = T0): GameCtx => ({ now, rng: seededRng(7) })

/** mesa montada: mãos e carta de cima escolhidas, o resto no monte; quem joga é o 0 */
function table(hands: string[][], top: string, options: Partial<UltimaOptions> = {}, stockTop: string[] = []): UltimaState {
  const players = hands.map((_, i) => ({ playerId: `p${i}`, name: `P${i}` }))
  const s = setup(players, { ...DEFAULT_ULTIMA_OPTIONS, ...options }, ctx()).state
  const used = new Set([...hands.flat(), top, ...stockTop])
  s.hands = hands.map((h) => [...h])
  s.discard = [top]
  s.color = top[0] as UltimaState['color']
  // stockTop[0] é a primeira a sair
  s.stock = [...fullDeck().filter((c) => !used.has(c)), ...[...stockTop].reverse()]
  s.turn = 0
  return s
}
const raw = (s: UltimaState, p: number, a: UltimaIntent, now = T0) => apply(s, `p${p}`, { ref: s.ref, ...a } as UltimaAction, ctx(now))
function act(s: UltimaState, p: number, a: UltimaIntent, now = T0): UltimaState {
  const r = raw(s, p, a, now)
  if (isGameError(r)) throw new Error(r.message)
  return r.state
}
const fails = (s: UltimaState, p: number, a: UltimaIntent): string => {
  const r = raw(s, p, a)
  if (!isGameError(r)) throw new Error('deveria recusar')
  return r.message
}

describe('Última Carta: baralho e combinação', () => {
  it('108 cartas sem repetir', () => {
    const d = fullDeck()
    expect(d).toHaveLength(108)
    expect(new Set(d).size).toBe(108)
    expect(d.filter((c) => c.includes('-0.'))).toHaveLength(4)
    expect(d.filter((c) => c[0] === 'x')).toHaveLength(8)
  })
  it('mesma cor, mesma face ou coringa; +4 só sem a cor da mesa', () => {
    expect(canPlay('r-3.1', 'r-9.1', 'r', [])).toBe(true)
    expect(canPlay('b-9.1', 'r-9.1', 'r', [])).toBe(true)
    expect(canPlay('b-pula.1', 'g-pula.1', 'g', [])).toBe(true)
    expect(canPlay('b-3.1', 'r-9.1', 'r', [])).toBe(false)
    expect(canPlay('x-coringa.1', 'r-9.1', 'r', ['r-1.1'])).toBe(true)
    expect(canPlay('x-mais4.1', 'r-9.1', 'r', ['x-mais4.1', 'r-1.1'])).toBe(false)
    expect(canPlay('x-mais4.1', 'r-9.1', 'r', ['x-mais4.1', 'b-9.1'])).toBe(true)
    // depois de um coringa vale a cor pedida
    expect(canPlay('g-3.1', 'x-coringa.1', 'g', [])).toBe(true)
    expect(canPlay('r-3.1', 'x-coringa.1', 'g', [])).toBe(false)
  })
  it('nomes', () => {
    expect([cardName('b-7.1'), cardName('r-mais2.2'), cardName('x-mais4.3')]).toEqual(['7 azul', '+2 vermelho', 'Coringa +4'])
  })
})

describe('Última Carta: mesa', () => {
  it('10 pessoas: 7 cartas cada, um número na mesa e o resto no monte', () => {
    for (let seed = 1; seed < 30; seed++) {
      const players = Array.from({ length: 10 }, (_, i) => ({ playerId: `p${i}`, name: `P${i}` }))
      const s = setup(players, DEFAULT_ULTIMA_OPTIONS, { now: T0, rng: seededRng(seed) }).state
      expect(s.hands.every((h) => h.length === 7)).toBe(true)
      expect(isNumber(s.discard[0])).toBe(true)
      expect(s.stock).toHaveLength(108 - 70 - 1)
    }
  })

  it('opções e ações inválidas são recusadas', () => {
    expect(parseOptions(undefined)).toEqual(DEFAULT_ULTIMA_OPTIONS)
    expect(isGameError(parseOptions({ drawMode: 'todas' }))).toBe(true)
    expect(isGameError(parseOptions({ sevenSwap: 1 }))).toBe(true)
    for (const a of [null, {}, { type: 'play', ref: 0 }, { type: 'play', card: 'r-3.1' }, { type: 'play', card: 'r-3.1', color: 'x', ref: 0 }, { type: 'play', card: 'r-7.1', target: -1, ref: 0 }, { type: 'draw' }])
      expect(isGameError(parseAction(a))).toBe(true)
    expect(parseAction({ type: 'ultima', lixo: 1 })).toEqual({ type: 'ultima' })
  })

  it('cada um vê só a própria mão; a compra não diz as cartas', () => {
    const s = table([['r-1.1', 'b-2.1'], ['g-3.1', 'g-4.1']], 'r-9.1', {}, ['g-8.1'])
    const v = view(s, 'p0', T0)
    expect(v.hand).toEqual(['r-1.1', 'b-2.1'])
    expect(v.playable).toEqual(['r-1.1'])
    expect(JSON.stringify(v)).not.toContain('g-3.1')
    expect(view(s, 'p1', T0).playable).toEqual([])
    expect(JSON.stringify(view(s, null, T0))).not.toMatch(/r-1\.1|g-3\.1/)
    const r = raw(s, 0, { type: 'draw' })
    expect(JSON.stringify(!isGameError(r) && r.events)).not.toContain('g-8.1')
  })

  it('joga e passa a vez; fora da vez, carta errada e clique velho não valem', () => {
    const s = table([['r-1.1', 'b-2.1', 'b-3.1'], ['g-1.1', 'g-4.1', 'g-5.1'], ['y-1.1', 'y-2.1', 'y-3.1']], 'r-9.1')
    expect(fails(s, 1, { type: 'play', card: 'g-1.1' })).toMatch(/vez/)
    expect(fails(s, 0, { type: 'play', card: 'b-2.1' })).toMatch(/combina/)
    expect(fails(s, 0, { type: 'play', card: 'g-1.1' })).toMatch(/mão/)
    const a = act(s, 0, { type: 'play', card: 'r-1.1' })
    expect([a.turn, a.color, a.discard.at(-1)]).toEqual([1, 'r', 'r-1.1'])
    const old = apply(a, 'p1', { type: 'draw', ref: 0 }, ctx())
    expect(isGameError(old) && old.message).toMatch(/mudou/)
    expect(act(a, 1, { type: 'play', card: 'g-1.1' }).color).toBe('g')
  })

  it('pula, inverte, +2 e +4', () => {
    const h = (c: string) => [[c, 'b-2.1', 'b-3.1'], ['g-1.1', 'g-4.1', 'g-5.1'], ['y-1.1', 'y-2.1', 'y-3.1']]
    expect(act(table(h('r-pula.1'), 'r-9.1'), 0, { type: 'play', card: 'r-pula.1' }).turn).toBe(2)
    const inv = act(table(h('r-inverte.1'), 'r-9.1'), 0, { type: 'play', card: 'r-inverte.1' })
    expect([inv.turn, inv.dir]).toEqual([2, -1])
    const two = act(table(h('r-mais2.1'), 'r-9.1'), 0, { type: 'play', card: 'r-mais2.1' })
    expect([two.turn, two.hands[1].length]).toEqual([2, 5])
    const s4 = table(h('x-mais4.1'), 'r-9.1')
    expect(fails(s4, 0, { type: 'play', card: 'x-mais4.1' })).toMatch(/cor/)
    const four = act(s4, 0, { type: 'play', card: 'x-mais4.1', color: 'y' })
    expect([four.turn, four.hands[1].length, four.color]).toEqual([2, 7, 'y'])
    expect(fails(table(h('x-mais4.1'), 'b-9.1'), 0, { type: 'play', card: 'x-mais4.1', color: 'y' })).toMatch(/\+4/)
  })

  it('com 2 pessoas, inverter e pular jogam de novo', () => {
    for (const c of ['r-inverte.1', 'r-pula.1', 'r-mais2.1']) expect(act(table([[c, 'b-2.1', 'b-3.1'], ['g-1.1', 'g-4.1']], 'r-9.1'), 0, { type: 'play', card: c }).turn).toBe(0)
  })
})

describe('Última Carta: comprar', () => {
  const hands = [['b-1.1', 'b-2.1'], ['g-1.1', 'g-4.1']]
  it('uma: não serviu, passa a vez', () => {
    const a = act(table(hands, 'r-9.1', {}, ['g-8.1']), 0, { type: 'draw' })
    expect([a.turn, a.hands[0].length, a.phase]).toEqual([1, 3, 'jogar'])
  })
  it('uma: serviu, joga ela ou passa (e só ela)', () => {
    const a = act(table([['b-1.1', 'r-2.1'], hands[1]], 'r-9.1', {}, ['r-8.1']), 0, { type: 'draw' })
    expect([a.turn, a.phase, a.drawn]).toEqual([0, 'comprou', 'r-8.1'])
    expect(view(a, 'p0', T0).playable).toEqual(['r-8.1'])
    expect(fails(a, 0, { type: 'play', card: 'r-2.1' })).toMatch(/que veio/)
    expect(fails(a, 0, { type: 'draw' })).toMatch(/já comprou/)
    expect(act(a, 0, { type: 'pass' }).turn).toBe(1)
    expect(act(a, 0, { type: 'play', card: 'r-8.1' }).discard.at(-1)).toBe('r-8.1')
  })
  it('até achar: compra até servir e tem que jogar', () => {
    const a = act(table(hands, 'r-9.1', { drawMode: 'ate-achar' }, ['g-8.1', 'b-5.1', 'y-3.1', 'r-6.1', 'r-7.1']), 0, { type: 'draw' })
    expect([a.turn, a.phase, a.drawn, a.hands[0].length]).toEqual([0, 'comprou', 'r-6.1', 6])
    expect(view(a, 'p0', T0).canPass).toBe(false)
    expect(fails(a, 0, { type: 'pass' })).toMatch(/jogou/)
    expect(act(a, 0, { type: 'play', card: 'r-6.1' }).turn).toBe(1)
  })
  it('monte vazio: embaralha o descarte; sem carta nenhuma, passa', () => {
    const s = table(hands, 'r-9.1')
    s.stock = []
    expect(act(s, 0, { type: 'draw' }).turn).toBe(1)
    s.discard = ['y-1.1', 'y-2.1', 'r-9.1']
    const a = act(s, 0, { type: 'draw' })
    expect([a.discard, a.stock.length, a.hands[0].length]).toEqual([['r-9.1'], 1, 3])
  })
})

describe('Última Carta: 7 e 0', () => {
  const h = (c: string) => [[c, 'b-2.1', 'b-3.1'], ['g-1.1'], ['y-1.1', 'y-2.1', 'y-3.1', 'y-4.1']]
  it('desligado: 7 e 0 são números comuns', () => {
    expect(act(table(h('r-7.1'), 'r-9.1'), 0, { type: 'play', card: 'r-7.1' }).hands[0]).toEqual(['b-2.1', 'b-3.1'])
    expect(act(table(h('r-0.1'), 'r-9.1'), 0, { type: 'play', card: 'r-0.1' }).hands[0]).toEqual(['b-2.1', 'b-3.1'])
  })
  it('7 troca com quem você escolher', () => {
    const s = table(h('r-7.1'), 'r-9.1', { sevenSwap: true })
    expect(fails(s, 0, { type: 'play', card: 'r-7.1' })).toMatch(/trocar/)
    expect(fails(s, 0, { type: 'play', card: 'r-7.1', target: 0 })).toMatch(/trocar/)
    expect(fails(s, 0, { type: 'play', card: 'r-7.1', target: 3 })).toMatch(/trocar/)
    const a = act(s, 0, { type: 'play', card: 'r-7.1', target: 2 })
    expect(a.hands).toEqual([['y-1.1', 'y-2.1', 'y-3.1', 'y-4.1'], ['g-1.1'], ['b-2.1', 'b-3.1']])
  })
  it('com 2 pessoas o 7 troca sem perguntar', () => {
    const a = act(table([['r-7.1', 'b-2.1', 'b-3.1'], ['g-1.1', 'g-2.1', 'g-3.1']], 'r-9.1', { sevenSwap: true }), 0, { type: 'play', card: 'r-7.1' })
    expect(a.hands[1]).toEqual(['b-2.1', 'b-3.1'])
  })
  it('0 passa a mão para o próximo, no sentido do jogo', () => {
    const s = table(h('r-0.1'), 'r-9.1', { zeroRotate: true })
    const [x, y, z] = [['b-2.1', 'b-3.1'], ['g-1.1'], ['y-1.1', 'y-2.1', 'y-3.1', 'y-4.1']]
    expect(act(s, 0, { type: 'play', card: 'r-0.1' }).hands).toEqual([z, x, y])
    s.dir = -1
    expect(act(s, 0, { type: 'play', card: 'r-0.1' }).hands).toEqual([y, z, x])
  })
  it('7 ou 0 como última carta ganha, sem trocar', () => {
    for (const c of ['r-7.1', 'r-0.1']) {
      const a = act(table([[c], ['g-1.1'], ['y-1.1']], 'r-9.1', { sevenSwap: true, zeroRotate: true }), 0, { type: 'play', card: c })
      expect([a.phase, a.winner]).toEqual(['fim', 0])
    }
  })
  it('trocou e ficou com uma carta: quem jogou precisa avisar, quem recebeu não', () => {
    const a = act(table(h('r-7.1'), 'r-9.1', { sevenSwap: true }), 0, { type: 'play', card: 'r-7.1', target: 1 })
    expect([a.hands[0].length, a.exposed]).toEqual([1, 0])
    const b = act(table([['r-7.1', 'b-2.1'], ['g-1.1', 'g-2.1', 'g-3.1'], ['y-1.1', 'y-2.1']], 'r-9.1', { sevenSwap: true }), 0, { type: 'play', card: 'r-7.1', target: 1 })
    expect([b.hands[1].length, b.exposed]).toEqual([1, null])
  })
})

describe('Última Carta: avisar e denunciar', () => {
  const start = () => table([['r-1.1', 'b-2.1'], ['r-3.1', 'g-4.1', 'g-5.1'], ['y-1.1', 'y-2.1', 'y-3.1']], 'r-9.1')
  it('esqueceu: qualquer um denuncia e a pessoa compra 2, sem mexer na vez', () => {
    const a = act(start(), 0, { type: 'play', card: 'r-1.1' })
    expect(a.exposed).toBe(0)
    expect(fails(a, 0, { type: 'denunciar' })).toMatch(/Última/)
    const b = act(a, 2, { type: 'denunciar' }, T0 + 500)
    expect([b.hands[0].length, b.exposed, b.turn, b.ref, b.until]).toEqual([3, null, 1, a.ref, a.until])
    expect(fails(b, 1, { type: 'denunciar' })).toMatch(/ninguém/)
  })
  it('avisou depois de jogar, a tempo', () => {
    const a = act(act(start(), 0, { type: 'play', card: 'r-1.1' }), 0, { type: 'ultima' })
    expect([a.exposed, view(a, 'p1', T0).players[0].said]).toEqual([null, true])
    expect(fails(a, 1, { type: 'denunciar' })).toMatch(/ninguém/)
  })
  it('avisou antes de jogar', () => {
    const a = act(act(start(), 0, { type: 'ultima' }), 0, { type: 'play', card: 'r-1.1' })
    expect([a.exposed, a.players[0].said]).toEqual([null, true])
  })
  it('a jogada seguinte fecha a chance; aviso à toa é recusado', () => {
    const a = act(act(start(), 0, { type: 'play', card: 'r-1.1' }), 1, { type: 'play', card: 'r-3.1' })
    expect(a.exposed).toBeNull()
    expect(fails(a, 1, { type: 'ultima' })).toMatch(/aviso/)
  })
  it('jogada recusada não fecha a chance de denunciar', () => {
    const a = act(start(), 0, { type: 'play', card: 'r-1.1' })
    fails(a, 1, { type: 'play', card: 'g-4.1' })
    expect(a.exposed).toBe(0)
  })
  it('comprou depois de avisar: o aviso velho não vale mais', () => {
    const s = table([['b-1.1'], ['g-1.1', 'g-4.1', 'g-5.1']], 'r-9.1', {}, ['r-8.1'])
    s.players[0].said = true
    const a = act(act(s, 0, { type: 'draw' }), 0, { type: 'play', card: 'r-8.1' })
    expect(a.exposed).toBe(0)
  })
})

describe('Última Carta: prazo, ausência e fim', () => {
  it('estourou: compra e, na próxima, passa', () => {
    const s = table([['b-1.1', 'b-2.1'], ['g-1.1', 'g-4.1']], 'r-9.1', {}, ['r-8.1'])
    expect(tick(s, ctx(T0 + 10)).state).toBe(s)
    const a = tick(s, ctx(s.until!)).state
    expect([a.phase, a.hands[0].length, a.ref]).toEqual(['comprou', 3, s.ref + 1])
    expect(tick(a, ctx(a.until!)).state.turn).toBe(1)
  })
  it('estourou no até achar: joga a carta sozinho, escolhendo cor e troca', () => {
    for (const c of ['x-coringa.1', 'r-7.1']) {
      const s = table([['b-1.1', 'b-2.1'], ['g-1.1', 'g-4.1', 'g-5.1'], ['y-1.1', 'y-4.1']], 'r-9.1', { drawMode: 'ate-achar', sevenSwap: true }, [c])
      const a = tick(s, ctx(s.until!)).state
      const b = tick(a, ctx(a.until!)).state
      expect([b.turn, b.discard.at(-1)]).toEqual([1, c])
      if (c === 'r-7.1') expect(b.hands[2]).toEqual(['b-1.1', 'b-2.1'])
      else expect(b.color).toBe('b')
    }
  })
  it('quem sai joga rápido e, voltando, ganha o prazo de novo', () => {
    const s = table([['b-1.1', 'b-2.1'], ['g-1.1', 'g-4.1']], 'r-9.1')
    const a = setPresence(s, 'p0', false, ctx()).state
    expect(a.until).toBe(T0 + AWAY_MS)
    expect(setPresence(a, 'p0', true, ctx(T0 + 100)).state.until).toBe(T0 + 100 + DECIDE_MS)
  })
  it('a última carta ganha, mesmo sendo +4, e mostra as mãos', () => {
    const a = act(table([['x-mais4.1'], ['g-1.1', 'g-4.1']], 'r-9.1'), 0, { type: 'play', card: 'x-mais4.1', color: 'g' })
    expect([a.phase, a.winner, a.hands[1].length]).toEqual(['fim', 0, 2])
    expect(view(a, null, T0).hands).toEqual([[], ['g-1.1', 'g-4.1']])
    expect(fails(a, 1, { type: 'draw' })).toMatch(/acabou/)
  })
})

import { useEffect, useRef, useState, type ReactElement } from 'react'
import { botMove, botReact } from '../../../shared/games/ultima/bot'
import type { Color } from '../../../shared/games/ultima/cards'
import { apply, nextDeadline, setup, tick, view, type UltimaState } from '../../../shared/games/ultima/engine'
import type { UltimaAction, UltimaEvent, UltimaIntent, UltimaOptions } from '../../../shared/games/ultima/types'
import { isGameError, seededRng, type Rng } from '../../../shared/games/types'
import { UltimaHud } from '../../ui/UltimaHud'
import type { RawEventBatch } from '../contract'
import { UltimaScene } from '../ultima/scene/UltimaScene'

const NAMES = ['Você', 'Bia', 'Caio', 'Duda', 'Edu', 'Flor', 'Gil', 'Hana', 'Igor', 'Júlia']

/**
 * Laboratório da Última Carta (só em dev): o motor rodando aqui, com bots.
 * `?n=4` (2 a 10), `?seed=3` (cartas sempre iguais), `?bot=0` (os bots param), regras da casa
 * `?sete=1&zero=1&compra=ate-achar`, `?esquece=1` (os bots não avisam a última) e
 * `window.__ultima.hand([...], p)` (troca a mão de alguém, você por padrão), `.top(carta)` (muda a da mesa),
 * `.give(carta)` (põe no topo do monte), `.auto(n)` (todos jogam como bot), `.act(p, jogada)`, `.state()`.
 */
export function UltimaLab(): ReactElement {
  const q = new URLSearchParams(location.search)
  const n = Math.min(10, Math.max(2, Number(q.get('n') ?? 4)))
  const seed = q.get('seed')
  const rng: Rng = seed ? seededRng(Number(seed)) : { int: (max) => Math.floor(Math.random() * max) }
  const ctx = () => ({ now: Date.now(), rng })
  const bots = q.get('bot') !== '0'
  const forget = q.get('esquece') === '1'
  const options: UltimaOptions = { sevenSwap: q.get('sete') === '1', zeroRotate: q.get('zero') === '1', drawMode: q.get('compra') === 'ate-achar' ? 'ate-achar' : 'uma' }
  const players = NAMES.slice(0, n).map((name, i) => ({ playerId: i === 0 ? 'eu' : `bot${i}`, name }))
  const fresh = () => {
    const s = setup(players, options, ctx()).state
    // no laboratório, você começa
    s.turn = 0
    return s
  }
  const [state, setState] = useState<UltimaState>(fresh)
  const [events, setEvents] = useState<RawEventBatch | null>(null)
  const seq = useRef(0)
  const ref = useRef(state)
  ref.current = state

  const commit = (next: UltimaState, evs: UltimaEvent[]) => {
    ref.current = next
    setState(next)
    if (evs.length) setEvents({ seq: ++seq.current, events: evs })
  }
  const act = (id: string, a: UltimaIntent) => {
    const r = apply(ref.current, id, { ...a, ref: ref.current.ref } as UltimaAction, ctx())
    if (isGameError(r)) console.warn(r.message)
    else commit(r.state, r.events)
  }

  useEffect(() => {
    const t = window.setInterval(() => {
      const s = ref.current
      const d = nextDeadline(s)
      if (d !== null && d <= Date.now()) {
        const r = tick(s, ctx())
        commit(r.state, r.events)
      }
    }, 200)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // bots fora da vez: avisam logo e denunciam quem esqueceu depois de um tempinho
  useEffect(() => {
    if (!bots || state.phase === 'fim') return
    const t = state.players.slice(1).flatMap(({ playerId }) => {
      const a = botReact(view(state, playerId, Date.now()))
      if (!a || (a.type === 'ultima' && forget)) return []
      return [window.setTimeout(() => botReact(view(ref.current, playerId, Date.now()))?.type === a.type && act(playerId, a), a.type === 'ultima' ? 300 : 1800)]
    })
    return () => t.forEach((x) => window.clearTimeout(x))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  // bots: uma jogada por vez, com pausa para dar para ver
  useEffect(() => {
    if (!bots || state.phase === 'fim' || state.turn === 0) return
    const t = window.setTimeout(() => {
      const id = ref.current.players[ref.current.turn].playerId
      const a = botMove(view(ref.current, id, Date.now()))
      if (a) act(id, a)
    }, state.exposed !== null ? 2500 : 900)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  useEffect(() => {
    ;(window as unknown as { __ultima: unknown }).__ultima = {
      hand: (cards: string[], p = 0) => {
        const s = structuredClone(ref.current)
        s.hands[p] = cards
        commit(s, [])
      },
      top: (card: string, color = card[0]) => {
        const s = structuredClone(ref.current)
        s.discard.push(card)
        s.color = color as Color
        commit(s, [])
      },
      give: (card: string) => {
        const s = structuredClone(ref.current)
        s.stock.push(card)
        commit(s, [])
      },
      auto: (k = 1) => {
        for (let i = 0; i < k && ref.current.phase !== 'fim'; i++) {
          const id = ref.current.players[ref.current.turn].playerId
          const now = view(ref.current, id, Date.now())
          if (now.canSay) act(id, { type: 'ultima' })
          const a = botMove(now)
          if (a) act(id, a)
        }
      },
      act: (p: number, a: UltimaIntent) => act(ref.current.players[p].playerId, a),
      state: () => ref.current
    }
  })

  const v = view(state, 'eu', Date.now())
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#221C19', color: '#F3EBDD' }}>
      <div style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'center' }}>
        <strong>Laboratório da Última Carta</strong>
        <button onClick={() => commit(fresh(), [{ type: 'start', first: 0 }])}>Recomeçar</button>
      </div>
      <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
        <UltimaScene view={v} lastEvents={events} reducedMotion={false} onAct={(a) => act('eu', a)} />
      </div>
      <UltimaHud
        view={v}
        canManage
        onPlayAgain={() => commit(fresh(), [])}
        onClose={() => commit(fresh(), [])}
        onBackToScreens={() => undefined}
        musicOn={false}
        musicVolume={0.5}
        onMusicOn={() => undefined}
        onMusicVolume={() => undefined}
      />
    </div>
  )
}

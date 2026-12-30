import { describe, expect, it } from 'vitest'
import { botMove, botReact } from '../../src/shared/games/ultima/bot'
import { apply, setup, tick, view, type UltimaState } from '../../src/shared/games/ultima/engine'
import type { DrawMode, UltimaAction, UltimaIntent } from '../../src/shared/games/ultima/types'
import { isGameError, seededRng } from '../../src/shared/games/types'

/** Partidas inteiras com bots em todas as combinações de regras: nenhuma carta some nem duplica e alguém ganha. */
describe('Última Carta: partidas com bots', () => {
  for (const drawMode of ['uma', 'ate-achar'] as DrawMode[])
    for (const house of [0, 1, 2, 3])
      it(`2 a 10 pessoas, ${drawMode}, 7=${house & 1} 0=${house >> 1}`, () => {
        for (let n = 2; n <= 10; n++)
          for (let seed = 1; seed <= 5; seed++) {
            const rng = seededRng(seed * 100 + n)
            const players = Array.from({ length: n }, (_, i) => ({ playerId: `p${i}`, name: `P${i}` }))
            let s: UltimaState = setup(players, { sevenSwap: !!(house & 1), zeroRotate: !!(house >> 1), drawMode }, { now: 0, rng }).state
            const go = (id: string, a: UltimaIntent) => {
              const r = apply(s, id, { ref: s.ref, ...a } as UltimaAction, { now: 0, rng })
              if (isGameError(r)) throw new Error(`${r.message} ${JSON.stringify(a)}`)
              s = r.state
            }
            // teto folgado: com "até achar", bots bobos e tempo estourado, uma rodada de 10 passa de 5000 jogadas
            let turns = 0
            while (s.phase !== 'fim' && turns++ < 20_000) {
              // às vezes a pessoa deixa o tempo estourar
              if (rng.int(12) === 0) s = tick(s, { now: s.until!, rng }).state
              else {
                const id = s.players[s.turn].playerId
                go(id, botMove(view(s, id, 0))!)
              }
              // avisa, é denunciado ou ninguém percebe
              const p = rng.int(n)
              const re = botReact(view(s, `p${p}`, 0))
              if (re && s.phase !== 'fim') go(`p${p}`, re)
              const all = [...s.stock, ...s.discard, ...s.hands.flat()]
              if (all.length !== 108 || new Set(all).size !== 108) throw new Error(`cartas sumiram ou duplicaram: ${all.length}`)
            }
            expect(s.phase).toBe('fim')
            expect(s.hands[s.winner!]).toEqual([])
          }
      })
})

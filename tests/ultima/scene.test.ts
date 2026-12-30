import { describe, expect, it } from 'vitest'
import { fullDeck } from '../../src/shared/games/ultima/cards'
import { PALETTE } from '../../src/web/game/art'
import { artKey, backSprite, CARD_H, CARD_W, cardSprite } from '../../src/web/game/ultima/scene/art'
import { handRows, plateSpot } from '../../src/web/game/ultima/scene/layout'

describe('Última Carta: cartas e mesa na tela', () => {
  it('toda carta tem 32x48 e só cores da paleta; faces diferentes têm desenhos diferentes', () => {
    const seen = new Map<string, string>()
    for (const s of [backSprite(), cardSprite('x-coringa.1', 'g'), ...fullDeck().map((c) => cardSprite(c))]) {
      expect(s).toHaveLength(CARD_H)
      for (const l of s) {
        expect(l).toHaveLength(CARD_W)
        for (const ch of l) expect(ch === '.' || ch in PALETTE, ch).toBe(true)
      }
    }
    for (const c of fullDeck()) seen.set(cardSprite(c).join(), artKey(c))
    expect(seen.size).toBe(54)
  })

  it('placas não se sobrepõem num palco de 900x560, de 2 a 10 pessoas', () => {
    for (let m = 1; m <= 9; m++) {
      const at = Array.from({ length: m }, (_, k) => plateSpot(k, m))
      for (let i = 0; i < m; i++)
        for (let j = 0; j < i; j++) expect(Math.abs(at[i].x - at[j].x) * 900 >= 150 || Math.abs(at[i].y - at[j].y) * 560 >= 95, `${m}: ${i} e ${j}`).toBe(true)
      // sentido do relógio: a primeira fica à esquerda (ou em cima), a última à direita
      expect(at[0].x).toBeLessThanOrEqual(at[m - 1].x)
    }
  })

  it('a mão grande quebra em fileiras sem perder carta', () => {
    const cards = Array.from({ length: 47 }, (_, i) => i)
    const rows = handRows(cards, 400, 44, 18)
    expect(rows.flat()).toEqual(cards)
    expect(Math.max(...rows.map((r) => r.length)) * 18).toBeLessThanOrEqual(400)
    expect(handRows([], 400, 44, 18).flat()).toEqual([])
  })
})

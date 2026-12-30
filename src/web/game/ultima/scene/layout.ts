/**
 * Lugares na mesa da Última Carta, em frações do palco (0..1). Puro.
 * Você fica embaixo (a sua mão); os outros dão a volta no sentido do relógio: sobem pela esquerda,
 * passam por cima e descem pela direita. Com 10 pessoas são 9 placas: 2 de cada lado e 5 em cima.
 */
import type { Spot } from '../../truco/scene/layout'

/** quantas placas em cada lado e em cima, para `m` outras pessoas */
export function sides(m: number): { side: number; top: number } {
  const side = m < 3 ? 0 : m < 7 ? 1 : 2
  return { side, top: m - side * 2 }
}

/** lugar da `k`-ésima placa (0 = quem joga depois de você) entre `m` */
export function plateSpot(k: number, m: number): Spot {
  const { side, top } = sides(m)
  const ys = side === 2 ? [0.57, 0.34] : [0.42]
  if (k < side) return { x: 0.1, y: ys[k] }
  if (k >= side + top) return { x: 0.9, y: ys[side - 1 - (k - side - top)] }
  const j = k - side
  // com gente dos lados, as de cima usam a largura toda; sem ninguém, ficam no meio
  const span = top === 1 ? 0 : top === 2 ? 0.4 : 0.8
  return { x: top === 1 ? 0.5 : 0.5 - span / 2 + (span * j) / (top - 1), y: 0.12 }
}

/** Divide a mão em fileiras que cabem na largura, cada carta mostrando pelo menos `min` px. */
export function handRows<T>(cards: readonly T[], width: number, cw: number, min: number): T[][] {
  const per = Math.max(1, Math.floor((width - cw) / min) + 1)
  const rows = Math.max(1, Math.ceil(cards.length / per))
  const size = Math.ceil(cards.length / rows)
  return Array.from({ length: rows }, (_, r) => cards.slice(r * size, (r + 1) * size))
}

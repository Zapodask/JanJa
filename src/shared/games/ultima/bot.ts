/**
 * Bot da Última Carta (laboratório e testes): joga a primeira que serve, guarda coringa para quando
 * precisa, pede a cor que mais tem e troca de mão com quem tem menos cartas.
 */
import { bestColor, faceOf, isWild } from './cards'
import type { UltimaIntent, UltimaView } from './types'

export function botMove(v: UltimaView): UltimaIntent | null {
  if (!v.you || v.turn !== v.you.index) return null
  if (!v.playable.length) return { type: 'draw' }
  // número e ação antes do coringa; ação antes do número quando o próximo está quase ganhando
  const n = v.players.length
  const next = v.players[(v.turn + v.dir + n) % n]
  const rank = (c: string) => (isWild(c) ? 2 : /^\d$/.test(faceOf(c)) ? (next.cards <= 2 ? 1 : 0) : next.cards <= 2 ? 0 : 1)
  const card = [...v.playable].sort((a, b) => rank(a) - rank(b))[0]
  const rest = v.hand.filter((c) => c !== card)
  const others = v.players.filter((p) => p.index !== v.you!.index).sort((a, b) => a.cards - b.cards)
  return {
    type: 'play',
    card,
    ...(isWild(card) ? { color: bestColor(rest) } : {}),
    ...(faceOf(card) === '7' && v.options.sevenSwap ? { target: others[0].index } : {})
  }
}

/** O que o bot faz fora da vez: avisar que está com uma carta ou denunciar quem esqueceu. */
export function botReact(v: UltimaView): UltimaIntent | null {
  if (!v.you) return null
  if (v.canSay) return { type: 'ultima' }
  return v.exposed !== null && v.exposed !== v.you.index ? { type: 'denunciar' } : null
}

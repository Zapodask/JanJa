import type { Card, Color } from './cards'

/** uma: compra uma carta só. ate-achar: compra até vir uma que dê para jogar. */
export type DrawMode = 'uma' | 'ate-achar'

export interface UltimaOptions {
  /** quem joga um 7 troca de mão com alguém */
  sevenSwap: boolean
  /** um 0 faz todas as mãos girarem no sentido do jogo */
  zeroRotate: boolean
  drawMode: DrawMode
}
export const DEFAULT_ULTIMA_OPTIONS: UltimaOptions = { sevenSwap: false, zeroRotate: false, drawMode: 'uma' }

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 10
/** prazo de cada jogada; quem está fora da sala joga rápido */
export const DECIDE_MS = 30_000
export const AWAY_MS = 3_000
/** quantas cartas compra quem esqueceu de avisar */
export const CAUGHT_CARDS = 2

export type UltimaAction =
  /** `color`: obrigatória no coringa. `target`: com quem trocar no 7 (com 2 pessoas não precisa) */
  | { type: 'play'; card: Card; color?: Color; target?: number; ref: number }
  | { type: 'draw'; ref: number }
  /** comprou uma que serve, mas prefere guardar (só no modo `uma`) */
  | { type: 'pass'; ref: number }
  /** avisar que ficou (ou vai ficar) com uma carta. Fora da vez, por isso sem `ref` */
  | { type: 'ultima' }
  /** alguém ficou com uma carta e não avisou */
  | { type: 'denunciar' }

type WithoutRef<A> = A extends { ref: number } ? Omit<A, 'ref'> : A
/** a ação sem o `ref` (a SALA completa com a vez que a pessoa viu) */
export type UltimaIntent = WithoutRef<UltimaAction>

/** jogar: jogue ou compre. comprou: a carta comprada serve, jogue ela (ou passe). */
export type UltimaPhase = 'jogar' | 'comprou' | 'fim'

export interface UltimaPlayerView {
  playerId: string
  name: string
  index: number
  cards: number
  away: boolean
  /** está com uma carta e já avisou */
  said: boolean
}

export interface UltimaView {
  you: { playerId: string; index: number } | null
  players: UltimaPlayerView[]
  options: UltimaOptions
  /** suas cartas (a tela ordena) */
  hand: Card[]
  /** as que você pode jogar agora (vazio fora da sua vez) */
  playable: Card[]
  turn: number | null
  phase: UltimaPhase
  /** 1 = na ordem das cadeiras, -1 = ao contrário */
  dir: 1 | -1
  /** a cor que vale (com coringa em cima, a que foi escolhida) */
  color: Color
  top: Card
  discards: number
  stock: number
  /** a carta que você acabou de comprar e pode jogar */
  drawn: Card | null
  canPass: boolean
  /** dá para apertar "Última!" agora */
  canSay: boolean
  /** quem ficou com uma carta sem avisar (dá para denunciar até a próxima jogada) */
  exposed: number | null
  winner: number | null
  /** no fim: a mão de todo mundo */
  hands: Card[][] | null
  ref: number
  until: number | null
  serverNow: number
  log: string[]
}

export type UltimaEvent =
  | { type: 'start'; first: number }
  | { type: 'play'; p: number; card: Card; color: Color }
  /** por que comprou: na vez, +2/+4 ou porque esqueceu de avisar. Nunca diz quais cartas */
  | { type: 'draw'; p: number; count: number; why: 'vez' | 'castigo' | 'esqueceu' }
  | { type: 'pass'; p: number }
  | { type: 'skip'; p: number }
  | { type: 'reverse'; dir: 1 | -1 }
  | { type: 'swap'; p: number; target: number }
  | { type: 'rotate'; dir: 1 | -1 }
  | { type: 'ultima'; p: number }
  | { type: 'caught'; p: number; by: number }
  | { type: 'reshuffle'; count: number }
  | { type: 'end'; winner: number }

/** as regras desta mesa numa frase curta */
export function rulesText(o: UltimaOptions): string {
  return [o.sevenSwap && '7 troca de mão', o.zeroRotate && '0 gira as mãos', o.drawMode === 'uma' ? 'compra uma' : 'compra até achar'].filter(Boolean).join(', ')
}

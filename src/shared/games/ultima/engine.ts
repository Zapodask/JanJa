/**
 * Motor da Última Carta (rodada avulsa, 2 a 10 pessoas). Funções puras: sorteio e tempo só via GameCtx.
 * Na sua vez: jogue uma carta da mesma cor, do mesmo número ou um coringa; se não der, compre.
 * Quem fica com uma carta avisa ("Última!"); se esquecer e alguém denunciar antes da próxima jogada, compra 2.
 * Regras da casa (opções): o 7 troca de mão, o 0 gira as mãos e comprar uma ou até achar.
 * O jogo é `concurrent` por causa do aviso e da denúncia, que valem fora da vez; jogada da vez leva o `ref`.
 */
import type { GameCtx, GameError, PlayerRef, Step } from '../types'
import { shuffle } from '../types'
import { bestColor, canPlay, cardName, COLOR_NAME, colorOf, faceOf, fullDeck, HAND, isCard, isColor, isNumber, isWild, playableCards, type Card, type Color } from './cards'
import { AWAY_MS, CAUGHT_CARDS, DECIDE_MS, DEFAULT_ULTIMA_OPTIONS, type UltimaAction, type UltimaEvent, type UltimaOptions, type UltimaPhase, type UltimaView } from './types'

export interface UltimaState {
  options: UltimaOptions
  players: Array<{ playerId: string; name: string; away: boolean; said: boolean }>
  hands: Card[][]
  stock: Card[]
  /** a de cima é a última */
  discard: Card[]
  color: Color
  dir: 1 | -1
  turn: number
  phase: UltimaPhase
  /** a carta comprada que pode ser jogada (fase `comprou`) */
  drawn: Card | null
  /** ficou com uma carta e não avisou; vale até a próxima jogada */
  exposed: number | null
  winner: number | null
  ref: number
  until: number | null
  log: string[]
}

type S = Step<UltimaState, UltimaEvent>
const err = (error: GameError['error'], message: string): GameError => ({ error, message })
const clone = <T>(x: T): T => structuredClone(x)
const topOf = (s: UltimaState): Card => s.discard[s.discard.length - 1]
const cardsText = (n: number): string => (n === 1 ? '1 carta' : `${n} cartas`)

function say(s: UltimaState, text: string): void {
  s.log.push(text)
  if (s.log.length > 40) s.log.splice(0, s.log.length - 40)
}

function arm(s: UltimaState, now: number): void {
  s.until = s.phase === 'fim' ? null : now + (s.players[s.turn].away ? AWAY_MS : DECIDE_MS)
}

/** quem está `steps` lugares adiante, no sentido do jogo */
function seatAfter(s: UltimaState, p: number, steps = 1): number {
  const n = s.players.length
  return (((p + s.dir * steps) % n) + n) % n
}

// ---------- contrato ----------
export function parseOptions(raw: unknown): UltimaOptions | GameError {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const d = DEFAULT_ULTIMA_OPTIONS
  const { sevenSwap = d.sevenSwap, zeroRotate = d.zeroRotate, drawMode = d.drawMode } = o
  if (typeof sevenSwap !== 'boolean' || typeof zeroRotate !== 'boolean') return err('acao-invalida', 'Regra da casa inválida.')
  if (drawMode !== 'uma' && drawMode !== 'ate-achar') return err('acao-invalida', 'Escolha comprar uma ou até achar.')
  return { sevenSwap, zeroRotate, drawMode }
}

export function parseAction(raw: unknown): UltimaAction | GameError {
  if (typeof raw !== 'object' || raw === null) return err('acao-invalida', 'Jogada inválida.')
  const a = raw as Record<string, unknown>
  if (a.type === 'ultima' || a.type === 'denunciar') return { type: a.type }
  const ref = a.ref
  if (typeof ref !== 'number' || !Number.isInteger(ref) || ref < 0) return err('acao-invalida', 'Jogada inválida.')
  if (a.type === 'draw' || a.type === 'pass') return { type: a.type, ref }
  if (a.type === 'play') {
    if (!isCard(a.card)) return err('acao-invalida', 'Carta inválida.')
    if (a.color !== undefined && !isColor(a.color)) return err('acao-invalida', 'Cor inválida.')
    if (a.target !== undefined && !(typeof a.target === 'number' && Number.isInteger(a.target) && a.target >= 0)) return err('acao-invalida', 'Escolha com quem trocar.')
    return { type: 'play', card: a.card, ref, ...(a.color !== undefined ? { color: a.color } : {}), ...(a.target !== undefined ? { target: a.target } : {}) }
  }
  return err('acao-invalida', 'Jogada desconhecida.')
}

export function setup(players: PlayerRef[], options: UltimaOptions, ctx: GameCtx): S {
  const deck = shuffle(fullDeck(), ctx.rng)
  const hands = players.map(() => deck.splice(0, HAND))
  // a mesa sempre começa com um número, sem efeito
  const open = deck.splice(deck.findIndex(isNumber), 1)[0]
  const first = ctx.rng.int(players.length)
  const s: UltimaState = {
    options: { ...options },
    players: players.map((p) => ({ playerId: p.playerId, name: p.name, away: false, said: false })),
    hands,
    stock: deck,
    discard: [open],
    color: colorOf(open) as Color,
    dir: 1,
    turn: first,
    phase: 'jogar',
    drawn: null,
    exposed: null,
    winner: null,
    ref: 0,
    until: null,
    log: [`${players[first].name} começa.`]
  }
  arm(s, ctx.now)
  return { state: s, events: [{ type: 'start', first }] }
}

/** Tira uma carta do monte; acabou, o descarte (menos a de cima) vira monte. null = não tem mais carta. */
function takeOne(s: UltimaState, ctx: GameCtx, events: UltimaEvent[]): Card | null {
  if (!s.stock.length && s.discard.length > 1) {
    const top = s.discard.pop() as Card
    s.stock = shuffle(s.discard, ctx.rng)
    s.discard = [top]
    events.push({ type: 'reshuffle', count: s.stock.length })
    say(s, 'O monte acabou: o descarte foi embaralhado.')
  }
  return s.stock.pop() ?? null
}

/** Compra obrigatória (+2, +4 ou denúncia). Devolve quantas conseguiu comprar. */
function penalty(s: UltimaState, p: number, n: number, why: 'castigo' | 'esqueceu', ctx: GameCtx, events: UltimaEvent[]): number {
  let count = 0
  while (count < n) {
    const c = takeOne(s, ctx, events)
    if (!c) break
    s.hands[p].push(c)
    count++
  }
  events.push({ type: 'draw', p, count, why })
  return count
}

function endTurn(s: UltimaState, next: number): void {
  s.turn = next
  s.phase = 'jogar'
  s.drawn = null
}

function playCard(s: UltimaState, p: number, a: Extract<UltimaAction, { type: 'play' }>, ctx: GameCtx, events: UltimaEvent[]): GameError | null {
  const hand = s.hands[p]
  const name = s.players[p].name
  const i = hand.indexOf(a.card)
  if (i < 0) return err('acao-invalida', 'Essa carta não está na sua mão.')
  if (s.phase === 'comprou' && a.card !== s.drawn) return err('acao-invalida', 'Depois de comprar, só dá para jogar a carta que veio.')
  const face = faceOf(a.card)
  if (!canPlay(a.card, topOf(s), s.color, hand))
    return err('acao-invalida', face === 'mais4' ? `O +4 só vale quando você não tem carta da cor da mesa (${COLOR_NAME[s.color]}).` : 'Essa carta não combina com a da mesa.')
  if (isWild(a.card) && !a.color) return err('acao-invalida', 'Escolha a cor do coringa.')
  const n = s.players.length
  const last = hand.length === 1
  // 7 que troca: com 2 pessoas só tem um jeito; jogando a última carta não troca nada
  const swaps = face === '7' && s.options.sevenSwap && !last
  const target = swaps ? (n === 2 ? 1 - p : a.target) : undefined
  if (swaps && (target === undefined || target === p || target >= n)) return err('acao-invalida', 'Escolha com quem trocar de mão.')

  hand.splice(i, 1)
  s.discard.push(a.card)
  s.color = colorOf(a.card) ?? (a.color as Color)
  events.push({ type: 'play', p, card: a.card, color: s.color })
  say(s, `${name} jogou ${cardName(a.card)}${isWild(a.card) ? ` e pediu ${COLOR_NAME[s.color]}` : ''}.`)

  if (last) {
    s.winner = p
    s.phase = 'fim'
    s.drawn = null
    s.exposed = null
    events.push({ type: 'end', winner: p })
    say(s, `${name} ficou sem cartas e ganhou!`)
    return null
  }

  let next = seatAfter(s, p)
  if (face === 'inverte') {
    s.dir = s.dir === 1 ? -1 : 1
    events.push({ type: 'reverse', dir: s.dir })
    // com 2 pessoas, inverter é jogar de novo
    next = n === 2 ? p : seatAfter(s, p)
  } else if (face === 'pula' || face === 'mais2' || face === 'mais4') {
    if (face !== 'pula') {
      const k = penalty(s, next, face === 'mais2' ? 2 : 4, 'castigo', ctx, events)
      say(s, `${s.players[next].name} comprou ${cardsText(k)} e perdeu a vez.`)
    } else say(s, `${s.players[next].name} perdeu a vez.`)
    events.push({ type: 'skip', p: next })
    next = seatAfter(s, p, 2)
  } else if (target !== undefined) {
    ;[s.hands[p], s.hands[target]] = [s.hands[target], s.hands[p]]
    events.push({ type: 'swap', p, target })
    say(s, `${name} trocou de mão com ${s.players[target].name}.`)
  } else if (face === '0' && s.options.zeroRotate) {
    const old = s.hands
    s.hands = old.map((_, k) => old[seatAfter(s, k, -1)])
    events.push({ type: 'rotate', dir: s.dir })
    say(s, 'As mãos giraram: cada um passou a sua para o próximo.')
  }
  endTurn(s, next)
  // só quem jogou precisa avisar; quem recebeu uma mão de uma carta na troca não tem culpa
  if (s.hands[p].length === 1 && !s.players[p].said) s.exposed = p
  return null
}

function drawCards(s: UltimaState, p: number, ctx: GameCtx, events: UltimaEvent[]): GameError | null {
  if (s.phase !== 'jogar') return err('acao-invalida', s.options.drawMode === 'uma' ? 'Você já comprou. Jogue a carta ou passe.' : 'Você achou uma carta que serve: jogue ela.')
  const hand = s.hands[p]
  let found: Card | null = null
  let count = 0
  while (!found) {
    const c = takeOne(s, ctx, events)
    if (!c) break
    hand.push(c)
    count++
    if (canPlay(c, topOf(s), s.color, hand)) found = c
    if (s.options.drawMode === 'uma') break
  }
  // aviso antigo não vale para a mão nova
  if (count) s.players[p].said = false
  events.push({ type: 'draw', p, count, why: 'vez' })
  say(s, count ? `${s.players[p].name} comprou ${cardsText(count)}.` : `Não tem mais carta para comprar: ${s.players[p].name} passou.`)
  if (found) {
    s.phase = 'comprou'
    s.drawn = found
  } else endTurn(s, seatAfter(s, p))
  return null
}

/** Faz a jogada da vez de `p` (já conferida a vez). Também usada pelo prazo estourado. */
function act(s: UltimaState, p: number, a: Exclude<UltimaAction, { type: 'ultima' | 'denunciar' }>, ctx: GameCtx, events: UltimaEvent[]): GameError | null {
  // a jogada nova fecha a chance de denunciar a anterior (antes, porque esta pode abrir outra)
  s.exposed = null
  let e: GameError | null = null
  if (a.type === 'play') e = playCard(s, p, a, ctx, events)
  else if (a.type === 'draw') e = drawCards(s, p, ctx, events)
  else if (s.phase !== 'comprou') e = err('acao-invalida', 'Para passar a vez, primeiro compre uma carta.')
  else if (s.options.drawMode !== 'uma') e = err('acao-invalida', 'Achou, jogou: use a carta que você comprou.')
  else {
    events.push({ type: 'pass', p })
    endTurn(s, seatAfter(s, p))
  }
  if (!e) settleSaid(s)
  return e
}

/** O aviso só vale com uma carta na mão, ou com duas na própria vez (avisou antes de jogar). */
function settleSaid(s: UltimaState): void {
  s.players.forEach((pl, k) => {
    const n = s.hands[k].length
    if (n !== 1 && !(n === 2 && s.turn === k && s.phase !== 'fim')) pl.said = false
  })
}

/** dá para avisar: ficou com uma e ainda não avisou, ou está com duas, na vez, e tem o que jogar */
function canSay(s: UltimaState, p: number): boolean {
  if (s.phase === 'fim' || s.players[p].said) return false
  if (s.exposed === p) return true
  return s.turn === p && s.hands[p].length === 2 && playableNow(s).length > 0
}

/** o que a pessoa da vez pode jogar */
function playableNow(s: UltimaState): Card[] {
  if (s.phase === 'fim') return []
  if (s.phase === 'comprou') return s.drawn ? [s.drawn] : []
  return playableCards(s.hands[s.turn], topOf(s), s.color)
}

export function apply(state: UltimaState, playerId: string, a: UltimaAction, ctx: GameCtx): S | GameError {
  if (state.phase === 'fim') return err('partida-encerrada', 'A rodada acabou.')
  const p = state.players.findIndex((x) => x.playerId === playerId)
  if (p < 0) return err('nao-e-sua-vez', 'Você não está jogando.')
  const s = clone(state)
  const events: UltimaEvent[] = []
  if (a.type === 'ultima') {
    if (!canSay(s, p)) return err('acao-invalida', 'O aviso só vale quando você está ficando com uma carta.')
    s.players[p].said = true
    if (s.exposed === p) s.exposed = null
    events.push({ type: 'ultima', p })
    say(s, `${s.players[p].name}: última!`)
    return { state: s, events }
  }
  if (a.type === 'denunciar') {
    const q = s.exposed
    if (q === null) return err('acao-invalida', 'Agora não tem ninguém para denunciar.')
    if (q === p) return err('acao-invalida', 'Você não pode se denunciar. Aperte Última!')
    s.exposed = null
    events.push({ type: 'caught', p: q, by: p })
    const k = penalty(s, q, CAUGHT_CARDS, 'esqueceu', ctx, events)
    say(s, `${s.players[q].name} esqueceu de avisar e comprou ${cardsText(k)}.`)
    settleSaid(s)
    return { state: s, events }
  }
  if (s.turn !== p) return err('nao-e-sua-vez', 'Espere a sua vez.')
  if (a.ref !== s.ref) return err('acao-invalida', 'A mesa mudou. Tente de novo.')
  const e = act(s, p, a, ctx, events)
  if (e) return e
  s.ref++
  arm(s, ctx.now)
  return { state: s, events }
}

/** Prazo estourado: compra; se a carta comprada serve, passa (ou joga, quando a regra obriga). */
export function autoAction(s: UltimaState): Exclude<UltimaAction, { type: 'ultima' | 'denunciar' }> {
  if (s.phase !== 'comprou' || !s.drawn) return { type: 'draw', ref: s.ref }
  if (s.options.drawMode === 'uma') return { type: 'pass', ref: s.ref }
  // troca com quem tem menos cartas
  let target = -1
  s.hands.forEach((h, k) => {
    if (k !== s.turn && (target < 0 || h.length < s.hands[target].length)) target = k
  })
  return { type: 'play', card: s.drawn, color: bestColor(s.hands[s.turn]), target, ref: s.ref }
}

export function tick(state: UltimaState, ctx: GameCtx): S {
  if (state.phase === 'fim' || state.until === null || ctx.now < state.until) return { state, events: [] }
  const s = clone(state)
  const events: UltimaEvent[] = []
  const p = s.turn
  if (s.phase === 'jogar') say(s, `${s.players[p].name} demorou: o jogo comprou no lugar.`)
  // jogada automática nunca deixa a pessoa devendo o aviso
  s.players[p].said = true
  if (!act(s, p, autoAction(s), ctx, events)) s.ref++
  arm(s, ctx.now)
  return { state: s, events }
}

export const nextDeadline = (s: UltimaState): number | null => (s.phase === 'fim' ? null : s.until)

export function setPresence(state: UltimaState, playerId: string, present: boolean, ctx: GameCtx): S {
  const p = state.players.findIndex((x) => x.playerId === playerId)
  if (p < 0 || state.players[p].away === !present || state.phase === 'fim') return { state, events: [] }
  const s = clone(state)
  s.players[p].away = !present
  if (s.turn === p) {
    if (present) arm(s, ctx.now)
    else if (s.until !== null) s.until = Math.min(s.until, ctx.now + AWAY_MS)
  }
  return { state: s, events: [] }
}

export function view(s: UltimaState, playerId: string | null, now: number): UltimaView {
  const i = playerId ? s.players.findIndex((x) => x.playerId === playerId) : -1
  const me = i >= 0 ? i : null
  const myTurn = me !== null && s.turn === me && s.phase !== 'fim'
  return {
    you: me !== null ? { playerId: playerId as string, index: me } : null,
    players: s.players.map((p, k) => ({ playerId: p.playerId, name: p.name, index: k, cards: s.hands[k].length, away: p.away, said: p.said && s.hands[k].length === 1 })),
    options: { ...s.options },
    hand: me !== null ? [...s.hands[me]] : [],
    playable: myTurn ? playableNow(s) : [],
    turn: s.phase === 'fim' ? null : s.turn,
    phase: s.phase,
    dir: s.dir,
    color: s.color,
    top: topOf(s),
    discards: s.discard.length,
    stock: s.stock.length,
    drawn: myTurn ? s.drawn : null,
    canPass: myTurn && s.phase === 'comprou' && s.options.drawMode === 'uma',
    canSay: me !== null && canSay(s, me),
    exposed: s.exposed,
    winner: s.winner,
    hands: s.phase === 'fim' ? s.hands.map((h) => [...h]) : null,
    ref: s.ref,
    until: s.until,
    serverNow: now,
    log: s.log.slice(-8)
  }
}

export const isOver = (s: UltimaState): boolean => s.phase === 'fim'

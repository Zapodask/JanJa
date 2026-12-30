import type { GameDefinition } from '../types'
import { apply, isOver, nextDeadline, parseAction, parseOptions, setPresence, setup, tick, view, type UltimaState } from './engine'
import { MAX_PLAYERS, MIN_PLAYERS, type UltimaAction, type UltimaEvent, type UltimaOptions, type UltimaView } from './types'

export const ultimaGame: GameDefinition<UltimaState, UltimaOptions, UltimaAction, UltimaView, UltimaEvent> = {
  id: 'ultima',
  name: 'Última Carta',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
  // avisar e denunciar valem fora da vez; a jogada da vez é conferida pelo `ref`
  concurrent: true,
  parseOptions,
  setup,
  parseAction,
  apply,
  tick,
  nextDeadline,
  setPresence,
  view,
  isOver
}

export type { UltimaState } from './engine'

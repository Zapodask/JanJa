/**
 * Pontos de carga lazy dos jogos: Pixi, GSAP, Three.js, os tabuleiros (xadrez, damas, Magnata), a mesa do truco, a batalha naval, o Mistério, a sinuca, o Stop, a Velha ao quadrado, o pife, a Última Carta e o áudio só entram no bundle quando um jogo abre.
 */
import type { BrawlSceneProps } from './brawl/scene'
import type { RaceSceneProps } from './race/scene'
import type { ShooterSceneProps } from './shooter/contract'
import type { BruxoSceneProps, CheckersSceneProps, ChessSceneProps, GameAudio, GolfSceneProps, MysterySceneProps, NavalSceneProps, PokerSceneProps, PoolSceneProps, StopSceneProps, TrucoSceneProps, TycoonSceneProps, VelhaSceneProps, PifeSceneProps, UltimaSceneProps } from './contract'
import type { ComponentType } from 'react'
import { loadChunk } from '../version'

export const loadScene = (): Promise<{ default: ComponentType<PokerSceneProps> }> =>
  import('./scene').then((m) => ({ default: m.PokerScene }))

/** cena 3D do golfe: o Three.js só entra neste pedaço */
export const loadGolfScene = (): Promise<{ default: ComponentType<GolfSceneProps> }> =>
  import('./golf/scene').then((m) => ({ default: m.GolfScene }))

/** tabuleiro do xadrez (SVG, sem biblioteca de desenho) */
export const loadChessScene = (): Promise<{ default: ComponentType<ChessSceneProps> }> =>
  import('./chess/scene').then((m) => ({ default: m.ChessScene }))

/** Xadrez de bruxo: a casca é leve; o Three.js e os bonecos carregam depois, por `loadChunk` */
export const loadBruxoScene = (): Promise<{ default: ComponentType<BruxoSceneProps> }> =>
  import('./bruxo/scene').then((m) => ({ default: m.BruxoScene }))

/** tabuleiro das damas (SVG, sem biblioteca de desenho) */
export const loadCheckersScene = (): Promise<{ default: ComponentType<CheckersSceneProps> }> =>
  import('./checkers/scene').then((m) => ({ default: m.CheckersScene }))

/** mesa do pife (HTML, sem biblioteca de desenho) */
export const loadPifeScene = (): Promise<{ default: ComponentType<PifeSceneProps> }> =>
  import('./pife/scene').then((m) => ({ default: m.PifeScene }))

/** mesa da Última Carta (HTML, sem biblioteca de desenho) */
export const loadUltimaScene = (): Promise<{ default: ComponentType<UltimaSceneProps> }> =>
  import('./ultima/scene').then((m) => ({ default: m.UltimaScene }))

/** Velha ao quadrado (SVG, sem biblioteca de desenho) */
export const loadVelhaScene = (): Promise<{ default: ComponentType<VelhaSceneProps> }> =>
  import('./velha/scene').then((m) => ({ default: m.VelhaScene }))

/** tabuleiro do Magnata (HTML e SVG, sem biblioteca de desenho) */
export const loadTycoonScene = (): Promise<{ default: ComponentType<TycoonSceneProps> }> =>
  import('./tycoon/scene').then((m) => ({ default: m.TycoonScene }))

/** cena do Tiro na Sala (Pixi, em pixel art 480x270): o Pixi só entra neste pedaço */
export const loadShooterScene = (): Promise<{ default: ComponentType<ShooterSceneProps> }> =>
  import('./shooter/scene').then((m) => ({ default: m.ShooterScene }))
/** cena do Tiro na Sala em primeira pessoa (Three.js): o Three só entra neste pedaço */
export const loadShooter3DScene = (): Promise<{ default: ComponentType<ShooterSceneProps> }> =>
  import('./shooter/scene3d').then((m) => ({ default: m.Shooter3DScene }))
/** cena da Briga na Sala (Pixi, em pixel art 480x270): o Pixi só entra neste pedaço */
export const loadBrawlScene = (): Promise<{ default: ComponentType<BrawlSceneProps> }> =>
  import('./brawl/scene').then((m) => ({ default: m.BrawlScene }))
/** cena da Corrida na Sala (canvas 2D, sem biblioteca de desenho) */
export const loadRaceScene = (): Promise<{ default: ComponentType<RaceSceneProps> }> =>
  import('./race/scene').then((m) => ({ default: m.RaceScene }))
/** mesa do truco (HTML e SVG, sem biblioteca de desenho) */
export const loadTrucoScene = (): Promise<{ default: ComponentType<TrucoSceneProps> }> =>
  import('./truco/scene').then((m) => ({ default: m.TrucoScene }))

/** batalha naval (SVG, sem biblioteca de desenho) */
export const loadNavalScene = (): Promise<{ default: ComponentType<NavalSceneProps> }> =>
  import('./naval/scene').then((m) => ({ default: m.NavalScene }))

/** Mistério (HTML e SVG, sem biblioteca de desenho) */
export const loadMysteryScene = (): Promise<{ default: ComponentType<MysterySceneProps> }> =>
  import('./mystery/scene').then((m) => ({ default: m.MysteryScene }))

/** mesa da sinuca (canvas 2D, sem biblioteca de desenho) */
export const loadPoolScene = (): Promise<{ default: ComponentType<PoolSceneProps> }> =>
  import('./pool/scene').then((m) => ({ default: m.PoolScene }))

/** Stop (só HTML) */
export const loadStopScene = (): Promise<{ default: ComponentType<StopSceneProps> }> =>
  import('./stop/scene').then((m) => ({ default: m.StopScene }))

export const loadAudio = (): Promise<() => GameAudio> => loadChunk(() => import('./audio')).then((m) => () => m.createGameAudio())

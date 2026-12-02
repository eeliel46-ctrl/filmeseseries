'use client'

import { useState, useEffect, useCallback } from 'react'
import { ContentItem } from '@/lib/types'

export interface WatchedItem {
  id: string
  tmdbId: string
  title: string
  type: 'movie' | 'series' | 'anime'
  poster: string
  backdrop: string
  season?: number
  episode?: number
  episodeTitle?: string
  episodeStill?: string
  currentTimeSec: number
  durationSec: number
  progressPercent: number
  stoppedAtStr: string
  remainingStr: string
  durationStr: string
  rating: string
  matchPercent: number
  ageRating: string
  quality: string
  genres: string[]
  lastWatched: number
}

export interface SaveProgressExtra {
  currentTimeSec?: number
  durationSec?: number
  episodeTitle?: string
  episodeStill?: string
}

const STORAGE_KEY = 'reversa_continue_watching_v4'
const LEGACY_STORAGE_KEY = 'reversa_continue_watching_v3'
const SYNC_EVENT = 'reversa:continue-watching-updated'

export function formatWatchTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0))
  const hours = Math.floor(safe / 3600)
  const minutes = Math.floor((safe % 3600) / 60)
  const seconds = safe % 60

  const mm = String(minutes).padStart(hours > 0 ? 2 : 2, '0')
  const ss = String(seconds).padStart(2, '0')

  if (hours > 0) {
    return `${hours}:${mm}:${ss}`
  }
  return `${mm}:${ss}`
}

export function formatRemainingTime(currentSec: number, durationSec: number): string {
  const safeDur = Math.max(60, Math.floor(durationSec || 0))
  const safeCur = Math.min(safeDur, Math.max(0, Math.floor(currentSec || 0)))
  const remSec = Math.max(0, safeDur - safeCur)
  const remMin = Math.max(1, Math.ceil(remSec / 60))

  if (remMin >= 60) {
    const h = Math.floor(remMin / 60)
    const m = remMin % 60
    return m > 0 ? `restam ${h}h ${m}min` : `resta ${h}h`
  }
  return `restam ${remMin} min`
}

function parseDurationToSeconds(str?: string, fallbackSec: number = 3000): number {
  if (!str || str.includes('S') || str.includes('T') || str.includes('E')) {
    return fallbackSec
  }
  const parts = str.split(':').map((p) => parseInt(p, 10))
  if (parts.some((n) => isNaN(n))) return fallbackSec
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]
  }
  return fallbackSec
}

function normalizeWatchedItem(raw: any): WatchedItem {
  const isMovie = raw.type === 'movie'
  const defaultDur = isMovie ? 5050 : 3120
  const durationSec =
    typeof raw.durationSec === 'number' && raw.durationSec > 60
      ? Math.floor(raw.durationSec)
      : parseDurationToSeconds(raw.durationStr, defaultDur)

  const fallbackPct =
    typeof raw.progressPercent === 'number' && raw.progressPercent > 0
      ? Math.min(98, Math.max(2, raw.progressPercent))
      : 25

  const currentTimeSec =
    typeof raw.currentTimeSec === 'number' && raw.currentTimeSec >= 0
      ? Math.min(durationSec - 5, Math.floor(raw.currentTimeSec))
      : Math.floor((fallbackPct / 100) * durationSec)

  const progressPercent = Math.min(
    99,
    Math.max(2, Math.round((currentTimeSec / Math.max(1, durationSec)) * 100))
  )

  const season = !isMovie ? Number(raw.season || 1) : undefined
  const episode = !isMovie ? Number(raw.episode || 1) : undefined

  return {
    id: String(raw.id),
    tmdbId: String(raw.tmdbId || raw.id),
    title: raw.title || 'Título',
    type: raw.type || 'movie',
    poster: raw.poster || '',
    backdrop: raw.backdrop || raw.poster || '',
    season,
    episode,
    episodeTitle: !isMovie ? raw.episodeTitle || `Episódio ${episode}` : undefined,
    episodeStill: !isMovie ? raw.episodeStill || undefined : undefined,
    currentTimeSec,
    durationSec,
    progressPercent,
    stoppedAtStr: formatWatchTime(currentTimeSec),
    remainingStr: formatRemainingTime(currentTimeSec, durationSec),
    durationStr: formatWatchTime(durationSec),
    rating: raw.rating || '8.5',
    matchPercent: typeof raw.matchPercent === 'number' ? raw.matchPercent : 92,
    ageRating: raw.ageRating || '16+',
    quality: raw.quality || '4K',
    genres: Array.isArray(raw.genres) && raw.genres.length > 0 ? raw.genres : ['Streaming'],
    lastWatched: typeof raw.lastWatched === 'number' ? raw.lastWatched : Date.now(),
  }
}

const INITIAL_SEED_ITEMS: WatchedItem[] = [
  normalizeWatchedItem({
    id: '108978',
    tmdbId: '108978',
    title: 'Reacher',
    type: 'series',
    poster: 'https://image.tmdb.org/t/p/w500/f1VCQIG2iCyOookdgOzwtUpwWC0.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/pF0qkRsrHkdYadPWY9AMeFZfcwk.jpg',
    season: 3,
    episode: 4,
    episodeTitle: 'Episódio 4',
    currentTimeSec: 2375, // 39:35
    durationSec: 3295, // 54:55
    rating: '8.1',
    matchPercent: 94,
    ageRating: '16+',
    quality: '4K',
    genres: ['Ação', 'Crime', 'Drama'],
    lastWatched: Date.now() - 1000 * 60 * 30,
  }),
  normalizeWatchedItem({
    id: '1368337',
    tmdbId: '1368337',
    title: 'Código: Vingança',
    type: 'movie',
    poster: 'https://image.tmdb.org/t/p/w500/muMwJAiMtReEHLKpKMWt2rMkYF7.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/RMXG8myu1aGlNUsRjtxzmpdMK0.jpg',
    currentTimeSec: 2092, // 34:52
    durationSec: 4360, // 1:12:40
    rating: '8.5',
    matchPercent: 88,
    ageRating: '16+',
    quality: 'Ultra HD',
    genres: ['Ação', 'Thriller'],
    lastWatched: Date.now() - 1000 * 60 * 120,
  }),
  normalizeWatchedItem({
    id: '95350',
    tmdbId: '95350',
    title: 'Lanternas',
    type: 'series',
    poster: 'https://image.tmdb.org/t/p/w500/wiF1C97GuJEOBSKWrtub517THjF.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/mdbWfpbWhvxgG3k5MHpo90UgAUe.jpg',
    season: 1,
    episode: 2,
    episodeTitle: 'Episódio 2',
    currentTimeSec: 1737, // 28:57
    durationSec: 2895, // 48:15
    rating: '8.2',
    matchPercent: 91,
    ageRating: '14+',
    quality: '4K',
    genres: ['Ficção Científica', 'Mistério'],
    lastWatched: Date.now() - 1000 * 60 * 360,
  }),
  normalizeWatchedItem({
    id: '125988',
    tmdbId: '125988',
    title: 'Silo',
    type: 'series',
    poster: 'https://image.tmdb.org/t/p/w500/tVR4q9FazxJuCEpaYxiCijUlvM3.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/uTWhbLc7Bj4qNSdW3ZvZKL8cOHv.jpg',
    season: 2,
    episode: 1,
    episodeTitle: 'O Engenheiro',
    currentTimeSec: 1095, // 18:15
    durationSec: 3130, // 52:10
    rating: '8.3',
    matchPercent: 86,
    ageRating: '16+',
    quality: 'HD',
    genres: ['Ficção Científica', 'Drama'],
    lastWatched: Date.now() - 1000 * 60 * 720,
  }),
]

function readAllWatchedFromStorage(): WatchedItem[] {
  if (typeof window === 'undefined') return []
  try {
    const rawV4 = localStorage.getItem(STORAGE_KEY)
    if (rawV4) {
      const parsed = JSON.parse(rawV4)
      if (Array.isArray(parsed)) {
        return parsed
          .map(normalizeWatchedItem)
          .sort((a, b) => b.lastWatched - a.lastWatched)
      }
    }

    // Migrate v3 items seamlessly if present
    const rawV3 = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (rawV3) {
      const parsedV3 = JSON.parse(rawV3)
      if (Array.isArray(parsedV3) && parsedV3.length > 0) {
        const migrated = parsedV3
          .map(normalizeWatchedItem)
          .sort((a, b) => b.lastWatched - a.lastWatched)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(migrated))
        return migrated
      }
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_ITEMS))
    return INITIAL_SEED_ITEMS
  } catch {
    return INITIAL_SEED_ITEMS
  }
}

export function getWatchedItemFromStorage(contentId: string): WatchedItem | undefined {
  if (!contentId || typeof window === 'undefined') return undefined
  const all = readAllWatchedFromStorage()
  return all.find((item) => item.id === String(contentId) || item.tmdbId === String(contentId))
}

export function persistWatchedProgress(
  content: ContentItem,
  season: number = 1,
  episode: number = 1,
  progressPercent?: number,
  extra?: SaveProgressExtra
): WatchedItem[] {
  if (typeof window === 'undefined') return []
  const prev = readAllWatchedFromStorage()
  const contentId = String(content.id)
  const existing = prev.find((item) => item.id === contentId || item.tmdbId === String(content.tmdbId || content.id))
  const isMovie = content.type === 'movie'
  const isSameEpisode =
    isMovie || (existing?.season === season && existing?.episode === episode)

  const defaultDur = isMovie
    ? (content.runtime && content.runtime > 20 ? content.runtime * 60 : 6480)
    : 2880

  const durationSec =
    extra?.durationSec && extra.durationSec > 60
      ? Math.floor(extra.durationSec)
      : isSameEpisode && existing?.durationSec && existing.durationSec > 60
      ? existing.durationSec
      : defaultDur

  let currentTimeSec: number
  if (typeof extra?.currentTimeSec === 'number' && extra.currentTimeSec >= 0) {
    currentTimeSec = Math.min(durationSec - 3, Math.floor(extra.currentTimeSec))
  } else if (isSameEpisode && existing && existing.currentTimeSec > 0 && progressPercent === undefined) {
    currentTimeSec = existing.currentTimeSec
  } else if (typeof progressPercent === 'number' && progressPercent > 0) {
    currentTimeSec = Math.floor((Math.min(98, progressPercent) / 100) * durationSec)
  } else {
    currentTimeSec = isSameEpisode && existing ? existing.currentTimeSec : 0
  }

  const computedPct =
    durationSec > 0
      ? Math.min(99, Math.max(2, Math.round((currentTimeSec / durationSec) * 100)))
      : 5

  const updatedItem: WatchedItem = {
    id: contentId,
    tmdbId: String(content.tmdbId || content.id),
    title: content.title || existing?.title || 'Título',
    type: (content.type as 'movie' | 'series' | 'anime') || existing?.type || 'movie',
    poster: content.poster || existing?.poster || '',
    backdrop: content.backdrop || existing?.backdrop || content.poster || '',
    season: !isMovie ? season : undefined,
    episode: !isMovie ? episode : undefined,
    episodeTitle: !isMovie
      ? extra?.episodeTitle ||
        (isSameEpisode ? existing?.episodeTitle : undefined) ||
        `Episódio ${episode}`
      : undefined,
    episodeStill: !isMovie
      ? extra?.episodeStill || (isSameEpisode ? existing?.episodeStill : undefined)
      : undefined,
    currentTimeSec,
    durationSec,
    progressPercent: computedPct,
    stoppedAtStr: formatWatchTime(currentTimeSec),
    remainingStr: formatRemainingTime(currentTimeSec, durationSec),
    durationStr: formatWatchTime(durationSec),
    rating: content.rating || existing?.rating || '8.5',
    matchPercent: existing?.matchPercent || 88 + (parseInt(contentId, 10) % 11 || 4),
    ageRating: existing?.ageRating || '16+',
    quality: existing?.quality || '4K',
    genres:
      content.genres && content.genres.length > 0
        ? content.genres
        : existing?.genres && existing.genres.length > 0
        ? existing.genres
        : [isMovie ? 'Filme' : 'Série'],
    lastWatched: Date.now(),
  }

  const others = prev.filter((item) => item.id !== contentId && item.tmdbId !== updatedItem.tmdbId)
  const newList = [updatedItem, ...others].slice(0, 30)

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newList))
    window.dispatchEvent(new CustomEvent(SYNC_EVENT))
  } catch {}

  return newList
}

export function useContinueWatching() {
  const [items, setItems] = useState<WatchedItem[]>([])
  const [isLoaded, setIsLoaded] = useState(false)

  const syncFromStorage = useCallback(() => {
    const loaded = readAllWatchedFromStorage()
    setItems(loaded)
    setIsLoaded(true)
  }, [])

  useEffect(() => {
    syncFromStorage()

    const handleSync = () => {
      syncFromStorage()
    }
    window.addEventListener(SYNC_EVENT, handleSync)
    window.addEventListener('storage', handleSync)
    return () => {
      window.removeEventListener(SYNC_EVENT, handleSync)
      window.removeEventListener('storage', handleSync)
    }
  }, [syncFromStorage])

  const saveProgress = useCallback(
    (
      content: ContentItem,
      season: number = 1,
      episode: number = 1,
      progressPercent?: number,
      extra?: SaveProgressExtra
    ) => {
      const next = persistWatchedProgress(content, season, episode, progressPercent, extra)
      setItems(next)
    },
    []
  )

  const removeItem = useCallback((id: string) => {
    setItems((prev) => {
      const filtered = prev.filter((item) => item.id !== id)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(filtered))
        window.dispatchEvent(new CustomEvent(SYNC_EVENT))
      } catch {}
      return filtered
    })
  }, [])

  return {
    items,
    isLoaded,
    saveProgress,
    removeItem,
  }
}

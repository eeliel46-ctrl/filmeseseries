'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  X,
  Maximize,
  Minimize,
  RefreshCw,
  ChevronDown,
  Check,
  ShieldCheck,
  Sparkles,
  Play,
  AlertCircle,
  Zap,
  Volume2,
  Clock,
  SkipForward,
  ListVideo,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { ContentItem } from '@/lib/types'
import { Button } from './button'
import {
  embedProviders,
  getProvider,
  getNextProvider,
  urlSupportsSandbox,
} from '@/lib/services/embed-providers'
import { SmartPlayerEngine } from '@/lib/services/smart-player-engine'
import {
  getWatchedItemFromStorage,
  persistWatchedProgress,
  formatWatchTime,
} from '@/hooks/use-continue-watching'

interface VideoPlayerModalProps {
  isOpen: boolean
  onClose: () => void
  content: ContentItem | null
  season?: number
  episode?: number
  onEpisodeChange?: (season: number, episode: number) => void
}

interface AudioStreamOption {
  id: string
  label: string
  serverTag: string
  lang: 'pt-br' | 'en-us'
  embedUrl: string
  adFree?: boolean
}

interface PlayerSeasonItem {
  season_number: number
  name: string
  episode_count: number
}

interface PlayerEpisodeItem {
  episode_number: number
  name: string
  overview: string
  still_path?: string
  runtime?: number
  air_date?: string
}

const LOADING_STEPS = [
  'Conectando ao servidor mais rápido...',
  'Verificando disponibilidade de áudio Dublado e Legendado na API...',
  'Sincronizando transmissão com proteção anti-anúncios...',
  'Iniciando reprodução automática...',
]

export function VideoPlayerModal({
  isOpen,
  onClose,
  content,
  season = 1,
  episode = 1,
  onEpisodeChange,
}: VideoPlayerModalProps) {
  // Active Season & Episode inside the player (allows switching T & E without closing modal)
  const [activeSeason, setActiveSeason] = useState<number>(season)
  const [activeEpisode, setActiveEpisode] = useState<number>(episode)

  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false)
  const [isExpandedFallback, setIsExpandedFallback] = useState(false)
  const isFullscreen = isNativeFullscreen || isExpandedFallback
  const [showFullscreenHeader, setShowFullscreenHeader] = useState(true)
  const [playerUrl, setPlayerUrl] = useState<string>('')
  const [defaultProviderUrl, setDefaultProviderUrl] = useState<string>('')
  const [selectedProviderId, setSelectedProviderId] = useState<string>(embedProviders[0].id)
  const [showProviderMenu, setShowProviderMenu] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [iframeError, setIframeError] = useState(false)

  // Season (T) & Episode (E) Dropdown Selector + Auto-Next States
  const [showEpisodeMenu, setShowEpisodeMenu] = useState(false)
  const [seasonsList, setSeasonsList] = useState<PlayerSeasonItem[]>([])
  const [browseSeason, setBrowseSeason] = useState<number>(season)
  const [browseEpisodes, setBrowseEpisodes] = useState<PlayerEpisodeItem[]>([])
  const [activeSeasonEpisodes, setActiveSeasonEpisodes] = useState<PlayerEpisodeItem[]>([])
  const [loadingBrowseEpisodes, setLoadingBrowseEpisodes] = useState(false)
  const [autoNextEnabled, setAutoNextEnabled] = useState(true)
  const [autoNextCancelled, setAutoNextCancelled] = useState(false)

  // Audio Selection States (Dublado / Legendado from API)
  const [hasApiDublado, setHasApiDublado] = useState(false)
  const [dubladoOptions, setDubladoOptions] = useState<AudioStreamOption[]>([])
  const [legendadoOptions, setLegendadoOptions] = useState<AudioStreamOption[]>([])
  const [activeAudioTab, setActiveAudioTab] = useState<'pt-br' | 'en-us'>('pt-br')
  const [selectedAudioLang, setSelectedAudioLang] = useState<'pt-br' | 'en-us'>('pt-br')
  const [showAudioSelectorScreen, setShowAudioSelectorScreen] = useState(false)

  // Smart Loading Engine States
  const [isSmartLoading, setIsSmartLoading] = useState(true)
  const [loadingStepIndex, setLoadingStepIndex] = useState(0)
  const [loadingProgress, setLoadingProgress] = useState(25)

  // Watch Progress & Playback Start States
  const [hasPlaybackStarted, setHasPlaybackStarted] = useState(false)
  const [currentTimeSec, setCurrentTimeSec] = useState(0)
  const [durationSec, setDurationSec] = useState(2880)
  const [initialResumeSec, setInitialResumeSec] = useState(0)
  const [showResumeBanner, setShowResumeBanner] = useState(false)
  const [episodeTitle, setEpisodeTitle] = useState('')
  const [episodeStill, setEpisodeStill] = useState('')
  const [resolvedGenres, setResolvedGenres] = useState<string[]>([])

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const fullscreenHeaderTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasNativeTimeRef = useRef(false)
  const hasPlaybackStartedRef = useRef(false)
  const autoAdvancedKeyRef = useRef<string>('')
  const autoPlayNextLoadRef = useRef(false)
  const latestProgressRef = useRef({
    currentTimeSec: 0,
    durationSec: 2880,
    episodeTitle: '',
    episodeStill: '',
    genres: [] as string[],
  })

  // Sync activeSeason & activeEpisode when modal opens or props change
  useEffect(() => {
    if (isOpen) {
      setActiveSeason(season || 1)
      setActiveEpisode(episode || 1)
      setBrowseSeason(season || 1)
      setShowEpisodeMenu(false)
      setShowProviderMenu(false)
    } else {
      autoPlayNextLoadRef.current = false
      setIsExpandedFallback(false)
    }
  }, [isOpen, content?.id, season, episode])

  useEffect(() => {
    hasPlaybackStartedRef.current = hasPlaybackStarted
  }, [hasPlaybackStarted])

  const appendStartTimeToUrl = useCallback(
    (rawUrl: string, startSec: number, autoPlay?: boolean) => {
      if (!rawUrl) return rawUrl
      const sec = Math.floor(startSec || 0)
      if (rawUrl.includes('vidlink.pro')) {
        if (sec < 15) return rawUrl
        const sep = rawUrl.includes('?') ? '&' : '?'
        return `${rawUrl}${sep}startAt=${sec}`
      }
      if (rawUrl.includes('/api/player/proxy')) {
        const base = rawUrl.split('#')[0]
        const hashParts: string[] = []
        if (sec >= 15) hashParts.push(`t=${sec}`)
        if (autoPlay) hashParts.push('autoplay=1')
        return hashParts.length > 0 ? `${base}#${hashParts.join('&')}` : base
      }
      return rawUrl
    },
    []
  )

  // Keep latestProgressRef synced for instant save on close/episode switch
  useEffect(() => {
    latestProgressRef.current = {
      currentTimeSec,
      durationSec,
      episodeTitle,
      episodeStill,
      genres: resolvedGenres,
    }
  }, [currentTimeSec, durationSec, episodeTitle, episodeStill, resolvedGenres])

  // Save watch progress ONLY if playback actually started and reached >= 15s
  const saveCurrentWatchState = useCallback(() => {
    if (!content) return
    if (!hasPlaybackStartedRef.current) return
    const snap = latestProgressRef.current
    if (snap.currentTimeSec < 15) return

    const effectiveGenres =
      content.genres && content.genres.length > 0 ? content.genres : snap.genres

    persistWatchedProgress(
      { ...content, genres: effectiveGenres },
      activeSeason,
      activeEpisode,
      undefined,
      {
        currentTimeSec: snap.currentTimeSec,
        durationSec: snap.durationSec,
        episodeTitle: snap.episodeTitle || undefined,
        episodeStill: snap.episodeStill || undefined,
      }
    )
  }, [content, activeSeason, activeEpisode])

  const handleCloseModal = useCallback(() => {
    if (isOpen && content) {
      saveCurrentWatchState()
    }
    onClose()
  }, [isOpen, content, saveCurrentWatchState, onClose])

  const mapRawEpisodes = useCallback((rawList: any[]): PlayerEpisodeItem[] => {
    return rawList
      .map((ep: any) => {
        const num = Number(ep.episode_number || ep.number || 0)
        const rawStill = ep.still_path || ep.thumbnail || ''
        const fullStill = rawStill
          ? rawStill.startsWith('http')
            ? rawStill
            : `https://image.tmdb.org/t/p/w500${rawStill}`
          : ''
        return {
          episode_number: num,
          name: ep.name || ep.title || `Episódio ${num}`,
          overview: ep.overview || ep.description || '',
          still_path: fullStill,
          runtime: ep.runtime ? Number(ep.runtime) : undefined,
          air_date: ep.air_date || '',
        }
      })
      .filter((ep) => ep.episode_number > 0)
      .sort((a, b) => a.episode_number - b.episode_number)
  }, [])

  // Switch season/episode directly inside the player
  const handleSwitchEpisode = useCallback(
    (targetSeason: number, targetEpisode: number) => {
      if (targetSeason === activeSeason && targetEpisode === activeEpisode) {
        setShowEpisodeMenu(false)
        return
      }
      saveCurrentWatchState()
      autoPlayNextLoadRef.current = true
      setShowEpisodeMenu(false)
      setAutoNextCancelled(false)
      setHasPlaybackStarted(false)
      hasPlaybackStartedRef.current = false
      setShowResumeBanner(false)
      setActiveSeason(targetSeason)
      setActiveEpisode(targetEpisode)
      setBrowseSeason(targetSeason)
      onEpisodeChange?.(targetSeason, targetEpisode)
    },
    [activeSeason, activeEpisode, saveCurrentWatchState, onEpisodeChange]
  )

  // Initialize saved resume position ONLY if a real saved watch point exists for this exact item/episode
  useEffect(() => {
    if (!isOpen || !content) return
    hasNativeTimeRef.current = false
    hasPlaybackStartedRef.current = false
    setHasPlaybackStarted(false)
    setShowResumeBanner(false)
    setAutoNextCancelled(false)
    autoAdvancedKeyRef.current = ''

    const isMovieItem = content.type === 'movie'
    const saved = getWatchedItemFromStorage(content.id)
    const isSameEpisode =
      isMovieItem ||
      (saved?.season === activeSeason && saved?.episode === activeEpisode)

    const resumeAt =
      isSameEpisode &&
      saved &&
      saved.currentTimeSec >= 15 &&
      saved.progressPercent < 95
        ? saved.currentTimeSec
        : 0

    const initDuration =
      isSameEpisode && saved?.durationSec && saved.durationSec > 60
        ? saved.durationSec
        : isMovieItem
        ? content.runtime && content.runtime > 20
          ? content.runtime * 60
          : 6480
        : 2640

    const initEpTitle = !isMovieItem && isSameEpisode ? saved?.episodeTitle || '' : ''
    const initEpStill = !isMovieItem && isSameEpisode ? saved?.episodeStill || '' : ''
    const initGenres =
      content.genres && content.genres.length > 0
        ? content.genres
        : saved?.genres || []

    setInitialResumeSec(resumeAt)
    setCurrentTimeSec(resumeAt)
    setDurationSec(initDuration)
    setEpisodeTitle(initEpTitle)
    setEpisodeStill(initEpStill)
    setResolvedGenres(initGenres)
    latestProgressRef.current = {
      currentTimeSec: resumeAt,
      durationSec: initDuration,
      episodeTitle: initEpTitle,
      episodeStill: initEpStill,
      genres: initGenres,
    }
  }, [isOpen, content?.id, activeSeason, activeEpisode])

  // Show "Último ponto assistido" banner ONLY AFTER player has loaded AND playback started, AND ONLY IF a real saved point exists
  useEffect(() => {
    if (
      !isOpen ||
      isSmartLoading ||
      showAudioSelectorScreen ||
      !hasPlaybackStarted ||
      initialResumeSec < 15
    ) {
      return
    }
    setShowResumeBanner(true)
    const timer = setTimeout(() => {
      setShowResumeBanner(false)
    }, 8000)
    return () => clearTimeout(timer)
  }, [isOpen, isSmartLoading, showAudioSelectorScreen, hasPlaybackStarted, initialResumeSec])

  // Fetch all Seasons (T) + Genres once when opening a Series
  useEffect(() => {
    if (!isOpen || !content || content.type === 'movie') {
      setSeasonsList([])
      setActiveSeasonEpisodes([])
      setBrowseEpisodes([])
      return
    }

    let active = true
    const tmdbId = content.tmdbId || content.id

    fetch(`/api/content/tv?tmdbId=${tmdbId}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((showData) => {
        if (!active || !showData) return

        if (Array.isArray(showData.seasons)) {
          const validSeasons: PlayerSeasonItem[] = showData.seasons
            .filter((s: any) => Number(s.season_number) > 0)
            .map((s: any) => ({
              season_number: Number(s.season_number),
              name: s.name || `Temporada ${s.season_number}`,
              episode_count: Number(s.episode_count || 0),
            }))
          setSeasonsList(validSeasons)
        } else if (typeof showData.seasons === 'number' && showData.seasons > 0) {
          const generated: PlayerSeasonItem[] = []
          for (let i = 1; i <= showData.seasons; i++) {
            generated.push({
              season_number: i,
              name: `Temporada ${i}`,
              episode_count: 0,
            })
          }
          setSeasonsList(generated)
        }

        if (
          (!content.genres || content.genres.length === 0) &&
          Array.isArray(showData.genres) &&
          showData.genres.length > 0
        ) {
          const names = showData.genres
            .map((g: any) => (typeof g === 'string' ? g : g?.name))
            .filter(Boolean)
          if (names.length > 0) setResolvedGenres(names)
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [isOpen, content?.id])

  // Fetch episodes for activeSeason (metadata + auto-next episode target)
  useEffect(() => {
    if (!isOpen || !content || content.type === 'movie') return
    let active = true
    const tmdbId = content.tmdbId || content.id

    fetch(`/api/content/tv?tmdbId=${tmdbId}&season=${activeSeason}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return
        const rawList = Array.isArray(data.episodes)
          ? data.episodes
          : Array.isArray(data)
          ? data
          : []
        const mapped = mapRawEpisodes(rawList)
        setActiveSeasonEpisodes(mapped)
        if (browseSeason === activeSeason) {
          setBrowseEpisodes(mapped)
        }

        const found = mapped.find((ep) => ep.episode_number === Number(activeEpisode))
        if (found) {
          setEpisodeTitle(found.name)
          if (found.still_path) setEpisodeStill(found.still_path)
          if (!hasNativeTimeRef.current && found.runtime && found.runtime > 5) {
            setDurationSec(found.runtime * 60)
          }
        }
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [isOpen, content?.id, activeSeason, activeEpisode, mapRawEpisodes])

  // Fetch episodes when user selects another season (T) in the dropdown
  const handleBrowseSeasonChange = useCallback(
    (newSeason: number) => {
      setBrowseSeason(newSeason)
      if (!content) return
      if (newSeason === activeSeason && activeSeasonEpisodes.length > 0) {
        setBrowseEpisodes(activeSeasonEpisodes)
        return
      }
      setLoadingBrowseEpisodes(true)
      const tmdbId = content.tmdbId || content.id
      fetch(`/api/content/tv?tmdbId=${tmdbId}&season=${newSeason}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const rawList = Array.isArray(data?.episodes)
            ? data.episodes
            : Array.isArray(data)
            ? data
            : []
          setBrowseEpisodes(mapRawEpisodes(rawList))
        })
        .catch(() => setBrowseEpisodes([]))
        .finally(() => setLoadingBrowseEpisodes(false))
    },
    [content, activeSeason, activeSeasonEpisodes, mapRawEpisodes]
  )

  // Compute Next Episode target (within current season or Episode 1 of next season)
  const nextEpisodeTarget = useMemo(() => {
    if (!content || content.type === 'movie') return null

    const nextInSeason = activeSeasonEpisodes.find(
      (ep) => ep.episode_number > activeEpisode
    )
    if (nextInSeason) {
      return {
        season: activeSeason,
        episode: nextInSeason.episode_number,
        title: nextInSeason.name,
        still: nextInSeason.still_path || '',
      }
    }

    const sortedSeasons = [...seasonsList].sort(
      (a, b) => a.season_number - b.season_number
    )
    const nextSeasonObj = sortedSeasons.find((s) => s.season_number > activeSeason)
    if (nextSeasonObj) {
      return {
        season: nextSeasonObj.season_number,
        episode: 1,
        title: `${nextSeasonObj.name} • Episódio 1`,
        still: '',
      }
    }

    return null
  }, [content, activeSeason, activeEpisode, activeSeasonEpisodes, seasonsList])

  // Detect user clicking Play inside cross-origin iframe (via focus transfer to iframe)
  useEffect(() => {
    if (
      !isOpen ||
      isSmartLoading ||
      showAudioSelectorScreen ||
      iframeError ||
      hasPlaybackStarted
    ) {
      return
    }

    const checkIframeFocus = () => {
      if (iframeRef.current && document.activeElement === iframeRef.current) {
        setHasPlaybackStarted(true)
      }
    }

    window.addEventListener('blur', checkIframeFocus)
    const poll = setInterval(checkIframeFocus, 400)

    return () => {
      window.removeEventListener('blur', checkIframeFocus)
      clearInterval(poll)
    }
  }, [isOpen, isSmartLoading, showAudioSelectorScreen, iframeError, hasPlaybackStarted])

  // Listen for native postMessage time & ended updates from iframe players
  useEffect(() => {
    if (!isOpen || !content) return

    const handlePlayerMessage = (event: MessageEvent) => {
      try {
        let payload = event.data
        if (typeof payload === 'string') {
          if (!payload.trim().startsWith('{')) return
          payload = JSON.parse(payload)
        }
        if (!payload || typeof payload !== 'object') return

        if (payload.type === 'REVERSA_PLAYER_PLAY') {
          hasNativeTimeRef.current = true
          if (!hasPlaybackStartedRef.current) {
            setHasPlaybackStarted(true)
          }
          return
        }

        // Instant Auto-Next on native video ended event
        const isEndedEvent =
          payload.type === 'REVERSA_PLAYER_ENDED' ||
          payload.event === 'ended' ||
          payload?.data?.event === 'ended'

        if (isEndedEvent && autoNextEnabled && nextEpisodeTarget) {
          const key = `${activeSeason}:${activeEpisode}->${nextEpisodeTarget.season}:${nextEpisodeTarget.episode}`
          if (autoAdvancedKeyRef.current !== key) {
            autoAdvancedKeyRef.current = key
            handleSwitchEpisode(nextEpisodeTarget.season, nextEpisodeTarget.episode)
          }
          return
        }

        let msgTime: number | undefined
        let msgDuration: number | undefined

        if (payload.type === 'REVERSA_PLAYER_TIME') {
          msgTime = Number(payload.currentTime)
          msgDuration = Number(payload.duration)
        } else if (payload.type === 'PLAYER_EVENT' && payload.data) {
          msgTime = Number(payload.data.currentTime)
          msgDuration = Number(payload.data.duration)
        } else if (
          payload.event === 'timeupdate' ||
          typeof payload.currentTime === 'number' ||
          typeof payload?.data?.currentTime === 'number'
        ) {
          msgTime = Number(payload.currentTime ?? payload?.data?.currentTime)
          msgDuration = Number(payload.duration ?? payload?.data?.duration)
        }

        if (typeof msgTime === 'number' && Number.isFinite(msgTime) && msgTime > 1) {
          hasNativeTimeRef.current = true
          if (!hasPlaybackStartedRef.current) {
            setHasPlaybackStarted(true)
          }
          setCurrentTimeSec(Math.floor(msgTime))
          if (
            typeof msgDuration === 'number' &&
            Number.isFinite(msgDuration) &&
            msgDuration > 120
          ) {
            setDurationSec(Math.floor(msgDuration))
          }
        }
      } catch {}
    }

    window.addEventListener('message', handlePlayerMessage)
    return () => window.removeEventListener('message', handlePlayerMessage)
  }, [
    isOpen,
    content?.id,
    autoNextEnabled,
    nextEpisodeTarget,
    activeSeason,
    activeEpisode,
    handleSwitchEpisode,
  ])

  // Real-time playback timer (ONLY runs AFTER playback has actually started!) + periodic auto-save
  useEffect(() => {
    if (
      !isOpen ||
      !content ||
      isSmartLoading ||
      showAudioSelectorScreen ||
      iframeError ||
      !hasPlaybackStarted
    ) {
      return
    }

    let ticks = 0
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && !hasNativeTimeRef.current) {
        setCurrentTimeSec((prev) => {
          const next = Math.min(latestProgressRef.current.durationSec, prev + 1)
          latestProgressRef.current.currentTimeSec = next
          return next
        })
      }
      ticks += 1
      if (ticks % 5 === 0) {
        saveCurrentWatchState()
      }
    }, 1000)

    const handleBeforeUnload = () => {
      saveCurrentWatchState()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)

    return () => {
      clearInterval(interval)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      saveCurrentWatchState()
    }
  }, [
    isOpen,
    content?.id,
    activeSeason,
    activeEpisode,
    isSmartLoading,
    showAudioSelectorScreen,
    iframeError,
    hasPlaybackStarted,
    saveCurrentWatchState,
  ])

  // Trigger Auto-Next Episode when playback reaches the end of the episode
  const remainingEpisodeSec = Math.max(0, durationSec - currentTimeSec)
  const showAutoNextOverlay =
    !content ||
    content.type === 'movie' ||
    !autoNextEnabled ||
    autoNextCancelled ||
    !hasPlaybackStarted ||
    isSmartLoading ||
    !nextEpisodeTarget ||
    durationSec < 300
      ? false
      : remainingEpisodeSec <= 15 && remainingEpisodeSec > 0

  useEffect(() => {
    if (
      !isOpen ||
      !content ||
      content.type === 'movie' ||
      !autoNextEnabled ||
      autoNextCancelled ||
      !hasPlaybackStarted ||
      isSmartLoading ||
      !nextEpisodeTarget ||
      durationSec < 300
    ) {
      return
    }

    if (currentTimeSec >= durationSec) {
      const key = `${activeSeason}:${activeEpisode}->${nextEpisodeTarget.season}:${nextEpisodeTarget.episode}`
      if (autoAdvancedKeyRef.current !== key) {
        autoAdvancedKeyRef.current = key
        handleSwitchEpisode(nextEpisodeTarget.season, nextEpisodeTarget.episode)
      }
    }
  }, [
    isOpen,
    content,
    autoNextEnabled,
    autoNextCancelled,
    hasPlaybackStarted,
    isSmartLoading,
    nextEpisodeTarget,
    currentTimeSec,
    durationSec,
    activeSeason,
    activeEpisode,
    handleSwitchEpisode,
  ])

  // Anti-Popup Shield (blocks window.open without stealing focus from video iframe)
  useEffect(() => {
    if (isOpen) {
      const originalOpen = window.open
      window.open = function (url) {
        console.log('[Anti-Popup Shield] Blocked popup attempt:', url)
        return {
          close: () => {},
          focus: () => {},
          blur: () => {},
          location: { href: '' },
          document: { write: () => {} },
        } as any
      }

      return () => {
        window.open = originalOpen
      }
    }
  }, [isOpen])

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return

      if (e.key === 'Escape') {
        if (showEpisodeMenu) {
          setShowEpisodeMenu(false)
          return
        }
        if (showProviderMenu) {
          setShowProviderMenu(false)
          return
        }
        handleCloseModal()
      } else if (e.key === 'f' || e.key === 'F') {
        if (
          document.activeElement?.tagName !== 'INPUT' &&
          document.activeElement?.tagName !== 'TEXTAREA' &&
          document.activeElement?.tagName !== 'SELECT'
        ) {
          toggleFullscreen()
        }
      }
    }

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'hidden'
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = 'unset'
    }
  }, [isOpen, handleCloseModal, showProviderMenu, showEpisodeMenu])

  // Smart Stream Resolution & Audio Options Discovery from API
  useEffect(() => {
    if (!content || !isOpen) return

    let isMounted = true
    setIsSmartLoading(true)
    setIframeError(false)
    setLoadingStepIndex(0)
    setLoadingProgress(30)

    const step1 = setTimeout(() => {
      if (!isMounted) return
      setLoadingStepIndex(1)
      setLoadingProgress(65)
    }, 300)

    const step2 = setTimeout(() => {
      if (!isMounted) return
      setLoadingStepIndex(2)
      setLoadingProgress(90)
    }, 600)

    const resolveStreamAndAudioOptions = async () => {
      try {
        const result = await SmartPlayerEngine.resolveBestStream(
          content,
          selectedProviderId,
          activeSeason,
          activeEpisode
        )

        if (!isMounted) return

        setDefaultProviderUrl(result.url)

        const isMovie = content.type === 'movie'
        const params = new URLSearchParams({
          tmdbId: String(result.tmdbId || content.id),
          imdbId: String(result.imdbId || content.imdbId || ''),
          type: isMovie ? 'movie' : 'tv',
          season: String(activeSeason),
          episode: String(activeEpisode),
        })

        let apiHasDublado = false
        let apiDubOptions: AudioStreamOption[] = []
        let apiLegOptions: AudioStreamOption[] = []

        try {
          const optRes = await fetch(`/api/player/options?${params.toString()}`)
          if (optRes.ok) {
            const optData = await optRes.json()
            apiHasDublado = !!optData.hasDublado
            apiDubOptions = Array.isArray(optData.dubladoOptions)
              ? optData.dubladoOptions
              : []
            apiLegOptions = Array.isArray(optData.legendadoOptions)
              ? optData.legendadoOptions
              : []
          }
        } catch (optErr) {
          console.warn('[SmartPlayer] Audio options check warning:', optErr)
        }

        if (!isMounted) return

        const provider = getProvider(selectedProviderId) || embedProviders[0]

        const mergedLegendado: AudioStreamOption[] = [
          ...apiLegOptions,
          {
            id: `provider-leg-${provider.id}`,
            label: `${provider.name} (Original / Legendado)`,
            serverTag: provider.id.toUpperCase(),
            lang: 'en-us',
            embedUrl: result.url,
            adFree: true,
          },
        ]

        setHasApiDublado(apiHasDublado)
        setDubladoOptions(apiDubOptions)
        setLegendadoOptions(mergedLegendado)

        const shouldAutoPlay = autoPlayNextLoadRef.current
        autoPlayNextLoadRef.current = false
        const resolvedWithStart = appendStartTimeToUrl(
          result.url,
          latestProgressRef.current.currentTimeSec,
          shouldAutoPlay
        )

        if (
          !provider.hasNativeAudioSelector &&
          !provider.autoPlayDublado &&
          apiHasDublado &&
          apiDubOptions.length > 0
        ) {
          setActiveAudioTab('pt-br')
          setSelectedAudioLang('pt-br')
          setShowAudioSelectorScreen(true)
          setPlayerUrl(resolvedWithStart)
        } else {
          setActiveAudioTab('pt-br')
          setSelectedAudioLang('pt-br')
          setShowAudioSelectorScreen(false)
          setPlayerUrl(resolvedWithStart)
        }

        setTimeout(() => {
          if (!isMounted) return
          setLoadingStepIndex(3)
          setLoadingProgress(100)
          setTimeout(() => {
            if (isMounted) {
              setIsSmartLoading(false)
            }
          }, 200)
        }, 750)
      } catch (err) {
        console.error('[SmartPlayer] Resolution error:', err)
        if (isMounted) {
          setIsSmartLoading(false)
          setIframeError(true)
        }
      }
    }

    resolveStreamAndAudioOptions()

    return () => {
      isMounted = false
      clearTimeout(step1)
      clearTimeout(step2)
    }
  }, [
    content,
    isOpen,
    activeSeason,
    activeEpisode,
    selectedProviderId,
    loadAttempt,
    appendStartTimeToUrl,
  ])

  // Order Dublado options per provider
  const orderedDubladoOptions = useMemo(() => {
    if (dubladoOptions.length <= 1) return dubladoOptions
    const copy = [...dubladoOptions]
    if (selectedProviderId === 'playerflix') {
      copy.sort((a, b) =>
        a.id.includes('watchplay') ? -1 : b.id.includes('watchplay') ? 1 : 0
      )
    } else if (selectedProviderId === '2embed' || selectedProviderId === 'vidlink') {
      copy.sort((a, b) =>
        a.id.includes('embedplayer') ? -1 : b.id.includes('embedplayer') ? 1 : 0
      )
    } else if (selectedProviderId === 'vidsrc') {
      copy.sort((a, b) =>
        a.id.includes('embedplay') ? -1 : b.id.includes('embedplay') ? 1 : 0
      )
    }
    return copy
  }, [dubladoOptions, selectedProviderId])

  const handleSelectAudioOption = (option: AudioStreamOption) => {
    setSelectedAudioLang(option.lang)
    setPlayerUrl(
      appendStartTimeToUrl(option.embedUrl, latestProgressRef.current.currentTimeSec)
    )
    setShowAudioSelectorScreen(false)
    setIframeError(false)
  }

  const clearFullscreenHeaderTimer = useCallback(() => {
    if (fullscreenHeaderTimerRef.current) {
      clearTimeout(fullscreenHeaderTimerRef.current)
      fullscreenHeaderTimerRef.current = null
    }
  }, [])

  const revealFullscreenHeader = useCallback(() => {
    clearFullscreenHeaderTimer()
    setShowFullscreenHeader(true)
  }, [clearFullscreenHeaderTimer])

  const scheduleHideFullscreenHeader = useCallback(() => {
    clearFullscreenHeaderTimer()
    if (isFullscreen && !showEpisodeMenu && !showProviderMenu) {
      fullscreenHeaderTimerRef.current = setTimeout(() => {
        setShowFullscreenHeader(false)
      }, 2500)
    }
  }, [clearFullscreenHeaderTimer, isFullscreen, showEpisodeMenu, showProviderMenu])

  useEffect(() => {
    if (isFullscreen) {
      clearFullscreenHeaderTimer()
      setShowFullscreenHeader(false)
    } else {
      clearFullscreenHeaderTimer()
      setShowFullscreenHeader(true)
    }
  }, [isFullscreen, clearFullscreenHeaderTimer])

  useEffect(() => {
    return () => {
      clearFullscreenHeaderTimer()
    }
  }, [clearFullscreenHeaderTimer])

  // Fullscreen Handler targeting root documentElement (with container fallback & clean native state sync)
  const toggleFullscreen = useCallback(
    (e?: React.MouseEvent) => {
      e?.stopPropagation()

      const doc = document as Document & {
        webkitFullscreenElement?: Element | null
        webkitFullscreenEnabled?: boolean
        webkitExitFullscreen?: () => Promise<void> | void
      }
      const rootEl = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void
        msRequestFullscreen?: () => Promise<void> | void
      }
      const containerEl = containerRef.current as (HTMLDivElement & {
        webkitRequestFullscreen?: () => Promise<void> | void
        msRequestFullscreen?: () => Promise<void> | void
      }) | null

      const fsEl = document.fullscreenElement || doc.webkitFullscreenElement

      if (fsEl) {
        setIsExpandedFallback(false)
        const exit =
          document.exitFullscreen?.bind(document) ||
          doc.webkitExitFullscreen?.bind(doc)
        if (exit) {
          try {
            const result = exit()
            if (result && typeof (result as Promise<void>).then === 'function') {
              ;(result as Promise<void>).catch(() => {})
            }
          } catch {
            // Native fullscreenchange event remains source of truth
          }
        }
        return
      }

      if (isExpandedFallback) {
        setIsExpandedFallback(false)
        return
      }

      const supportsNative = Boolean(
        document.fullscreenEnabled || doc.webkitFullscreenEnabled
      )

      const tryContainerFullscreen = () => {
        if (!containerEl) return
        const reqContainer =
          containerEl.requestFullscreen?.bind(containerEl) ||
          containerEl.webkitRequestFullscreen?.bind(containerEl) ||
          containerEl.msRequestFullscreen?.bind(containerEl)
        if (reqContainer) {
          try {
            const res = reqContainer()
            if (res && typeof (res as Promise<void>).then === 'function') {
              ;(res as Promise<void>).catch(() => {
                if (!supportsNative) setIsExpandedFallback(true)
              })
            }
          } catch {
            if (!supportsNative) setIsExpandedFallback(true)
          }
        } else if (!supportsNative) {
          setIsExpandedFallback(true)
        }
      }

      if (rootEl.requestFullscreen) {
        try {
          const res = rootEl.requestFullscreen({ navigationUI: 'hide' })
          if (res && typeof (res as Promise<void>).then === 'function') {
            ;(res as Promise<void>).catch(() => {
              tryContainerFullscreen()
            })
          }
        } catch {
          tryContainerFullscreen()
        }
      } else if (rootEl.webkitRequestFullscreen) {
        try {
          const res = rootEl.webkitRequestFullscreen()
          if (res && typeof (res as Promise<void>).then === 'function') {
            ;(res as Promise<void>).catch(() => {
              tryContainerFullscreen()
            })
          }
        } catch {
          tryContainerFullscreen()
        }
      } else if (rootEl.msRequestFullscreen) {
        try {
          const res = rootEl.msRequestFullscreen()
          if (res && typeof (res as Promise<void>).then === 'function') {
            ;(res as Promise<void>).catch(() => {
              tryContainerFullscreen()
            })
          }
        } catch {
          tryContainerFullscreen()
        }
      } else if (supportsNative) {
        tryContainerFullscreen()
      } else {
        setIsExpandedFallback(true)
      }
    },
    [isExpandedFallback]
  )

  useEffect(() => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null
    }
    const handleFullscreenChange = () => {
      setIsNativeFullscreen(
        Boolean(document.fullscreenElement || doc.webkitFullscreenElement)
      )
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange)
    }
  }, [])

  // Keyboard shortcut: press F to toggle fullscreen while player modal is open
  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return
      }
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault()
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, toggleFullscreen])

  const handleSwitchServer = (providerId: string) => {
    setSelectedProviderId(providerId)
    setShowProviderMenu(false)
    setHasPlaybackStarted(false)
    hasPlaybackStartedRef.current = false
    setLoadAttempt((prev) => prev + 1)
  }

  const handleNextServer = () => {
    const next = getNextProvider(selectedProviderId)
    if (next) {
      handleSwitchServer(next.id)
    }
  }

  const handleRetry = () => {
    setHasPlaybackStarted(false)
    hasPlaybackStartedRef.current = false
    setLoadAttempt((prev) => prev + 1)
  }

  if (!isOpen || !content) return null

  const currentProvider = getProvider(selectedProviderId) || embedProviders[0]
  const isMovie = content.type === 'movie'
  const backdropImg = content.backdrop || content.poster || ''
  const currentOptionsList =
    activeAudioTab === 'pt-br' ? orderedDubladoOptions : legendadoOptions

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className={`fixed inset-0 bg-black/95 z-50 flex items-center justify-center backdrop-blur-xl ${
          isFullscreen ? 'p-0' : 'p-0 md:p-4'
        }`}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            handleCloseModal()
          }
        }}
      >
        <motion.div
          ref={containerRef}
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          transition={{ type: 'spring', damping: 28, stiffness: 300 }}
          className={`player-fullscreen-container relative bg-black overflow-hidden shadow-2xl ${
            isFullscreen
              ? 'fixed inset-0 w-screen h-screen max-w-none max-h-none rounded-none border-0'
              : 'w-full h-full md:w-[96vw] md:max-w-[1500px] md:h-[88vh] md:rounded-2xl border border-white/10'
          }`}
        >
          {/* Invisible top-edge trigger to reveal controls bar in fullscreen */}
          {isFullscreen && !showFullscreenHeader && !showEpisodeMenu && !showProviderMenu && (
            <div
              className="absolute top-0 left-0 right-0 h-12 z-50"
              onMouseEnter={revealFullscreenHeader}
              onTouchStart={revealFullscreenHeader}
            />
          )}

          {/* Top Controls Bar */}
          <div
            onMouseEnter={revealFullscreenHeader}
            onMouseLeave={scheduleHideFullscreenHeader}
            className={`absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/95 via-black/60 to-transparent p-4 transition-opacity duration-150 ${
              isFullscreen && !showFullscreenHeader && !showEpisodeMenu && !showProviderMenu
                ? 'opacity-0 pointer-events-none'
                : 'opacity-100 pointer-events-auto'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              {/* Title, Season/Episode (T & E) Dropdown & Metadata */}
              <div className="flex items-center space-x-3 min-w-0 relative">
                <div className="w-9 h-9 rounded-lg bg-netflix-red flex items-center justify-center font-black text-white shrink-0 shadow-lg shadow-netflix-red/30">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-white text-base md:text-lg font-black tracking-tight truncate">
                    {content.title}
                  </h2>

                  <div className="flex items-center gap-2 text-xs font-semibold flex-wrap mt-0.5">
                    {/* Dropdown Trigger of T & E for Series */}
                    {!isMovie && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProviderMenu(false)
                          if (!showEpisodeMenu) {
                            handleBrowseSeasonChange(activeSeason)
                          }
                          setShowEpisodeMenu((prev) => !prev)
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-white transition-all shadow-md"
                        title="Navegar entre Temporadas (T) e Episódios (E)"
                      >
                        <ListVideo className="w-3.5 h-3.5 text-netflix-red shrink-0" />
                        <span className="text-netflix-red font-black">
                          T{activeSeason}:E{activeEpisode}
                        </span>
                        {episodeTitle && (
                          <span className="text-white/90 font-bold max-w-[140px] sm:max-w-[220px] truncate">
                            — {episodeTitle}
                          </span>
                        )}
                        <ChevronDown
                          className={`w-3.5 h-3.5 text-white/80 transition-transform duration-200 shrink-0 ${
                            showEpisodeMenu ? 'rotate-180' : ''
                          }`}
                        />
                      </button>
                    )}

                    {/* Quick Next Episode Button */}
                    {!isMovie && nextEpisodeTarget && (
                      <button
                        type="button"
                        onClick={() =>
                          handleSwitchEpisode(
                            nextEpisodeTarget.season,
                            nextEpisodeTarget.episode
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-netflix-red/20 hover:bg-netflix-red/40 border border-netflix-red/40 text-red-200 hover:text-white text-[11px] font-black transition-all"
                        title={`Próximo Episódio: T${nextEpisodeTarget.season}:E${nextEpisodeTarget.episode} — ${nextEpisodeTarget.title}`}
                      >
                        <SkipForward className="w-3 h-3 text-netflix-red fill-current" />
                        <span>
                          Próx: T{nextEpisodeTarget.season}:E{nextEpisodeTarget.episode}
                        </span>
                      </button>
                    )}

                    {/* Timer Badge: Only shows live clock once playback has actually started */}
                    {hasPlaybackStarted ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-[11px] text-white/90">
                        <Clock className="w-3 h-3 text-netflix-red" />
                        {formatWatchTime(currentTimeSec)} / {formatWatchTime(durationSec)}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-white/70">
                        <Clock className="w-3 h-3 text-white/50" />
                        {Math.max(1, Math.round(durationSec / 60))} min
                      </span>
                    )}

                    <span className="text-white/40 hidden md:inline">•</span>
                    <span className="text-emerald-400 hidden md:flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      {hasApiDublado ? 'Dublado Disponível' : 'Autoplay Ativo'}
                    </span>
                    <span className="text-white/40 hidden lg:inline">•</span>
                    <span className="text-white/60 items-center gap-1 hidden lg:inline-flex">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Anti-Popup
                    </span>
                    <span className="text-white/40 hidden xl:inline">•</span>
                    <span className="text-yellow-400 font-bold hidden xl:inline">
                      {currentProvider.quality}
                    </span>
                  </div>
                </div>

                {/* Season (T) & Episode (E) Dropdown Panel */}
                <AnimatePresence>
                  {!isMovie && showEpisodeMenu && (
                    <motion.div
                      initial={{ opacity: 0, y: -10, scale: 0.96 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -10, scale: 0.96 }}
                      className="absolute left-0 top-full mt-3 w-[92vw] sm:w-[440px] max-h-[72vh] bg-zinc-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden z-50 flex flex-col"
                    >
                      {/* Season (T) Dropdown + Auto-Play Toggle */}
                      <div className="p-3.5 border-b border-white/10 bg-zinc-900/70 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-[11px] font-black uppercase tracking-wider text-zinc-400 shrink-0">
                            Temporada:
                          </span>
                          <select
                            value={browseSeason}
                            onChange={(e) =>
                              handleBrowseSeasonChange(Number(e.target.value))
                            }
                            className="flex-1 min-w-0 bg-zinc-950 border border-white/15 rounded-xl px-3 py-1.5 text-xs font-bold text-white focus:outline-none focus:border-netflix-red cursor-pointer"
                          >
                            {(seasonsList.length > 0
                              ? seasonsList
                              : [
                                  {
                                    season_number: activeSeason,
                                    name: `Temporada ${activeSeason}`,
                                    episode_count: browseEpisodes.length,
                                  },
                                ]
                            ).map((s) => (
                              <option key={s.season_number} value={s.season_number}>
                                T{s.season_number} — {s.name}
                                {s.episode_count > 0 ? ` (${s.episode_count} eps)` : ''}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={() => setAutoNextEnabled((prev) => !prev)}
                          className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider border transition-all shrink-0 ${
                            autoNextEnabled
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                              : 'bg-zinc-900 text-zinc-400 border-white/10'
                          }`}
                          title="Iniciar próximo episódio automaticamente ao terminar"
                        >
                          Auto-Próx: {autoNextEnabled ? 'ON' : 'OFF'}
                        </button>
                      </div>

                      {/* Episodes (E) Scrollable List */}
                      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 max-h-[56vh]">
                        {loadingBrowseEpisodes ? (
                          <div className="py-10 flex flex-col items-center justify-center gap-2 text-zinc-400">
                            <div className="w-6 h-6 rounded-full border-2 border-netflix-red border-t-transparent animate-spin" />
                            <span className="text-xs font-semibold">
                              Carregando episódios de T{browseSeason}...
                            </span>
                          </div>
                        ) : browseEpisodes.length > 0 ? (
                          browseEpisodes.map((ep) => {
                            const isCurrent =
                              browseSeason === activeSeason &&
                              ep.episode_number === activeEpisode
                            const thumb = ep.still_path || backdropImg
                            return (
                              <button
                                key={ep.episode_number}
                                type="button"
                                onClick={() =>
                                  handleSwitchEpisode(browseSeason, ep.episode_number)
                                }
                                className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-all border ${
                                  isCurrent
                                    ? 'bg-netflix-red/20 border-netflix-red/60 text-white'
                                    : 'bg-white/[0.02] hover:bg-white/[0.08] border-transparent text-zinc-200'
                                }`}
                              >
                                <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                                  {thumb && (
                                    <img
                                      src={thumb}
                                      alt={ep.name}
                                      loading="lazy"
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                  <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                                    <Play className="w-4 h-4 text-white fill-current opacity-90" />
                                  </div>
                                  <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-black text-white">
                                    E{ep.episode_number}
                                  </span>
                                </div>

                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold truncate text-white">
                                      E{ep.episode_number}. {ep.name}
                                    </span>
                                    {isCurrent ? (
                                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-netflix-red text-white shrink-0">
                                        Atual
                                      </span>
                                    ) : ep.runtime ? (
                                      <span className="text-[10px] font-semibold text-zinc-400 shrink-0">
                                        {ep.runtime}m
                                      </span>
                                    ) : null}
                                  </div>
                                  {ep.overview && (
                                    <p className="text-[11px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                                      {ep.overview}
                                    </p>
                                  )}
                                </div>
                              </button>
                            )
                          })
                        ) : (
                          <div className="py-8 text-center text-xs text-zinc-400 font-semibold">
                            Nenhum episódio encontrado para esta temporada.
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2 shrink-0">
                {/* Audio Selector Button */}
                {!currentProvider.hasNativeAudioSelector && hasApiDublado && (
                  <button
                    onClick={() => setShowAudioSelectorScreen((prev) => !prev)}
                    className={`flex items-center space-x-1.5 backdrop-blur-md text-white border rounded-full px-3.5 py-2 text-xs font-black uppercase tracking-wider transition-all shadow-xl hover:scale-105 active:scale-95 ${
                      showAudioSelectorScreen
                        ? 'bg-blue-600/90 border-blue-400/60'
                        : 'bg-blue-600/30 hover:bg-blue-600/50 border-blue-400/40'
                    }`}
                    title="Selecionar Áudio (Dublado / Legendado)"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-blue-300" />
                    <span className="hidden sm:inline">
                      {selectedAudioLang === 'pt-br' ? 'DUBLADO' : 'LEGENDADO'}
                    </span>
                  </button>
                )}

                {/* Server Selector Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => {
                      setShowEpisodeMenu(false)
                      setShowProviderMenu(!showProviderMenu)
                    }}
                    className="flex items-center space-x-2 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border border-white/15 rounded-full px-4 py-2 text-xs font-black uppercase tracking-wider transition-all shadow-xl hover:scale-105 active:scale-95"
                  >
                    <span>{currentProvider.icon}</span>
                    <span className="hidden sm:inline">{currentProvider.name}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        showProviderMenu ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence>
                    {showProviderMenu && (
                      <motion.div
                        initial={{ opacity: 0, y: -10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -10, scale: 0.95 }}
                        className="absolute right-0 top-full mt-2 w-72 bg-zinc-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden z-50 p-1.5"
                      >
                        <div className="px-3 py-2 text-[10px] font-black uppercase tracking-widest text-white/40 border-b border-white/5">
                          Servidores de Streaming
                        </div>
                        <div className="space-y-1 mt-1 max-h-[60vh] overflow-y-auto scrollbar-hide">
                          {embedProviders.map((provider) => {
                            const isSelected = selectedProviderId === provider.id
                            return (
                              <button
                                key={provider.id}
                                onClick={() => handleSwitchServer(provider.id)}
                                className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                                  isSelected
                                    ? 'bg-netflix-red/20 text-white border border-netflix-red/40'
                                    : 'text-white/70 hover:text-white hover:bg-white/5 border border-transparent'
                                }`}
                              >
                                <span className="text-lg shrink-0">{provider.icon}</span>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center justify-between">
                                    <span className="font-bold text-xs truncate">
                                      {provider.name}
                                    </span>
                                    <span className="text-[9px] font-black uppercase text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded">
                                      {provider.quality}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-white/40 truncate mt-0.5">
                                    {provider.tags.join(' • ')}
                                  </div>
                                </div>
                                {isSelected && (
                                  <Check className="w-4 h-4 text-netflix-red shrink-0" />
                                )}
                              </button>
                            )
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Retry Button */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleRetry}
                  className="text-white hover:bg-white/15 rounded-full w-9 h-9 p-0"
                  title="Recarregar Servidor"
                >
                  <RefreshCw className="w-4 h-4" />
                </Button>

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={(e) => toggleFullscreen(e)}
                  onPointerDown={(e) => e.stopPropagation()}
                  className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-black uppercase tracking-wider border transition-all shadow-xl active:scale-95 cursor-pointer shrink-0 ${
                    isFullscreen
                      ? 'bg-netflix-red hover:bg-red-600 text-white border-red-400/50'
                      : 'bg-white/15 hover:bg-white/25 text-white border-white/25'
                  }`}
                  title={isFullscreen ? 'Sair da Tela Cheia (F)' : 'Tela Cheia (F)'}
                >
                  {isFullscreen ? (
                    <>
                      <Minimize className="w-4 h-4 shrink-0" />
                      <span>Sair</span>
                    </>
                  ) : (
                    <>
                      <Maximize className="w-4 h-4 shrink-0" />
                      <span className="hidden sm:inline">Tela Cheia</span>
                    </>
                  )}
                </button>

                {/* Close Button */}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCloseModal}
                  className="text-white hover:bg-netflix-red/80 rounded-full w-9 h-9 p-0 transition-colors"
                  title="Fechar Player"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </div>

            {/* "Último ponto assistido" Pill — ONLY shown AFTER player loaded & playback started AND ONLY IF real saved point exists (hidden when WatchPlay proxy already renders it inside player) */}
            <AnimatePresence>
              {!isSmartLoading &&
                !showAudioSelectorScreen &&
                !playerUrl.includes('/api/player/proxy') &&
                hasPlaybackStarted &&
                showResumeBanner &&
                initialResumeSec >= 15 && (
                  <motion.div
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    className="mt-3 inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-zinc-950/95 border border-netflix-red/40 backdrop-blur-md text-xs font-semibold text-white shadow-xl"
                  >
                    <Clock className="w-3.5 h-3.5 text-netflix-red shrink-0" />
                    <span>
                      {!isMovie
                        ? `Último ponto assistido (T${activeSeason}:E${activeEpisode}): `
                        : 'Último ponto assistido: '}
                      <strong className="font-mono text-red-400">
                        {formatWatchTime(initialResumeSec)}
                      </strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowResumeBanner(false)}
                      className="text-zinc-400 hover:text-white transition-colors ml-1"
                      aria-label="Fechar aviso"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </motion.div>
                )}
            </AnimatePresence>
          </div>

          {/* Main Video Viewport */}
          <div className="relative w-full h-full bg-black">
            {/* Cinematic Smart Loading Screen */}
            <AnimatePresence>
              {isSmartLoading && (
                <motion.div
                  initial={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-zinc-950 overflow-hidden"
                >
                  {backdropImg && (
                    <div
                      className="absolute inset-0 bg-cover bg-center opacity-25 scale-110 filter blur-2xl pointer-events-none"
                      style={{ backgroundImage: `url(${backdropImg})` }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/80 to-black/60 pointer-events-none" />

                  <div className="relative z-10 flex flex-col items-center max-w-md w-full px-6 text-center">
                    <div className="relative w-24 h-24 mb-8 flex items-center justify-center">
                      <div className="absolute inset-0 rounded-full bg-netflix-red/20 animate-ping duration-1000" />
                      <div className="absolute inset-0 rounded-full border-2 border-netflix-red/40 border-t-netflix-red animate-spin" />
                      <div className="w-16 h-16 rounded-full bg-zinc-900 border border-white/10 flex items-center justify-center shadow-2xl">
                        <Sparkles className="w-7 h-7 text-netflix-red animate-pulse" />
                      </div>
                    </div>

                    <h3 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight mb-2 truncate max-w-full">
                      {content.title}
                    </h3>
                    {!isMovie && (
                      <p className="text-xs text-netflix-red font-bold uppercase tracking-widest mb-4">
                        Temporada {activeSeason} • Episódio {activeEpisode}
                        {episodeTitle ? ` — ${episodeTitle}` : ''}
                      </p>
                    )}

                    <motion.div
                      key={loadingStepIndex}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="text-sm font-semibold text-white/80 h-6 flex items-center justify-center gap-2 mb-6"
                    >
                      <span className="w-2 h-2 rounded-full bg-netflix-red animate-pulse" />
                      <span>{LOADING_STEPS[loadingStepIndex]}</span>
                    </motion.div>

                    <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden mb-3 border border-white/5">
                      <motion.div
                        className="h-full bg-gradient-to-r from-red-600 to-netflix-red"
                        initial={{ width: '0%' }}
                        animate={{ width: `${loadingProgress}%` }}
                        transition={{ duration: 0.25, ease: 'easeOut' }}
                      />
                    </div>

                    <div className="flex items-center justify-between w-full text-[11px] font-bold text-white/40 px-1">
                      <span>
                        Servidor:{' '}
                        <strong className="text-white/80">{currentProvider.name}</strong>
                      </span>
                      <span className="text-emerald-400 font-mono">Autoplay • Full HD</span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* "Selecione um Áudio (DUBLADO | LEGENDADO)" Screen */}
            <AnimatePresence>
              {!isSmartLoading && showAudioSelectorScreen && hasApiDublado && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-25 flex items-center justify-start md:pl-24 px-6 bg-zinc-950/90 overflow-hidden"
                >
                  {backdropImg && (
                    <div
                      className="absolute inset-0 bg-cover bg-center opacity-40 scale-105 filter blur-[2px] pointer-events-none"
                      style={{ backgroundImage: `url(${backdropImg})` }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/40 pointer-events-none" />

                  <motion.div
                    initial={{ y: 15, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="relative z-10 w-full max-w-[420px] flex flex-col items-center"
                  >
                    <h3 className="text-white text-2xl md:text-[26px] font-semibold tracking-tight mb-5 drop-shadow-md">
                      Selecione um Áudio
                    </h3>

                    <div className="flex items-center justify-center gap-3.5 w-full mb-7">
                      <button
                        type="button"
                        onClick={() => setActiveAudioTab('pt-br')}
                        className={`flex-1 py-3.5 px-6 rounded-full text-sm font-bold uppercase tracking-wider transition-all shadow-lg ${
                          activeAudioTab === 'pt-br'
                            ? 'bg-[#4361ee] text-white shadow-blue-600/30 scale-[1.02]'
                            : 'bg-zinc-600/70 hover:bg-zinc-500/80 text-white/90'
                        }`}
                      >
                        DUBLADO
                      </button>

                      <button
                        type="button"
                        onClick={() => setActiveAudioTab('en-us')}
                        className={`flex-1 py-3.5 px-6 rounded-full text-sm font-bold uppercase tracking-wider transition-all shadow-lg ${
                          activeAudioTab === 'en-us'
                            ? 'bg-[#4361ee] text-white shadow-blue-600/30 scale-[1.02]'
                            : 'bg-zinc-600/70 hover:bg-zinc-500/80 text-white/90'
                        }`}
                      >
                        LEGENDADO
                      </button>
                    </div>

                    <div className="w-full space-y-3.5 max-h-[48vh] overflow-y-auto pr-1">
                      {currentOptionsList.map((opt, index) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectAudioOption(opt)}
                          className="w-full flex items-center gap-4 px-5 py-4 rounded-xl bg-[#4361ee] hover:bg-[#3651d4] active:scale-[0.99] text-white transition-all shadow-xl shadow-black/40 group text-left"
                        >
                          <div className="w-10 h-10 rounded-full border-2 border-white flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                            <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="text-lg font-medium tracking-wide truncate">
                              Opção {index + 1} ({opt.serverTag})
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Netflix Auto-Next Episode Countdown Card */}
            <AnimatePresence>
              {showAutoNextOverlay && nextEpisodeTarget && (
                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 20, scale: 0.95 }}
                  className="absolute bottom-20 right-6 z-40 w-80 sm:w-96 bg-zinc-950/95 backdrop-blur-2xl border border-white/15 rounded-2xl p-4 shadow-2xl"
                >
                  <div className="flex items-center gap-3 mb-3">
                    {(nextEpisodeTarget.still || backdropImg) && (
                      <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-zinc-900 shrink-0 border border-white/10">
                        <img
                          src={nextEpisodeTarget.still || backdropImg}
                          alt={nextEpisodeTarget.title}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                          <SkipForward className="w-4 h-4 text-white fill-current" />
                        </div>
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-black uppercase tracking-wider text-netflix-red block">
                        Próximo Episódio em {remainingEpisodeSec}s
                      </span>
                      <h4 className="text-sm font-bold text-white truncate mt-0.5">
                        T{nextEpisodeTarget.season}:E{nextEpisodeTarget.episode} —{' '}
                        {nextEpisodeTarget.title}
                      </h4>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleSwitchEpisode(
                          nextEpisodeTarget.season,
                          nextEpisodeTarget.episode
                        )
                      }
                      className="flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs font-black uppercase tracking-wider transition-all active:scale-95"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Próximo Episódio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAutoNextCancelled(true)}
                      className="py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all"
                    >
                      Cancelar
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* High-Performance Clean Player Frame with Strict Anti-Popup Sandbox */}
            {playerUrl && !iframeError ? (
              <iframe
                ref={iframeRef}
                key={`${playerUrl}-${loadAttempt}`}
                src={playerUrl}
                className="w-full h-full border-0 block"
                sandbox={
                  urlSupportsSandbox(playerUrl)
                    ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                    : undefined
                }
                allow="autoplay; encrypted-media; fullscreen *; picture-in-picture"
                referrerPolicy="origin"
                title={`Reproduzindo ${content.title}`}
                style={{ border: 'none' }}
              />
            ) : (
              /* Fallback Error View */
              <div className="flex flex-col items-center justify-center h-full px-6 text-center">
                <div className="w-20 h-20 rounded-full bg-red-600/10 border border-red-600/20 flex items-center justify-center mb-6 text-red-500">
                  <AlertCircle className="w-10 h-10" />
                </div>
                <h3 className="text-xl md:text-2xl font-black text-white uppercase tracking-tight mb-2">
                  Servidor Temporariamente Indisponível
                </h3>
                <p className="text-sm text-white/50 max-w-md mb-8">
                  O servidor <strong>{currentProvider.name}</strong> não respondeu a tempo.
                  Clique abaixo para alternar automaticamente para outro servidor.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-4">
                  <Button
                    onClick={handleNextServer}
                    className="bg-netflix-red hover:bg-red-700 text-white font-black px-8 py-3 rounded-full text-xs uppercase tracking-widest shadow-2xl transition-all hover:scale-105 active:scale-95"
                  >
                    Alternar para Próximo Servidor
                  </Button>
                  <Button
                    variant="outline"
                    onClick={handleRetry}
                    className="border-white/20 text-white hover:bg-white/10 font-bold px-6 py-3 rounded-full text-xs uppercase tracking-widest"
                  >
                    Tentar Novamente
                  </Button>
                </div>
              </div>
            )}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}

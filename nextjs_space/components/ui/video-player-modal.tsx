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
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { ContentItem } from '@/lib/types'
import { Button } from './button'
import { embedProviders, getProvider, getNextProvider, urlSupportsSandbox } from '@/lib/services/embed-providers'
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
}

interface AudioStreamOption {
  id: string
  label: string
  serverTag: string
  lang: 'pt-br' | 'en-us'
  embedUrl: string
  adFree?: boolean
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
}: VideoPlayerModalProps) {
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [playerUrl, setPlayerUrl] = useState<string>('')
  const [defaultProviderUrl, setDefaultProviderUrl] = useState<string>('')
  const [selectedProviderId, setSelectedProviderId] = useState<string>(embedProviders[0].id)
  const [showProviderMenu, setShowProviderMenu] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [iframeError, setIframeError] = useState(false)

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

  // Netflix Watch Progress States (Exact Minute, Season, Episode)
  const [currentTimeSec, setCurrentTimeSec] = useState(0)
  const [durationSec, setDurationSec] = useState(2880)
  const [initialResumeSec, setInitialResumeSec] = useState(0)
  const [showResumeBanner, setShowResumeBanner] = useState(false)
  const [episodeTitle, setEpisodeTitle] = useState('')
  const [episodeStill, setEpisodeStill] = useState('')
  const [resolvedGenres, setResolvedGenres] = useState<string[]>([])

  const iframeRef = useRef<HTMLIFrameElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const hasNativeTimeRef = useRef(false)
  const latestProgressRef = useRef({
    currentTimeSec: 0,
    durationSec: 2880,
    episodeTitle: '',
    episodeStill: '',
    genres: [] as string[],
  })

  const appendStartTimeToUrl = useCallback((rawUrl: string, startSec: number) => {
    if (!rawUrl || startSec < 10) return rawUrl
    const sec = Math.floor(startSec)
    if (rawUrl.includes('vidlink.pro')) {
      const sep = rawUrl.includes('?') ? '&' : '?'
      return `${rawUrl}${sep}startAt=${sec}`
    }
    if (rawUrl.includes('/api/player/proxy')) {
      return rawUrl.includes('#') ? rawUrl : `${rawUrl}#t=${sec}`
    }
    return rawUrl
  }, [])

  // Keep latestProgressRef synced for instant save on close/unmount
  useEffect(() => {
    latestProgressRef.current = {
      currentTimeSec,
      durationSec,
      episodeTitle,
      episodeStill,
      genres: resolvedGenres,
    }
  }, [currentTimeSec, durationSec, episodeTitle, episodeStill, resolvedGenres])

  const saveCurrentWatchState = useCallback(() => {
    if (!content) return
    const snap = latestProgressRef.current
    const effectiveGenres =
      content.genres && content.genres.length > 0 ? content.genres : snap.genres
    persistWatchedProgress(
      { ...content, genres: effectiveGenres },
      season,
      episode,
      undefined,
      {
        currentTimeSec: Math.max(snap.currentTimeSec, 5),
        durationSec: snap.durationSec,
        episodeTitle: snap.episodeTitle || undefined,
        episodeStill: snap.episodeStill || undefined,
      }
    )
  }, [content, season, episode])

  const handleCloseModal = useCallback(() => {
    if (isOpen && content) {
      saveCurrentWatchState()
    }
    onClose()
  }, [isOpen, content, saveCurrentWatchState, onClose])

  // Initialize saved resume position + fetch episode metadata (title, still, runtime)
  useEffect(() => {
    if (!isOpen || !content) return
    let active = true
    hasNativeTimeRef.current = false

    const isMovieItem = content.type === 'movie'
    const saved = getWatchedItemFromStorage(content.id)
    const isSameEpisode =
      isMovieItem || (saved?.season === season && saved?.episode === episode)

    const resumeAt =
      isSameEpisode && saved && saved.currentTimeSec > 5 && saved.progressPercent < 96
        ? saved.currentTimeSec
        : 0

    const initDuration =
      isSameEpisode && saved?.durationSec && saved.durationSec > 60
        ? saved.durationSec
        : isMovieItem
        ? content.runtime && content.runtime > 20
          ? content.runtime * 60
          : 6480
        : 2880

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

    if (resumeAt >= 15) {
      setShowResumeBanner(true)
      const hideTimer = setTimeout(() => {
        if (active) setShowResumeBanner(false)
      }, 7500)
      return () => {
        active = false
        clearTimeout(hideTimer)
      }
    } else {
      setShowResumeBanner(false)
    }

    return () => {
      active = false
    }
  }, [isOpen, content?.id, season, episode])

  // Fetch exact TMDB episode title, still frame, runtime, and genres for Series
  useEffect(() => {
    if (!isOpen || !content || content.type === 'movie') return
    let active = true
    const tmdbId = content.tmdbId || content.id

    fetch(`/api/content/tv?tmdbId=${tmdbId}&season=${season}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return
        const epList = Array.isArray(data.episodes)
          ? data.episodes
          : Array.isArray(data)
          ? data
          : []
        const found = epList.find(
          (ep: any) => Number(ep.episode_number || ep.number) === Number(episode)
        )
        if (found) {
          const epName = found.name || found.title || `Episódio ${episode}`
          const rawStill = found.still_path || found.thumbnail || ''
          const fullStill = rawStill
            ? rawStill.startsWith('http')
              ? rawStill
              : `https://image.tmdb.org/t/p/w780${rawStill}`
            : ''
          setEpisodeTitle(epName)
          if (fullStill) setEpisodeStill(fullStill)
          if (!hasNativeTimeRef.current && found.runtime && Number(found.runtime) > 5) {
            setDurationSec(Number(found.runtime) * 60)
          }
        }
      })
      .catch(() => {})

    if (!content.genres || content.genres.length === 0) {
      fetch(`/api/content/tv?tmdbId=${tmdbId}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((showData) => {
          if (!active || !showData) return
          if (Array.isArray(showData.genres) && showData.genres.length > 0) {
            const names = showData.genres
              .map((g: any) => (typeof g === 'string' ? g : g?.name))
              .filter(Boolean)
            if (names.length > 0) setResolvedGenres(names)
          }
        })
        .catch(() => {})
    }

    return () => {
      active = false
    }
  }, [isOpen, content?.id, season, episode])

  // Listen for native postMessage time updates from iframe players (VidLink, Proxy, HTML5 players)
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
  }, [isOpen, content?.id])

  // Real-time stopwatch fallback + periodic auto-save to Continue Watching
  useEffect(() => {
    if (!isOpen || !content || isSmartLoading || showAudioSelectorScreen || iframeError) {
      return
    }

    // Immediate save when playback starts so any watched movie/series appears right away
    saveCurrentWatchState()

    let ticks = 0
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible' && !hasNativeTimeRef.current) {
        setCurrentTimeSec((prev) => {
          const maxSec = Math.max(60, latestProgressRef.current.durationSec - 5)
          const next = Math.min(maxSec, prev + 1)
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
    season,
    episode,
    isSmartLoading,
    showAudioSelectorScreen,
    iframeError,
    saveCurrentWatchState,
  ])

  // Intelligent Anti-Popup Shield: Blocks any popup attempts or tab escapes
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

      const handleWindowBlur = () => {
        window.focus()
      }

      const handleBeforeUnload = () => {}
      window.addEventListener('blur', handleWindowBlur)
      window.addEventListener('beforeunload', handleBeforeUnload)

      return () => {
        window.open = originalOpen
        window.removeEventListener('blur', handleWindowBlur)
        window.removeEventListener('beforeunload', handleBeforeUnload)
      }
    }
  }, [isOpen])

  // Handle keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return

      if (e.key === 'Escape') {
        if (showProviderMenu) {
          setShowProviderMenu(false)
          return
        }
        handleCloseModal()
      } else if (e.key === 'f' || e.key === 'F') {
        if (document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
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
  }, [isOpen, handleCloseModal, showProviderMenu])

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
          season,
          episode
        )

        if (!isMounted) return

        setDefaultProviderUrl(result.url)

        // Query API for available Dublado / Legendado options
        const isMovie = content.type === 'movie'
        const params = new URLSearchParams({
          tmdbId: String(result.tmdbId || content.id),
          imdbId: String(result.imdbId || content.imdbId || ''),
          type: isMovie ? 'movie' : 'tv',
          season: String(season),
          episode: String(episode),
        })

        let apiHasDublado = false
        let apiDubOptions: AudioStreamOption[] = []
        let apiLegOptions: AudioStreamOption[] = []

        try {
          const optRes = await fetch(`/api/player/options?${params.toString()}`)
          if (optRes.ok) {
            const optData = await optRes.json()
            apiHasDublado = !!optData.hasDublado
            apiDubOptions = Array.isArray(optData.dubladoOptions) ? optData.dubladoOptions : []
            apiLegOptions = Array.isArray(optData.legendadoOptions) ? optData.legendadoOptions : []
          }
        } catch (optErr) {
          console.warn('[SmartPlayer] Audio options check warning:', optErr)
        }

        if (!isMounted) return

        const provider = getProvider(selectedProviderId) || embedProviders[0]

        // Build Legendado options list ensuring the current provider's own stream is always included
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

        const resolvedWithStart = appendStartTimeToUrl(
          result.url,
          latestProgressRef.current.currentTimeSec
        )

        // If the current provider does NOT have a native audio selector and is NOT autoPlayDublado
        // AND Dublado is available in the API, show the "Selecione um Áudio (DUBLADO | LEGENDADO)" screen!
        if (!provider.hasNativeAudioSelector && !provider.autoPlayDublado && apiHasDublado && apiDubOptions.length > 0) {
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
              if (provider.hasNativeAudioSelector || !apiHasDublado) {
                setTimeout(() => {
                  iframeRef.current?.focus()
                }, 100)
              }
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
  }, [content, isOpen, season, episode, selectedProviderId, loadAttempt])

  // Order Dublado options slightly differently per provider so each server highlights its best match first
  const orderedDubladoOptions = useMemo(() => {
    if (dubladoOptions.length <= 1) return dubladoOptions
    const copy = [...dubladoOptions]
    if (selectedProviderId === 'playerflix') {
      // Prioritize WatchPlay / PlayerFlix first
      copy.sort((a, b) => (a.id.includes('watchplay') ? -1 : b.id.includes('watchplay') ? 1 : 0))
    } else if (selectedProviderId === '2embed' || selectedProviderId === 'vidlink') {
      // Prioritize VIP Player / WatchPlay
      copy.sort((a, b) => (a.id.includes('embedplayer') ? -1 : b.id.includes('embedplayer') ? 1 : 0))
    } else if (selectedProviderId === 'vidsrc') {
      // Prioritize ABYS / WatchPlay
      copy.sort((a, b) => (a.id.includes('embedplay') ? -1 : b.id.includes('embedplay') ? 1 : 0))
    }
    return copy
  }, [dubladoOptions, selectedProviderId])

  const handleSelectAudioOption = (option: AudioStreamOption) => {
    setSelectedAudioLang(option.lang)
    setPlayerUrl(appendStartTimeToUrl(option.embedUrl, latestProgressRef.current.currentTimeSec))
    setShowAudioSelectorScreen(false)
    setIframeError(false)
    setTimeout(() => {
      iframeRef.current?.focus()
    }, 100)
  }

  // Fullscreen Handler
  const toggleFullscreen = useCallback(() => {
    if (!containerRef.current) return

    if (!document.fullscreenElement) {
      containerRef.current
        .requestFullscreen()
        .then(() => setIsFullscreen(true))
        .catch(() => setIsFullscreen(!isFullscreen))
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false))
    }
  }, [isFullscreen])

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  // Switch to another server
  const handleSwitchServer = (providerId: string) => {
    setSelectedProviderId(providerId)
    setShowProviderMenu(false)
    setLoadAttempt((prev) => prev + 1)
  }

  // Next server on error
  const handleNextServer = () => {
    const next = getNextProvider(selectedProviderId)
    if (next) {
      handleSwitchServer(next.id)
    }
  }

  // Retry current server
  const handleRetry = () => {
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
        className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center p-0 md:p-4 backdrop-blur-xl"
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
          className={`relative bg-black overflow-hidden shadow-2xl border border-white/10 ${
            isFullscreen
              ? 'w-screen h-screen rounded-none'
              : 'w-full h-full md:w-[96vw] md:max-w-[1500px] md:h-[88vh] md:rounded-2xl'
          }`}
        >
          {/* Top Controls Bar */}
          <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/90 via-black/50 to-transparent p-4 transition-all duration-300">
            <div className="flex items-center justify-between gap-4">
              {/* Title & Metadata */}
              <div className="flex items-center space-x-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-netflix-red flex items-center justify-center font-black text-white shrink-0 shadow-lg shadow-netflix-red/30">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-white text-base md:text-lg font-black tracking-tight truncate">
                    {content.title}
                  </h2>
                  <div className="flex items-center space-x-2 text-xs font-semibold flex-wrap">
                    {!isMovie && (
                      <span className="text-netflix-red font-black">
                        T{season}:E{episode}
                        {episodeTitle ? ` — ${episodeTitle}` : ''}
                      </span>
                    )}
                    {!isMovie && <span className="text-white/40">•</span>}
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 border border-white/10 font-mono text-[11px] text-white/90">
                      <Clock className="w-3 h-3 text-netflix-red" />
                      {formatWatchTime(currentTimeSec)} / {formatWatchTime(durationSec)}
                    </span>
                    <span className="text-white/40 hidden sm:inline">•</span>
                    <span className="text-emerald-400 hidden sm:flex items-center gap-1">
                      <Zap className="w-3.5 h-3.5 fill-current" />
                      {hasApiDublado ? 'Dublado Disponível' : 'Autoplay Ativo'}
                    </span>
                    <span className="text-white/40 hidden md:inline">•</span>
                    <span className="text-white/60 items-center gap-1 hidden md:inline-flex">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Anti-Popup
                    </span>
                    <span className="text-white/40 hidden lg:inline">•</span>
                    <span className="text-yellow-400 font-bold hidden lg:inline">
                      {currentProvider.quality}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center space-x-2 shrink-0">
                {/* Audio Selector Button for Non-EmbedPlay Servers when Dublado is available in API */}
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
                    <span>{selectedAudioLang === 'pt-br' ? 'DUBLADO' : 'LEGENDADO'}</span>
                  </button>
                )}

                {/* Server Selector Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setShowProviderMenu(!showProviderMenu)}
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
                                    <span className="font-bold text-xs truncate">{provider.name}</span>
                                    <span className="text-[9px] font-black uppercase text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded">
                                      {provider.quality}
                                    </span>
                                  </div>
                                  <div className="text-[10px] text-white/40 truncate mt-0.5">
                                    {provider.tags.join(' • ')}
                                  </div>
                                </div>
                                {isSelected && <Check className="w-4 h-4 text-netflix-red shrink-0" />}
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
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={toggleFullscreen}
                  className="text-white hover:bg-white/15 rounded-full w-9 h-9 p-0"
                  title={isFullscreen ? 'Sair da Tela Cheia' : 'Tela Cheia'}
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </Button>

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

            {/* Netflix Resume Toast Pill */}
            <AnimatePresence>
              {!isSmartLoading && showResumeBanner && initialResumeSec >= 15 && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className="mt-3 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-zinc-900/90 border border-netflix-red/40 backdrop-blur-md text-xs font-semibold text-white shadow-xl"
                >
                  <Clock className="w-3.5 h-3.5 text-netflix-red" />
                  <span>
                    {!isMovie
                      ? `Continuando T${season}:E${episode} de onde parou: `
                      : 'Continuando de onde parou: '}
                    <strong className="font-mono text-red-400">
                      {formatWatchTime(initialResumeSec)}
                    </strong>
                  </span>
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
                        Temporada {season} • Episódio {episode}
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
                        Servidor: <strong className="text-white/80">{currentProvider.name}</strong>
                      </span>
                      <span className="text-emerald-400 font-mono">Autoplay • Full HD</span>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* "Selecione um Áudio (DUBLADO | LEGENDADO)" Screen for all other players when available in API */}
            <AnimatePresence>
              {!isSmartLoading && showAudioSelectorScreen && hasApiDublado && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute inset-0 z-25 flex items-center justify-start md:pl-24 px-6 bg-zinc-950/90 overflow-hidden"
                >
                  {/* Movie / Series Backdrop */}
                  {backdropImg && (
                    <div
                      className="absolute inset-0 bg-cover bg-center opacity-40 scale-105 filter blur-[2px] pointer-events-none"
                      style={{ backgroundImage: `url(${backdropImg})` }}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/40 pointer-events-none" />

                  {/* Audio Selector Card (Matches EmbedPlay VIP Audio Selection UI) */}
                  <motion.div
                    initial={{ y: 15, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    className="relative z-10 w-full max-w-[420px] flex flex-col items-center"
                  >
                    <h3 className="text-white text-2xl md:text-[26px] font-semibold tracking-tight mb-5 drop-shadow-md">
                      Selecione um Áudio
                    </h3>

                    {/* DUBLADO / LEGENDADO Pill Tabs */}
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

                    {/* Stream Option Buttons */}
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

            {/* High-Performance Clean Player Frame with Strict Anti-Popup Sandbox */}
            {playerUrl && !iframeError ? (
              <iframe
                ref={iframeRef}
                key={`${playerUrl}-${loadAttempt}`}
                src={playerUrl}
                className="w-full h-full border-0"
                allowFullScreen
                sandbox={
                  urlSupportsSandbox(playerUrl)
                    ? 'allow-scripts allow-same-origin allow-forms allow-presentation allow-fullscreen'
                    : undefined
                }
                allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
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
                  O servidor <strong>{currentProvider.name}</strong> não respondeu a tempo. Clique abaixo para alternar automaticamente para outro servidor.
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

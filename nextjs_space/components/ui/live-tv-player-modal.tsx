'use client'

import { useState, useEffect, useRef } from 'react'
import {
  X,
  Maximize,
  RotateCw,
  Tv,
  Radio,
  ShieldCheck,
  Sparkles,
  Volume2,
  ChevronRight,
  Play,
  AlertCircle,
  ExternalLink
} from 'lucide-react'
import { Channel, CHANNELS_DATA } from '@/lib/channels-data'
import { Button } from '@/components/ui/button'

interface LiveTvPlayerModalProps {
  channel: Channel | null
  allChannels?: Channel[]
  onClose: () => void
  onSelectChannel?: (channel: Channel) => void
}

export function LiveTvPlayerModal({
  channel,
  allChannels,
  onClose,
  onSelectChannel,
}: LiveTvPlayerModalProps) {
  const [selectedServerIndex, setSelectedServerIndex] = useState(0)
  const [isIframeLoaded, setIsIframeLoaded] = useState(false)
  const [hasError, setHasError] = useState(false)
  const [isSlowLoad, setIsSlowLoad] = useState(false)
  const [useProxy, setUseProxy] = useState(false)
  const [keyReload, setKeyReload] = useState(0)
  const [showChannelList, setShowChannelList] = useState(false)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  useEffect(() => {
    setSelectedServerIndex(0)
    setIsIframeLoaded(false)
    setHasError(false)
    setIsSlowLoad(false)
    setUseProxy(false)
    setKeyReload(0)
  }, [channel?.id])

  useEffect(() => {
    if (isIframeLoaded || hasError) {
      setIsSlowLoad(false)
      return
    }
    const timer = setTimeout(() => {
      setIsSlowLoad(true)
    }, 9000)
    return () => clearTimeout(timer)
  }, [isIframeLoaded, hasError, selectedServerIndex, keyReload, channel?.id])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  if (!channel) return null

  const currentServer = channel.servers[selectedServerIndex] || channel.servers[0]

  // If using internal proxy to strip referrers and headers
  const isAlreadyProxied = currentServer.url.startsWith('/api/player/proxy')
  const finalStreamUrl =
    useProxy && !isAlreadyProxied
      ? `/api/player/proxy?url=${encodeURIComponent(currentServer.url)}`
      : currentServer.url

  const handleReload = () => {
    setIsIframeLoaded(false)
    setHasError(false)
    setIsSlowLoad(false)
    setKeyReload((prev) => prev + 1)
  }

  const handleToggleProxy = () => {
    setUseProxy((prev) => !prev)
    handleReload()
  }

  const handleNextServer = () => {
    if (channel.servers.length > 1) {
      const nextIndex = (selectedServerIndex + 1) % channel.servers.length
      setSelectedServerIndex(nextIndex)
      setIsIframeLoaded(false)
      setHasError(false)
      setIsSlowLoad(false)
    }
  }

  const handleFullscreen = () => {
    if (iframeRef.current) {
      if (iframeRef.current.requestFullscreen) {
        iframeRef.current.requestFullscreen()
      }
    }
  }

  const sourceChannels = allChannels && allChannels.length > 0 ? allChannels : CHANNELS_DATA
  const relatedChannels = sourceChannels
    .filter((c) => c.category === channel.category && c.id !== channel.id)
    .slice(0, 12)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 backdrop-blur-xl p-2 sm:p-4 md:p-6 animate-in fade-in duration-200">
      <div className="relative w-full max-w-6xl max-h-[95vh] flex flex-col bg-[#0c0c12] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-zinc-950 via-zinc-900 to-zinc-950 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 px-2.5 py-1 bg-red-600/20 border border-red-500/40 rounded-full">
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
              <span className="w-2 h-2 rounded-full bg-red-500" />
              <span className="text-xs font-bold text-red-400 uppercase tracking-wider">AO VIVO</span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg overflow-hidden bg-black/80 p-0.5 border border-white/10 flex items-center justify-center">
                <img src={channel.logo} alt={channel.name} className="w-full h-full object-contain" />
              </div>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight flex items-center gap-2">
                {channel.name}
                <span className="text-[10px] px-1.5 py-0.5 rounded font-bold uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  {channel.quality}
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowChannelList(!showChannelList)}
              className="hidden sm:flex text-xs text-zinc-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/5"
            >
              <Tv className="w-3.5 h-3.5 mr-1.5 text-red-400" />
              Outros Canais
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleReload}
              title="Recarregar Transmissão"
              className="text-zinc-400 hover:text-white hover:bg-white/10 w-8 h-8 rounded-lg"
            >
              <RotateCw className="w-4 h-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={handleFullscreen}
              title="Tela Cheia"
              className="text-zinc-400 hover:text-white hover:bg-white/10 w-8 h-8 rounded-lg"
            >
              <Maximize className="w-4 h-4" />
            </Button>

            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              className="text-zinc-400 hover:text-red-400 hover:bg-red-500/10 w-8 h-8 rounded-lg"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Player Container */}
        <div className="relative flex-1 bg-black min-h-[320px] sm:min-h-[460px] md:min-h-[540px] flex items-center justify-center overflow-hidden">
          {!isIframeLoaded && !hasError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950/90 backdrop-blur-sm gap-3 px-4 text-center">
              <div className="w-12 h-12 rounded-full border-4 border-red-500/20 border-t-red-500 animate-spin" />
              <div className="text-sm font-medium text-zinc-300 flex items-center gap-2">
                <Radio className="w-4 h-4 text-red-500 animate-pulse" />
                Sintonizando {channel.name} ({currentServer.name})...
              </div>
              {isSlowLoad && channel.servers.length > 1 && (
                <div className="mt-2 flex flex-col items-center gap-2">
                  <p className="text-xs text-zinc-400">
                    Este servidor está demorando para responder.
                  </p>
                  <Button
                    size="sm"
                    onClick={handleNextServer}
                    className="bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
                  >
                    <RotateCw className="w-3.5 h-3.5 mr-1.5" />
                    Mudar para Próximo Servidor
                  </Button>
                </div>
              )}
            </div>
          )}

          {hasError ? (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-zinc-950 p-6 text-center gap-4">
              <AlertCircle className="w-12 h-12 text-red-500 animate-bounce" />
              <div>
                <h3 className="text-base font-bold text-white">Instabilidade no Servidor Atual</h3>
                <p className="text-xs text-zinc-400 mt-1 max-w-md">
                  Este sinal de transmissão está com lentidão ou bloqueio temporário. Tente alternar para outro servidor disponível.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                <Button
                  size="sm"
                  onClick={handleNextServer}
                  className="bg-red-600 hover:bg-red-700 text-white font-bold"
                >
                  <RotateCw className="w-3.5 h-3.5 mr-1.5" />
                  Trocar para Próximo Servidor
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleToggleProxy}
                  className="border-white/10 text-xs"
                >
                  {useProxy ? 'Desativar Modo Proxy' : 'Ativar Modo Proxy Seguro'}
                </Button>
              </div>
            </div>
          ) : (
            <iframe
              key={`${finalStreamUrl}-${keyReload}`}
              ref={iframeRef}
              src={finalStreamUrl}
              title={channel.name}
              className="w-full h-full border-0 absolute inset-0"
              allowFullScreen
              sandbox={
                !finalStreamUrl.includes('rdembed.online') &&
                !finalStreamUrl.includes('superflixapi.')
                  ? 'allow-scripts allow-same-origin allow-forms allow-presentation'
                  : undefined
              }
              referrerPolicy="origin"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen; screen-wake-lock"
              onLoad={() => setIsIframeLoaded(true)}
              onError={() => setHasError(true)}
            />
          )}

          {/* Quick Side Channel Drawer */}
          {showChannelList && (
            <div className="absolute top-0 right-0 bottom-0 w-72 bg-zinc-950/95 backdrop-blur-xl border-l border-white/10 p-4 overflow-y-auto z-20 transition-all shadow-2xl">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-zinc-400 uppercase tracking-wider">Canais Similares</h3>
                <button
                  onClick={() => setShowChannelList(false)}
                  className="text-zinc-400 hover:text-white text-xs font-bold"
                >
                  ✕ Fechar
                </button>
              </div>
              <div className="space-y-2">
                {relatedChannels.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => {
                      if (onSelectChannel) onSelectChannel(c)
                      setShowChannelList(false)
                    }}
                    className="w-full flex items-center gap-3 p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/5 transition-all text-left group"
                  >
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-black/90 p-1 flex-shrink-0 flex items-center justify-center border border-white/10">
                      <img src={c.logo} alt={c.name} className="w-full h-full object-contain group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white truncate">{c.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{c.currentProgram || c.category}</div>
                    </div>
                    <Play className="w-3.5 h-3.5 text-red-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Control & Server Switcher */}
        <div className="p-3 sm:p-4 bg-zinc-950 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-zinc-400 flex items-center gap-1.5 mr-1">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" /> Servidores:
            </span>
            {channel.servers.map((server, index) => (
              <button
                key={server.name}
                onClick={() => {
                  if (selectedServerIndex !== index) {
                    setSelectedServerIndex(index)
                    setIsIframeLoaded(false)
                    setHasError(false)
                  }
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  selectedServerIndex === index
                    ? 'bg-gradient-to-r from-red-600 to-red-700 text-white shadow-lg shadow-red-600/30'
                    : 'bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/5'
                }`}
              >
                {server.name}
              </button>
            ))}
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1 max-w-full sm:max-w-md">
            <div className="flex items-center gap-2 text-xs text-zinc-400 truncate max-w-full">
              <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
              <span className="truncate">
                No ar:{' '}
                <strong className="text-zinc-100">
                  {channel.epg?.currentTitle || channel.currentProgram || channel.description}
                </strong>
              </span>
            </div>
            {channel.epg && (
              <div className="w-full flex items-center gap-2 text-[10px] text-zinc-400">
                <span className="font-mono flex-shrink-0">
                  {channel.epg.startTime || '--:--'} - {channel.epg.endTime || '--:--'}
                </span>
                {typeof channel.epg.progress === 'number' && (
                  <div className="h-1 flex-1 min-w-[60px] rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-red-500 rounded-full"
                      style={{ width: `${channel.epg.progress}%` }}
                    />
                  </div>
                )}
                {channel.epg.nextTitle && (
                  <span className="truncate text-zinc-500">
                    A seguir: <span className="text-zinc-300">{channel.epg.nextTitle}</span>
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

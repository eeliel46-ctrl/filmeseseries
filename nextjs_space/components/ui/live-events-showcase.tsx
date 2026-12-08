'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Flame, Play, Radio, RotateCw, Swords, Trophy, ChevronRight, Tv } from 'lucide-react'
import { Channel } from '@/lib/channels-data'
import { ClassifiedLiveEvent, LiveEventKind, getLiveEvents } from '@/lib/live-events'

interface LiveEventsShowcaseProps {
  channels: Channel[]
  onSelectChannel: (channel: Channel) => void
  onRefresh?: () => void
  isRefreshing?: boolean
  maxItems?: number
  showViewAllLink?: boolean
  title?: string
}

type FilterMode = 'all' | LiveEventKind

const KIND_STYLES: Record<
  LiveEventKind,
  { badgeClass: string; borderHover: string; label: string }
> = {
  luta: {
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    borderHover: 'hover:border-amber-500/60 hover:shadow-amber-500/15',
    label: 'LUTA',
  },
  jogo: {
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    borderHover: 'hover:border-emerald-500/60 hover:shadow-emerald-500/15',
    label: 'JOGO',
  },
  evento: {
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    borderHover: 'hover:border-sky-500/60 hover:shadow-sky-500/15',
    label: 'EVENTO',
  },
}

function EventKindIcon({ kind }: { kind: LiveEventKind }) {
  if (kind === 'luta') return <Swords className="w-3 h-3" />
  if (kind === 'jogo') return <Trophy className="w-3 h-3" />
  return <Radio className="w-3 h-3" />
}

export function LiveEventsShowcase({
  channels,
  onSelectChannel,
  onRefresh,
  isRefreshing = false,
  maxItems,
  showViewAllLink = false,
  title = 'Principais Jogos, Lutas & Eventos Ao Vivo',
}: LiveEventsShowcaseProps) {
  const [filter, setFilter] = useState<FilterMode>('all')

  const allEvents = useMemo(() => getLiveEvents(channels), [channels])

  const counts = useMemo(() => {
    const c = { all: allEvents.length, jogo: 0, luta: 0, evento: 0 }
    for (const ev of allEvents) {
      c[ev.kind] += 1
    }
    return c
  }, [allEvents])

  const visibleEvents = useMemo(() => {
    const filtered = filter === 'all' ? allEvents : allEvents.filter((e) => e.kind === filter)
    return typeof maxItems === 'number' ? filtered.slice(0, maxItems) : filtered
  }, [allEvents, filter, maxItems])

  if (allEvents.length === 0) {
    return null
  }

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600/20 border border-red-500/40 text-red-400 text-[11px] font-bold uppercase tracking-wider">
            <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            <span>NO AR AGORA</span>
          </div>
          <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white flex items-center gap-2">
            <Flame className="w-5 h-5 text-amber-400" />
            {title}
          </h2>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-white/10 text-zinc-300 font-mono">
            {allEvents.length} ao vivo
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-filters */}
          <div className="flex items-center gap-1.5 bg-white/5 p-1 rounded-xl border border-white/10">
            <button
              onClick={() => setFilter('all')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                filter === 'all'
                  ? 'bg-red-600 text-white shadow'
                  : 'text-zinc-300 hover:text-white hover:bg-white/5'
              }`}
            >
              Todos ({counts.all})
            </button>
            {counts.jogo > 0 && (
              <button
                onClick={() => setFilter('jogo')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filter === 'jogo'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                ⚽ Jogos ({counts.jogo})
              </button>
            )}
            {counts.luta > 0 && (
              <button
                onClick={() => setFilter('luta')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filter === 'luta'
                    ? 'bg-amber-600 text-white shadow'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                🥊 Lutas ({counts.luta})
              </button>
            )}
            {counts.evento > 0 && (
              <button
                onClick={() => setFilter('evento')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                  filter === 'evento'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-zinc-300 hover:text-white hover:bg-white/5'
                }`}
              >
                🏆 Outros ({counts.evento})
              </button>
            )}
          </div>

          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={isRefreshing}
              title="Atualizar jogos e lutas ao vivo"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-300 hover:text-white transition-all disabled:opacity-50"
            >
              <RotateCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Atualizar</span>
            </button>
          )}

          {showViewAllLink && (
            <Link
              href="/canais"
              className="text-xs sm:text-sm font-bold text-amber-400 hover:text-amber-300 flex items-center gap-1 group transition-colors ml-1"
            >
              Ver Todos
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </Link>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
        {visibleEvents.map((ev: ClassifiedLiveEvent) => {
          const style = KIND_STYLES[ev.kind]
          return (
            <button
              key={ev.channel.id}
              type="button"
              onClick={() => onSelectChannel(ev.channel)}
              className={`group text-left relative flex flex-col justify-between rounded-2xl bg-gradient-to-br from-zinc-900/90 via-zinc-900/70 to-black border border-white/10 p-4 transition-all duration-300 shadow-lg hover:shadow-2xl hover:-translate-y-0.5 ${style.borderHover}`}
            >
              {/* Top Badges */}
              <div className="flex items-center justify-between gap-2 mb-3">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-extrabold uppercase tracking-wider ${style.badgeClass}`}
                >
                  <EventKindIcon kind={ev.kind} />
                  {style.label}
                </span>

                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-[10px] font-semibold text-zinc-300 truncate max-w-[140px]">
                  <Tv className="w-3 h-3 text-red-400 flex-shrink-0" />
                  <span className="truncate">{ev.broadcasterLabel}</span>
                </span>
              </div>

              {/* Logo + Headline */}
              <div className="flex items-center gap-3.5">
                <div className="relative w-14 h-14 rounded-xl bg-black/80 border border-white/10 flex items-center justify-center p-2 flex-shrink-0 overflow-hidden">
                  <img
                    src={ev.channel.logo}
                    alt={ev.headline}
                    className="w-full h-full object-contain group-hover:scale-110 transition-transform duration-300"
                  />
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-bold text-white group-hover:text-amber-300 transition-colors line-clamp-2 leading-snug">
                    {ev.headline}
                  </h3>
                  <p className="text-[11px] text-zinc-400 truncate mt-1">
                    {ev.subline}
                  </p>
                </div>
              </div>

              {/* Footer / Progress */}
              <div className="mt-3.5 pt-2.5 border-t border-white/5 flex items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  {typeof ev.channel.epg?.progress === 'number' ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-zinc-500 font-mono">
                        <span>{ev.channel.epg.startTime || '--:--'}</span>
                        <span>{ev.channel.epg.endTime || '--:--'}</span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-red-500 to-amber-400 rounded-full"
                          style={{ width: `${ev.channel.epg.progress}%` }}
                        />
                      </div>
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-emerald-400 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Transmissão ao vivo • {ev.channel.quality}
                    </span>
                  )}
                </div>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600/90 group-hover:bg-red-500 text-white text-[11px] font-bold flex-shrink-0 transition-colors shadow">
                  <Play className="w-3 h-3 fill-current" />
                  Assistir
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

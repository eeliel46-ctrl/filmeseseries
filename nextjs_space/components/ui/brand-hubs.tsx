'use client'

import { useState, useEffect } from 'react'
import { Sparkles, X, Film, Tv, Layers } from 'lucide-react'
import { ContentItem } from '@/lib/types'
import { ContentRow } from './content-row'

interface BrandHub {
  id: string
  name: string
  subtitle: string
  provider?: string
  network?: string
  company?: string
  gradient: string
  borderGlow: string
  textColor: string
  badgeText: string
}

const BRAND_HUBS: BrandHub[] = [
  {
    id: 'netflix',
    name: 'NETFLIX',
    subtitle: 'Originais & Hits',
    provider: '8',
    gradient: 'from-red-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-red-500/60 hover:shadow-red-600/20',
    textColor: 'text-red-500',
    badgeText: 'N',
  },
  {
    id: 'disney',
    name: 'Disney+',
    subtitle: 'Clássicos & Família',
    provider: '337',
    gradient: 'from-blue-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-blue-400/60 hover:shadow-blue-500/20',
    textColor: 'text-blue-400',
    badgeText: 'D+',
  },
  {
    id: 'max',
    name: 'max',
    subtitle: 'HBO & Warner',
    provider: '1899',
    gradient: 'from-indigo-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-indigo-400/60 hover:shadow-indigo-500/20',
    textColor: 'text-indigo-400',
    badgeText: 'MAX',
  },
  {
    id: 'prime',
    name: 'prime video',
    subtitle: 'Amazon Originals',
    provider: '119',
    gradient: 'from-sky-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-sky-400/60 hover:shadow-sky-500/20',
    textColor: 'text-sky-400',
    badgeText: 'PV',
  },
  {
    id: 'apple',
    name: 'Apple TV+',
    subtitle: 'Cinema & Séries',
    provider: '350',
    gradient: 'from-zinc-800/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-zinc-300/60 hover:shadow-white/10',
    textColor: 'text-zinc-100',
    badgeText: 'TV+',
  },
  {
    id: 'paramount',
    name: 'Paramount+',
    subtitle: 'Ação & Sucessos',
    provider: '531',
    gradient: 'from-blue-900/70 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-blue-500/60 hover:shadow-blue-600/20',
    textColor: 'text-blue-300',
    badgeText: 'P+',
  },
  {
    id: 'crunchyroll',
    name: 'Crunchyroll',
    subtitle: 'Animes & Japão',
    provider: '283',
    gradient: 'from-orange-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-orange-500/60 hover:shadow-orange-500/20',
    textColor: 'text-orange-400',
    badgeText: 'CR',
  },
  {
    id: 'marvel',
    name: 'MARVEL',
    subtitle: 'Universo MCU',
    company: '420',
    gradient: 'from-rose-950/80 via-zinc-900/90 to-zinc-950',
    borderGlow: 'hover:border-rose-500/60 hover:shadow-rose-600/20',
    textColor: 'text-rose-500',
    badgeText: 'MCU',
  },
]

interface BrandHubsProps {
  onPlay?: (content: ContentItem) => void
  onAddToList?: (content: ContentItem) => void
  onRemoveFromList?: (content: ContentItem) => void
  onViewDetails?: (content: ContentItem) => void
  favoriteIds?: string[]
}

export function BrandHubs({
  onPlay,
  onAddToList,
  onRemoveFromList,
  onViewDetails,
  favoriteIds,
}: BrandHubsProps) {
  const [selectedBrand, setSelectedBrand] = useState<BrandHub | null>(null)
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all')
  const [contents, setContents] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!selectedBrand) {
      setContents([])
      return
    }

    let cancelled = false
    const fetchBrandContent = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ type: mediaType, page: '1' })
        if (selectedBrand.provider) params.set('provider', selectedBrand.provider)
        if (selectedBrand.network) params.set('network', selectedBrand.network)
        if (selectedBrand.company) params.set('company', selectedBrand.company)

        const res = await fetch(`/api/content/discover?${params.toString()}`)
        const data = await res.json()
        if (!cancelled) {
          setContents(Array.isArray(data?.results) ? data.results : [])
        }
      } catch (err) {
        console.error('[BrandHubs] Error loading brand catalog:', err)
        if (!cancelled) setContents([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchBrandContent()
    return () => {
      cancelled = true
    }
  }, [selectedBrand, mediaType])

  const handleSelectBrand = (brand: BrandHub) => {
    if (selectedBrand?.id === brand.id) {
      setSelectedBrand(null)
    } else {
      setSelectedBrand(brand)
      setMediaType('all')
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-red-500" />
          <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white">
            Explorar por Plataforma
          </h2>
        </div>
        <span className="hidden sm:inline-block text-xs text-zinc-400 font-medium">
          Selecione um estúdio para filtrar o catálogo
        </span>
      </div>

      {/* Brand Grid (Disney+ / DioneyFlix Style) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
        {BRAND_HUBS.map((brand) => {
          const isActive = selectedBrand?.id === brand.id
          return (
            <button
              key={brand.id}
              type="button"
              onClick={() => handleSelectBrand(brand)}
              className={`group relative overflow-hidden rounded-2xl p-4 h-24 sm:h-28 flex flex-col items-center justify-center text-center bg-gradient-to-br ${brand.gradient} border transition-all duration-300 shadow-lg hover:-translate-y-1 active:scale-95 ${
                isActive
                  ? 'border-white/70 ring-2 ring-white/30 shadow-2xl scale-[1.02]'
                  : `border-white/10 ${brand.borderGlow}`
              }`}
            >
              {/* Subtle Radial Highlight */}
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.12),transparent_70%)] opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />

              <span
                className={`text-base sm:text-lg font-black tracking-tight ${brand.textColor} drop-shadow-md transition-transform duration-300 group-hover:scale-105`}
              >
                {brand.name}
              </span>
              <span className="text-[10px] text-zinc-400 font-medium mt-1 line-clamp-1">
                {brand.subtitle}
              </span>

              {isActive && (
                <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-white shadow-[0_0_8px_#fff]" />
              )}
            </button>
          )
        })}
      </div>

      {/* Expanded Brand Catalog */}
      {selectedBrand && (
        <div className="rounded-3xl bg-zinc-900/40 border border-white/10 p-4 sm:p-6 space-y-4 backdrop-blur-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className={`text-lg sm:text-xl font-black ${selectedBrand.textColor}`}>
                {selectedBrand.name}
              </span>
              <span className="text-xs text-zinc-400 hidden sm:inline">
                • {selectedBrand.subtitle}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center bg-black/50 border border-white/10 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => setMediaType('all')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    mediaType === 'all'
                      ? 'bg-red-600 text-white shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  Tudo
                </button>
                <button
                  type="button"
                  onClick={() => setMediaType('movie')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    mediaType === 'movie'
                      ? 'bg-red-600 text-white shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Film className="w-3.5 h-3.5" />
                  Filmes
                </button>
                <button
                  type="button"
                  onClick={() => setMediaType('tv')}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    mediaType === 'tv'
                      ? 'bg-red-600 text-white shadow'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Tv className="w-3.5 h-3.5" />
                  Séries
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSelectedBrand(null)}
                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-400 hover:text-white transition-colors"
                title="Fechar plataforma"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <ContentRow
            title={`Destaques ${selectedBrand.name}`}
            contents={contents}
            loading={loading}
            onPlay={onPlay}
            onAddToList={onAddToList}
            onRemoveFromList={onRemoveFromList}
            onViewDetails={onViewDetails}
            favoriteIds={favoriteIds}
          />
        </div>
      )}
    </section>
  )
}

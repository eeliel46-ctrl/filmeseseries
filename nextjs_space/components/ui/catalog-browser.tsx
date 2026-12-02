'use client'

import { useState, useEffect, useRef } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import {
  Play,
  Info,
  Plus,
  Check,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
  Sparkles,
  Star,
  Search,
  X,
} from 'lucide-react'
import { Header } from '@/components/layout/header'
import { Footer } from '@/components/layout/footer'
import { ContentGrid } from '@/components/ui/content-grid'
import { ContinueWatchingRow } from '@/components/ui/continue-watching-row'
import { VideoPlayerModal } from '@/components/ui/video-player-modal'
import { ContentDetailsModal } from '@/components/ui/content-details-modal'
import { SeasonEpisodeModal } from '@/components/ui/season-episode-modal'
import { Button } from '@/components/ui/button'
import { useContent } from '@/hooks/use-content'
import { useFavorites } from '@/hooks/use-favorites'
import { useContinueWatching } from '@/hooks/use-continue-watching'
import { ContentItem } from '@/lib/types'

interface GenreItem {
  id: number
  name: string
}

interface CatalogBrowserProps {
  type: 'movie' | 'tv'
  title: string
  featuredBadge: string
  genres: GenreItem[]
}

export function CatalogBrowser({
  type,
  title,
  featuredBadge,
  genres,
}: CatalogBrowserProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const catalogRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const genreParam = searchParams?.get('genre')
  const activeGenre = genreParam ? parseInt(genreParam) : undefined

  const [selectedContent, setSelectedContent] = useState<ContentItem | null>(null)
  const [showPlayer, setShowPlayer] = useState(false)
  const [showDetails, setShowDetails] = useState(false)
  const [showSeasonEpisode, setShowSeasonEpisode] = useState(false)
  const [selectedSeason, setSelectedSeason] = useState(1)
  const [selectedEpisode, setSelectedEpisode] = useState(1)

  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [sortBy, setSortBy] = useState('popularity.desc')
  const [yearFilter, setYearFilter] = useState('')
  const [minRating, setMinRating] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [items, setItems] = useState<ContentItem[]>([])
  const [loading, setLoading] = useState(true)

  const { contents: trendingList } = useContent({
    endpoint: '/api/content/trending',
    params: { type },
  })

  const { addToFavorites, removeFromFavorites, favoriteIds } = useFavorites()
  const { items: continueWatchingItems, removeItem: removeWatchedItem } = useContinueWatching()

  const watchedForType = continueWatchingItems.filter((item) =>
    type === 'movie' ? item.type === 'movie' : item.type !== 'movie'
  )

  // Debounce catalog search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 350)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Reset to page 1 when filters or search change
  useEffect(() => {
    setCurrentPage(1)
  }, [activeGenre, sortBy, yearFilter, minRating, debouncedSearch])

  // Fetch 40 items per page (search or discover)
  useEffect(() => {
    let cancelled = false
    const fetchCatalog = async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({
          type,
          page: String(currentPage),
          limit: '40',
          sort: sortBy,
        })
        if (activeGenre) params.set('genre', String(activeGenre))
        if (yearFilter) params.set('year', yearFilter)
        if (minRating) params.set('minRating', minRating)

        const endpoint = debouncedSearch
          ? `/api/content/search?${(() => {
              params.set('q', debouncedSearch)
              return params.toString()
            })()}`
          : `/api/content/discover?${params.toString()}`

        const res = await fetch(endpoint)
        const data = await res.json()
        if (!cancelled) {
          setItems(Array.isArray(data?.results) ? data.results : [])
          setTotalPages(data?.total_pages || 1)
        }
      } catch (err) {
        console.error(`[CatalogBrowser:${type}] Fetch error:`, err)
        if (!cancelled) setItems([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    fetchCatalog()
    return () => {
      cancelled = true
    }
  }, [type, currentPage, activeGenre, sortBy, yearFilter, minRating, debouncedSearch])

  const featuredItem: ContentItem | undefined =
    (trendingList && trendingList[0]) || items[0]

  const isFeaturedInList = featuredItem
    ? favoriteIds.includes(featuredItem.id)
    : false

  const handlePlay = (content: ContentItem) => {
    setSelectedContent(content)
    setShowDetails(false)
    if (content.type === 'series' || content.type === 'anime') {
      const saved = continueWatchingItems.find(
        (i) => i.id === String(content.id) || i.tmdbId === String(content.tmdbId || content.id)
      )
      setSelectedSeason(saved?.season || 1)
      setSelectedEpisode(saved?.episode || 1)
      setShowSeasonEpisode(true)
    } else {
      setShowPlayer(true)
    }
  }

  const handlePlayDirect = (content: ContentItem, season: number = 1, episode: number = 1) => {
    setSelectedContent(content)
    setSelectedSeason(season)
    setSelectedEpisode(episode)
    setShowDetails(false)
    setShowSeasonEpisode(false)
    setShowPlayer(true)
  }

  const handlePlayEpisode = (season: number, episode: number) => {
    setSelectedSeason(season)
    setSelectedEpisode(episode)
    setShowSeasonEpisode(false)
    setShowPlayer(true)
  }

  const handleViewDetails = (content: ContentItem) => {
    router.push(`/details/${content.id}?type=${content.type}`)
  }

  const handleGenreSelect = (genreId?: number) => {
    const basePath = type === 'movie' ? '/movies' : '/series'
    if (genreId) {
      router.push(`${basePath}?genre=${genreId}`, { scroll: false })
    } else {
      router.push(basePath, { scroll: false })
    }
  }

  const scrollToCatalog = () => {
    if (catalogRef.current) {
      catalogRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      setCurrentPage((p) => p - 1)
      scrollToCatalog()
    }
  }

  const handleNextPage = () => {
    if (currentPage < totalPages) {
      setCurrentPage((p) => p + 1)
      scrollToCatalog()
    }
  }

  const parsedRating = featuredItem?.rating ? parseFloat(String(featuredItem.rating)) : NaN
  const relevancePct = !isNaN(parsedRating)
    ? Math.min(99, Math.max(55, Math.round(parsedRating * 10)))
    : 85

  return (
    <div className="min-h-screen bg-[#09090b] text-white flex flex-col">
      <Header />

      <main className="flex-1 pb-20">
        {/* ================= HERO FEATURED BACKDROP ================= */}
        {featuredItem && (
          <section className="relative w-full min-h-[460px] sm:min-h-[540px] flex items-end pt-24 pb-16 px-4 sm:px-8 lg:px-12 overflow-hidden">
            {/* Backdrop Image */}
            <div className="absolute inset-0">
              <img
                src={featuredItem.backdrop || featuredItem.poster}
                alt={featuredItem.title}
                className="w-full h-full object-cover object-top scale-105 opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#09090b] via-[#09090b]/80 to-transparent" />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090b] via-[#09090b]/40 to-black/40" />
            </div>

            {/* Hero Content */}
            <div className="relative z-10 max-w-3xl space-y-4">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[11px] font-bold uppercase tracking-wider text-white">
                  <Sparkles className="w-3.5 h-3.5 text-red-500" />
                  {featuredBadge}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                  • {type === 'movie' ? 'FILME' : 'SÉRIE'}
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.08] drop-shadow-2xl">
                {featuredItem.title}
              </h1>

              <div className="flex items-center gap-3 text-xs sm:text-sm font-semibold text-zinc-300 flex-wrap">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                  <Star className="w-3.5 h-3.5 fill-current" />
                  {relevancePct}% Relevante
                </span>
                {featuredItem.year && <span>{featuredItem.year}</span>}
                <span className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[11px] font-bold text-zinc-200">
                  14+
                </span>
                {featuredItem.runtime && <span>{featuredItem.runtime} min</span>}
              </div>

              <p className="text-sm sm:text-base text-zinc-300 line-clamp-3 max-w-2xl leading-relaxed">
                {featuredItem.overview ||
                  'Assista agora em alta definição com áudio dublado ou legendado e sem anúncios.'}
              </p>

              <div className="pt-2 flex items-center gap-3 flex-wrap">
                <Button
                  size="lg"
                  onClick={() => handlePlay(featuredItem)}
                  className="bg-white text-black hover:bg-zinc-200 font-bold rounded-xl px-6 h-11 shadow-xl transition-all active:scale-95"
                >
                  <Play className="w-4 h-4 mr-2 fill-current" />
                  Assistir Agora
                </Button>

                <Button
                  size="lg"
                  variant="outline"
                  onClick={() => handleViewDetails(featuredItem)}
                  className="bg-white/10 hover:bg-white/20 text-white border-white/15 backdrop-blur-md font-semibold rounded-xl px-5 h-11"
                >
                  <Info className="w-4 h-4 mr-2" />
                  Mais Detalhes
                </Button>

                <button
                  type="button"
                  onClick={() =>
                    isFeaturedInList
                      ? removeFromFavorites(featuredItem.id)
                      : addToFavorites(featuredItem)
                  }
                  title={isFeaturedInList ? 'Remover da Lista' : 'Adicionar à Lista'}
                  className="w-11 h-11 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 backdrop-blur-md flex items-center justify-center text-white transition-all active:scale-95"
                >
                  {isFeaturedInList ? (
                    <Check className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Plus className="w-5 h-5" />
                  )}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ================= CATALOG HEADER & FILTERS ================= */}
        <section
          ref={catalogRef}
          className="px-4 sm:px-8 lg:px-12 pt-4 space-y-6 max-w-[1600px] mx-auto"
        >
          {/* Continue Watching Row for Movies or Series */}
          {!debouncedSearch && !activeGenre && currentPage === 1 && watchedForType.length > 0 && (
            <div className="pb-4">
              <ContinueWatchingRow
                title={
                  type === 'movie'
                    ? 'Continuar Assistindo — Filmes'
                    : 'Continuar Assistindo — Séries'
                }
                items={watchedForType}
                onPlay={handlePlayDirect}
                onViewDetails={handleViewDetails}
                onAddToList={(c) => addToFavorites(c)}
                onRemoveFromList={(c) => removeFromFavorites(c.id)}
                onRemoveWatched={removeWatchedItem}
                favoriteIds={favoriteIds}
              />
            </div>
          )}

          {/* Title & Count */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                {title}
              </h2>
              <span className="px-3 py-0.5 rounded-full bg-white/10 border border-white/10 text-xs font-semibold text-zinc-300">
                {loading ? '...' : `${items.length} títulos`}
              </span>
              {debouncedSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    setDebouncedSearch('')
                  }}
                  title="Limpar busca"
                  className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-xs font-semibold text-red-200 transition-colors"
                >
                  <Search className="w-3 h-3" />
                  <span>&ldquo;{debouncedSearch}&rdquo;</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
            <p className="text-xs sm:text-sm text-zinc-400">
              Explore o catálogo completo com filtros de gênero, ano e classificação.
            </p>
          </div>

          {/* Genre Pills */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => handleGenreSelect(undefined)}
              className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                !activeGenre
                  ? 'bg-[#e50914] text-white shadow-lg shadow-red-600/30'
                  : 'bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 border border-white/10'
              }`}
            >
              Todos os Gêneros
            </button>
            {genres.map((g) => {
              const isSelected = activeGenre === g.id
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => handleGenreSelect(g.id)}
                  className={`px-3 py-1.5 rounded-full text-[11px] sm:text-xs font-semibold whitespace-nowrap transition-all ${
                    isSelected
                      ? 'bg-[#e50914] text-white shadow-lg shadow-red-600/30'
                      : 'bg-zinc-900/90 hover:bg-zinc-800 text-zinc-300 border border-white/10'
                  }`}
                >
                  {g.name}
                </button>
              )
            })}
          </div>

          {/* Refine Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 py-3 px-4 rounded-2xl bg-zinc-900/60 border border-white/10 backdrop-blur-md">
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
                <SlidersHorizontal className="w-3.5 h-3.5 text-red-500" />
                Refinar:
              </span>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-red-500/60"
              >
                <option value="popularity.desc">Mais Populares</option>
                <option value="vote_average.desc">Melhor Avaliados</option>
                <option value="primary_release_date.desc">Mais Recentes</option>
                <option value="vote_count.desc">Mais Votados</option>
              </select>

              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-red-500/60"
              >
                <option value="">Todos os Anos</option>
                <option value="2026">2026</option>
                <option value="2025">2025</option>
                <option value="2024">2024</option>
                <option value="2023">2023</option>
                <option value="2022">2022</option>
                <option value="2020-2021">2020 - 2021</option>
                <option value="2010-2019">2010 - 2019</option>
                <option value="classic">Clássicos (antes de 2010)</option>
              </select>

              <select
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                className="bg-zinc-950 border border-white/10 rounded-xl px-3 py-1.5 text-xs font-semibold text-white focus:outline-none focus:border-red-500/60"
              >
                <option value="">Todas as Notas</option>
                <option value="8">Nota 8+ ★</option>
                <option value="7">Nota 7+ ★</option>
                <option value="6">Nota 6+ ★</option>
              </select>
            </div>

            {/* Catalog Search Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setDebouncedSearch(searchInput.trim())
                searchInputRef.current?.focus()
              }}
              className="relative w-full sm:w-72 md:w-80 lg:w-96 sm:ml-auto group"
            >
              <button
                type="submit"
                aria-label={type === 'movie' ? 'Buscar filme no catálogo' : 'Buscar série no catálogo'}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400 group-focus-within:text-red-500 hover:text-white transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={
                  type === 'movie'
                    ? 'Buscar filme no catálogo...'
                    : 'Buscar série no catálogo...'
                }
                className="w-full bg-zinc-950 border border-white/10 rounded-xl pl-9 pr-9 py-1.5 text-xs sm:text-sm font-medium text-white placeholder-zinc-500 focus:outline-none focus:border-red-500/60 focus:ring-1 focus:ring-red-500/40 transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('')
                    setDebouncedSearch('')
                    searchInputRef.current?.focus()
                  }}
                  aria-label="Limpar busca"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </form>
          </div>

          {/* ================= 40-ITEM GRID ================= */}
          <div className="pt-2">
            <ContentGrid
              contents={items}
              loading={loading}
              onPlay={handlePlay}
              onAddToList={(c) => addToFavorites(c)}
              onRemoveFromList={(c) => removeFromFavorites(c.id)}
              onViewDetails={handleViewDetails}
              favoriteIds={favoriteIds}
            />
          </div>

          {/* ================= PAGINATION ================= */}
          {!loading && items.length > 0 && (
            <div className="flex items-center justify-center gap-4 pt-8">
              <Button
                variant="outline"
                size="lg"
                onClick={handlePreviousPage}
                disabled={currentPage === 1}
                className="border-white/10 bg-zinc-900/80 text-white hover:bg-zinc-800 rounded-xl disabled:opacity-40"
              >
                <ChevronLeft className="w-5 h-5 mr-1.5" />
                Anterior
              </Button>

              <div className="px-4 py-2 rounded-xl bg-zinc-900/80 border border-white/10 text-xs sm:text-sm font-semibold text-zinc-200">
                Página {currentPage} de {Math.min(totalPages, 250)}
              </div>

              <Button
                variant="outline"
                size="lg"
                onClick={handleNextPage}
                disabled={currentPage >= totalPages}
                className="border-white/10 bg-zinc-900/80 text-white hover:bg-zinc-800 rounded-xl disabled:opacity-40"
              >
                Próxima
                <ChevronRight className="w-5 h-5 ml-1.5" />
              </Button>
            </div>
          )}
        </section>
      </main>

      <Footer />

      {/* Modals */}
      <SeasonEpisodeModal
        isOpen={showSeasonEpisode}
        onClose={() => {
          setShowSeasonEpisode(false)
          setSelectedContent(null)
        }}
        content={selectedContent}
        onPlayEpisode={handlePlayEpisode}
      />

      <VideoPlayerModal
        isOpen={showPlayer}
        onClose={() => {
          setShowPlayer(false)
          setSelectedContent(null)
        }}
        content={selectedContent}
        season={selectedSeason}
        episode={selectedEpisode}
        onEpisodeChange={(s, e) => {
          setSelectedSeason(s)
          setSelectedEpisode(e)
        }}
      />

      <ContentDetailsModal
        isOpen={showDetails}
        onClose={() => {
          setShowDetails(false)
          setSelectedContent(null)
        }}
        content={selectedContent}
        onPlay={handlePlay}
        onAddToList={(c) => addToFavorites(c)}
        onRemoveFromList={(c) => removeFromFavorites(c.id)}
        isInList={selectedContent ? favoriteIds.includes(selectedContent.id) : false}
      />
    </div>
  )
}

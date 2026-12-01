import axios from 'axios'
import { TMDbMovie, TMDbTVShow, ContentItem } from '../types'

const TMDB_BASE_URL = 'https://api.themoviedb.org/3'
const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p'
const DIONEYFLIX_BASE_URL = 'https://dioneyflix.notiffly.com.br/api'
const DEFAULT_TMDB_API_KEY = '2dca580c2a14b55200e784d157207b4d'

class TMDbService {
  private apiKey: string
  private baseURL = TMDB_BASE_URL
  private imageBaseURL = TMDB_IMAGE_BASE_URL

  constructor() {
    this.apiKey = process.env.TMDB_API_KEY || process.env.NEXT_PUBLIC_TMDB_API_KEY || DEFAULT_TMDB_API_KEY
  }

  private isKeyValid(): boolean {
    return this.apiKey !== '' && !this.apiKey.includes('your_tmdb_api_key_here')
  }

  // Get trending content
  async getTrending(type: 'movie' | 'tv' = 'movie', timeWindow: 'day' | 'week' = 'week') {
    if (this.isKeyValid()) {
      try {
        const response = await axios.get(`${this.baseURL}/trending/${type}/${timeWindow}`, {
          params: { 
            api_key: this.apiKey,
            language: 'pt-BR'
          }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching trending content from TMDb:', error)
        return []
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/trending/${type === 'tv' ? 'tv' : 'movie'}/week`)
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching trending content from Dioneyflix:', error)
        return []
      }
    }
  }

  // Get popular content
  async getPopular(type: 'movie' | 'tv' = 'movie') {
    if (this.isKeyValid()) {
      try {
        const response = await axios.get(`${this.baseURL}/${type}/popular`, {
          params: { 
            api_key: this.apiKey,
            language: 'pt-BR'
          }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching popular content from TMDb:', error)
        return []
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/${type === 'tv' ? 'tv' : 'movies'}/popular`)
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching popular content from Dioneyflix:', error)
        return []
      }
    }
  }

  // Search content
  async search(query: string, type?: 'movie' | 'tv') {
    if (this.isKeyValid()) {
      try {
        const endpoint = type ? `search/${type}` : 'search/multi'
        const response = await axios.get(`${this.baseURL}/${endpoint}`, {
          params: { 
            api_key: this.apiKey,
            language: 'pt-BR',
            query 
          }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error searching content from TMDb:', error)
        return []
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/search`, {
          params: { q: query }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error searching content from Dioneyflix:', error)
        return []
      }
    }
  }

  // Get content details
  async getDetails(id: string, type: 'movie' | 'tv') {
    if (this.isKeyValid()) {
      try {
        const response = await axios.get(`${this.baseURL}/${type}/${id}`, {
          params: { 
            api_key: this.apiKey,
            language: 'pt-BR',
            append_to_response: 'credits,videos,external_ids'
          }
        })
        return response.data
      } catch (error) {
        console.error('Error fetching content details from TMDb:', error)
        return null
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/${type === 'tv' ? 'tv' : 'movie'}/${id}`)
        return response.data
      } catch (error) {
        console.error('Error fetching content details from Dioneyflix:', error)
        return null
      }
    }
  }

  // Get IMDb ID for content
  async getIMDbId(tmdbId: string, type: 'movie' | 'tv'): Promise<string | null> {
    if (this.isKeyValid()) {
      try {
        const response = await axios.get(`${this.baseURL}/${type}/${tmdbId}/external_ids`, {
          params: { api_key: this.apiKey }
        })
        return response.data.imdb_id || null
      } catch (error) {
        console.error('Error fetching IMDb ID from TMDb:', error)
        return null
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/${type === 'tv' ? 'tv' : 'movie'}/${tmdbId}`)
        return response.data.imdbId || response.data.imdb_id || null
      } catch (error) {
        console.error('Error fetching IMDb ID from Dioneyflix:', error)
        return null
      }
    }
  }

  // Get content by genre
  async getByGenre(genreId: number, type: 'movie' | 'tv' = 'movie') {
    if (this.isKeyValid()) {
      try {
        const response = await axios.get(`${this.baseURL}/discover/${type}`, {
          params: { 
            api_key: this.apiKey,
            language: 'pt-BR',
            sort_by: 'popularity.desc',
            with_genres: genreId
          }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching content by genre from TMDb:', error)
        return []
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/discover/${type === 'tv' ? 'tv' : 'movies'}`, {
          params: { page: 1 }
        })
        return response.data.results || []
      } catch (error) {
        console.error('Error fetching content by genre from Dioneyflix:', error)
        return []
      }
    }
  }

  // Convert data to our ContentItem format
  convertToContentItem(item: any, type: 'movie' | 'tv'): ContentItem {
    const isMovie = type === 'movie' || item.type === 'movie' || 'title' in item
    const title = isMovie ? (item.title || item.name) : (item.name || item.title)
    
    // Resolve poster
    let poster = item.poster_path || item.poster
    if (poster && !poster.startsWith('http')) {
      poster = `${this.imageBaseURL}/w500${poster}`
    }

    // Resolve backdrop
    let backdrop = item.backdrop_path || item.backdrop
    if (backdrop && !backdrop.startsWith('http')) {
      backdrop = `${this.imageBaseURL}/original${backdrop}`
    }

    // Resolve year
    let year = item.year ? item.year.toString() : undefined
    if (!year) {
      const releaseDate = item.release_date || item.first_air_date
      year = releaseDate ? new Date(releaseDate).getFullYear().toString() : undefined
    }

    // Resolve rating
    let rating = item.vote_average ? item.vote_average.toFixed(1) : undefined
    if (!rating && item.rating) {
      rating = typeof item.rating === 'number' ? item.rating.toFixed(1) : item.rating.toString()
    }

    // Resolve overview
    const overview = item.overview || item.description || ''

    // Resolve id & tmdbId
    const tmdbId = (item.tmdbId || item.id || '').toString()

    return {
      id: tmdbId,
      title: title || '',
      type: type === 'tv' || item.type === 'series' || item.type === 'tv' ? 'series' : 'movie',
      poster: poster || undefined,
      backdrop: backdrop || undefined,
      year,
      rating,
      overview,
      tmdbId,
      runtime: isMovie ? (item.runtime || item.duration) : undefined,
      seasons: !isMovie ? (item.number_of_seasons || item.seasons) : undefined,
      episodes: !isMovie ? (item.number_of_episodes || item.episodes) : undefined,
    }
  }

  // Get image URL
  getImageUrl(path: string, size: 'w300' | 'w500' | 'w780' | 'original' = 'w500'): string {
    if (path && path.startsWith('http')) {
      return path
    }
    return `${this.imageBaseURL}/${size}${path}`
  }

  // Discover movies with pagination and filters
  async getDiscoverMovies(
    page: number = 1,
    genreId?: number,
    options?: {
      watchProvider?: string
      companyId?: string
      sortBy?: string
      year?: string
      minRating?: number
    }
  ) {
    if (this.isKeyValid()) {
      try {
        const yearParams: Record<string, string> = {}
        if (options?.year) {
          if (options.year === 'classic') {
            yearParams['primary_release_date.lte'] = '2009-12-31'
          } else if (options.year.includes('-')) {
            const [startY, endY] = options.year.split('-')
            yearParams['primary_release_date.gte'] = `${startY}-01-01`
            yearParams['primary_release_date.lte'] = `${endY}-12-31`
          } else {
            yearParams['primary_release_year'] = options.year
          }
        }

        const response = await axios.get(`${this.baseURL}/discover/movie`, {
          params: {
            api_key: this.apiKey,
            language: 'pt-BR',
            sort_by: options?.sortBy || 'popularity.desc',
            page,
            include_adult: false,
            include_video: false,
            ...(genreId ? { with_genres: genreId } : {}),
            ...(options?.watchProvider
              ? { with_watch_providers: options.watchProvider, watch_region: 'BR' }
              : {}),
            ...(options?.companyId ? { with_companies: options.companyId } : {}),
            ...(options?.minRating ? { 'vote_average.gte': options.minRating, 'vote_count.gte': 50 } : {}),
            ...(options?.sortBy === 'vote_average.desc' ? { 'vote_count.gte': 150 } : {}),
            ...yearParams,
          }
        })

        const results = response.data.results || []
        const transformedResults = results.map((item: TMDbMovie) => 
          this.convertToContentItem(item, 'movie')
        )

        return {
          results: transformedResults,
          page: response.data.page,
          total_pages: response.data.total_pages,
          total_results: response.data.total_results
        }
      } catch (error) {
        console.error('Error discovering movies from TMDb:', error)
        return { results: [], page: 1, total_pages: 1, total_results: 0 }
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/discover/movies`, {
          params: { page }
        })

        const results = response.data.results || []
        const transformedResults = results.map((item: any) => 
          this.convertToContentItem(item, 'movie')
        )

        return {
          results: transformedResults,
          page: response.data.page || page,
          total_pages: response.data.totalPages || 500,
          total_results: response.data.totalResults || 10000
        }
      } catch (error) {
        console.error('Error discovering movies from Dioneyflix:', error)
        return { results: [], page: 1, total_pages: 1, total_results: 0 }
      }
    }
  }

  // Discover TV shows with pagination and filters
  async getDiscoverTVShows(
    page: number = 1,
    genreId?: number,
    options?: {
      watchProvider?: string
      networkId?: string
      companyId?: string
      sortBy?: string
      year?: string
      minRating?: number
    }
  ) {
    if (this.isKeyValid()) {
      try {
        const yearParams: Record<string, string> = {}
        if (options?.year) {
          if (options.year === 'classic') {
            yearParams['first_air_date.lte'] = '2009-12-31'
          } else if (options.year.includes('-')) {
            const [startY, endY] = options.year.split('-')
            yearParams['first_air_date.gte'] = `${startY}-01-01`
            yearParams['first_air_date.lte'] = `${endY}-12-31`
          } else {
            yearParams['first_air_date_year'] = options.year
          }
        }

        const sortBy =
          options?.sortBy === 'primary_release_date.desc'
            ? 'first_air_date.desc'
            : options?.sortBy || 'popularity.desc'

        const response = await axios.get(`${this.baseURL}/discover/tv`, {
          params: {
            api_key: this.apiKey,
            language: 'pt-BR',
            sort_by: sortBy,
            page,
            include_adult: false,
            ...(genreId ? { with_genres: genreId } : {}),
            ...(options?.watchProvider
              ? { with_watch_providers: options.watchProvider, watch_region: 'BR' }
              : {}),
            ...(options?.networkId ? { with_networks: options.networkId } : {}),
            ...(options?.companyId ? { with_companies: options.companyId } : {}),
            ...(options?.minRating ? { 'vote_average.gte': options.minRating, 'vote_count.gte': 30 } : {}),
            ...(sortBy === 'vote_average.desc' ? { 'vote_count.gte': 100 } : {}),
            ...yearParams,
          }
        })

        const results = response.data.results || []
        const transformedResults = results.map((item: TMDbTVShow) => 
          this.convertToContentItem(item, 'tv')
        )

        return {
          results: transformedResults,
          page: response.data.page,
          total_pages: response.data.total_pages,
          total_results: response.data.total_results
        }
      } catch (error) {
        console.error('Error discovering TV shows from TMDb:', error)
        return { results: [], page: 1, total_pages: 1, total_results: 0 }
      }
    } else {
      try {
        const response = await axios.get(`${DIONEYFLIX_BASE_URL}/media/discover/tv`, {
          params: { page }
        })

        const results = response.data.results || []
        const transformedResults = results.map((item: any) => 
          this.convertToContentItem(item, 'tv')
        )

        return {
          results: transformedResults,
          page: response.data.page || page,
          total_pages: response.data.totalPages || 500,
          total_results: response.data.totalResults || 10000
        }
      } catch (error) {
        console.error('Error discovering TV shows from Dioneyflix:', error)
        return { results: [], page: 1, total_pages: 1, total_results: 0 }
      }
    }
  }

  // Search catalog with pagination and optional filters
  async searchCatalog(
    query: string,
    type: 'movie' | 'tv',
    page: number = 1,
    limit: number = 40,
    options?: {
      genreId?: number
      year?: string
      minRating?: number
      sortBy?: string
    }
  ) {
    if (this.isKeyValid()) {
      try {
        const baseParams: Record<string, any> = {
          api_key: this.apiKey,
          language: 'pt-BR',
          query,
          include_adult: false,
        }

        if (options?.year && /^\d{4}$/.test(options.year)) {
          if (type === 'movie') {
            baseParams.primary_release_year = options.year
          } else {
            baseParams.first_air_date_year = options.year
          }
        }

        let rawResults: any[] = []
        let apiTotalPages = 1
        let apiTotalResults = 0

        if (limit === 40) {
          const tmdbPage1 = (page - 1) * 2 + 1
          const tmdbPage2 = (page - 1) * 2 + 2

          const res1 = await axios.get(`${this.baseURL}/search/${type}`, {
            params: { ...baseParams, page: tmdbPage1 },
          })
          apiTotalPages = res1.data.total_pages || 1
          apiTotalResults = res1.data.total_results || 0

          let combined = res1.data.results || []
          if (apiTotalPages >= tmdbPage2) {
            const res2 = await axios.get(`${this.baseURL}/search/${type}`, {
              params: { ...baseParams, page: tmdbPage2 },
            })
            combined = [...combined, ...(res2.data.results || [])]
          }

          const seen = new Set<string>()
          rawResults = combined.filter((item: any) => {
            const idStr = item?.id != null ? String(item.id) : ''
            if (!idStr || seen.has(idStr)) return false
            seen.add(idStr)
            return true
          })
        } else {
          const res1 = await axios.get(`${this.baseURL}/search/${type}`, {
            params: { ...baseParams, page },
          })
          apiTotalPages = res1.data.total_pages || 1
          apiTotalResults = res1.data.total_results || 0
          rawResults = res1.data.results || []
        }

        // Apply optional client-side filters on raw TMDB items
        let filtered = rawResults
        if (options?.genreId) {
          filtered = filtered.filter(
            (item: any) => Array.isArray(item.genre_ids) && item.genre_ids.includes(options.genreId)
          )
        }
        if (options?.minRating) {
          filtered = filtered.filter(
            (item: any) => (item.vote_average || 0) >= options.minRating!
          )
        }
        if (options?.year) {
          filtered = filtered.filter((item: any) => {
            const dateStr = item.release_date || item.first_air_date || ''
            const match = /^(\d{4})/.exec(dateStr)
            if (!match) return false
            const itemYear = parseInt(match[1], 10)
            if (options.year === 'classic') {
              return itemYear <= 2009
            }
            if (options.year!.includes('-')) {
              const [startStr, endStr] = options.year!.split('-')
              const startY = parseInt(startStr, 10)
              const endY = parseInt(endStr, 10)
              return itemYear >= startY && itemYear <= endY
            }
            return String(itemYear) === options.year
          })
        }

        // Preserve TMDB's natural search relevance order when sortBy is 'popularity.desc' or unset
        if (options?.sortBy && options.sortBy !== 'popularity.desc') {
          filtered = [...filtered]
          if (options.sortBy === 'vote_average.desc') {
            filtered.sort((a: any, b: any) => (b.vote_average || 0) - (a.vote_average || 0))
          } else if (options.sortBy === 'primary_release_date.desc') {
            filtered.sort((a: any, b: any) =>
              (b.release_date || b.first_air_date || '').localeCompare(
                a.release_date || a.first_air_date || ''
              )
            )
          } else if (options.sortBy === 'vote_count.desc') {
            filtered.sort((a: any, b: any) => (b.vote_count || 0) - (a.vote_count || 0))
          }
        }

        const transformedResults = filtered.map((item: any) =>
          this.convertToContentItem(item, type)
        )

        const total_pages =
          limit === 40
            ? Math.max(1, Math.ceil(apiTotalPages / 2))
            : Math.max(1, apiTotalPages)

        return {
          results: transformedResults,
          page,
          total_pages,
          total_results: apiTotalResults || transformedResults.length,
        }
      } catch (error) {
        console.error('Error searching catalog from TMDb:', error)
        return { results: [], page: 1, total_pages: 1, total_results: 0 }
      }
    } else {
      const results = await this.search(query, type)
      let converted = results.map((item: any) => this.convertToContentItem(item, type))

      if (options?.minRating) {
        converted = converted.filter((item: ContentItem) => {
          const r = item.rating ? parseFloat(item.rating) : 0
          return r >= options.minRating!
        })
      }
      if (options?.year) {
        converted = converted.filter((item: ContentItem) => {
          if (!item.year) return false
          const itemYear = parseInt(item.year, 10)
          if (isNaN(itemYear)) return false
          if (options.year === 'classic') return itemYear <= 2009
          if (options.year!.includes('-')) {
            const [startStr, endStr] = options.year!.split('-')
            return itemYear >= parseInt(startStr, 10) && itemYear <= parseInt(endStr, 10)
          }
          return item.year === options.year
        })
      }

      return {
        results: converted,
        page: 1,
        total_pages: 1,
        total_results: converted.length,
      }
    }
  }
}

export const tmdbService = new TMDbService()

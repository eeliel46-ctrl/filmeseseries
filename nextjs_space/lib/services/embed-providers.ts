/**
 * Centralized Embed Provider Service
 * Manages all video player embed URLs with ad-free Netflix-style HLS default,
 * browser-level anti-popup sandbox support, and Dublado/Legendado audio selection.
 */

export interface EmbedProvider {
  id: string
  name: string
  icon: string
  quality: string
  tags: string[]
  description: string
  getMovieUrl: (tmdbId: string, imdbId?: string) => string
  getSeriesUrl: (tmdbId: string, season: number, episode: number, imdbId?: string) => string
  supportsSandbox: boolean
  hasNativeAudioSelector?: boolean
  autoPlayDublado?: boolean
}

export const embedProviders: EmbedProvider[] = [
  {
    id: 'watchplay',
    name: 'WatchPlay VIP (Sem Anúncios)',
    icon: '🔥',
    quality: '1080p / 4K',
    tags: ['Zero Anúncios', 'Zero Popups', 'Dublado PT-BR'],
    description: 'Player limpo estilo Netflix com stream HLS direto, sem anúncios e sem abrir novas abas.',
    getMovieUrl: (tmdbId: string, imdbId?: string) => {
      const id = imdbId || tmdbId
      return `/api/player/proxy?url=${encodeURIComponent(`https://v2.watchplay.shop/movie/${id}`)}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number) => {
      return `/api/player/proxy?url=${encodeURIComponent(`https://v2.watchplay.shop/tvshow/${tmdbId}/${season}/${episode}`)}`
    },
    supportsSandbox: true,
    hasNativeAudioSelector: false,
    autoPlayDublado: true,
  },
  {
    id: 'playerflix',
    name: 'PlayerFlix Ultra',
    icon: '⚡',
    quality: '1080p / 4K',
    tags: ['Dublado / Legendado', 'Anti-Popups', 'Servidor BR'],
    description: 'Servidor otimizado para streaming limpo com reprodução veloz e áudio Dublado PT-BR.',
    getMovieUrl: (tmdbId: string, imdbId?: string) => {
      const id = imdbId || tmdbId
      return `https://playerflix.ink/filme/${id}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number) => {
      return `https://playerflix.ink/serie/${tmdbId}/${season}/${episode}`
    },
    supportsSandbox: true,
    hasNativeAudioSelector: false,
  },
  {
    id: 'embedplay',
    name: 'EmbedPlay VIP',
    icon: '💎',
    quality: '1080p / 4K',
    tags: ['Dublado / Legendado', 'Multi-Opções', 'Alta Velocidade'],
    description: 'Servidor alternativo com catálogo completo de animes, séries e filmes.',
    getMovieUrl: (tmdbId: string, imdbId?: string) => {
      return `https://embedplayapi.top/embed/${tmdbId || imdbId}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number, imdbId?: string) => {
      return `https://embedplayapi.top/embed/${tmdbId || imdbId}/${season}/${episode}`
    },
    supportsSandbox: false,
    hasNativeAudioSelector: true,
  },
  {
    id: '2embed',
    name: '2Embed / VidSrc HD',
    icon: '🎬',
    quality: 'Full HD',
    tags: ['Dublado / Legendado', 'Zero Novas Abas', 'Multi-idioma'],
    description: 'Servidor híbrido de alta estabilidade com proteção contra novas abas e seleção de áudio.',
    getMovieUrl: (tmdbId: string) => {
      return `https://vidsrc.buzz/embed/movie/${tmdbId}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number) => {
      return `https://vidsrc.buzz/embed/tv/${tmdbId}/${season}/${episode}`
    },
    supportsSandbox: true,
    hasNativeAudioSelector: false,
  },
  {
    id: 'vidlink',
    name: 'VidLink Pro',
    icon: '🚀',
    quality: '1080p HD',
    tags: ['Dublado / Legendado', 'Zero Novas Abas', 'Alta Estabilidade'],
    description: 'Servidor moderno com CDN rápida, proteção sandbox e suporte a áudio Dublado/Legendado.',
    getMovieUrl: (tmdbId: string) => {
      return `https://vidlink.pro/movie/${tmdbId}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number) => {
      return `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}`
    },
    supportsSandbox: true,
    hasNativeAudioSelector: false,
  },
  {
    id: 'vidsrc',
    name: 'VidSrc Direct',
    icon: '🌐',
    quality: 'Full HD',
    tags: ['Dublado / Legendado', 'Zero Novas Abas', 'Multi-Legendas'],
    description: 'Servidor alternativo global para filmes e séries com integração de áudio Dublado da API.',
    getMovieUrl: (tmdbId: string, imdbId?: string) => {
      if (imdbId) {
        return `https://vidsrcme.su/embed/movie?imdb=${imdbId}&ds_lang=pt&autoplay=1`
      }
      return `https://vidsrc.to/embed/movie/${tmdbId}`
    },
    getSeriesUrl: (tmdbId: string, season: number, episode: number) => {
      return `https://vidsrc.to/embed/tv/${tmdbId}/${season}/${episode}`
    },
    supportsSandbox: true,
    hasNativeAudioSelector: false,
  },
]

/**
 * Determine whether a given stream URL supports strict anti-popup iframe sandbox
 * (blocking window.open and target="_blank" new tabs natively in the browser).
 */
export function urlSupportsSandbox(url: string): boolean {
  if (!url) return false
  const lower = url.toLowerCase()
  // Domains with active anti-sandbox checks cannot have sandbox attribute
  if (
    lower.includes('embedplayapi.') ||
    lower.includes('embedplay.one') ||
    lower.includes('embedplayabyss.') ||
    lower.includes('abysscdn.') ||
    lower.includes('superflixapi.') ||
    lower.includes('rdembed.online')
  ) {
    return false
  }
  return true
}

/**
 * Get a provider by ID
 */
export function getProvider(id: string): EmbedProvider | undefined {
  return embedProviders.find(p => p.id === id)
}

/**
 * Get the next fallback provider
 */
export function getNextProvider(currentId: string): EmbedProvider | undefined {
  const currentIndex = embedProviders.findIndex(p => p.id === currentId)
  if (currentIndex === -1 || currentIndex >= embedProviders.length - 1) {
    return embedProviders[0]
  }
  return embedProviders[currentIndex + 1]
}

/**
 * Generate player URL for a movie
 */
export function getMoviePlayerUrl(
  providerId: string,
  tmdbId: string,
  imdbId?: string
): string {
  const provider = getProvider(providerId) || embedProviders[0]
  return provider.getMovieUrl(tmdbId, imdbId)
}

/**
 * Generate player URL for a series episode
 */
export function getSeriesPlayerUrl(
  providerId: string,
  tmdbId: string,
  season: number,
  episode: number,
  imdbId?: string
): string {
  const provider = getProvider(providerId) || embedProviders[0]
  return provider.getSeriesUrl(tmdbId, season, episode, imdbId)
}

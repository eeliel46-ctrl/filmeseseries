import { NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export interface ApiAudioOption {
  id: string
  label: string
  serverTag: string
  lang: 'pt-br' | 'en-us'
  embedUrl: string
  adFree: boolean
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const tmdbId = searchParams.get('tmdbId') || ''
    const imdbId = searchParams.get('imdbId') || ''
    const type = searchParams.get('type') || 'movie'
    const season = searchParams.get('season') || '1'
    const episode = searchParams.get('episode') || '1'

    const isMovie = type === 'movie'
    const primaryId = isMovie ? (imdbId || tmdbId) : tmdbId

    if (!primaryId) {
      return NextResponse.json(
        { hasDublado: false, dubladoOptions: [], legendadoOptions: [] },
        { status: 400 }
      )
    }

    const fetchFromPlayerFlixAjax = async (queryId: string) => {
      try {
        const params = new URLSearchParams({
          type: isMovie ? 'movie' : 'tv',
          id: queryId,
          season: isMovie ? 'null' : String(season),
          episode: isMovie ? 'null' : String(episode),
        })
        const ajaxUrl = `https://playerflix.ink/inc/Ajax.php?${params.toString()}`
        const res = await fetch(ajaxUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'X-Requested-With': 'XMLHttpRequest',
            Referer: `https://playerflix.ink/${isMovie ? `filme/${queryId}` : `serie/${queryId}/${season}/${episode}`}`,
          },
          signal: AbortSignal.timeout(4500),
        })
        if (!res.ok) return []
        const json = await res.json()
        if (!json?.status || !Array.isArray(json?.data?.options)) return []
        return json.data.options as Array<{
          embed: string
          lang: string
          label: string
          budget?: string
          id?: string
        }>
      } catch {
        return []
      }
    }

    let rawOptions = await fetchFromPlayerFlixAjax(primaryId)
    if (rawOptions.length === 0 && isMovie && imdbId && tmdbId && primaryId !== tmdbId) {
      rawOptions = await fetchFromPlayerFlixAjax(tmdbId)
    }

    const dubladoOptions: ApiAudioOption[] = []
    const legendadoOptions: ApiAudioOption[] = []
    const seenUrls = new Set<string>()

    const tagMap: Record<string, string> = {
      watchplay: 'WATCHPLAY HD',
      embedplay: 'ABYS / VIP',
      embedplayer: 'VIP PLAYER',
      superflixapi: 'SUPERFLIX',
    }

    const wrapWatchPlayProxy = (rawUrl: string) => {
      if (!rawUrl.includes('watchplay.shop')) return rawUrl
      const normalized = rawUrl.replace('://v1.watchplay.shop', '://v2.watchplay.shop')
      return `/api/player/proxy?url=${encodeURIComponent(normalized)}`
    }

    rawOptions.forEach((opt, idx) => {
      if (!opt?.embed || seenUrls.has(opt.embed)) return
      if (opt.embed.includes('superflixapi.boats') && rawOptions.length > 1) return

      seenUrls.add(opt.embed)
      const wrappedEmbed = wrapWatchPlayProxy(opt.embed)
      seenUrls.add(wrappedEmbed)
      const isPt = (opt.lang || 'pt-br').toLowerCase().startsWith('pt')
      const normalizedLang: 'pt-br' | 'en-us' = isPt ? 'pt-br' : 'en-us'
      const rawId = (opt.id || `opt-${idx + 1}`).toLowerCase()
      const serverTag = tagMap[rawId] || (opt.label || 'HD').toUpperCase()

      const parsedOption: ApiAudioOption = {
        id: `${rawId}-${normalizedLang}-${idx}`,
        label: opt.label || `Opção ${idx + 1}`,
        serverTag,
        lang: normalizedLang,
        embedUrl: wrappedEmbed,
        adFree: opt.budget === 'success',
      }

      if (normalizedLang === 'pt-br') {
        dubladoOptions.push(parsedOption)
      } else {
        legendadoOptions.push(parsedOption)
      }
    })

    // Deterministic Dublado URLs (guaranteed to work on Vercel even if Ajax.php blocks serverless IPs)
    const rawWatchPlayUrl = isMovie
      ? `https://v2.watchplay.shop/movie/${imdbId || tmdbId}`
      : `https://v2.watchplay.shop/tvshow/${tmdbId}/${season}/${episode}`
    const watchPlayUrl = wrapWatchPlayProxy(rawWatchPlayUrl)

    const playerFlixHubUrl = isMovie
      ? `https://playerflix.ink/filme/${imdbId || tmdbId}`
      : `https://playerflix.ink/serie/${tmdbId}/${season}/${episode}`

    const myEmbedUrl = isMovie
      ? `https://myembed.biz/filme/${imdbId || tmdbId}`
      : `https://myembed.biz/serie/${tmdbId}/${season}/${episode}`

    if (!seenUrls.has(watchPlayUrl) && !seenUrls.has(rawWatchPlayUrl)) {
      seenUrls.add(watchPlayUrl)
      seenUrls.add(rawWatchPlayUrl)
      dubladoOptions.unshift({
        id: 'watchplay-direct-pt',
        label: 'WatchPlay Dublado',
        serverTag: 'WATCHPLAY HD',
        lang: 'pt-br',
        embedUrl: watchPlayUrl,
        adFree: true,
      })
    }

    if (!seenUrls.has(playerFlixHubUrl)) {
      seenUrls.add(playerFlixHubUrl)
      dubladoOptions.push({
        id: 'playerflix-hub-pt',
        label: 'PlayerFlix Dublado',
        serverTag: 'PFLX HD',
        lang: 'pt-br',
        embedUrl: playerFlixHubUrl,
        adFree: true,
      })
    }

    if (!seenUrls.has(myEmbedUrl)) {
      seenUrls.add(myEmbedUrl)
      dubladoOptions.push({
        id: 'myembed-hub-pt',
        label: 'MyEmbed Dublado',
        serverTag: 'MYEMBED',
        lang: 'pt-br',
        embedUrl: myEmbedUrl,
        adFree: true,
      })
    }

    return NextResponse.json({
      hasDublado: dubladoOptions.length > 0,
      hasLegendado: true,
      dubladoOptions,
      legendadoOptions,
    })
  } catch (error: any) {
    console.warn('[Player Options API] Error:', error?.message || error)
    return NextResponse.json({
      hasDublado: false,
      hasLegendado: true,
      dubladoOptions: [],
      legendadoOptions: [],
    })
  }
}

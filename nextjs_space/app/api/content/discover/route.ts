
export const dynamic = "force-dynamic"

import { NextRequest, NextResponse } from 'next/server'
import { tmdbService } from '@/lib/services/tmdb'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type') || 'movie'
    const page = parseInt(searchParams.get('page') || '1')
    const genreParam = searchParams.get('genre')
    const genreId = genreParam ? parseInt(genreParam) : undefined
    const watchProvider = searchParams.get('provider') || undefined
    const networkId = searchParams.get('network') || undefined
    const companyId = searchParams.get('company') || undefined

    if (type === 'all') {
      const [moviesData, tvData] = await Promise.all([
        tmdbService.getDiscoverMovies(page, genreId, { watchProvider, companyId }),
        tmdbService.getDiscoverTVShows(page, genreId, { watchProvider, networkId, companyId }),
      ])

      const combined = [...(moviesData.results || []), ...(tvData.results || [])].sort(
        (a: any, b: any) => (b.voteCount || 0) - (a.voteCount || 0)
      )

      return NextResponse.json({
        results: combined,
        page,
        total_pages: Math.max(moviesData.total_pages || 1, tvData.total_pages || 1),
      })
    }

    if (type === 'movie') {
      const data = await tmdbService.getDiscoverMovies(page, genreId, { watchProvider, companyId })
      return NextResponse.json(data)
    } else if (type === 'tv') {
      const data = await tmdbService.getDiscoverTVShows(page, genreId, {
        watchProvider,
        networkId,
        companyId,
      })
      return NextResponse.json(data)
    }

    return NextResponse.json({ results: [], page: 1, total_pages: 1 })
  } catch (error) {
    console.error('Error in discover endpoint:', error)
    return NextResponse.json(
      { error: 'Failed to fetch content' },
      { status: 500 }
    )
  }
}

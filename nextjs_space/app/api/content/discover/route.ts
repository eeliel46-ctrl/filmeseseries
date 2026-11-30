
export const dynamic = "force-dynamic"

import { NextRequest, NextResponse } from 'next/server'
import { tmdbService } from '@/lib/services/tmdb'

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const type = searchParams.get('type') || 'movie'
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '20')
    const genreParam = searchParams.get('genre')
    const genreId = genreParam ? parseInt(genreParam) : undefined
    const watchProvider = searchParams.get('provider') || undefined
    const networkId = searchParams.get('network') || undefined
    const companyId = searchParams.get('company') || undefined
    const sortBy = searchParams.get('sort') || undefined
    const year = searchParams.get('year') || undefined
    const minRatingParam = searchParams.get('minRating')
    const minRating = minRatingParam ? parseFloat(minRatingParam) : undefined

    const filterOpts = { watchProvider, networkId, companyId, sortBy, year, minRating }

    if (type === 'all') {
      const [moviesData, tvData] = await Promise.all([
        tmdbService.getDiscoverMovies(page, genreId, filterOpts),
        tmdbService.getDiscoverTVShows(page, genreId, filterOpts),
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

    // Fetch 2 TMDB pages per UI page when limit === 40
    if (limit === 40 && (type === 'movie' || type === 'tv')) {
      const tmdbPage1 = (page - 1) * 2 + 1
      const tmdbPage2 = (page - 1) * 2 + 2
      const fetcher =
        type === 'movie'
          ? (p: number) => tmdbService.getDiscoverMovies(p, genreId, filterOpts)
          : (p: number) => tmdbService.getDiscoverTVShows(p, genreId, filterOpts)

      const [res1, res2] = await Promise.all([fetcher(tmdbPage1), fetcher(tmdbPage2)])
      const seen = new Set<string>()
      const merged = [...(res1.results || []), ...(res2.results || [])].filter((item: any) => {
        if (!item?.id || seen.has(item.id)) return false
        seen.add(item.id)
        return true
      })

      return NextResponse.json({
        results: merged,
        page,
        total_pages: Math.max(1, Math.ceil((res1.total_pages || 1) / 2)),
        total_results: res1.total_results || merged.length,
      })
    }

    if (type === 'movie') {
      const data = await tmdbService.getDiscoverMovies(page, genreId, filterOpts)
      return NextResponse.json(data)
    } else if (type === 'tv') {
      const data = await tmdbService.getDiscoverTVShows(page, genreId, filterOpts)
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


export const dynamic = "force-dynamic"

import { NextRequest, NextResponse } from 'next/server'
import { tmdbService } from '@/lib/services/tmdb'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('q')
    const type = searchParams.get('type') as 'movie' | 'tv' | null

    if (!query) {
      return NextResponse.json(
        { error: 'Query de busca é obrigatório' },
        { status: 400 }
      )
    }

    if ((type === 'movie' || type === 'tv') && (searchParams.has('page') || searchParams.has('limit'))) {
      const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
      const limit = parseInt(searchParams.get('limit') || '20', 10) || 20
      const genreParam = searchParams.get('genre')
      const genreId = genreParam ? parseInt(genreParam, 10) : undefined
      const year = searchParams.get('year') || undefined
      const minRatingParam = searchParams.get('minRating')
      const minRating = minRatingParam ? parseFloat(minRatingParam) : undefined
      const sortBy = searchParams.get('sort') || undefined

      const data = await tmdbService.searchCatalog(query, type, page, limit, {
        genreId: genreId && !isNaN(genreId) ? genreId : undefined,
        year,
        minRating: minRating && !isNaN(minRating) ? minRating : undefined,
        sortBy,
      })

      return NextResponse.json({
        contents: data.results,
        results: data.results,
        page: data.page,
        total_pages: data.total_pages,
        total_results: data.total_results,
      })
    }

    const results = await tmdbService.search(query, type || undefined)
    
    const contents = results.map((item: any) => {
      const contentType = item.media_type || type || (item.title ? 'movie' : 'tv')
      return tmdbService.convertToContentItem(item, contentType)
    })

    return NextResponse.json({ contents })

  } catch (error) {
    console.error('Error searching content:', error)
    return NextResponse.json(
      { error: 'Erro ao buscar conteúdo' },
      { status: 500 }
    )
  }
}

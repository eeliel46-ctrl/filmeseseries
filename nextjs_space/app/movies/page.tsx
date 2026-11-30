'use client'

import { MOVIE_GENRES } from '@/lib/genres'
import { CatalogBrowser } from '@/components/ui/catalog-browser'

export default function MoviesPage() {
  return (
    <CatalogBrowser
      type="movie"
      title="Filmes"
      featuredBadge="Destaque em Filmes"
      genres={MOVIE_GENRES}
    />
  )
}

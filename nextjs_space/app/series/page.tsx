'use client'

import { TV_GENRES } from '@/lib/genres'
import { CatalogBrowser } from '@/components/ui/catalog-browser'

export default function SeriesPage() {
  return (
    <CatalogBrowser
      type="tv"
      title="Séries"
      featuredBadge="Destaque em Séries"
      genres={TV_GENRES}
    />
  )
}

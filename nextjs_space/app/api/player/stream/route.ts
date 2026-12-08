import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'edge'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const targetUrl = searchParams.get('url')
    const refererParam = searchParams.get('referer') || ''

    if (!targetUrl) {
      return new NextResponse('URL parameter is required', { status: 400 })
    }

    const isWatchPlayStream =
      targetUrl.includes('hclod.') ||
      targetUrl.includes('qzz.io') ||
      refererParam.includes('watchplay.shop')

    const effectiveReferer = isWatchPlayStream
      ? 'https://v2.watchplay.shop/'
      : refererParam || 'https://dioneyflix.notiffly.com.br/'

    const upstreamHeaders: Record<string, string> = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      Referer: effectiveReferer,
    }

    if (isWatchPlayStream) {
      upstreamHeaders['Origin'] = 'https://v2.watchplay.shop'
    }

    const rangeHeader = request.headers.get('range')
    if (rangeHeader) {
      upstreamHeaders['Range'] = rangeHeader
    }

    const response = await fetch(targetUrl, {
      headers: upstreamHeaders,
    })

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'no body')
      console.error(
        `[Stream Proxy] Target server returned status ${response.status}. Body: ${errorText}`
      )
      return new NextResponse(
        `Target server returned status ${response.status}. Body: ${errorText}`,
        {
          status: response.status,
          headers: {
            'Access-Control-Allow-Origin': '*',
          },
        }
      )
    }

    const contentType = response.headers.get('content-type') || ''
    const cleanTargetNoQuery = targetUrl.split('?')[0].toLowerCase()

    // Check if it is a playlist
    const isPlaylist =
      contentType.toLowerCase().includes('mpegurl') ||
      cleanTargetNoQuery.endsWith('.m3u8') ||
      cleanTargetNoQuery.endsWith('.txt')

    if (isPlaylist) {
      const playlistText = await response.text()
      const lines = playlistText.split('\n')

      const selfOrigin = new URL(request.url).origin
      const effectiveTargetUrl = response.url || targetUrl
      const cleanBaseUrl = effectiveTargetUrl.split('?')[0]
      const parentDir = cleanBaseUrl.substring(0, cleanBaseUrl.lastIndexOf('/'))
      const originRoot = new URL(effectiveTargetUrl).origin

      const toProxiedUrl = (rawUri: string) => {
        let absoluteUri = rawUri
        if (rawUri.startsWith('/')) {
          absoluteUri = `${originRoot}${rawUri}`
        } else if (!rawUri.startsWith('http://') && !rawUri.startsWith('https://')) {
          absoluteUri = `${parentDir}/${rawUri}`
        }
        return `${selfOrigin}/api/player/stream?url=${encodeURIComponent(
          absoluteUri
        )}&referer=${encodeURIComponent(effectiveReferer)}`
      }

      const rewrittenLines = lines.map((line) => {
        const trimmed = line.trim()
        if (trimmed.length === 0) return line

        // Case A: Metadata tag with URI parameter (like audio tracks / EXT-X-MAP)
        if (trimmed.startsWith('#')) {
          if (trimmed.includes('URI=')) {
            return trimmed.replace(/URI=["']([^"']+)["']/g, (_match, p1) => {
              return `URI="${toProxiedUrl(p1)}"`
            })
          }
          return line
        }

        // Case B: Direct stream / segment / subtitle URI
        return toProxiedUrl(trimmed)
      })

      const rewrittenPlaylist = rewrittenLines.join('\n')

      return new NextResponse(rewrittenPlaylist, {
        headers: {
          'Content-Type': 'application/vnd.apple.mpegurl',
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-cache, no-store',
        },
      })
    }

    // Case C: Binary file stream (.ts / .js / .mp4 segment)
    const headers = new Headers()
    if (contentType) {
      headers.set('Content-Type', contentType)
    }

    const contentLength = response.headers.get('content-length')
    if (contentLength) {
      headers.set('Content-Length', contentLength)
    }

    const contentRange = response.headers.get('content-range')
    if (contentRange) {
      headers.set('Content-Range', contentRange)
    }

    const acceptRanges = response.headers.get('accept-ranges')
    if (acceptRanges) {
      headers.set('Accept-Ranges', acceptRanges)
    }

    headers.set('Access-Control-Allow-Origin', '*')
    headers.set('Cache-Control', 'public, max-age=3600')

    return new NextResponse(response.body, {
      status: response.status,
      headers,
    })
  } catch (error: any) {
    console.error('[Stream Proxy] Error:', error?.message || error)
    return new NextResponse(`Stream proxy error: ${error?.message || 'Unknown error'}`, {
      status: 500,
    })
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range',
    },
  })
}

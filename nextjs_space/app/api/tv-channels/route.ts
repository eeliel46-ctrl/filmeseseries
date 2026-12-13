import { NextResponse } from 'next/server'
import { Channel, ChannelEpg } from '@/lib/channels-data'

export const dynamic = 'force-dynamic'

const DIONEYFLIX_API = 'https://dioneyflix.notiffly.com.br/api'
const EPG_CACHE_TTL_MS = 5 * 60 * 1000

let cachedEpgMap: Map<string, ChannelEpg> | null = null
let cachedEpgAt = 0

function formatBrtTime(isoDate?: string): string | undefined {
  if (!isoDate) return undefined
  const date = new Date(isoDate)
  if (isNaN(date.getTime())) return undefined
  return date.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  })
}

function mapGroupToCategory(groupName: string): Channel['category'] {
  const g = (groupName || '').toLowerCase()
  if (g.includes('aberto')) return 'abertos'
  if (g.includes('esporte') || g.includes('evento')) return 'esportes'
  if (g.includes('filme') || g.includes('série') || g.includes('serie')) return 'filmes'
  if (g.includes('noticia') || g.includes('notícia')) return 'noticias'
  if (g.includes('infantil') || g.includes('desenho')) return 'infantil'
  return 'variedades'
}

function extractChannelSlug(embedUrl: string, fallbackId: string): string {
  try {
    const parsed = new URL(embedUrl)
    const parts = parsed.pathname.split('/').filter(Boolean)
    if (parts.length > 0) {
      return parts[parts.length - 1]
    }
  } catch {
    // Fallback to channel id
  }
  return fallbackId
}

export async function GET() {
  try {
    const isEpgCacheValid =
      cachedEpgMap !== null && Date.now() - cachedEpgAt < EPG_CACHE_TTL_MS

    const [channelsRes, epgRes] = await Promise.allSettled([
      fetch(`${DIONEYFLIX_API}/tv-channels`, {
        cache: 'no-store',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Referer: 'https://dioneyflix.notiffly.com.br/',
        },
        signal: AbortSignal.timeout(10000),
      }),
      isEpgCacheValid
        ? Promise.resolve(null)
        : fetch(`${DIONEYFLIX_API}/tv-channels/epg`, {
            cache: 'no-store',
            headers: {
              'User-Agent':
                'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              Referer: 'https://dioneyflix.notiffly.com.br/',
            },
            signal: AbortSignal.timeout(18000),
          }),
    ])

    if (channelsRes.status !== 'fulfilled' || !channelsRes.value.ok) {
      throw new Error('Failed to fetch channels from DioneyFlix API')
    }

    const channelsJson = await channelsRes.value.json()
    const rawChannels: Array<{
      id: string
      name: string
      group_name: string
      logo: string
      embed_url: string
      active: boolean
    }> = Array.isArray(channelsJson?.channels) ? channelsJson.channels : []

    // Build EPG current + next program map (reuse cached map on hit or transient timeout)
    let epgMap = new Map<string, ChannelEpg>(cachedEpgMap ?? [])
    if (
      !isEpgCacheValid &&
      epgRes.status === 'fulfilled' &&
      epgRes.value !== null &&
      epgRes.value.ok
    ) {
      try {
        const epgJson = await epgRes.value.json()
        const now = Date.now()
        if (Array.isArray(epgJson?.data)) {
          const freshEpgMap = new Map<string, ChannelEpg>()
          for (const chEpg of epgJson.data) {
            if (!chEpg?.id || !Array.isArray(chEpg?.data) || chEpg.data.length === 0) continue
            let currentIdx = 0
            for (let i = 0; i < chEpg.data.length; i++) {
              const prog = chEpg.data[i]
              const t = new Date(prog.start_date).getTime()
              if (!isNaN(t) && t <= now) {
                currentIdx = i
              } else if (!isNaN(t) && t > now) {
                break
              }
            }
            const current = chEpg.data[currentIdx]
            const next = chEpg.data[currentIdx + 1]
            if (current?.title) {
              const startMs = new Date(current.start_date).getTime()
              const endMs = next?.start_date ? new Date(next.start_date).getTime() : NaN
              let progress: number | undefined
              if (!isNaN(startMs) && !isNaN(endMs) && endMs > startMs) {
                progress = Math.min(100, Math.max(0, Math.round(((now - startMs) / (endMs - startMs)) * 100)))
              }

              freshEpgMap.set(chEpg.id, {
                currentTitle: current.title,
                currentDesc: current.desc || '',
                startTime: formatBrtTime(current.start_date),
                endTime: formatBrtTime(next?.start_date),
                progress,
                nextTitle: next?.title,
                nextTime: formatBrtTime(next?.start_date),
              })
            }
          }
          if (freshEpgMap.size > 0) {
            cachedEpgMap = freshEpgMap
            cachedEpgAt = Date.now()
            epgMap = freshEpgMap
          }
        }
      } catch {
        // Non-critical EPG parse error; keep stale cached EPG if any
      }
    }

    const featuredIds = new Set([
      'globosp',
      'sportv',
      'premiere',
      'espn',
      'hbo',
      'telecinepremium',
      'cartoonnetwork',
      'discoverychannel',
      'globonews',
    ])

    const mappedChannels: Channel[] = rawChannels
      .filter((c) => c && c.active !== false && c.embed_url)
      .map((c, idx) => {
        const epg = epgMap.get(c.id)
        const category = mapGroupToCategory(c.group_name)
        const cleanEmbedUrl = c.embed_url
        const channelSlug = extractChannelSlug(cleanEmbedUrl, c.id)
        const isEvent = (c.group_name || '').toLowerCase().includes('evento')

        return {
          id: c.id,
          name: c.name,
          number: String(idx + 1).padStart(2, '0'),
          category,
          groupName: c.group_name,
          isEvent,
          channelSlug,
          logo: c.logo || 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Logotipo_da_TV_Globo.svg/512px-Logotipo_da_TV_Globo.svg.png',
          quality: c.id.includes('premiere') || c.id.includes('sportv') || c.id.includes('hbo') || channelSlug.includes('sportv') || channelSlug.includes('premiere') ? '4K' : '1080p',
          description: epg?.currentDesc || (isEvent ? `Evento ao vivo via ${channelSlug.toUpperCase()}.` : `Transmissão ao vivo 24h de ${c.name} (${c.group_name}).`),
          currentProgram: epg?.currentTitle ? `Ao Vivo: ${epg.currentTitle}` : isEvent ? `Ao Vivo • ${channelSlug.toUpperCase()}` : `${c.group_name} • Ao Vivo 24h`,
          epg,
          tags: [c.group_name || 'TV', c.name, 'Ao Vivo'],
          isFeatured: featuredIds.has(c.id),
          servers: [
            {
              name: 'Servidor 1 (DioneyFlix Anti-Trava)',
              url: `/api/player/proxy?url=${encodeURIComponent(cleanEmbedUrl)}`,
              type: 'iframe',
            },
            {
              name: 'Servidor 2 (RDEmbed Ultra HD)',
              url: `https://v1.rdembed.online/${channelSlug}`,
              type: 'iframe',
            },
            {
              name: 'Servidor 3 (SuperFlix Live)',
              url: `https://superflixapi.boats/canal/${channelSlug}`,
              type: 'iframe',
            },
            {
              name: 'Servidor 4 (DioneyFlix Original)',
              url: cleanEmbedUrl,
              type: 'iframe',
            },
          ],
        }
      })

    return NextResponse.json({
      success: true,
      total: mappedChannels.length,
      channels: mappedChannels,
    })
  } catch (error: any) {
    console.error('[DioneyFlix TV Channels API] Error:', error?.message || error)
    return NextResponse.json(
      {
        success: false,
        error: error?.message || 'Erro ao carregar canais do DioneyFlix',
        channels: [],
      },
      { status: 500 }
    )
  }
}

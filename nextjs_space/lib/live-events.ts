import { Channel } from './channels-data'

export type LiveEventKind = 'luta' | 'jogo' | 'evento'

export interface ClassifiedLiveEvent {
  channel: Channel
  kind: LiveEventKind
  badgeLabel: string
  broadcasterLabel: string
  headline: string
  subline: string
  priority: number
}

const FIGHT_KEYWORDS = [
  'ufc',
  'combate',
  'oktagon',
  'boxe',
  'boxing',
  'mma',
  'bellator',
  'pfl',
  'jiu-jitsu',
  'jiu jitsu',
  'kickboxing',
  'muay thai',
  'luta',
  'fight night',
  'fight pass',
  'wwe',
  'aew',
  'jungle fight',
  'ksw',
  'one championship',
]

const NON_LIVE_NOISE_KEYWORDS = [
  'vt ',
  'vt:',
  'reprise',
  'compacto',
  'melhores momentos',
  'sportscenter',
  'depois do jogo',
  'giro da rodada',
  'bola da vez',
  'inside serie a',
  'linha de passe',
  'seleção sportv',
  'redação sportv',
  'tá na área',
  'troca de passes',
  'resenha',
]

const LIVE_SPORT_EPG_KEYWORDS = [
  ' x ',
  ' vs ',
  'ao vivo',
  'nfl',
  'nba',
  'nhl',
  'mlb',
  'moto gp',
  'motogp',
  'fórmula 1',
  'formula 1',
  'f1:',
  'champions',
  'libertadores',
  'sul-americana',
  'brasileirão',
  'copa do brasil',
  'premier league',
  'la liga',
  'serie a',
  'bundesliga',
  'ligue 1',
  'paulistão',
  'carioca',
  'grand slam',
  'roland garros',
  'wimbledon',
  'atp',
  'wta',
  'stock car',
  'nascar',
]

const SLUG_LABELS: Record<string, string> = {
  sportv: 'SporTV',
  sportv2: 'SporTV 2',
  sportv3: 'SporTV 3',
  sportv4: 'SporTV 4',
  espn: 'ESPN',
  espn2: 'ESPN 2',
  espn3: 'ESPN 3',
  espn4: 'ESPN 4',
  espn5: 'ESPN 5',
  espn6: 'ESPN 6',
  tnt: 'TNT Sports',
  caze1: 'CazeTV 1',
  caze2: 'CazeTV 2',
  caze3: 'CazeTV 3',
  bandsports: 'BandSports',
  combate: 'Combate',
  ufcfightpass: 'UFC Fight Pass',
  premiere: 'Premiere',
  premiere2: 'Premiere 2',
  premiere3: 'Premiere 3',
  premiere4: 'Premiere 4',
  primevideo: 'Prime Video',
  max1: 'Max 1',
  max2: 'Max 2',
  max3: 'Max 3',
  paramountplus: 'Paramount+',
  paramountplus2: 'Paramount+ 2',
  disneyplus1: 'Disney+ 1',
  disneyplus2: 'Disney+ 2',
  disneyplus3: 'Disney+ 3',
  xsports: 'XSports',
  sportynet: 'SportyNet',
  globosp: 'Globo SP',
  globorj: 'Globo RJ',
  sbt: 'SBT',
  sbtsp: 'SBT',
  bandsp: 'Band',
  recordsp: 'Record',
}

export function formatBroadcasterLabel(channel: Channel): string {
  const slug = (channel.channelSlug || '').toLowerCase()
  if (slug && SLUG_LABELS[slug]) {
    return SLUG_LABELS[slug]
  }
  if (slug) {
    return slug.toUpperCase()
  }
  return channel.name
}

function hasAnyKeyword(text: string, keywords: string[]): boolean {
  const normalized = text.toLowerCase()
  return keywords.some((kw) => normalized.includes(kw))
}

function isMatchupText(text: string): boolean {
  return /\s(x|vs\.?)\s/i.test(text)
}

export function classifyLiveEvent(channel: Channel): ClassifiedLiveEvent | null {
  const epgTitle = channel.epg?.currentTitle?.trim() || ''
  const combinedText = `${channel.name} ${epgTitle} ${channel.tags.join(' ')}`.toLowerCase()
  const isApiEvent =
    channel.isEvent === true ||
    (channel.groupName || '').toLowerCase().includes('evento') ||
    channel.tags.some((t) => t.toLowerCase() === 'eventos')

  const isFight = hasAnyKeyword(combinedText, FIGHT_KEYWORDS)
  const isNoise = hasAnyKeyword(epgTitle, NON_LIVE_NOISE_KEYWORDS)

  if (isApiEvent) {
    const kind: LiveEventKind = isFight ? 'luta' : isMatchupText(channel.name) ? 'jogo' : 'evento'
    const broadcaster = formatBroadcasterLabel(channel)
    return {
      channel,
      kind,
      badgeLabel: kind === 'luta' ? 'Luta Ao Vivo' : kind === 'jogo' ? 'Jogo Ao Vivo' : 'Evento Ao Vivo',
      broadcasterLabel: broadcaster,
      headline: channel.name,
      subline: epgTitle || `Transmissão ao vivo via ${broadcaster}`,
      priority: kind === 'luta' ? 100 : 90,
    }
  }

  // For regular channels, highlight if EPG/title shows a live fight or major live game/race
  if (channel.category !== 'esportes' && !isFight) {
    // Allow Globo/SBT/Band/Record only when EPG explicitly shows a live match
    const openMatch =
      channel.category === 'abertos' &&
      epgTitle &&
      !isNoise &&
      (isMatchupText(epgTitle) || hasAnyKeyword(epgTitle, ['futebol', 'champions', 'libertadores', 'fórmula 1', 'formula 1']))
    if (!openMatch) return null
  }

  if (isNoise && !isFight) {
    return null
  }

  if (isFight) {
    const broadcaster = channel.name
    const headline =
      epgTitle && epgTitle.toLowerCase() !== 'vt'
        ? epgTitle
        : channel.currentProgram?.replace(/^Ao Vivo:\s*/i, '') || channel.name
    return {
      channel,
      kind: 'luta',
      badgeLabel: 'Luta Ao Vivo',
      broadcasterLabel: broadcaster,
      headline,
      subline: `${channel.name}${channel.epg?.startTime ? ` • ${channel.epg.startTime}` : ''}`,
      priority: 95,
    }
  }

  if (epgTitle && (isMatchupText(epgTitle) || hasAnyKeyword(epgTitle, LIVE_SPORT_EPG_KEYWORDS))) {
    const kind: LiveEventKind = isMatchupText(epgTitle) ? 'jogo' : 'evento'
    return {
      channel,
      kind,
      badgeLabel: kind === 'jogo' ? 'Jogo Ao Vivo' : 'Evento Ao Vivo',
      broadcasterLabel: channel.name,
      headline: epgTitle.replace(/\s*-\s*Ao Vivo$/i, '').trim(),
      subline: `${channel.name}${channel.epg?.startTime ? ` • ${channel.epg.startTime}` : ''}`,
      priority: kind === 'jogo' ? 85 : 70,
    }
  }

  return null
}

export function getLiveEvents(channels: Channel[]): ClassifiedLiveEvent[] {
  const seen = new Set<string>()
  const events: ClassifiedLiveEvent[] = []

  for (const ch of channels) {
    if (seen.has(ch.id)) continue
    const classified = classifyLiveEvent(ch)
    if (classified) {
      seen.add(ch.id)
      events.push(classified)
    }
  }

  return events.sort((a, b) => b.priority - a.priority)
}

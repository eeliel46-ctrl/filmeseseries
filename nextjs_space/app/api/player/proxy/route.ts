export const dynamic = "force-dynamic"

import { NextRequest, NextResponse } from 'next/server'
import axios from 'axios'

// Comprehensive stealth blocker script that neutralizes popups, ad overlays,
// and sandbox detection without breaking player functionality.
const COMPREHENSIVE_BLOCKER_SCRIPT = `
<script>
(function() {
  // --- 1. Helper to get original URL of this proxy page ---
  function getOriginalUrl() {
    try {
      var params = new URLSearchParams(window.location.search);
      return params.get('url') || window.location.href;
    } catch(e) {
      return window.location.href;
    }
  }

  // --- 2. Stealth window.open mock that passes anti-adblock checks ---
  var fakeOpen = function(url, target, features) {
    console.log('[StealthBlocker] Blocked popup window.open:', url);
    return {
      closed: false,
      focus: function(){},
      blur: function(){},
      close: function(){},
      location: { href: '' },
      document: { write: function(){} }
    };
  };
  try {
    fakeOpen.toString = function() { return 'function open() { [native code] }'; };
    Object.defineProperty(window, 'open', {
      value: fakeOpen,
      writable: true,
      configurable: true
    });
  } catch(e) {
    window.open = fakeOpen;
  }

  // --- 3. Override devtools detection to prevent redirect loops ---
  window.devtoolsDetector = {
    addListener: function() {},
    removeListener: function() {},
    launch: function() {},
    lanuch: function() {},
    stop: function() {},
    isLaunch: false
  };

  // --- 3.1 Neutralize Notification / Geolocation permission spam prompts ---
  try {
    if (typeof window.Notification !== 'undefined') {
      window.Notification.requestPermission = function() {
        return Promise.resolve('denied');
      };
      Object.defineProperty(window.Notification, 'permission', {
        get: function() { return 'denied'; },
        configurable: true
      });
    }
  } catch(e) {}

  try {
    if (navigator.permissions && navigator.permissions.query) {
      var origQuery = navigator.permissions.query;
      navigator.permissions.query = function(params) {
        if (params && (params.name === 'notifications' || params.name === 'geolocation')) {
          return Promise.resolve({ state: 'denied', onchange: null });
        }
        return origQuery.call(navigator.permissions, params);
      };
    }
  } catch(e) {}

  // --- 4. Intercept all link clicks targeting new tabs or external windows ---
  document.addEventListener('click', function(e) {
    var el = e.target;
    while (el && el.tagName !== 'A') el = el.parentElement;
    if (el && el.tagName === 'A') {
      var target = el.getAttribute('target');
      var href = el.getAttribute('href') || '';
      if (target === '_blank' || target === '_top' || target === '_parent') {
        e.preventDefault();
        e.stopImmediatePropagation();
        console.log('[StealthBlocker] Blocked new tab link click:', href);
        return false;
      }
    }
  }, true);

  // --- 5. Intercept form submissions targeting new tabs ---
  document.addEventListener('submit', function(e) {
    var form = e.target;
    if (form && (form.target === '_blank' || form.target === '_top')) {
      e.preventDefault();
      console.log('[StealthBlocker] Blocked popup form submission');
    }
  }, true);

  // --- 6. Intercept iframe src setting to proxy nested iframes recursively ---
  var originalUrl = getOriginalUrl();
  
  var originalSrcDescriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src');
  if (originalSrcDescriptor) {
    Object.defineProperty(HTMLIFrameElement.prototype, 'src', {
      get: function() {
        return originalSrcDescriptor.get.call(this);
      },
      set: function(value) {
        if (value && typeof value === 'string') {
          var absoluteUrl = value;
          try {
            absoluteUrl = new URL(value, this.baseURI || document.baseURI).href;
          } catch(e) {}
          
          if (absoluteUrl.startsWith('http') && !absoluteUrl.includes(window.location.host)) {
            if (absoluteUrl.includes('whos.amung.us') || absoluteUrl.includes('servetraff') || absoluteUrl.includes('srv224') || absoluteUrl.includes('capitalhospitals') || absoluteUrl.includes('fibulaeanicut')) {
              console.log('[StealthBlocker] Blocked tracker iframe src:', absoluteUrl);
              value = 'about:blank';
            } else {
              console.log('[StealthBlocker] Proxied iframe src property:', absoluteUrl);
              value = '/api/player/proxy?url=' + encodeURIComponent(absoluteUrl) + '&referer=' + encodeURIComponent(originalUrl);
            }
          }
        }
        originalSrcDescriptor.set.call(this, value);
      }
    });
  }

  var originalSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function(name, value) {
    if (name && name.toLowerCase() === 'src' && this.tagName === 'IFRAME') {
      if (value && typeof value === 'string') {
        var absoluteUrl = value;
        try {
          absoluteUrl = new URL(value, this.baseURI || document.baseURI).href;
        } catch(e) {}

        if (absoluteUrl.startsWith('http') && !absoluteUrl.includes(window.location.host)) {
          if (absoluteUrl.includes('whos.amung.us') || absoluteUrl.includes('servetraff') || absoluteUrl.includes('srv224') || absoluteUrl.includes('capitalhospitals') || absoluteUrl.includes('fibulaeanicut')) {
            console.log('[StealthBlocker] Blocked tracker iframe setAttribute src:', absoluteUrl);
            value = 'about:blank';
          } else {
            console.log('[StealthBlocker] Proxied iframe setAttribute src:', absoluteUrl);
            value = '/api/player/proxy?url=' + encodeURIComponent(absoluteUrl) + '&referer=' + encodeURIComponent(originalUrl);
          }
        }
      }
    }
    return originalSetAttribute.call(this, name, value);
  };

  // --- 7. Continuously dismantle transparent click overlays & ad queues ---
  function dismantleOverlays() {
    var badSelectors = ['#overlay', '#trigger', '.ad_overlay', '#sbxErr', '.sbx-err-container'];
    for (var i = 0; i < badSelectors.length; i++) {
      var el = document.querySelector(badSelectors[i]);
      if (el) {
        el.remove();
      }
    }
    if (window.urls && Array.isArray(window.urls) && window.urls.length > 0) {
      window.urls.length = 0;
    }
    if (window.track && typeof window.track === 'object') {
      window.track.window = 0;
    }
  }

  setInterval(dismantleOverlays, 200);
  document.addEventListener('DOMContentLoaded', dismantleOverlays);
  window.addEventListener('load', dismantleOverlays);
})();
</script>
<style>
  #overlay, #trigger, .ad_overlay, #sbxErr, .sbx-err-container {
    display: none !important;
    pointer-events: none !important;
    visibility: hidden !important;
    width: 0 !important;
    height: 0 !important;
    opacity: 0 !important;
  }
</style>
`

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const action = searchParams.get('action')
    const targetUrl = searchParams.get('url') || searchParams.get('target')
    const refererParam = searchParams.get('referer')

    // --- CASE 1: AJAX / API Proxy Forwarder ---
    if (action === 'ajax' || action === 'api') {
      if (!targetUrl) {
        return new NextResponse(JSON.stringify({ error: 'Target URL required' }), { status: 400 })
      }

      // Ensure target URL points to correct AJAX endpoint
      let targetPath = targetUrl
      if (action === 'ajax' && !targetPath.includes('/ajax/') && !targetPath.includes('.php')) {
        targetPath = targetPath.replace(/\/?$/, '/ajax/get_stream_link')
      }
      const targetObj = new URL(targetPath)

      searchParams.forEach((value, key) => {
        if (key !== 'action' && key !== 'target' && key !== 'url' && key !== 'referer') {
          targetObj.searchParams.set(key, value)
        }
      })

      // Determine the target embed page URL for accurate server fallback
      let embedPageUrl: string | undefined = refererParam || undefined
      if (!embedPageUrl) {
        const reqReferer = request.headers.get('referer') || ''
        if (reqReferer.includes('url=')) {
          try {
            const parsed = new URL(reqReferer)
            embedPageUrl = parsed.searchParams.get('url') || undefined
          } catch(e) {}
        }
      }
      const referer = embedPageUrl || `${targetObj.origin}/`

      let data: any = null
      try {
        const ajaxRes = await axios.get(targetObj.toString(), {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'application/json, text/javascript, */*; q=0.01',
            'X-Requested-With': 'XMLHttpRequest',
            'Referer': referer
          },
          responseType: 'json',
          timeout: 10000
        })
        data = ajaxRes.data
      } catch (err: any) {
        console.warn('Initial AJAX fetch failed:', err.message)
      }

      // If data returned unknown error (e.g. invalid server id '_default'), automatically resolve the real server ID from embed page
      if (!data || !data.success) {
        try {
          const pageRes = await axios.get(referer, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 8000
          })
          const serverMatches = [...pageRes.data.matchAll(/class=["'][^"']*server\b[^"']*["'][^>]*data-id=["']([^"']+)["']/g)]
          const realServerId = serverMatches.find(m => m[1] !== '_default')?.[1]
          if (realServerId) {
            targetObj.searchParams.set('id', realServerId)
            const retryRes = await axios.get(targetObj.toString(), {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                'X-Requested-With': 'XMLHttpRequest',
                'Referer': referer
              },
              responseType: 'json',
              timeout: 8000
            })
            data = retryRes.data
          }
        } catch (retryErr: any) {
          console.error('Retry server resolution error:', retryErr.message)
        }
      }

      // If response contains stream link, rewrite it through our proxy
      if (data && typeof data === 'object') {
        if (data.data && data.data.link && typeof data.data.link === 'string') {
          data.data.link = `/api/player/proxy?url=${encodeURIComponent(data.data.link)}&referer=${encodeURIComponent(targetObj.origin + '/')}`
        }
        if (data.data && data.data.video_url && typeof data.data.video_url === 'string') {
          data.data.video_url = `/api/player/proxy?url=${encodeURIComponent(data.data.video_url)}&referer=${encodeURIComponent(targetObj.origin + '/')}`
        }
      }

      return NextResponse.json(data || { success: false, error: 'Unable to resolve stream' }, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With'
        }
      })
    }

    // --- CASE 2: HTML Embed Player Proxy ---
    if (!targetUrl) {
      return new NextResponse('URL is required', { status: 400 })
    }

    const normalizedTargetUrl = targetUrl.replace('://v1.watchplay.shop', '://v2.watchplay.shop')
    const isWatchPlayPage = normalizedTargetUrl.includes('watchplay.shop')

    // Determine the referer to use
    let referer = 'https://www.google.com/'
    if (refererParam) {
      referer = refererParam
    } else if (normalizedTargetUrl.includes('embedplayapi.top')) {
      referer = 'https://embedplayapi.top/'
    } else if (normalizedTargetUrl.includes('embedplay.one')) {
      referer = 'https://embedplayapi.top/'
    } else if (normalizedTargetUrl.includes('embedplayabyss.top')) {
      referer = 'https://www.embedplay.one/'
    } else if (normalizedTargetUrl.includes('abysscdn.com')) {
      referer = 'https://embedplayabyss.top/'
    } else if (normalizedTargetUrl.includes('playerflixapi.com') || normalizedTargetUrl.includes('playerflix.ink')) {
      referer = 'https://playerflix.ink/'
    } else if (isWatchPlayPage) {
      referer = 'https://playerflix.ink/'
    } else if (normalizedTargetUrl.includes('superflixapi.boats') || normalizedTargetUrl.includes('superflixapi.pro')) {
      referer = 'https://cinevision.cyou/'
    } else if (normalizedTargetUrl.includes('v1.rdembed.online')) {
      referer = 'https://superflixapi.boats/'
    } else if (/ebtv\d*\.lat/i.test(normalizedTargetUrl) || normalizedTargetUrl.includes('embedtv')) {
      referer = 'https://dioneyflix.notiffly.com.br/'
    } else if (normalizedTargetUrl.includes('streamsrcs.2embed.cc')) {
      referer = 'https://www.2embed.cc/'
    } else if (normalizedTargetUrl.includes('lookmovie')) {
      referer = 'https://streamsrcs.2embed.cc/'
    }

    // Fetch the target URL server-side
    const response = await axios.get(normalizedTargetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
        'Referer': referer,
        'Sec-Fetch-Dest': 'iframe',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'cross-site'
      },
      responseType: 'text',
      timeout: 10000
    })

    let html = response.data

    // 0.5 Dedicated WatchPlay VIP player fixes (fix bottom-left play button, z-index overlap on "Continuar reprodução", and same-origin HLS stream)
    if (isWatchPlayPage && typeof html === 'string') {
      const selfOrigin = new URL(request.url).origin
      html = html.replace(/<script[^>]*analytics\.js[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*_wauloh[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*cloudflareinsights\.com[^>]*><\/script>/gi, '')
      html = html.replace(/href="\/assets\//gi, 'href="https://v2.watchplay.shop/assets/')
      html = html.replace(/src="\/assets\//gi, 'src="https://v2.watchplay.shop/assets/')
      html = html.replace(
        /href="(\/(?:movie|tvshow)\/[^"]+)"/gi,
        (_m: string, relPath: string) =>
          `href="/api/player/proxy?url=${encodeURIComponent(`https://v2.watchplay.shop${relPath}`)}"`
      )
      html = html.replace(
        /url:"((?:https?:\\\/\\\/|https?:\/\/)[^"]+)"/g,
        (_m: string, rawStreamUrl: string) => {
          const cleanM3u8 = rawStreamUrl.replace(/\\\//g, '/')
          const proxiedStream = `${selfOrigin}/api/player/stream?url=${encodeURIComponent(cleanM3u8)}&referer=${encodeURIComponent('https://v2.watchplay.shop/')}`
          return `url:${JSON.stringify(proxiedStream)}`
        }
      )
      html = html.replace(/createMyPlayer\(\{/g, 'window.__reversaArt = createMyPlayer({')
      html = html.replace(/autoPlayback:true/g, 'autoPlayback:false')
      html = html.replace(/seek10:false/g, 'seek10:true')
      html = html.replace(/hotkey:false/g, 'hotkey:true')
    }

    // 0. Neutralize DioneyFlix EmbedTV (ebtv*.lat) VAST pre-roll ads, ad-modal, P2P stalls & tracker bloat, and tune HLS buffer
    if (/ebtv\d*\.lat/i.test(targetUrl) || targetUrl.includes('embedtv')) {
      // Strip VAST pre-roll ads & ad modals/scripts/trackers
      html = html.replace(/const\s+VAST_ADS\s*=\s*\[[\s\S]*?\];/gi, 'const VAST_ADS = [];')
      html = html.replace(/vastSeenToday\s*=\s*false;/gi, 'vastSeenToday = true;')
      html = html.replace(/<div\s+class=["']ad["']\s+id=["']ad-modal["'][\s\S]*?<\/div>\s*<\/div>/gi, '')
      html = html.replace(/<ins\b[^>]*class=["']7236739a["'][^>]*><\/ins>/gi, '')
      html = html.replace(/<script\b[^>]*type=["']importmap["'][^>]*>[\s\S]*?<\/script>/gi, '')
      html = html.replace(/<script[^>]*servetraff[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*srv224[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*capitalhospitals[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*fibulaeanicut[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*agl004[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*\.\.\/test\.js[^>]*><\/script>/gi, '')
      html = html.replace(/<script[^>]*test\.js[^>]*><\/script>/gi, '')
      html = html.replace(/<script>\s*const\s+referer\s*=[\s\S]*?startCounter\(\);\s*<\/script>/gi, '')
      html = html.replace(/function\s+open74\s*\([^)]*\)\s*\{/gi, 'function open74(){return;} function _orig_open74(){')
      html = html.replace(/function\s+open85\s*\([^)]*\)\s*\{/gi, 'function open85(){return;} function _orig_open85(){')

      // Disable WebRTC P2P engine (main cause of 8s+ stalls & tracker overhead) and use direct HTTP CDN
      html = html.replace(
        /const\s+p2pReady\s*=\s*IS_IOS\s*\?[\s\S]*?Promise\.resolve\(null\)\);/i,
        'const p2pReady = Promise.resolve(null);'
      )
      html = html.replace(/let\s+p2pOff\s*=\s*false;/gi, 'let p2pOff = true;')

      // Tune HLS.js for 10s MPEG-TS live segments (larger buffer, disable lowLatencyMode, stronger retries)
      html = html.replace(/delay:\s*['"]balanced['"]/g, "delay: 'performance'")
      html = html.replace(/performance:\s*\{\s*label:\s*['"]Desempenho['"],\s*segments:\s*4\s*\}/g, "performance: { label: 'Desempenho', segments: 5 }")
      html = html.replace(/balanced:\s*\{\s*label:\s*['"]Equilibrado['"],\s*segments:\s*2\s*\}/g, "balanced: { label: 'Equilibrado', segments: 3 }")
      html = html.replace(/lowLatencyMode:\s*true,/g, 'lowLatencyMode: false,')
      html = html.replace(/maxBufferLength:\s*30,/g, 'maxBufferLength: 60, maxMaxBufferLength: 120, fragLoadingMaxRetry: 6, fragLoadingTimeOut: 20000, nudgeMaxRetry: 10, maxBufferHole: 0.5,')
      html = html.replace(/backBufferLength:\s*60,/g, 'backBufferLength: 30,')
      html = html.replace(/manifestLoadingMaxRetry:\s*1,/g, 'manifestLoadingMaxRetry: 4,')
      html = html.replace(/levelLoadingMaxRetry:\s*2,/g, 'levelLoadingMaxRetry: 4,')

      // Recover softly with startLoad() at 5s before tearing down player at 15s
      html = html.replace(
        /const\s+STALL_LIMIT\s*=\s*8000;[\s\S]*?\},\s*1000\);/i,
        `const STALL_LIMIT = 5000;
            let lastTime = -1;
            let stalledSince = 0;
            let lastSoftRecovery = 0;
            let lastRecovery = 0;

            setInterval(() => {
                if (!state.started || video.paused || state.error) {
                    stalledSince = 0;
                    return;
                }
                if (video.currentTime !== lastTime) {
                    lastTime = video.currentTime;
                    stalledSince = 0;
                    return;
                }
                if (!stalledSince) stalledSince = Date.now();
                const stalledMs = Date.now() - stalledSince;
                if (stalledMs >= STALL_LIMIT && stalledMs < 15000 && Date.now() - lastSoftRecovery > 6000) {
                    lastSoftRecovery = Date.now();
                    try { hls?.startLoad(); } catch(e) {}
                    return;
                }
                if (stalledMs >= 15000 && Date.now() - lastRecovery > 20000) {
                    stalledSince = 0;
                    lastRecovery = Date.now();
                    console.warn('[player] Vídeo parado há 15s: reconectando');
                    load();
                }
            }, 1000);`
      )

      // Auto-start playback with muted fallback if unmuted autoplay is blocked
      html = html.replace(
        /video\.play\(\)\.catch\(\(\)\s*=>\s*set\(\{\s*loading:\s*false\s*\}\)\);/gi,
        'video.play().catch(() => { video.muted = true; video.play().catch(() => set({ loading: false })); });'
      )
      html = html.replace(/render\(\);\s*\/\/\s*sem autoplay[^\n]*/gi, 'render(); setTimeout(function(){ try { load(); } catch(e){} }, 100);')
    }

    // 1. Remove disable-devtool to permit seamless operation
    html = html.replace(/<script[^>]*disable-devtool[^>]*><\/script>/gi, '')

    // 2. Remove known ad networks & popunder script tags
    html = html.replace(/<script[^>]*src=['"][^'"]*sinonneurism[^'"]*['"][^>]*><\/script>/gi, '')
    html = html.replace(/<script[^>]*src=['"][^'"]*forgivefireextinguisher[^'"]*['"][^>]*><\/script>/gi, '')
    html = html.replace(/<script[^>]*src=['"][^'"]*popunder[^'"]*['"][^>]*><\/script>/gi, '')
    html = html.replace(/<script[^>]*src=['"][^'"]*\.php\?[^'"]*['"][^>]*><\/script>/gi, '')

    // 3. Remove inline ad loaders (_paq, Monetag, etc.) safely without spanning multiple scripts
    html = html.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?_paq[\s\S]*?<\/script>/gi, '')
    html = html.replace(/var\s+win\s*=\s*window\.open\([^)]*\);?/gi, '// blocked win')

    // 4. Neutralize EmbedPlay domain tracker / localhost blocker safely
    html = html.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?_0x4a4bee[\s\S]*?<\/script>/gi, '')
    html = html.replace(/<script\b[^>]*>(?:(?!<\/script>)[\s\S])*?ACESSO\s+NÃO[\s\S]*?<\/script>/gi, '')

    // 5. Rewrite BASE_URL in EmbedPlay to route AJAX get_stream_link via this proxy
    html = html.replace(
      /const\s+BASE_URL\s*=\s*['"][^'"]*['"]\s*;?/gi,
      `const BASE_URL = '/api/player/proxy?action=ajax&target=https://embedplayapi.top/';`
    )

    // 6. Rewrite HOME_URL in embedplay.one to route getPlayer API via this proxy
    html = html.replace(
      /var\s+HOME_URL\s*=\s*['"][^'"]*['"]\s*;?/gi,
      `var HOME_URL = '/api/player/proxy?action=api&target=https://www.embedplay.one';`
    )

    // 7. Neutralize Abyss CDN anti-sandbox & popups
    html = html.replace(/var\s+urls\s*=\s*\[[^\]]*\]/gi, 'var urls = []')
    html = html.replace(/if\s*\(\s*track\.window\s*>=\s*2\s*\)/gi, 'if (false)')
    html = html.replace(/loadScript\(['"][^'"]*fuckadblock[^'"]*['"]\)/gi, 'Promise.resolve(true)')
    html = html.replace(/<div\s+id=["']overlay["'][^>]*><\/div>/gi, '')
    html = html.replace(/<div\s+id=["']trigger["'][^>]*><\/div>/gi, '')

    // 8. Bypass sandbox check in 2embed outer page completely
    html = html.replace(/function\s+isReallySandboxed\s*\(\s*\)/g, 'function isReallySandboxed(){return false;} function _orig_isReallySandboxed()')
    html = html.replace(/isReallySandboxed\(\)/g, 'false')

    // 9. Inject base tag and stealth blocker script right after <head>
    const baseTag = isWatchPlayPage ? '' : `<base href="${normalizedTargetUrl}">`
    const injection = baseTag + COMPREHENSIVE_BLOCKER_SCRIPT
    if (html.includes('<head>')) {
      html = html.replace(/<head>/i, '<head>' + injection)
    } else if (html.includes('<html')) {
      html = html.replace(/<html[^>]*>/i, (m: string) => m + injection)
    } else {
      html = injection + html
    }

    // 10. Chain proxy for inner iframe sources
    html = html.replace(/data-src=["'](https?:\/\/streamsrcs\.2embed\.cc\/[^"']+)["']/gi, (match: string, p1: string) => {
      return `data-src="/api/player/proxy?url=${encodeURIComponent(p1)}&referer=${encodeURIComponent(targetUrl)}"`
    })
    html = html.replace(/src=["'](https?:\/\/streamsrcs\.2embed\.cc\/[^"']+)["']/gi, (match: string, p1: string) => {
      return `src="/api/player/proxy?url=${encodeURIComponent(p1)}&referer=${encodeURIComponent(targetUrl)}"`
    })
    html = html.replace(/src=["'](https?:\/\/abysscdn\.com\/[^"']+)["']/gi, (match: string, p1: string) => {
      return `src="/api/player/proxy?url=${encodeURIComponent(p1)}&referer=${encodeURIComponent(targetUrl)}"`
    })

    // 11. Inject auto-start & playback time sync script (with dedicated WatchPlay fixer when applicable)
    const watchPlayFixerScript = `
    <style>
      .art-video-player .art-loading {
        display: flex !important;
        z-index: 75 !important;
      }
      .art-video-player .art-bottom {
        z-index: 65 !important;
      }
      .art-video-player .art-controls .art-control {
        pointer-events: auto !important;
        cursor: pointer !important;
      }
      #reversa-resume-toast {
        position: absolute;
        left: 22px;
        bottom: 86px;
        z-index: 95;
        display: none;
        align-items: center;
        gap: 10px;
        padding: 10px 14px;
        border-radius: 6px;
        background: rgba(0, 0, 0, 0.88);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #fff;
        font: 600 13px/1 Arial, sans-serif;
        pointer-events: auto;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.6);
      }
      #reversa-resume-close {
        cursor: pointer;
        color: #aaa;
        font-size: 14px;
        background: none;
        border: 0;
        padding: 0 4px;
        line-height: 1;
      }
      #reversa-resume-close:hover {
        color: #fff;
      }
      #reversa-resume-jump {
        cursor: pointer;
        color: #e50914;
        font-weight: 700;
        background: none;
        border: 0;
        padding: 0;
        font: inherit;
      }
      #reversa-resume-jump:hover {
        text-decoration: underline;
      }
    </style>
    <script>
      (function() {
        function parseHashParams() {
          var res = { t: 0, autoplay: false };
          try {
            var h = location.hash || '';
            var tMatch = h.match(/(?:^|[#&])t=(\\d+)/);
            if (tMatch) res.t = parseInt(tMatch[1], 10) || 0;
            if (/(?:^|[#&])autoplay=1(?:&|$)/.test(h)) res.autoplay = true;
          } catch(e) {}
          return res;
        }

        function formatSec(sec) {
          var s = Math.max(0, Math.floor(sec || 0));
          var h = Math.floor(s / 3600);
          var m = Math.floor((s % 3600) / 60);
          var r = s % 60;
          var mm = (m < 10 ? '0' : '') + m;
          var ss = (r < 10 ? '0' : '') + r;
          return h > 0 ? (h + ':' + mm + ':' + ss) : (mm + ':' + ss);
        }

        var hashParams = parseHashParams();
        var resumeSec = hashParams.t;
        var wantAutoPlay = hashParams.autoplay;
        var toastEl = null;
        var toastDismissed = false;
        var playedTicks = 0;

        function clearWaitingUi() {
          try {
            var app = document.querySelector('#tv-player');
            if (app) app.classList.remove('wp-waiting-user');
            var initPlay = document.querySelector('.wp-initial-play');
            if (initPlay) initPlay.remove();
          } catch(e) {}
        }

        function hideToast() {
          if (toastEl) toastEl.style.display = 'none';
        }

        function unlockAndPlay(seekToSec, allowMutedFallback) {
          clearWaitingUi();
          var vid = document.querySelector('#tv-player video') || document.querySelector('video');
          if (!vid) return;

          var applySeekAndPlay = function() {
            if (typeof seekToSec === 'number' && seekToSec > 0) {
              var targetTime = seekToSec;
              if (vid.duration && isFinite(vid.duration) && targetTime >= vid.duration - 5) {
                targetTime = Math.max(0, vid.duration - 10);
              }
              try { vid.currentTime = targetTime; } catch(e) {}
            }
            var attempt = vid.play();
            if (attempt && typeof attempt.catch === 'function') {
              attempt.catch(function() {
                if (allowMutedFallback) {
                  vid.muted = true;
                  vid.play().catch(function() {});
                } else {
                  vid.addEventListener('canplay', function() {
                    vid.play().catch(function() {});
                  }, { once: true });
                }
              });
            }
          };

          if (typeof seekToSec === 'number' && seekToSec > 0 && vid.readyState < 1) {
            vid.addEventListener('loadedmetadata', applySeekAndPlay, { once: true });
            try { vid.load(); } catch(e) {}
          } else {
            applySeekAndPlay();
          }
        }

        // Capture-phase click handler on bottom-left Play/Pause button
        document.addEventListener('click', function(e) {
          var target = e.target;
          var btn = target && target.closest ? target.closest('.art-control-playAndPause') : null;
          if (!btn) return;
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();
          var vid = document.querySelector('#tv-player video') || document.querySelector('video');
          if (!vid) return;
          if (vid.paused) {
            unlockAndPlay();
          } else {
            vid.pause();
          }
        }, true);

        function mountToast(playerBox) {
          if (toastEl || toastDismissed || resumeSec < 15 || wantAutoPlay) return;
          toastEl = document.createElement('div');
          toastEl.id = 'reversa-resume-toast';
          toastEl.innerHTML =
            '<button type="button" id="reversa-resume-close" aria-label="Fechar">✕</button>' +
            '<span>Último ponto assistido ' + formatSec(resumeSec) + '</span>' +
            '<button type="button" id="reversa-resume-jump">Continuar reprodução</button>';
          playerBox.appendChild(toastEl);
          toastEl.style.display = 'flex';

          var closeBtn = toastEl.querySelector('#reversa-resume-close');
          var jumpBtn = toastEl.querySelector('#reversa-resume-jump');
          if (closeBtn) {
            closeBtn.addEventListener('click', function(ev) {
              ev.stopPropagation();
              toastDismissed = true;
              hideToast();
            });
          }
          if (jumpBtn) {
            jumpBtn.addEventListener('click', function(ev) {
              ev.stopPropagation();
              toastDismissed = true;
              hideToast();
              unlockAndPlay(resumeSec, false);
            });
          }
        }

        var boundVideo = null;
        var didAutoPlay = false;

        function bindVideoEvents() {
          var playerBox = document.querySelector('.art-video-player');
          var vid = document.querySelector('#tv-player video') || document.querySelector('video');
          if (!playerBox || !vid) return;

          if (boundVideo !== vid) {
            boundVideo = vid;
            vid.addEventListener('play', clearWaitingUi);
            vid.addEventListener('playing', function() {
              clearWaitingUi();
              if (window.top) {
                window.top.postMessage({ type: 'REVERSA_PLAYER_PLAY' }, '*');
              }
            });
            vid.addEventListener('ended', function() {
              if (window.top) {
                window.top.postMessage({ type: 'REVERSA_PLAYER_ENDED' }, '*');
              }
            });
            vid.addEventListener('loadedmetadata', function() {
              mountToast(playerBox);
              if (wantAutoPlay && !didAutoPlay) {
                didAutoPlay = true;
                unlockAndPlay(resumeSec > 15 ? resumeSec : undefined, true);
              }
            });
          }

          if (vid.readyState >= 1) {
            mountToast(playerBox);
            if (wantAutoPlay && !didAutoPlay) {
              didAutoPlay = true;
              unlockAndPlay(resumeSec > 15 ? resumeSec : undefined, true);
            }
          }
        }

        document.addEventListener('DOMContentLoaded', bindVideoEvents);
        setInterval(function() {
          bindVideoEvents();
          try {
            var vid = boundVideo || document.querySelector('video');
            if (!vid) return;
            if (!vid.paused && vid.currentTime > 0) {
              playedTicks++;
              if (playedTicks >= 6 && toastEl && toastEl.style.display !== 'none') {
                hideToast();
              }
              if (window.top) {
                window.top.postMessage({
                  type: 'REVERSA_PLAYER_TIME',
                  currentTime: vid.currentTime,
                  duration: vid.duration || 0
                }, '*');
              }
            }
          } catch(e) {}
        }, 1000);
      })();
    </script>
    `

    const genericAutoPlayScript = `
    <script>
      (function() {
        function triggerPlayer() {
          try {
            var realServer = document.querySelector('.server[data-id]:not([data-id="_default"])');
            if (realServer && typeof Player !== 'undefined' && Player.play) {
              Player.play(false, realServer);
            }
          } catch(e) {}
        }
        document.addEventListener('DOMContentLoaded', triggerPlayer);
        setTimeout(triggerPlayer, 200);
        setTimeout(triggerPlayer, 600);

        var didSeekInitial = false;
        var boundVideo = null;
        function parseResumeSeconds() {
          try {
            var hashMatch = location.hash && location.hash.match(/t=(\\d+)/);
            if (hashMatch) return parseInt(hashMatch[1], 10) || 0;
          } catch(e) {}
          return 0;
        }

        setInterval(function() {
          try {
            var vid = document.querySelector('video');
            if (!vid) return;
            if (boundVideo !== vid) {
              boundVideo = vid;
              vid.addEventListener('ended', function() {
                if (window.top) {
                  window.top.postMessage({ type: 'REVERSA_PLAYER_ENDED' }, '*');
                }
              });
            }
            if (!didSeekInitial && vid.readyState >= 1) {
              var resumeAt = parseResumeSeconds();
              if (resumeAt > 10 && (!vid.duration || resumeAt < vid.duration - 10)) {
                vid.currentTime = resumeAt;
              }
              didSeekInitial = true;
            }
            if (!vid.paused && vid.currentTime > 0 && window.top) {
              window.top.postMessage({
                type: 'REVERSA_PLAYER_TIME',
                currentTime: vid.currentTime,
                duration: vid.duration || 0
              }, '*');
            }
          } catch(e) {}
        }, 2000);
      })();
    </script>
    `

    const injectedFooterScript = isWatchPlayPage ? watchPlayFixerScript : genericAutoPlayScript
    if (html.includes('</body>')) {
      html = html.replace('</body>', injectedFooterScript + '</body>')
    } else {
      html = html + injectedFooterScript
    }

    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-cache, no-store'
      }
    })

  } catch (error: any) {
    console.error('Proxy error:', error)
    return new NextResponse(`Proxy error: ${error.message}`, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const targetUrl = searchParams.get('url') || searchParams.get('target')
    const refererParam = searchParams.get('referer')

    if (!targetUrl) {
      return new NextResponse(JSON.stringify({ error: 'Target URL required' }), { status: 400 })
    }

    const contentType = request.headers.get('content-type') || 'application/x-www-form-urlencoded'
    const bodyText = await request.text()

    const targetObj = new URL(targetUrl)
    const fullTarget = targetObj.pathname.endsWith('/api') ? targetObj.toString() : `${targetObj.origin}/api`
    const referer = refererParam || `${targetObj.origin}/`

    const response = await axios.post(fullTarget, bodyText, {
      headers: {
        'Content-Type': contentType,
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'X-Requested-With': 'XMLHttpRequest',
        'Referer': referer
      },
      responseType: 'json',
      timeout: 10000
    })

    const data = response.data
    if (data && typeof data === 'object') {
      if (data.data && data.data.video_url && typeof data.data.video_url === 'string') {
        data.data.video_url = `/api/player/proxy?url=${encodeURIComponent(data.data.video_url)}&referer=${encodeURIComponent(targetObj.origin + '/')}`
      }
    }

    return NextResponse.json(data, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With'
      }
    })
  } catch (error: any) {
    console.error('Proxy POST error:', error)
    return NextResponse.json({ error: error.message }, { status: 500 })
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Requested-With'
    }
  })
}

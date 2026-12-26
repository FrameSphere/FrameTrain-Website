const createNextIntlPlugin = require('next-intl/plugin')
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  
  // Image optimization for better performance (SEO signal)
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  // Compression
  compress: true,

  // Generate ETags for better caching
  generateEtags: true,

  // PoweredBy header removal (security)
  poweredByHeader: false,

  // Production source maps (optional - can slow down builds)
  productionBrowserSourceMaps: false,

  // SEO and performance headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          },
          // Preconnect for faster loading
          {
            key: 'Link',
            value: '<https://fonts.googleapis.com>; rel=preconnect, <https://fonts.gstatic.com>; rel=preconnect'
          },
        ],
      },
      // CORS for Library API (accessed from Tauri desktop app)
      {
        source: '/api/library/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin',  value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
        ],
      },
      // CORS for Admin API (accessed from framespheremanager.pages.dev)
      {
        source: '/api/library/admin/:path*',
        headers: [
          { key: 'Access-Control-Allow-Origin',  value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type, X-Admin-Token' },
          { key: 'Access-Control-Max-Age',       value: '86400' },
        ],
      },
      // Cache static assets for 1 year
      {
        source: '/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable'
          },
        ],
      },
      // Cache images for 30 days
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=2592000, must-revalidate'
          },
        ],
      },
    ]
  },

  // Redirects for SEO (if needed for old URLs)
  async redirects() {
    return [
      // Kurzlink fuer Videos, Bios und Posts. Ziel wie CLAUDE_DIRECTORY_URL
      // (src/lib/mcp/links.ts); nicht permanent, damit es aenderbar bleibt.
      { source: '/:locale(de|en)?/claude', destination: 'https://claude.ai/directory/connectors/frametrain', permanent: false },
      // Example: redirect old paths to new ones
      // {
      //   source: '/old-guide',
      //   destination: '/guides/new-guide',
      //   permanent: true, // 301 redirect for SEO
      // },
    ]
  },

  // Rewrites (keep URLs clean, don't expose backend structure)
  async rewrites() {
    return {
      beforeFiles: [
        // OAuth-Discovery fuer KI-Verbindungen (MCP): RFC 9728 / RFC 8414.
        // Auch die pfadbezogene Variante /.well-known/oauth-protected-resource/api/mcp.
        { source: '/.well-known/oauth-protected-resource', destination: '/api/oauth/metadata/protected-resource' },
        { source: '/.well-known/oauth-protected-resource/:path*', destination: '/api/oauth/metadata/protected-resource' },
        { source: '/.well-known/oauth-authorization-server', destination: '/api/oauth/metadata/authorization-server' },
        { source: '/.well-known/oauth-authorization-server/:path*', destination: '/api/oauth/metadata/authorization-server' },
        // Domain-Verifizierung fuer die ChatGPT-App (Token aus OPENAI_APPS_CHALLENGE_TOKEN)
        { source: '/.well-known/openai-apps-challenge', destination: '/api/oauth/metadata/openai-challenge' },
        // NOTE: sitemap.xml is handled automatically by Next.js App Router (src/app/sitemap.ts)
        // Do NOT add a rewrite for /sitemap.xml here — it would override Next.js's built-in handler
      ],
    }
  },

  // Experimental features
  experimental: {
    serverActions: {
      bodySizeLimit: '2mb',
    },
    // Optimized package imports
    optimizePackageImports: ['lucide-react', '@radix-ui/react-icons'],
  },

  // Environment variables
  env: {
    DATABASE_URL: process.env.DATABASE_URL,
    JWT_SECRET: process.env.JWT_SECRET,
    STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
    STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
  },

  // Logging for build insights
  logging: {
    fetches: {
      fullUrl: true,
    },
  },
}

module.exports = withNextIntl(nextConfig)

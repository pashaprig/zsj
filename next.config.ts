import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** Admin area responses: never cached, never framed, never indexed (admin-login sad.md §8). */
const ADMIN_HEADERS = [
  { key: 'Cache-Control', value: 'no-store' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
  { key: 'X-Robots-Tag', value: 'noindex' },
];

const nextConfig: NextConfig = {
  output: 'standalone',
  async headers() {
    return [
      { source: '/admin', headers: ADMIN_HEADERS },
      { source: '/admin/:path*', headers: ADMIN_HEADERS },
    ];
  },
};

export default withNextIntl(nextConfig);

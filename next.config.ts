import type { NextConfig } from 'next';
const nextConfig: NextConfig = {
  // lets a second, isolated build (e.g. the QA demo workspace) live next to the normal one without overwriting it
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        destination: `${process.env.BACKEND_URL || 'https://rent-a-car-server-production-fc17.up.railway.app'}/api/v1/:path*`
      }
    ];
  }
};
export default nextConfig;

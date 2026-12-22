import type { NextConfig } from 'next';
// Development should never silently proxy local forms to the deployed service.
const defaultBackend = process.env.NODE_ENV === 'development'
  ? 'http://127.0.0.1:8000'
  : 'https://rent-a-car-server-production-fc17.up.railway.app';
const backend = (process.env.BACKEND_URL?.trim() || defaultBackend)
  .replace(/\/+$/, '')
  .replace(/\/api\/v1$/, '');

const nextConfig: NextConfig = {
  allowedDevOrigins: ['localhost', '127.0.0.1'],
  // lets a second, isolated build (e.g. the QA demo workspace) live next to the normal one without overwriting it
  distDir: process.env.NEXT_DIST_DIR || '.next',
  async rewrites() {
    return [
      {
        source: '/backend/:path*',
        destination: `${backend}/api/v1/:path*`
      }
    ];
  }
};
export default nextConfig;

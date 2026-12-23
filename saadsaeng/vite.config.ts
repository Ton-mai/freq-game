import basicSsl from '@vitejs/plugin-basic-ssl';
import { defineConfig } from 'vitest/config';

export default defineConfig(({ mode }) => ({
  // path แบบสัมพัทธ์ ใช้ได้ทั้ง localhost และ https://<user>.github.io/<repo>/saadsaeng/
  base: './',
  // กล้องบนมือถือต้องใช้ HTTPS: `npm run phone` เปิดใบรับรองแบบ self-signed
  plugins: mode === 'phone' ? [basicSsl()] : [],
  worker: { format: 'es' as const },
  build: { target: 'es2022' },
  preview: { allowedHosts: ['.trycloudflare.com'] },
  test: { include: ['src/**/*.test.ts'] },
}));

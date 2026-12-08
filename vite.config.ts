import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * 로컬 개발(npm run dev)에서도 개선 요청 보내기를 시험할 수 있게 /api/contact 를 붙인다.
 * 배포에서는 Vercel 이 api/contact.js 를 서버 함수로 돌리므로 이 장치는 쓰이지 않는다.
 * 값(RESEND_API_KEY·CONTACT_TO)은 .env.local 에 둔다 — git 에 올라가지 않는다(*.local).
 */
// node 타입 묶음 없이 쓰려고 process 를 직접 꺼낸다
const proc = (globalThis as unknown as { process: { env: Record<string, string | undefined>; cwd(): string } }).process

function devContactApi(): Plugin {
  return {
    name: 'dev-contact-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, proc.cwd(), '')
      for (const k of ['RESEND_API_KEY', 'CONTACT_TO', 'CONTACT_FROM']) if (env[k]) proc.env[k] = env[k]
      server.middlewares.use('/api/contact', async (req, res) => {
        const raw = await new Promise<string>((ok) => {
          let b = ''
          const stream = req as unknown as { on(ev: string, cb: (chunk?: unknown) => void): void }
          stream.on('data', (c) => (b += String(c)))
          stream.on('end', () => ok(b))
        })
        const { default: handler } = await server.ssrLoadModule('/api/contact.js')
        const vreq = Object.assign(req, { body: raw })
        const vres = Object.assign(res, {
          status(code: number) {
            res.statusCode = code
            return vres
          },
          json(body: unknown) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8')
            res.end(JSON.stringify(body))
          },
        })
        await handler(vreq, vres)
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), devContactApi()],
  server: { port: 5210, strictPort: false },
  // 3D 묶음(three)은 지연 로딩이라 첫 화면과 무관
  build: { chunkSizeWarningLimit: 1100 },
})

import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { rateLimit } from 'express-rate-limit'
import { openCatalogue } from './database.js'
import { InputError, validateProduct } from './product.js'

const root = fileURLToPath(new URL('.', import.meta.url))
const publicDir = resolve(root, 'public')
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 3000)
const onRender = process.env.RENDER === 'true'
const localEditing = host === '127.0.0.1' && process.env.NODE_ENV !== 'production' && !onRender

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a whole number from 1 to 65535.')
}
const products = openCatalogue()
const app = express()
const localHosts = new Set(['127.0.0.1', 'localhost'].map(name => new URL(`http://${name}:${port}`).host))
const pagePolicy = "default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"

function productId(value) {
  const id = Number(value)
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(id)) {
    throw new InputError('Use a positive whole number as the product ID.')
  }
  return id
}

function canEditProducts(req) {
  const requestHost = req.get('host')
  const origin = req.get('origin')
  return localEditing && req.socket.remoteAddress === '127.0.0.1' &&
    localHosts.has(requestHost) && (!origin || origin === `http://${requestHost}`) &&
    !req.get('forwarded') && !req.get('x-forwarded-for') && !req.get('x-forwarded-host')
}

function requireLocalEditor(req, res, next) {
  if (!canEditProducts(req)) {
    return res.status(403).json({ error: 'Product editing is available only on the local shop.' })
  }
  next()
}

function requireJson(req, res, next) {
  if (!req.is('application/json')) {
    return res.status(415).json({ error: 'Send the product as application/json.' })
  }
  next()
}

app.disable('x-powered-by')
if (onRender) app.set('trust proxy', 1)
app.use((req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff')
  next()
})

app.use('/api', (req, res, next) => {
  const start = performance.now()
  res.set('Cache-Control', 'no-store')
  res.once('finish', () => {
    const route = req.route?.path ?? '/api/*'
    const elapsed = Math.round(performance.now() - start)
    console.log(`[${new Date().toISOString()}] ${req.method} ${route} ${res.statusCode} ${elapsed}ms`)
  })
  next()
})
app.use('/api', rateLimit({
  windowMs: 60_000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Wait a minute, then try again.' },
}))

app.get('/api/products', (req, res) => {
  if (canEditProducts(req)) res.set('X-Product-Editing', 'enabled')
  res.json(products.list.all())
})
app.get('/api/products/:id', (req, res) => {
  const product = products.find.get(productId(req.params.id))
  if (!product) return res.status(404).json({ error: 'Product not found.' })
  res.json(product)
})

const readJson = express.json({ limit: '8kb', inflate: false })
app.post('/api/products', requireLocalEditor, requireJson, readJson, (req, res) => {
  const product = products.create.get(validateProduct(req.body))
  res.location(`/api/products/${product.id}`).status(201).json(product)
})
app.patch('/api/products/:id', requireLocalEditor, requireJson, readJson, (req, res) => {
  const existing = products.find.get(productId(req.params.id))
  if (!existing) return res.status(404).json({ error: 'Product not found.' })
  res.json(products.update.get(validateProduct(req.body, existing)))
})
app.delete('/api/products/:id', requireLocalEditor, (req, res) => {
  const { changes } = products.delete.run(productId(req.params.id))
  if (!changes) return res.status(404).json({ error: 'Product not found.' })
  res.sendStatus(204)
})
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found.' })
})

app.use(express.static(publicDir, {
  setHeaders(res, path) {
    if (path.toLowerCase() === resolve(publicDir, 'shop.html').toLowerCase()) {
      res.setHeader('Content-Security-Policy', pagePolicy)
    }
  },
}))

app.use((error, req, res, next) => {
  if (res.headersSent) return next(error)
  if (error instanceof InputError) {
    return res.status(400).json({ error: error.message })
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'The request contains invalid JSON.' })
  }
  if (error.status === 413 || error.status === 415) {
    return res.status(error.status).json({ error: 'The request body is too large or uses an unsupported format.' })
  }
  if (error.status === 400 || error.status === 404) {
    return res.status(error.status).json({ error: 'The requested URL is invalid or unavailable.' })
  }
  console.error('Request failed:', error.message)
  res.status(500).json({ error: 'The server could not complete that request.' })
})

app.listen(port, host, error => {
  if (error) throw error
  console.log(`Shop: http://${host}:${port}/shop.html`)
})

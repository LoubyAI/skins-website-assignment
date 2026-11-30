import { lstatSync, mkdirSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))
const publicDir = resolve(root, 'public')

const columns = `
  id, name, category, description, price_pence AS pricePence,
  stock, image_path AS imagePath, image_alt AS imageAlt
`
const insertProduct = `
  INSERT INTO products (name, category, description, price_pence, stock, image_path, image_alt)
  VALUES ($name, $category, $description, $pricePence, $stock, $imagePath, $imageAlt)
`

function requirePrivatePath(publicPath, filename) {
  const fromPublic = relative(publicPath, filename)
  if (!isAbsolute(fromPublic) && !fromPublic.startsWith(`..${sep}`)) {
    throw new Error('Choose a database path outside the public folder.')
  }
}

function cataloguePath() {
  const configuredPath = process.env.DB_PATH?.trim()
  if ((process.env.NODE_ENV === 'production' || process.env.RENDER === 'true') && !configuredPath) {
    throw new Error('Set DB_PATH to the SQLite file on your persistent disk before starting production.')
  }
  const filename = resolve(configuredPath || resolve(root, 'data', 'skins.sqlite'))
  requirePrivatePath(publicDir, filename)
  mkdirSync(dirname(filename), { recursive: true })
  const actualPath = lstatSync(filename, { throwIfNoEntry: false })
    ? realpathSync(filename)
    : resolve(realpathSync(dirname(filename)), basename(filename))
  requirePrivatePath(realpathSync(publicDir), actualPath)
  return actualPath
}

export function openCatalogue() {
  const filename = cataloguePath()
  const db = new DatabaseSync(filename)
  db.exec('PRAGMA busy_timeout = 5000')

  // Set up the catalogue once per database file.
  db.exec('BEGIN IMMEDIATE')
  try {
    const { user_version: schemaVersion } = db.prepare('PRAGMA user_version').get()
    if (schemaVersion === 0) {
      db.exec(`
        CREATE TABLE products (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
          category TEXT NOT NULL CHECK (category IN ('Serum', 'Cleanser', 'Cream', 'Lotion')),
          description TEXT NOT NULL CHECK (length(description) BETWEEN 1 AND 500),
          price_pence INTEGER NOT NULL CHECK (price_pence BETWEEN 0 AND 99999999),
          stock INTEGER NOT NULL CHECK (stock BETWEEN 0 AND 999999),
          image_path TEXT NOT NULL,
          image_alt TEXT NOT NULL CHECK (length(image_alt) BETWEEN 1 AND 120)
        ) STRICT
      `)
      db.exec('PRAGMA user_version = 1')
    } else if (schemaVersion !== 1) {
      throw new Error(`Unsupported catalogue schema version ${schemaVersion}.`)
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    db.close()
    throw error
  }

  return {
    list: db.prepare(`SELECT ${columns} FROM products ORDER BY id`),
    find: db.prepare(`SELECT ${columns} FROM products WHERE id = ?`),
    create: db.prepare(`${insertProduct} RETURNING ${columns}`),
    update: db.prepare(`
      UPDATE products
      SET name = $name, category = $category, description = $description,
        price_pence = $pricePence, stock = $stock, image_path = $imagePath, image_alt = $imageAlt
      WHERE id = $id RETURNING ${columns}
    `),
    delete: db.prepare('DELETE FROM products WHERE id = ?'),
    importProducts(rows) {
      db.exec('BEGIN IMMEDIATE')
      try {
        if (db.prepare('SELECT 1 FROM products LIMIT 1').get()) {
          throw new Error('The destination already has products. The import left them as they were.')
        }
        const insert = db.prepare(insertProduct)
        for (const product of rows) insert.run(product)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close: () => db.close(),
  }
}

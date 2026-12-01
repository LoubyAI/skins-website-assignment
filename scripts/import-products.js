import { readFileSync } from 'node:fs'
import { openCatalogue } from '../database.js'
import { validateProduct } from '../product.js'

try {
  const source = process.argv[2] || 0
  const input = JSON.parse(readFileSync(source, 'utf8'))
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error('Provide a JSON list containing at least one product.')
  }
  const products = input.map((record, index) => {
    try {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error('Expected a product object.')
      }
      // SQLite assigns a new ID at the destination.
      const { id, ...fields } = record
      return validateProduct(fields)
    } catch (error) {
      throw new Error(`Product ${index + 1}. ${error.message}`)
    }
  })
  const catalogue = openCatalogue()
  try {
    catalogue.importProducts(products)
    console.log(`Imported ${products.length} product(s) into the catalogue.`)
  } finally {
    catalogue.close()
  }
} catch (error) {
  console.error(`Import failed. ${error.message}`)
  process.exitCode = 1
}

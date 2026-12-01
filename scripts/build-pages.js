import { cp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { validateProduct } from '../product.js'

const output = process.argv[2]
if (!output) throw new Error('Provide an output folder for the GitHub Pages files.')
const destination = resolve(output)

const exported = JSON.parse(await readFile(new URL('../catalogue.json', import.meta.url), 'utf8'))
const products = exported.map(record => {
  const product = validateProduct(record)
  return { ...product, imagePath: '.' + product.imagePath }
})

await cp(new URL('../public/', import.meta.url), destination, { recursive: true })

const shopPath = join(destination, 'shop.html')
const shop = await readFile(shopPath, 'utf8')
const body = '<body class="store-page">'
const toolbar = '<div class="catalogue-toolbar">'
if (!shop.includes(body) || !shop.includes(toolbar)) {
  throw new Error('Could not configure the GitHub Pages copy of the shop.')
}

const pagesShop = shop
  .replace(body, '<body class="store-page" data-catalogue-url="./catalogue.json">')
  .replace(toolbar, '<p class="store-status">GitHub Pages shows a copy of the saved product list. <a href="./backend-report.html">View the database report</a>.</p>\n      ' + toolbar)

await writeFile(shopPath, pagesShop)
await writeFile(join(destination, 'catalogue.json'), JSON.stringify(products, null, 2) + '\n')

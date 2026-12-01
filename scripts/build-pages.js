import { cp, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { validateProduct } from '../product.js'

const output = process.argv[2]
if (!output) throw new Error('Provide an output folder for the GitHub Pages files.')
const destination = resolve(output)
const storefront = join(destination, 'skins')

const exported = JSON.parse(await readFile(new URL('../catalogue.json', import.meta.url), 'utf8'))
const products = exported.map(record => {
  const product = validateProduct(record)
  return { ...product, imagePath: '.' + product.imagePath }
})

await cp(new URL('../public/', import.meta.url), storefront, { recursive: true })

const shopPath = join(storefront, 'shop.html')
const shop = await readFile(shopPath, 'utf8')
const body = '<body class="store-page">'
const toolbar = '<div class="catalogue-toolbar">'
if (!shop.includes(body) || !shop.includes(toolbar)) {
  throw new Error('Could not configure the GitHub Pages copy of the shop.')
}

const pagesShop = shop
  .replace(body, '<body class="store-page" data-catalogue-url="./catalogue.json">')
  .replace(toolbar, '<p class="store-status">GitHub Pages shows a copy of the saved product list. <a href="../">View the database report</a>.</p>\n      ' + toolbar)

await writeFile(shopPath, pagesShop)
await writeFile(join(storefront, 'catalogue.json'), JSON.stringify(products, null, 2) + '\n')

const report = await readFile(join(storefront, 'backend-report.html'), 'utf8')
const frontPage = report
  .replace('href="./index.html"', 'href="./skins/"')
  .replace('href="./shop.html"', 'href="./skins/shop.html"')
  .replace('src="./img/na.png"', 'src="./skins/img/na.png"')
  .replace('href="./shop.js"', 'href="./skins/shop.js"')

await writeFile(join(destination, 'index.html'), frontPage)
await writeFile(join(destination, 'backend-report.html'), frontPage)
await writeFile(join(destination, 'shop.html'), `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta http-equiv="refresh" content="0;url=./skins/shop.html">
  <title>Skins shop</title>
</head>
<body>
  <a href="./skins/shop.html">Open the Skins shop</a>
</body>
</html>
`)

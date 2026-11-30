const category = document.querySelector('#category')
const grid = document.querySelector('#product-grid')
const catalogueStatus = document.querySelector('#catalogue-status')
const template = document.querySelector('#product-card')
const editor = document.querySelector('#product-editor')
const picker = document.querySelector('#product-choice')
const form = document.querySelector('#product-form')
const fields = form.querySelector('fieldset')
const save = form.querySelector('[type="submit"]')
const remove = document.querySelector('#delete-product')
const editorStatus = document.querySelector('#editor-status')
const api = '/api/products'
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
let products = []

function showProducts() {
  const matching = products.filter(product => !category.value || product.category === category.value)
  if (products.length === 0) {
    catalogueStatus.textContent = 'No products yet.'
  } else {
    catalogueStatus.textContent = matching.length === 0 ? 'No products in this category.' : ''
  }

  const cards = matching.map(product => {
    const card = template.content.cloneNode(true)
    const image = card.querySelector('img')
    image.src = product.imagePath
    image.alt = product.imageAlt
    card.querySelector('.store-category').textContent = product.category
    card.querySelector('h2').textContent = product.name
    card.querySelector('.store-description').textContent = product.description
    card.querySelector('.store-price').textContent = pounds.format(product.pricePence / 100)
    card.querySelector('.store-stock').textContent = product.stock > 0 ? 'In stock' : 'Out of stock'
    return card
  })
  grid.replaceChildren(...cards)
}

async function loadProducts() {
  try {
    const response = await fetch(api)
    if (response.status === 429) {
      catalogueStatus.textContent = (await response.json()).error
      return
    }
    if (!response.ok) throw new Error('The catalogue request failed.')
    products = await response.json()
    showProducts()
    category.disabled = false
    if (response.headers.get('X-Product-Editing') === 'enabled') {
      editor.hidden = false
      showChoices()
      setBusy(false)
    }
  } catch {
    catalogueStatus.textContent = 'Products could not load. Refresh the page to try again.'
  }
}

async function saveProduct(method, id, data) {
  const url = id ? `${api}/${id}` : api
  const options = { method }
  if (data) {
    options.headers = { 'Content-Type': 'application/json' }
    options.body = JSON.stringify(data)
  }
  const response = await fetch(url, options)
  if (response.status === 204) return
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Could not complete the request.')
  return result
}

function showForm() {
  form.reset()
  const product = products.find(item => String(item.id) === picker.value)
  if (product) {
    for (const field of ['name', 'category', 'description', 'stock', 'imagePath', 'imageAlt']) {
      form.elements.namedItem(field).value = product[field]
    }
    form.elements.namedItem('price').value = (product.pricePence / 100).toFixed(2)
  }
  save.textContent = product ? 'Save changes' : 'Add product'
  remove.hidden = !product
}

function showChoices(selectedId = '') {
  const choices = products.map(product => new Option(`${product.name} (#${product.id})`, product.id))
  picker.replaceChildren(new Option('New product', ''), ...choices)
  picker.value = String(selectedId)
  showForm()
}

function setBusy(busy) {
  picker.disabled = busy
  fields.disabled = busy
}

category.addEventListener('change', showProducts)
picker.addEventListener('change', () => {
  showForm()
  editorStatus.textContent = ''
})

form.addEventListener('submit', async event => {
  event.preventDefault()
  const id = picker.value
  const { price, stock, ...fieldsToSave } = Object.fromEntries(new FormData(form))
  const data = { ...fieldsToSave, pricePence: Math.round(Number(price) * 100), stock: Number(stock) }

  setBusy(true)
  editorStatus.textContent = 'Saving product…'
  try {
    const product = await saveProduct(id ? 'PATCH' : 'POST', id, data)
    products = id ? products.map(item => item.id === product.id ? product : item) : [...products, product]
    if (category.value && category.value !== product.category) category.value = ''
    showChoices(product.id)
    showProducts()
    editorStatus.textContent = id ? 'Changes saved.' : 'Product added.'
  } catch (error) {
    editorStatus.textContent = error.message
  } finally {
    setBusy(false)
  }
})

remove.addEventListener('click', async () => {
  const product = products.find(item => String(item.id) === picker.value)
  if (!product || !window.confirm(`Delete “${product.name}”?`)) return

  setBusy(true)
  editorStatus.textContent = 'Deleting product…'
  try {
    await saveProduct('DELETE', product.id)
    products = products.filter(item => item.id !== product.id)
    showChoices()
    showProducts()
    editorStatus.textContent = 'Product deleted.'
  } catch (error) {
    editorStatus.textContent = error.message
  } finally {
    setBusy(false)
  }
})

loadProducts()

const categoryFilter = document.querySelector('#category-filter')
const grid = document.querySelector('#product-grid')
const catalogueMessage = document.querySelector('#catalogue-message')
const catalogueStatus = document.querySelector('#catalogue-status')
const template = document.querySelector('#product-card')
const manage = document.querySelector('#manage-products')
const firstProduct = document.querySelector('#add-first-product')
const editor = document.querySelector('#product-editor')
const picker = document.querySelector('#product-choice')
const form = document.querySelector('#product-form')
const fields = form.querySelector('fieldset')
const save = form.querySelector('[type="submit"]')
const remove = document.querySelector('#delete-product')
const editorStatus = document.querySelector('#editor-status')
const api = '/api/products'
const catalogueUrl = document.body.dataset.catalogueUrl
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
let products = []

function showProducts() {
  const category = categoryFilter.querySelector(':checked').value
  const matching = products.filter(product => !category || product.category === category)
  catalogueMessage.classList.toggle('is-empty', matching.length === 0)
  firstProduct.hidden = products.length > 0 || manage.hidden

  if (products.length === 0) {
    catalogueStatus.textContent = 'No products yet.'
  } else if (matching.length === 0) {
    catalogueStatus.textContent = 'No products in this category.'
  } else {
    catalogueStatus.textContent = `${matching.length} ${matching.length === 1 ? 'product' : 'products'}`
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
    const response = await fetch(catalogueUrl ?? api)
    if (response.status === 429) {
      catalogueStatus.textContent = (await response.json()).error
      return
    }
    if (!response.ok) throw new Error('The catalogue request failed.')
    products = await response.json()
    categoryFilter.disabled = false
    if (!catalogueUrl && response.headers.get('X-Product-Editing') === 'enabled') {
      manage.hidden = false
      showChoices()
      setBusy(false)
    }
    showProducts()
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

function setEditorOpen(open) {
  editor.hidden = !open
  manage.setAttribute('aria-expanded', String(open))
}

categoryFilter.addEventListener('change', showProducts)
manage.addEventListener('click', () => setEditorOpen(editor.hidden))
firstProduct.addEventListener('click', () => {
  setEditorOpen(true)
  form.elements.namedItem('name').focus()
})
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
    const category = categoryFilter.querySelector(':checked').value
    if (category && category !== product.category) categoryFilter.querySelector('[value=""]').checked = true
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

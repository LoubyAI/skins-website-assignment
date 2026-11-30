const categories = new Set(['Serum', 'Cleanser', 'Cream', 'Lotion'])
const productImages = new Set(['/img/serum.png', '/img/skincleanser.png', '/img/cream.png', '/img/lotion.png'])
const textLimits = { name: 100, description: 500, imageAlt: 120 }
const allowedFields = new Set([...Object.keys(textLimits), 'category', 'pricePence', 'stock', 'imagePath'])

export class InputError extends Error {}

export function validateProduct(body, existing = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).length === 0 || Object.keys(body).some(key => !allowedFields.has(key))) {
    throw new InputError('Send a product with recognised fields.')
  }

  const product = { ...existing, ...body }
  for (const [field, maxLength] of Object.entries(textLimits)) {
    const value = typeof product[field] === 'string' ? product[field].trim() : ''
    if (!value || value.length > maxLength || value.includes('\0')) {
      const label = field === 'imageAlt' ? 'Image description' : field
      throw new InputError(`Enter a ${label.toLowerCase()} of 1 to ${maxLength} characters.`)
    }
    product[field] = value
  }
  if (!categories.has(product.category)) {
    throw new InputError('Choose Serum, Cleanser, Cream or Lotion.')
  }
  if (!Number.isInteger(product.pricePence) || product.pricePence < 0 || product.pricePence > 99999999) {
    throw new InputError('Enter a price from £0 to £999,999.99.')
  }
  if (!Number.isInteger(product.stock) || product.stock < 0 || product.stock > 999999) {
    throw new InputError('Enter a whole stock quantity from 0 to 999,999.')
  }
  if (!productImages.has(product.imagePath)) {
    throw new InputError('Choose one of the existing product images.')
  }
  return product
}

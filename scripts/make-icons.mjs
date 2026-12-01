// Renders public/icon.svg to the PNG sizes phones need.
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
const p = rel => fileURLToPath(new URL(rel, import.meta.url))
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  await sharp(p('../public/icon.svg'), { density: 384 }).resize(size, size).png().toFile(p(`../public/${name}`))
}
console.log('icons done')

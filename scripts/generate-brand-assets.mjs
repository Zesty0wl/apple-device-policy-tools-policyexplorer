// Generates all brand raster assets (favicons, PWA/app icons, Apple touch
// icons and Open Graph social-share images) from the master logo
// `adpc_logo.png` (a 1024x1024 transparent shield).
//
// Outputs land in public/. Run from the project folder:
//   node scripts/generate-brand-assets.mjs
//
// favicon.ico files are assembled afterwards from the *_fav-*.png helpers
// using ImageMagick `convert` .

import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PE_ROOT = join(__dirname, '..')            // policy-explorer/
const PUBLIC = join(PE_ROOT, 'public')
const MASTER = join(PE_ROOT, 'adpc_logo.png')

const WHITE = { r: 255, g: 255, b: 255, alpha: 1 }
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 }

// Resize the shield onto a square canvas, optionally flattening onto a solid
// background with padding (used for favicons / app icons / Apple touch icons).
async function squareIcon(size, { background = WHITE, contentRatio = 0.82 } = {}) {
  const inner = Math.round(size * contentRatio)
  const logo = await sharp(MASTER)
    .resize(inner, inner, { fit: 'contain', background: TRANSPARENT })
    .toBuffer()
  return sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: logo, gravity: 'center' }])
    .png()
}

function ogSvg({ line1, line2, tag1, tag2, domain, logoB64 }) {
  // Rough pill width estimate for the domain chip (DejaVu Sans ~13px/char @24px).
  const pillW = Math.round(domain.length * 13 + 56)
  return `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0a2540"/>
      <stop offset="0.55" stop-color="#123f7e"/>
      <stop offset="1" stop-color="#1e74d6"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.27" cy="0.46" r="0.5">
      <stop offset="0" stop-color="#4f9bf2" stop-opacity="0.5"/>
      <stop offset="1" stop-color="#4f9bf2" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <ellipse cx="300" cy="300" rx="320" ry="320" fill="url(#glow)"/>
  <ellipse cx="300" cy="498" rx="150" ry="24" fill="#000000" opacity="0.20"/>
  <image x="138" y="122" width="324" height="324" href="data:image/png;base64,${logoB64}"/>
  <text x="520" y="236" font-family="DejaVu Sans, Arial, sans-serif" font-size="76" font-weight="700" fill="#ffffff" letter-spacing="-1.5">${line1}</text>
  <text x="520" y="322" font-family="DejaVu Sans, Arial, sans-serif" font-size="76" font-weight="700" fill="#ffffff" letter-spacing="-1.5">${line2}</text>
  <text x="522" y="382" font-family="DejaVu Sans, Arial, sans-serif" font-size="27" fill="#d3e6ff">${tag1}</text>
  <text x="522" y="419" font-family="DejaVu Sans, Arial, sans-serif" font-size="27" fill="#d3e6ff">${tag2}</text>
  <rect x="520" y="454" width="${pillW}" height="50" rx="25" fill="#ffffff" fill-opacity="0.14"/>
  <text x="${520 + 28}" y="486" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#a8d2ff">${domain}</text>
</svg>`
}

async function makeOg(out, opts) {
  const logoBuf = await sharp(MASTER)
    .resize(400, 400, { fit: 'contain', background: TRANSPARENT })
    .png()
    .toBuffer()
  const svg = ogSvg({ ...opts, logoB64: logoBuf.toString('base64') })
  await sharp(Buffer.from(svg)).png().toFile(out)
  console.log('  OG  ', out)
}

async function write(pipeline, out) {
  await pipeline.toFile(out)
  console.log('  icon', out)
}

async function main() {
  console.log('Generating policy-explorer assets ->', PUBLIC)
  await write(await squareIcon(32, { contentRatio: 0.9 }), join(PUBLIC, 'icon.png'))
  await write(await squareIcon(96), join(PUBLIC, 'logo-96.png'))
  await write(await squareIcon(192), join(PUBLIC, 'logo.png'))
  await write(await squareIcon(512), join(PUBLIC, 'logo-512.png'))
  await write(await squareIcon(180), join(PUBLIC, 'apple-touch-icon.png'))
  // favicon.ico source frames (assembled by ImageMagick after this script).
  await write(await squareIcon(16, { contentRatio: 0.92 }), join(PUBLIC, '_fav-16.png'))
  await write(await squareIcon(32, { contentRatio: 0.92 }), join(PUBLIC, '_fav-32.png'))
  await write(await squareIcon(48, { contentRatio: 0.92 }), join(PUBLIC, '_fav-48.png'))
  await makeOg(join(PUBLIC, 'og-image.png'), {
    line1: 'Apple Device',
    line2: 'Policy Explorer',
    tag1: 'Browse Apple MDM &amp; DDM policies across',
    tag2: 'iOS, macOS, tvOS, watchOS &amp; visionOS.',
    domain: 'appledevicepolicy.tools',
  })

  console.log('Done.')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})

import { NextRequest, NextResponse } from 'next/server'

export async function GET(request: NextRequest) {
  // Create a simple PNG image for Open Graph
  // This is a 1200x630 gradient background with white text
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#10B981;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
        </linearGradient>
      </defs>
      
      <!-- Background -->
      <rect width="1200" height="630" fill="url(#bg)"/>
      
      <!-- Logo container -->
      <rect x="540" y="120" width="120" height="120" rx="20" fill="white" opacity="0.95"/>
      
      <!-- Logo placeholder (Apple Device Policy Tools logo would go here) -->
      <text x="600" y="190" text-anchor="middle" font-family="Arial, sans-serif" font-size="48" font-weight="bold" fill="#10B981">📱</text>
      
      <!-- Main title -->
      <text x="600" y="300" text-anchor="middle" font-family="Arial, sans-serif" font-size="56" font-weight="800" fill="white">Apple Device Policy Tools</text>
      
      <!-- Subtitle -->
      <text x="600" y="340" text-anchor="middle" font-family="Arial, sans-serif" font-size="28" font-weight="400" fill="white" opacity="0.9">Explore Apple MDM and DDM Policies</text>
      
      <!-- Feature boxes -->
      <g opacity="0.9">
        <!-- MDM Policies -->
        <rect x="200" y="420" width="200" height="100" rx="12" fill="rgba(255,255,255,0.15)"/>
        <text x="300" y="450" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="600" fill="white">MDM Policies</text>
        <text x="300" y="480" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="white" opacity="0.8">Comprehensive catalog</text>
        
        <!-- All Platforms -->
        <rect x="500" y="420" width="200" height="100" rx="12" fill="rgba(255,255,255,0.15)"/>
        <text x="600" y="450" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="600" fill="white">All Platforms</text>
        <text x="600" y="480" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="white" opacity="0.8">iOS, macOS, tvOS, etc.</text>
        
        <!-- Free Explorer -->
        <rect x="800" y="420" width="200" height="100" rx="12" fill="rgba(255,255,255,0.15)"/>
        <text x="900" y="450" text-anchor="middle" font-family="Arial, sans-serif" font-size="18" font-weight="600" fill="white">Free Explorer</text>
        <text x="900" y="480" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="white" opacity="0.8">No registration required</text>
      </g>
    </svg>
  `

  return new NextResponse(svg, {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'public, max-age=31536000, immutable'
    }
  })
}

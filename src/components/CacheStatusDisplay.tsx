'use client'

import React, { useState, useEffect } from 'react'
import { BASE_PATH } from '@/lib/site'

interface CacheStatus {
  lastUpdated: string
  lastChecked: string
  policyCount: number
  updateInProgress: boolean
  version: string
}

interface CacheStats {
  total: number
  totalKeys: number
  lastUpdated: string
  lastChecked: string
}

interface CacheStatusResponse {
  status: CacheStatus
  stats: CacheStats
  message: string
}

/**
 * Compact, single-line cache summary intended for the footer.
 *
 * The previous version rendered a prominent multi-stat dashboard card in the
 * main content flow. For an IT admin the cache internals are reassurance, not
 * the point of the page, so this now reads as quiet metadata.
 */
export default function CacheStatusDisplay() {
  const [cacheInfo, setCacheInfo] = useState<CacheStatusResponse | null>(null)

  const fetchCacheStatus = async () => {
    try {
      const response = await fetch(`${BASE_PATH}/api/cache-status`)
      if (!response.ok) return
      const data = await response.json()
      setCacheInfo(data as CacheStatusResponse)
    } catch (err) {
      console.error('Cache status fetch error:', err)
    }
  }

  useEffect(() => {
    fetchCacheStatus()
    const interval = setInterval(fetchCacheStatus, 30000)
    return () => clearInterval(interval)
  }, [])

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / (1000 * 60))
    const diffHours = Math.floor(diffMins / 60)

    if (diffMins < 1) return 'just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    return date.toLocaleDateString()
  }

  if (!cacheInfo) return null

  const { status, stats } = cacheInfo

  return (
    <p className="text-xs text-slate-400">
      {stats.total.toLocaleString()} policies
      {' · '}
      {stats.totalKeys.toLocaleString()} keys
      {' · '}
      {status.updateInProgress
        ? 'updating…'
        : `updated ${formatDate(status.lastUpdated)}`}
    </p>
  )
}

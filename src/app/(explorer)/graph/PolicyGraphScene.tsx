'use client'

import { Component, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject, type ReactNode } from 'react'
import Link from 'next/link'
import { Loader2, MonitorOff } from 'lucide-react'
import ForceGraph3D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-3d'
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force'
import { AmbientLight, DirectionalLight, Group, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, PerspectiveCamera, SphereGeometry, Vector3 } from 'three'
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { GRAPH_GROUPS, RELATIONSHIP_LABELS, type GraphGroupId, type GraphPolicy, type PolicyRelationship } from '@/lib/policyGraph'
import styles from './graph.module.css'

export interface GraphSceneControls {
  fit: () => void
  zoom: (factor: number) => void
}

interface SceneProps {
  policies: GraphPolicy[]
  relationships: PolicyRelationship[]
  visibleIds: Set<string>
  matchIds: Set<string>
  selectedId: string | null
  search: string
  showLinks: boolean
  orbit: boolean
  onSelect: (id: string | null) => void
  onTopic: (id: GraphGroupId) => void
  onOrbitStop: () => void
  controlsRef: MutableRefObject<GraphSceneControls | null>
  listHref: string
}

interface SpatialNode {
  id: string
  policy: GraphPolicy
  homeX: number
  homeY: number
  x: number
  y: number
  z: number
  fx?: number
  fy?: number
  fz?: number
}

type SpatialLink = Omit<PolicyRelationship, 'source' | 'target'> & { source: string | SpatialNode; target: string | SpatialNode }
type GraphMethods = ForceGraphMethods<SpatialNode, SpatialLink>
interface SceneLabel { id: string; title: string; x: number; y: number; color: string; topic?: GraphGroupId; count?: number; selected?: boolean; compact?: boolean }

const CENTERS: Record<GraphGroupId, { x: number; y: number; z: number }> = {
  security: { x: -210, y: 145, z: 10 },
  network: { x: 150, y: 150, z: -15 },
  accounts: { x: 310, y: -65, z: 35 },
  apps: { x: 80, y: -230, z: 5 },
  device: { x: -210, y: -170, z: 45 },
  updates: { x: -405, y: -5, z: 5 },
  management: { x: -25, y: -10, z: -120 },
}

const COLORS: Record<GraphGroupId, string> = {
  security: '#e87993', network: '#55cfbb', accounts: '#80adf0', apps: '#eab166',
  device: '#bd9ae2', updates: '#a3cc7b', management: '#a2b5bf',
}

const LINK_COLORS = { asset: '#4bb7a4', reference: '#83929d', status: '#d4b37d' }

function nodeId(endpoint: string | number | NodeObject<SpatialNode> | undefined) {
  return typeof endpoint === 'object' ? endpoint.id : String(endpoint || '')
}

function createSpatialGraph(policies: GraphPolicy[], relationships: PolicyRelationship[]) {
  const nodes: SpatialNode[] = []
  for (const group of GRAPH_GROUPS) {
    const center = CENTERS[group.id]
    const members = policies.filter(policy => policy.group === group.id).sort((left, right) => left.payloadType.localeCompare(right.payloadType))
    members.forEach((policy, index) => {
      const angle = index * 2.399963229728653
      const radius = Math.sqrt(index + 0.5) * 18
      const homeX = center.x + Math.cos(angle) * radius
      const homeY = center.y + Math.sin(angle) * radius * 0.82
      nodes.push({ id: policy.payloadType, policy, homeX, homeY, x: homeX, y: homeY, z: center.z + Math.sin(index * 1.73) * 42 })
    })
  }
  const links: SpatialLink[] = relationships.map(relationship => ({ ...relationship }))
  forceSimulation(nodes)
    .force('link', forceLink<SpatialNode, SpatialLink>(links).id(node => node.id).distance(95).strength(0.025))
    .force('charge', forceManyBody().strength(-35))
    .force('collision', forceCollide(13).iterations(3))
    .force('x', forceX<SpatialNode>(node => node.homeX).strength(0.32))
    .force('y', forceY<SpatialNode>(node => node.homeY).strength(0.32))
    .stop()
    .tick(140)
  nodes.forEach(node => { node.fx = node.x; node.fy = node.y; node.fz = node.z })
  return { nodes, links }
}

class SceneBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export default function PolicyGraphScene(props: SceneProps) {
  const [supported, setSupported] = useState<boolean | null>(null)
  useEffect(() => {
    try {
      const canvas = document.createElement('canvas')
      const context = canvas.getContext('webgl2')
      setSupported(!!context)
      context?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { setSupported(false) }
  }, [])
  const fallback = <div className={styles.sceneFallback} role="status"><MonitorOff size={26} /><strong>3D rendering is unavailable</strong><span>WebGL is disabled or unsupported.</span><Link className={styles.primaryButton} href={props.listHref}>Open List view</Link></div>
  if (supported === false) return fallback
  if (supported === null) return <div className={styles.sceneFallback} role="status"><Loader2 size={22} className={styles.spinner} /><span>Preparing 3D view...</span></div>
  return <SceneBoundary fallback={fallback}><SpatialCanvas {...props} /></SceneBoundary>
}

function SpatialCanvas(props: SceneProps) {
  const { policies, relationships, visibleIds, matchIds, selectedId, search, showLinks, orbit, controlsRef } = props
  const hostRef = useRef<HTMLDivElement>(null)
  const graphRef = useRef<GraphMethods>(undefined)
  const latest = useRef(props)
  latest.current = props
  const [size, setSize] = useState({ width: 0, height: 0 })
  const hasSize = size.width > 0
  const [ready, setReady] = useState(false)
  const [contextLost, setContextLost] = useState(false)
  const [labels, setLabels] = useState<SceneLabel[]>([])
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const hoveredRef = useRef<string | null>(null)
  const reduceMotion = useRef(false)
  const requestLabels = useRef<() => void>(() => {})
  const graphData = useMemo(() => createSpatialGraph(policies, relationships), [policies, relationships])
  const linkedIds = useMemo(() => new Set([selectedId, ...relationships.filter(edge => edge.source === selectedId || edge.target === selectedId).flatMap(edge => [edge.source, edge.target])]), [relationships, selectedId])
  const rendererConfig = useMemo(() => ({ antialias: true, alpha: true, powerPreference: 'high-performance' as const, preserveDrawingBuffer: true }), [])
  const objects = useMemo(() => {
    const sphere = new SphereGeometry(5.5, 20, 14)
    const crystal = new IcosahedronGeometry(7, 0)
    const selection = new IcosahedronGeometry(11, 1)
    const meshes = new Map<string, Group>()
    for (const node of graphData.nodes) {
      const color = COLORS[node.policy.group]
      const group = new Group()
      const core = new Mesh(node.policy.category.includes('Declarative') ? crystal : sphere, new MeshPhysicalMaterial({ color, roughness: 0.28, metalness: 0.18, clearcoat: 0.65, emissive: color, emissiveIntensity: 0.07, transparent: true }))
      core.rotation.set(0.3, 0.5, 0.15)
      const outline = new Mesh(selection, new MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.6, depthWrite: false }))
      outline.visible = false
      group.add(core, outline)
      meshes.set(node.id, group)
    }
    return { meshes, geometries: [sphere, crystal, selection] }
  }, [graphData])
  const edgeMaterials = useMemo(() => Object.fromEntries(['asset', 'reference', 'status'].map(kind => [kind, {
    normal: new MeshBasicMaterial({ color: LINK_COLORS[kind as keyof typeof LINK_COLORS], transparent: true, opacity: 0.25, depthWrite: false }),
    focused: new MeshBasicMaterial({ color: LINK_COLORS[kind as keyof typeof LINK_COLORS], transparent: true, opacity: 0.85, depthWrite: false }),
    dim: new MeshBasicMaterial({ color: '#536167', transparent: true, opacity: 0.035, depthWrite: false }),
  }])), [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const observer = new ResizeObserver(entries => {
      const { width, height } = entries[0].contentRect
      setSize({ width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) })
    })
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      reduceMotion.current = preference.matches
      if (preference.matches) latest.current.onOrbitStop()
      const controls = graphRef.current?.controls() as OrbitControls | undefined
      if (controls) controls.enableDamping = !preference.matches
    }
    update()
    preference.addEventListener('change', update)
    return () => preference.removeEventListener('change', update)
  }, [])

  useEffect(() => () => {
    objects.geometries.forEach(geometry => geometry.dispose())
    objects.meshes.forEach(group => group.children.forEach(child => { if (child instanceof Mesh) (child.material as MeshPhysicalMaterial).dispose() }))
  }, [objects])

  useEffect(() => () => {
    Object.values(edgeMaterials).forEach(materials => Object.values(materials).forEach(material => material.dispose()))
  }, [edgeMaterials])

  const fit = useCallback(() => {
    const graph = graphRef.current
    if (!graph || !latest.current.visibleIds.size) return
    const bounds = graph.getGraphBbox(node => latest.current.visibleIds.has(node.id))
    if (!bounds) return
    const center = { x: (bounds.x[0] + bounds.x[1]) / 2, y: (bounds.y[0] + bounds.y[1]) / 2, z: (bounds.z[0] + bounds.z[1]) / 2 }
    graph.cameraPosition({ x: center.x + 45, y: center.y + 70, z: center.z + 1000 }, center, 0)
    graph.zoomToFit(reduceMotion.current ? 0 : 550, 65, node => latest.current.visibleIds.has(node.id))
    requestLabels.current()
  }, [])

  const focus = useCallback((id: string) => {
    const graph = graphRef.current
    const node = graphData.nodes.find(candidate => candidate.id === id)
    if (!graph || !node) return
    const controls = graph.controls() as OrbitControls
    const direction = graph.camera().position.clone().sub(controls.target).normalize()
    if (!direction.lengthSq()) direction.set(0, 0.1, 1).normalize()
    const position = new Vector3(node.x, node.y, node.z)
    const cameraPosition = position.clone().add(direction.multiplyScalar(220))
    graph.cameraPosition(cameraPosition, position, reduceMotion.current ? 0 : 650)
    requestLabels.current()
  }, [graphData])

  useEffect(() => {
    controlsRef.current = {
      fit,
      zoom: factor => {
        const graph = graphRef.current
        if (!graph) return
        const controls = graph.controls() as OrbitControls
        const offset = graph.camera().position.clone().sub(controls.target)
        const distance = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length() / factor))
        const position = controls.target.clone().add(offset.normalize().multiplyScalar(distance))
        graph.cameraPosition(position, controls.target, reduceMotion.current ? 0 : 300)
      },
    }
    return () => { controlsRef.current = null }
  }, [controlsRef, fit])

  useEffect(() => {
    const graph = graphRef.current
    if (!graph || !hasSize) return
    const controls = graph.controls() as OrbitControls
    controls.enableDamping = !reduceMotion.current
    controls.dampingFactor = 0.08
    controls.rotateSpeed = 0.65
    controls.zoomSpeed = 0.8
    controls.minDistance = 50
    controls.maxDistance = 5000
    controls.autoRotateSpeed = 0.4
    const keyLight = new DirectionalLight('#ffffff', 2.6)
    keyLight.position.set(100, 250, 500)
    const fillLight = new DirectionalLight('#a7e8dd', 1.2)
    fillLight.position.set(-250, -50, 200)
    graph.lights([new AmbientLight('#ffffff', 1.25), keyLight, fillLight])
    graph.renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    const canvas = graph.renderer().domElement
    canvas.setAttribute('aria-label', '3D policy graph. Policy search and selection are also available in the policy index.')
    const lost = (event: Event) => { event.preventDefault(); setContextLost(true) }
    const restored = () => setContextLost(false)
    const interact = () => latest.current.onOrbitStop()
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    controls.addEventListener('start', interact)
    setReady(true)
    return () => {
      controls.removeEventListener('start', interact)
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
    }
  }, [hasSize])

  useEffect(() => {
    const graph = graphRef.current
    if (!ready || !graph) return
    const controls = graph.controls() as OrbitControls
    controls.autoRotate = orbit && !reduceMotion.current && !selectedId
  }, [ready, orbit, selectedId])

  useEffect(() => {
    if (!ready) return
    if (selectedId) focus(selectedId)
    else fit()
  }, [ready, graphData, visibleIds, selectedId, size.width, size.height, fit, focus])

  useEffect(() => {
    for (const node of graphData.nodes) {
      const group = objects.meshes.get(node.id)!
      const core = group.children[0] as Mesh<SphereGeometry, MeshPhysicalMaterial>
      const active = node.id === selectedId || node.id === hoveredId
      const muted = selectedId ? !linkedIds.has(node.id) && !active : !!search && !matchIds.has(node.id) && !active
      core.material.opacity = muted ? 0.1 : 1
      core.material.emissiveIntensity = active ? 0.35 : search && matchIds.has(node.id) ? 0.24 : 0.07
      group.scale.setScalar(active ? 1.4 : search && matchIds.has(node.id) ? 1.2 : 1)
      group.children[1].visible = active || (!!search && matchIds.has(node.id))
    }
    requestLabels.current()
  }, [objects, graphData, selectedId, hoveredId, matchIds, search, linkedIds])

  useEffect(() => {
    const graph = graphRef.current
    if (!ready || !graph) return
    let frame = 0
    const update = () => {
      frame = 0
      const camera = graph.camera()
      const current = latest.current
      const result: SceneLabel[] = []
      const occupied: Array<{ x: number; y: number; width: number; height: number }> = []
      const project = (position: Vector3) => {
        position.project(camera)
        if (position.z < -1 || position.z > 1) return null
        return { x: (position.x + 1) * size.width / 2, y: (1 - position.y) * size.height / 2 }
      }
      const add = (label: SceneLabel, width: number, force = false) => {
        const height = label.compact ? 19 : 29
        if (label.x < width / 2 + 8 || label.x > size.width - width / 2 - 8 || label.y < 48 || label.y > size.height - 60) return
        if (!force && occupied.some(other => Math.abs(other.x - label.x) < (other.width + width) / 2 + 7 && Math.abs(other.y - label.y) < (other.height + height) / 2)) return
        occupied.push({ x: label.x, y: label.y, width, height })
        result.push(label)
      }
      const candidates = graphData.nodes.filter(node => current.visibleIds.has(node.id)).sort((left, right) => {
        const score = (node: SpatialNode) => node.id === current.selectedId ? 100000 : node.id === hoveredRef.current ? 90000 : current.search && current.matchIds.has(node.id) ? 80000 + node.policy.connections : node.policy.connections * 50 + Math.min(node.policy.keyCount, 100)
        return score(right) - score(left)
      })
      for (const node of candidates.filter(node => node.id === current.selectedId || node.id === hoveredRef.current)) {
        const position = project(new Vector3(node.x, node.y, node.z))
        if (position) add({ id: node.id, title: node.policy.title, x: position.x, y: position.y + 27, color: COLORS[node.policy.group], selected: true }, Math.min(190, node.policy.title.length * 6 + 20), true)
      }
      if (!current.selectedId && !current.search) {
        for (const group of GRAPH_GROUPS) {
          const members = candidates.filter(node => node.policy.group === group.id)
          if (!members.length) continue
          const center = new Vector3(members.reduce((total, node) => total + node.x, 0) / members.length, Math.max(...members.map(node => node.y)) + 38, members.reduce((total, node) => total + node.z, 0) / members.length)
          const position = project(center)
          if (position) add({ id: `topic:${group.id}`, title: group.label, ...position, color: COLORS[group.id], topic: group.id, count: members.length }, group.label.length * 7 + 42)
        }
      }
      const groupCounts = new Map<GraphGroupId, number>()
      for (const node of candidates) {
        if (result.some(label => label.id === node.id)) continue
        if (current.selectedId ? !linkedIds.has(node.id) : current.search && !current.matchIds.has(node.id)) continue
        const depth = -new Vector3(node.x, node.y, node.z).applyMatrix4(camera.matrixWorldInverse).z
        const perspectiveCamera = camera as PerspectiveCamera
        const pixelsPerUnit = perspectiveCamera.isPerspectiveCamera ? size.height / (2 * Math.tan(perspectiveCamera.fov * Math.PI / 360) * Math.max(depth, 1)) : 1
        const detailed = pixelsPerUnit >= 1.5
        const count = groupCounts.get(node.policy.group) || 0
        if (!detailed && result.length >= 19) continue
        if (!detailed && !current.search && !current.selectedId && count >= 2) continue
        const position = project(new Vector3(node.x, node.y, node.z))
        if (!position) continue
        const before = result.length
        const offset = Math.min(46, Math.max(15, 7 * pixelsPerUnit + 10))
        add({ id: node.id, title: node.policy.title, x: position.x, y: position.y + offset, color: COLORS[node.policy.group], compact: detailed }, Math.min(detailed ? 150 : 170, node.policy.title.length * (detailed ? 5.5 : 6) + 16))
        if (result.length > before) groupCounts.set(node.policy.group, count + 1)
      }
      setLabels(previous => JSON.stringify(previous) === JSON.stringify(result) ? previous : result)
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update) }
    requestLabels.current = schedule
    const controls = graph.controls() as OrbitControls
    controls.addEventListener('change', schedule)
    schedule()
    return () => { controls.removeEventListener('change', schedule); cancelAnimationFrame(frame); requestLabels.current = () => {} }
  }, [ready, graphData, size.width, size.height, visibleIds, matchIds, selectedId, search, linkedIds])

  useEffect(() => {
    const pause = () => { if (document.hidden) graphRef.current?.pauseAnimation(); else graphRef.current?.resumeAnimation() }
    document.addEventListener('visibilitychange', pause)
    return () => document.removeEventListener('visibilitychange', pause)
  }, [])

  const nodeObject = useCallback((node: NodeObject<SpatialNode>) => objects.meshes.get(node.id)!, [objects])
  const edgeState = (link: LinkObject<SpatialNode, SpatialLink>) => {
    const related = selectedId ? nodeId(link.source) === selectedId || nodeId(link.target) === selectedId : search ? matchIds.has(nodeId(link.source)) || matchIds.has(nodeId(link.target)) : false
    return related ? 'focused' : selectedId || search ? 'dim' : 'normal'
  }

  return (
    <div ref={hostRef} className={styles.scene} data-testid="policy-scene" data-state={ready ? 'ready' : 'loading'} data-node-count={visibleIds.size} data-link-count={showLinks ? relationships.filter(edge => visibleIds.has(edge.source) && visibleIds.has(edge.target)).length : 0} data-selected-policy={selectedId || ''} data-orbit={orbit && !selectedId ? 'on' : 'off'}>
      {size.width > 0 && <ForceGraph3D<SpatialNode, SpatialLink>
        ref={graphRef}
        graphData={graphData}
        width={size.width}
        height={size.height}
        rendererConfig={rendererConfig}
        backgroundColor="#151b1d"
        controlType="orbit"
        showNavInfo={false}
        nodeThreeObject={nodeObject}
        nodeVisibility={node => visibleIds.has(node.id)}
        nodeLabel={() => ''}
        nodeVal={3}
        linkVisibility={link => showLinks && visibleIds.has(nodeId(link.source)) && visibleIds.has(nodeId(link.target))}
        linkMaterial={link => edgeMaterials[link.kind][edgeState(link)]}
        linkWidth={link => edgeState(link) === 'focused' ? 0.85 : 0.32}
        linkCurvature={link => link.kind === 'asset' ? 0.05 : link.kind === 'reference' ? 0.13 : 0.2}
        linkDirectionalArrowLength={link => edgeState(link) === 'focused' && link.kind !== 'status' ? 3.5 : 0}
        linkDirectionalArrowColor={link => LINK_COLORS[link.kind]}
        linkDirectionalArrowRelPos={0.86}
        linkLabel={() => ''}
        onNodeClick={node => { props.onOrbitStop(); props.onSelect(node.id) }}
        onNodeHover={node => { hoveredRef.current = node?.id || null; setHoveredId(node?.id || null); requestLabels.current() }}
        onNodeDragEnd={node => { node.fx = node.x; node.fy = node.y; node.fz = node.z; requestLabels.current() }}
        onBackgroundClick={() => props.onSelect(null)}
        onEngineTick={() => requestLabels.current()}
        cooldownTicks={0}
        enableNodeDrag
      />}
      <div className={styles.sceneLabels}>{labels.map(label => <button key={label.id} type="button" data-policy-label={label.topic ? undefined : label.id} data-label-detail={label.compact ? 'compact' : 'overview'} className={`${label.topic ? styles.clusterLabel : styles.spatialLabel} ${label.selected ? styles.focusedLabel : ''} ${label.compact ? styles.compactLabel : ''}`} style={{ left: label.x, top: label.y, '--label-color': label.color } as CSSProperties} title={label.topic ? 'Browsing topic, not a dependency' : label.title} aria-label={label.topic ? `Browse ${label.title}` : `Focus ${label.title}`} onClick={() => { props.onOrbitStop(); if (label.topic) props.onTopic(label.topic); else props.onSelect(label.id) }}><span className={styles.labelDot} /><span>{label.title.replace(/:/g, ': ')}</span>{label.count !== undefined && <small>{label.count}</small>}</button>)}</div>
      <div className={styles.sceneLegend} aria-label="Graph legend"><span><i className={styles.sphereKey} />MDM</span><span><i className={styles.crystalKey} />DDM</span>{Object.entries(LINK_COLORS).map(([kind, color]) => <span key={kind} title={RELATIONSHIP_LABELS[kind as keyof typeof RELATIONSHIP_LABELS]}><i className={styles.lineKey} style={{ backgroundColor: color }} />{kind === 'asset' ? 'Asset' : kind === 'reference' ? 'Reference' : 'Status'}</span>)}</div>
      {contextLost && <div className={styles.sceneFallback} role="alert"><MonitorOff size={24} /><strong>3D connection interrupted</strong><Link className={styles.primaryButton} href={props.listHref}>Open List view</Link></div>}
    </div>
  )
}
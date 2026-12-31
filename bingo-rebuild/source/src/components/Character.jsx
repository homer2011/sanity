import { useEffect, useRef, useState } from 'react'

// A player's own character from RuneProfile, slowly turning. It is drawn with three.js, which is
// only fetched when a character is shown. The addresses are in the import map in index.html.
const load = (name) => import(/* @vite-ignore */ name)
const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Same drawing as on the main site (website-new/index.html)
function prepare(THREE, root) {
  const seen = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    for (const m of mats) {
      m.side = THREE.FrontSide
      if (m.transparent) m.depthWrite = false
    }
    // The colours in the file are screen colours, and three.js expects linear ones
    const c = o.geometry.getAttribute('color')
    if (c && !seen.has(c)) {
      const col = new THREE.Color()
      const n = c.itemSize
      const f = new THREE.BufferAttribute(new Float32Array(c.count * n), n)
      for (let i = 0; i < c.count; i++) {
        col.setRGB(c.getX(i), c.getY(i), c.getZ(i), THREE.SRGBColorSpace)
        f.setXYZ(i, col.r, col.g, col.b)
        if (n === 4) f.setW(i, c.getW(i))
      }
      seen.set(c, f)
    }
    if (c) o.geometry.setAttribute('color', seen.get(c))
    // Worn items such as a necklace sit slightly inside the armour, so pull them forward
    const p = o.geometry.getAttribute('_priority')
    if (p) {
      o.geometry.setAttribute('aLayer', p)
      for (const m of mats) {
        m.onBeforeCompile = (s) => {
          s.vertexShader = 'attribute float aLayer;\n' + s.vertexShader.replace(
            '#include <project_vertex>',
            '#include <project_vertex>\nmvPosition.z += min(aLayer, 6.0) * 0.022;\ngl_Position = projectionMatrix * mvPosition;',
          )
        }
      }
    }
  })
}

async function draw(box, rsn, isOn) {
  // The clan's copy first, RuneProfile itself only when that gives no answer. 204: no character.
  const id = encodeURIComponent(rsn)
  let r = await fetch(`/api/runeprofile/account/${id}/model`).catch(() => null)
  if (!r?.ok) r = await fetch(`https://api.runeprofile.com/v1/accounts/${id}/model`)
  if (!r.ok || r.status === 204) return null
  const buf = await r.arrayBuffer()
  const THREE = await load('three')
  let model
  // Members who have not synced for a while still have the older file format (PLY)
  if (String.fromCharCode(...new Uint8Array(buf, 0, 3)) === 'ply') {
    const { PLYLoader } = await load('three/addons/loaders/PLYLoader.js')
    const mesh = new THREE.Mesh(new PLYLoader().parse(buf), new THREE.MeshBasicMaterial({ vertexColors: true }))
    mesh.rotation.x = -Math.PI / 2
    model = new THREE.Group()
    model.scale.setScalar(1 / 128)
    model.add(mesh)
  } else {
    const { GLTFLoader } = await load('three/addons/loaders/GLTFLoader.js')
    model = (await new GLTFLoader().parseAsync(buf, '')).scene
    prepare(THREE, model)
  }
  if (!isOn()) return null

  const scene = new THREE.Scene()
  const spin = new THREE.Group()
  const b = new THREE.Box3().setFromObject(model)
  const size = b.getSize(new THREE.Vector3())
  model.position.set(0, -(b.min.y + size.y / 2), 0)
  spin.add(model)
  scene.add(spin)
  spin.rotation.y = -0.45

  const gl = new THREE.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  gl.setPixelRatio(Math.min(devicePixelRatio, 2))
  const c = gl.domElement
  c.setAttribute('role', 'img')
  c.setAttribute('aria-label', `3D character of ${rsn}. Drag to turn it.`)
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:pan-y'
  box.append(c)

  const cam = new THREE.PerspectiveCamera(20, 1, 0.1, 100)
  const show = () => gl.render(scene, cam)
  const fit = () => {
    const w = box.clientWidth
    const h = box.clientHeight
    if (!w || !h) return
    gl.setSize(w, h, false)
    cam.aspect = w / h
    const need = Math.max(size.y * 1.08, (Math.max(size.x, size.z) * 1.05) / cam.aspect)
    cam.position.set(0, 0, need / 2 / Math.tan((cam.fov * Math.PI) / 360) + size.z / 2)
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
    show()
  }
  let drag = null
  let last = 0
  let raf = 0
  c.onpointerdown = (e) => {
    drag = { x: e.clientX, r: spin.rotation.y }
    c.setPointerCapture(e.pointerId)
  }
  c.onpointermove = (e) => {
    if (!drag) return
    spin.rotation.y = drag.r + (e.clientX - drag.x) * 0.012
    show()
  }
  c.onpointerup = c.onpointercancel = () => {
    drag = null
  }
  const ro = new ResizeObserver(fit)
  ro.observe(box)
  const tick = (t) => {
    raf = requestAnimationFrame(tick)
    if (t - last < 32) return
    const d = Math.min(0.1, (t - last) / 1000)
    last = t
    if (!drag) {
      spin.rotation.y += d * 0.5
      show()
    }
  }
  if (!still) raf = requestAnimationFrame(tick)
  fit()
  return () => {
    cancelAnimationFrame(raf)
    ro.disconnect()
    gl.dispose()
    gl.forceContextLoss()
    c.remove()
  }
}

/** Takes no space when there is no character, so the rest of the box can use it. */
export default function Character({ rsn, className = '' }) {
  const box = useRef(null)
  const [none, setNone] = useState(false)
  useEffect(() => {
    let on = true
    let close = null
    setNone(false)
    draw(box.current, rsn, () => on)
      .then((stop) => {
        if (!on) stop?.()
        else if (stop) close = stop
        else setNone(true)
      })
      .catch((e) => {
        console.warn('The character could not be drawn', e)
        if (on) setNone(true)
      })
    return () => {
      on = false
      close?.()
    }
  }, [rsn])
  return <div ref={box} hidden={none} className={`relative ${className}`} />
}

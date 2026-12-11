import { useEffect, useRef } from 'react'
import { particlesConfig } from '../particles.config'
import {
  calculateDensityCount,
  calculateGrab,
  calculateRepulse,
  computeDistance,
  createParticle,
  updateParticlePosition,
  type ParticleState,
} from '../lib/particles-core'

export function ParticlesBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animationFrameId: number | null = null
    let particles: ParticleState[] = []
    let mouseX: number | null = null
    let mouseY: number | null = null
    let width = window.innerWidth
    let height = window.innerHeight

    let particleColor = '#0284c7'
    let particleAccentColor = '#0ea5e9'
    let particleLineColor = 'rgba(14, 165, 233, 0.36)'

    const updateThemeColors = () => {
      const styles = getComputedStyle(document.documentElement)
      const pColor = styles.getPropertyValue('--particle').trim()
      const pAccent = styles.getPropertyValue('--brand-accent').trim()
      const pLine = styles.getPropertyValue('--particle-line').trim()
      if (pColor) particleColor = pColor
      if (pAccent) particleAccentColor = pAccent
      if (pLine) particleLineColor = pLine
    }

    updateThemeColors()

    const observer = new MutationObserver(() => {
      updateThemeColors()
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    })

    const getAvoidRects = () => {
      const nodes = document.querySelectorAll('[data-particle-avoid="true"]')
      if (!nodes.length) return []
      const cRect = canvas.getBoundingClientRect()
      const scaleX = cRect.width > 0 ? width / cRect.width : 1
      const scaleY = cRect.height > 0 ? height / cRect.height : 1
      const pad = 6
      const rects: { left: number; top: number; right: number; bottom: number }[] = []
      nodes.forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width <= 0 || r.height <= 0) return
        rects.push({
          left: (r.left - cRect.left) * scaleX - pad,
          top: (r.top - cRect.top) * scaleY - pad,
          right: (r.right - cRect.left) * scaleX + pad,
          bottom: (r.bottom - cRect.top) * scaleY + pad,
        })
      })
      return rects
    }

    const segmentIntersectsRect = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      r: { left: number; top: number; right: number; bottom: number }
    ) => {
      let t0 = 0
      let t1 = 1
      const dx = x2 - x1
      const dy = y2 - y1
      const checks = [
        [-dx, x1 - r.left],
        [dx, r.right - x1],
        [-dy, y1 - r.top],
        [dy, r.bottom - y1],
      ]
      for (const [p, q] of checks) {
        if (Math.abs(p) < 1e-6) {
          if (q < 0) return false
        } else {
          const t = q / p
          if (p < 0) {
            if (t > t1) return false
            if (t > t0) t0 = t
          } else {
            if (t < t0) return false
            if (t < t1) t1 = t
          }
        }
      }
      return t0 <= t1
    }

    const getAvoidAlpha = (
      x: number,
      y: number,
      rects: { left: number; top: number; right: number; bottom: number }[]
    ): number => {
      let alphaScale = 1
      const fadeZone = 24

      for (const r of rects) {
        const cx = Math.max(r.left, Math.min(x, r.right))
        const cy = Math.max(r.top, Math.min(y, r.bottom))
        const dist = Math.hypot(x - cx, y - cy)

        if (dist === 0) {
          return 0
        }
        if (dist < fadeZone) {
          alphaScale = Math.min(alphaScale, dist / fadeZone)
        }
      }

      return alphaScale
    }

    const spawnClearParticle = (
      id: number,
      rects: { left: number; top: number; right: number; bottom: number }[]
    ): ParticleState => {
      for (let attempt = 0; attempt < 12; attempt++) {
        const pt = createParticle(
          id,
          width,
          height,
          particlesConfig.particles.move.speed,
          particlesConfig.particles.size.value,
          particlesConfig.particles.size.random,
          particlesConfig.particles.opacity.value,
          particlesConfig.particles.opacity.random
        )
        if (getAvoidAlpha(pt.x, pt.y, rects) >= 0.8) {
          return pt
        }
      }
      return createParticle(
        id,
        width,
        height,
        particlesConfig.particles.move.speed,
        particlesConfig.particles.size.value,
        particlesConfig.particles.size.random,
        particlesConfig.particles.opacity.value,
        particlesConfig.particles.opacity.random
      )
    }

    const initCanvasSize = () => {
      width = window.innerWidth
      height = window.innerHeight
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      const targetCount = calculateDensityCount(
        width,
        height,
        particlesConfig.particles.number.value,
        particlesConfig.particles.number.density.value_area,
        width < 768
      )

      const avoidRects = getAvoidRects()
      particles = []
      for (let i = 0; i < targetCount; i++) {
        particles.push(spawnClearParticle(i, avoidRects))
      }
    }

    initCanvasSize()

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect()
      const scaleX = rect.width > 0 ? width / rect.width : 1
      const scaleY = rect.height > 0 ? height / rect.height : 1
      mouseX = (e.clientX - rect.left) * scaleX
      mouseY = (e.clientY - rect.top) * scaleY
    }

    const handleMouseLeave = () => {
      mouseX = null
      mouseY = null
    }

    const handleClick = (e: MouseEvent) => {
      if (!particlesConfig.interactivity.events.onclick.enable) return
      const clickMode = particlesConfig.interactivity.events.onclick.mode

      const rect = canvas.getBoundingClientRect()
      const scaleX = rect.width > 0 ? width / rect.width : 1
      const scaleY = rect.height > 0 ? height / rect.height : 1
      const clickX = (e.clientX - rect.left) * scaleX
      const clickY = (e.clientY - rect.top) * scaleY

      if (clickMode === 'push') {
        const pushCount = particlesConfig.interactivity.modes.push.particles_nb
        for (let i = 0; i < pushCount; i++) {
          const newParticle = createParticle(
            particles.length + i,
            width,
            height,
            particlesConfig.particles.move.speed,
            particlesConfig.particles.size.value,
            particlesConfig.particles.size.random,
            particlesConfig.particles.opacity.value,
            particlesConfig.particles.opacity.random
          )
          newParticle.x = clickX + (Math.random() * 20 - 10)
          newParticle.y = clickY + (Math.random() * 20 - 10)
          particles.push(newParticle)
        }
        const maxAllowed = width < 768 ? 40 : 120
        if (particles.length > maxAllowed) {
          particles = particles.slice(particles.length - maxAllowed)
        }
      } else if (clickMode === 'remove') {
        const removeCount = particlesConfig.interactivity.modes.remove?.particles_nb ?? 2
        particles = particles.slice(0, Math.max(5, particles.length - removeCount))
      }
    }

    const handleResize = () => {
      initCanvasSize()
      if (prefersReducedMotion) {
        renderFrame()
      }
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true })
    window.addEventListener('mouseleave', handleMouseLeave, { passive: true })
    window.addEventListener('click', handleClick, { passive: true })
    window.addEventListener('resize', handleResize, { passive: true })

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height)

      const avoidRects = getAvoidRects()
      const lineDist = particlesConfig.particles.line_linked.distance
      const hoverEnabled = particlesConfig.interactivity.events.onhover.enable
      const hoverMode = particlesConfig.interactivity.events.onhover.mode

      // Update positions first; if a particle enters a strict avoid box, respawn it cleanly elsewhere
      const alphaScales: number[] = new Array(particles.length)
      for (let i = 0; i < particles.length; i++) {
        let p = particles[i]

        if (!prefersReducedMotion) {
          if (hoverEnabled && hoverMode === 'repulse') {
            const repulseDist = particlesConfig.interactivity.modes.repulse.distance
            const { dx, dy, repulsed } = calculateRepulse(p.x, p.y, mouseX, mouseY, repulseDist)
            if (repulsed) {
              p = { ...p, x: p.x + dx, y: p.y + dy }
            }
          }

          p = updateParticlePosition(p, width, height, particlesConfig.particles.move.out_mode)
          if (getAvoidAlpha(p.x, p.y, avoidRects) <= 0.02) {
            p = spawnClearParticle(p.id, avoidRects)
          }
          particles[i] = p
        }

        alphaScales[i] = getAvoidAlpha(p.x, p.y, avoidRects)
      }

      // Draw linked lines (attenuated by endpoint fade and skipped if crossing strict avoid box)
      ctx.lineWidth = particlesConfig.particles.line_linked.width
      ctx.strokeStyle = particleLineColor

      for (let i = 0; i < particles.length; i++) {
        const a1 = alphaScales[i]
        if (a1 <= 0.02) continue
        const p1 = particles[i]
        for (let j = i + 1; j < particles.length; j++) {
          const a2 = alphaScales[j]
          if (a2 <= 0.02) continue
          const p2 = particles[j]
          const dist = computeDistance(p1.x, p1.y, p2.x, p2.y)
          if (dist < lineDist) {
            if (avoidRects.some((r) => segmentIntersectsRect(p1.x, p1.y, p2.x, p2.y, r))) {
              continue
            }
            const alpha = (1 - dist / lineDist) * Math.min(a1, a2)
            ctx.globalAlpha = alpha * particlesConfig.particles.line_linked.opacity
            ctx.beginPath()
            ctx.moveTo(p1.x, p1.y)
            ctx.lineTo(p2.x, p2.y)
            ctx.stroke()
          }
        }
      }

      if (
        hoverEnabled &&
        hoverMode === 'grab' &&
        mouseX !== null &&
        mouseY !== null &&
        !prefersReducedMotion
      ) {
        const grabDist = particlesConfig.interactivity.modes.grab?.distance ?? 140
        const grabOpacity = particlesConfig.interactivity.modes.grab?.line_linked.opacity ?? 0.75

        for (let i = 0; i < particles.length; i++) {
          const a = alphaScales[i]
          if (a <= 0.02) continue
          const p = particles[i]
          const { grabbed, alpha } = calculateGrab(p.x, p.y, mouseX, mouseY, grabDist, grabOpacity)
          if (grabbed && !avoidRects.some((r) => segmentIntersectsRect(p.x, p.y, mouseX!, mouseY!, r))) {
            ctx.lineWidth = particlesConfig.particles.line_linked.width
            ctx.strokeStyle = particleAccentColor
            ctx.globalAlpha = alpha * a
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(mouseX, mouseY)
            ctx.stroke()
          }
        }
      }

      for (let i = 0; i < particles.length; i++) {
        const a = alphaScales[i]
        if (a <= 0.02) continue
        const p = particles[i]
        ctx.globalAlpha = p.opacity * a
        ctx.fillStyle = p.id % 2 === 0 ? particleColor : particleAccentColor
        ctx.beginPath()
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
        ctx.fill()
      }

      ctx.globalAlpha = 1.0
    }

    const loop = () => {
      renderFrame()
      animationFrameId = requestAnimationFrame(loop)
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animationFrameId !== null) {
          cancelAnimationFrame(animationFrameId)
          animationFrameId = null
        }
      } else {
        if (!prefersReducedMotion && animationFrameId === null) {
          animationFrameId = requestAnimationFrame(loop)
        }
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)

    if (prefersReducedMotion) {
      renderFrame()
    } else {
      animationFrameId = requestAnimationFrame(loop)
    }

    return () => {
      if (animationFrameId !== null) {
        cancelAnimationFrame(animationFrameId)
      }
      observer.disconnect()
      window.removeEventListener('mousemove', handleMouseMove)
      window.removeEventListener('mouseleave', handleMouseLeave)
      window.removeEventListener('click', handleClick)
      window.removeEventListener('resize', handleResize)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 0,
      }}
      aria-hidden="true"
    />
  )
}

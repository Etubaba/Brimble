import React, { useEffect, useRef, useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

export const Route = createFileRoute('/deployments/$id')({
  component: DeploymentDetailsPage,
})

const API = 'http://localhost:5100'

const STATUS_COLORS: Record<string, string> = {
  pending: 'status-pending',
  building: 'status-building',
  deploying: 'status-deploying',
  running: 'status-running',
  failed: 'status-failed',
  stopped: 'status-stopped',
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`status-badge ${STATUS_COLORS[status] ?? 'status-pending'}`}
    >
      {status}
    </span>
  )
}

function Sidebar() {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="sidebar-logo-icon">⬡</span>
        <span className="sidebar-logo-text">Shipyard</span>
      </div>
      <nav className="sidebar-nav">
        <Link to="/" className="sidebar-link">
          Deployments
        </Link>
      </nav>
    </aside>
  )
}

/** Opens an SSE connection to /api/deployments/:id/logs and accumulates lines. */
function useSSELogs(id: string) {
  const [lines, setLines] = useState<string[]>([])
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    setLines([])
    const es = new EventSource(`${API}/api/deployments/${id}/logs`)
    setConnected(true)

    es.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data) as { message?: string }
        const msg = parsed.message ?? event.data
        setLines((prev) => [...prev, msg.trimEnd()])
      } catch {
        setLines((prev) => [...prev, event.data.trimEnd()])
      }
    }

    es.onerror = () => {
      setConnected(false)
      es.close()
    }

    return () => {
      setConnected(false)
      es.close()
    }
  }, [id])

  return { lines, connected }
}

function lineClass(line: string) {
  const l = line.toLowerCase()
  if (l.includes('error') || l.includes('failed')) return 'log-error'
  if (l.includes('warn')) return 'log-warn'
  if (
    l.includes('running') ||
    l.includes('finished') ||
    l.includes('complete') ||
    l.includes('success')
  )
    return 'log-ok'
  return 'log-default'
}

function DetailRow({
  label,
  value,
  mono = false,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
}) {
  return (
    <div className="detail-row">
      <span className="detail-label">{label}</span>
      <span className={`detail-value${mono ? ' detail-mono' : ''}`}>
        {value}
      </span>
    </div>
  )
}

function DeploymentDetailsPage() {
  const { id } = Route.useParams()
  const logEndRef = useRef<HTMLDivElement>(null)

  const { data: deployment, isLoading } = useQuery({
    queryKey: ['deployment', id],
    queryFn: async () => {
      const res = await fetch(`${API}/api/deployments/${id}`)
      if (!res.ok) throw new Error(`Failed to fetch deployment: ${res.status}`)
      return res.json()
    },
    refetchInterval: 5000,
  })

  const { lines, connected } = useSSELogs(id)

  // Keep the log terminal scrolled to the bottom as new lines arrive.
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [lines])

  const projectName = deployment?.git_url
    ? deployment.git_url
        .replace(/\.git$/, '')
        .split('/')
        .pop()
    : 'Uploaded Project'

  return (
    <div className="layout">
      <Sidebar />
      <main className="main-content">
        <div className="breadcrumb">
          <Link to="/" className="breadcrumb-link">
            Deployments
          </Link>
          <span className="breadcrumb-sep">/</span>
          <span className="breadcrumb-current">{id.slice(0, 8)}…</span>
        </div>

        {isLoading ? (
          <div className="empty-state">Loading…</div>
        ) : deployment ? (
          <>
            <div className="page-header">
              <h1 className="page-title">{projectName}</h1>
              <StatusBadge status={deployment.status} />
            </div>

            <div className="detail-grid">
              <DetailRow label="Deployment ID" value={deployment.id} mono />
              <DetailRow
                label="Status"
                value={<StatusBadge status={deployment.status} />}
              />
              <DetailRow
                label="Source"
                value={deployment.git_url || 'uploaded archive'}
                mono
              />
              <DetailRow
                label="Image Tag"
                value={deployment.image_tag || '—'}
                mono
              />
              <DetailRow
                label="Live URL"
                value={
                  deployment.url ? (
                    <a
                      href={deployment.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="link"
                    >
                      {deployment.url}
                    </a>
                  ) : (
                    '—'
                  )
                }
              />
            </div>

            <div className="terminal-section">
              <div className="terminal-header">
                <span className="terminal-title">Build &amp; Deploy Logs</span>
                <span
                  className={`sse-indicator ${connected ? 'sse-live' : 'sse-closed'}`}
                >
                  {connected ? '● Live' : '○ Finished'}
                </span>
              </div>
              <div className="terminal-body">
                {lines.map((ln, i) => (
                  <div key={i} className={`log-line ${lineClass(ln)}`}>
                    {ln}
                  </div>
                ))}
                {lines.length === 0 && (
                  <div className="log-empty">Waiting for logs…</div>
                )}
                <div ref={logEndRef} />
              </div>
            </div>
          </>
        ) : (
          <div className="empty-state">Deployment not found.</div>
        )}
      </main>
    </div>
  )
}

import React from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'

export const Route = createFileRoute('/')({ component: Home })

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
    <span className={`status-badge ${STATUS_COLORS[status] ?? 'status-pending'}`}>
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
        <Link to="/" className="sidebar-link sidebar-link-active">
          Deployments
        </Link>
      </nav>
    </aside>
  )
}

function Home() {
  return (
    <div className="layout">
      <Sidebar />
      <main className="main-content">
        <Dashboard />
      </main>
    </div>
  )
}

function Dashboard() {
  const [showForm, setShowForm] = React.useState(false)
  const qc = useQueryClient()

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Deployments</h1>
        <button className="btn-primary" onClick={() => setShowForm((v) => !v)}>
          {showForm ? 'Cancel' : '+ New Deployment'}
        </button>
      </div>

      {showForm && (
        <div className="deploy-form-wrap">
          <CreateForm
            onSuccess={() => {
              setShowForm(false)
              qc.invalidateQueries({ queryKey: ['deployments'] })
            }}
          />
        </div>
      )}

      <DeploymentTable />
    </div>
  )
}

function CreateForm({ onSuccess }: { onSuccess: () => void }) {
  const [gitUrl, setGitUrl] = React.useState('')
  const [file, setFile] = React.useState<File | null>(null)
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!gitUrl && !file) {
      setError('Provide a Git URL or upload a project zip.')
      return
    }
    setError('')
    setSubmitting(true)
    try {
      const fd = new FormData()
      if (gitUrl) fd.append('gitUrl', gitUrl)
      if (file) fd.append('project', file)
      const res = await fetch(`${API}/api/deployments`, {
        method: 'POST',
        body: fd,
      })
      if (res.ok) {
        setGitUrl('')
        setFile(null)
        onSuccess()
      } else {
        setError(`Server returned ${res.status}`)
      }
    } catch (err) {
      setError(String(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="create-form">
      <div className="form-row">
        <label className="form-label">Git Repository URL</label>
        <input
          value={gitUrl}
          onChange={(e) => setGitUrl(e.target.value)}
          className="form-input"
          placeholder="https://github.com/owner/repo.git"
        />
      </div>
      <div className="form-row">
        <label className="form-label">Or upload project (.zip)</label>
        <input
          type="file"
          accept=".zip"
          className="form-file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      {error && <div className="form-error">{error}</div>}
      <div className="form-actions">
        <button className="btn-primary" disabled={submitting}>
          {submitting ? 'Deploying…' : 'Deploy'}
        </button>
      </div>
    </form>
  )
}

function timeAgo(ts: number) {
  const diff = Date.now() - ts
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`
  return new Date(ts).toLocaleDateString()
}

function repoName(gitUrl?: string) {
  if (!gitUrl) return 'uploaded'
  try {
    const parts = gitUrl.replace(/\.git$/, '').split('/')
    return parts[parts.length - 1] || gitUrl
  } catch {
    return gitUrl
  }
}

function DeploymentTable() {
  const { data: list = [], isLoading } = useQuery({
    queryKey: ['deployments'],
    queryFn: async () => {
      const res = await fetch(`${API}/api/deployments?limit=50`)
      if (!res.ok) throw new Error(`${res.status}`)
      const data = await res.json()
      return Array.isArray(data) ? data : (data?.rows ?? [])
    },
    refetchInterval: 8000,
  })

  if (isLoading) return <div className="empty-state">Loading…</div>
  if (!list.length)
    return (
      <div className="empty-state">
        No deployments yet. Create your first one above.
      </div>
    )

  return (
    <div className="table-wrap">
      <table className="deploy-table">
        <thead>
          <tr>
            <th>Project</th>
            <th>Status</th>
            <th>Image</th>
            <th>Live URL</th>
            <th>Created</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {list.map((d: any) => (
            <tr key={d.id}>
              <td className="cell-name">{repoName(d.git_url)}</td>
              <td>
                <StatusBadge status={d.status} />
              </td>
              <td className="cell-mono">
                {d.image_tag ? d.image_tag.split('/').pop() : '—'}
              </td>
              <td>
                {d.url ? (
                  <a
                    href={d.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link"
                  >
                    {d.url}
                  </a>
                ) : (
                  '—'
                )}
              </td>
              <td className="cell-muted">
                {d.created_at ? timeAgo(Number(d.created_at)) : '—'}
              </td>
              <td>
                <Link
                  to="/deployments/$id"
                  params={{ id: d.id }}
                  className="view-btn"
                >
                  View →
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={submit} className="mb-6 space-y-3">
      <div>
        <label className="block text-sm font-medium">Git URL</label>
        <input
          value={gitUrl}
          onChange={(e) => setGitUrl(e.target.value)}
          className="mt-1 block w-full border rounded p-2"
          placeholder="https://github.com/owner/repo.git"
        />
      </div>
      <div>
        <label className="block text-sm font-medium">
          Or upload project (zip)
        </label>
        <input
          type="file"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
      </div>
      <div>
        <button
          className="px-3 py-1 bg-blue-600 text-white rounded disabled:opacity-60"
          disabled={submitting}
        >
          {submitting ? 'Creating…' : 'Create Deployment'}
        </button>
      </div>
    </form>
  )
}

function ProjectsList() {
  const { data: list = [], isLoading } = useQuery({
    queryKey: ['deployments', 50],
    queryFn: async () => {
      const res = await fetch('http://localhost:5100/api/deployments?limit=50')
      if (!res.ok) throw new Error(`Failed to fetch deployments: ${res.status}`)
      const data = await res.json()
      return Array.isArray(data) ? data : (data?.rows ?? [])
    },
    refetchInterval: 7000,
  })

  const projects = React.useMemo(() => {
    const m: Record<string, any[]> = {}
    for (const d of list) {
      let name = 'uploaded'
      if (d.git_url) {
        try {
          const parts = d.git_url.replace(/\.git$/, '').split('/')
          name = parts[parts.length - 1] || d.git_url
        } catch {
          name = d.git_url
        }
      }
      if (!m[name]) m[name] = []
      m[name].push(d)
    }
    for (const k of Object.keys(m)) {
      m[k].sort((a, b) => Number(b.created_at) - Number(a.created_at))
    }
    return m
  }, [list])

  return (
    <div>
      <h2 className="text-xl font-semibold mb-2">Projects</h2>
      {isLoading && (
        <div className="text-sm text-slate-500">Loading deployments…</div>
      )}
      <div className="space-y-4">
        {Object.keys(projects).length === 0 && (
          <div className="text-sm text-slate-500">No deployments yet</div>
        )}
        {Object.entries(projects).map(([proj, deployments]) => (
          <div key={proj} className="border rounded p-3">
            <div className="font-semibold">{proj}</div>
            <div className="mt-2 space-y-2">
              {deployments.map((d) => (
                <DeploymentListItem key={d.id} d={d} />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function DeploymentListItem({ d }: { d: any }) {
  const [isStopping, setIsStopping] = React.useState(false)

  return (
    <div className="card">
      <div className="flex justify-between items-start">
        <div>
          <Link
            to="/deployments/$id"
            params={{ id: d.id }}
            className="font-medium underline"
          >
            {d.id}
          </Link>
          <div className="text-sm muted">{d.git_url || 'uploaded'}</div>
        </div>
        <div className="text-right">
          <div className="text-sm">
            {(() => {
              const s = String(d.status || 'unknown').toLowerCase()
              const cls =
                s === 'running'
                  ? 'bg-green-500 text-white'
                  : s === 'building' || s === 'deploying' || s === 'pending'
                    ? 'bg-yellow-400 text-black'
                    : s === 'failed' || s === 'stopped'
                      ? 'bg-red-500 text-white'
                      : 'bg-gray-400 text-white'
              return (
                <span
                  className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}
                >
                  {d.status}
                </span>
              )
            })()}
          </div>
          <div className="text-sm text-accent">
            {d.url ? <a href={d.url}>{d.url}</a> : null}
          </div>
        </div>
      </div>
      <div className="mt-2 flex gap-2">
        {(d.status === 'building' ||
          d.status === 'deploying' ||
          d.status === 'running') && (
          <button
            className="px-2 py-1 bg-red-600 text-white rounded text-sm"
            onClick={async () => {
              setIsStopping(true)
              await fetch(
                `http://localhost:5100/api/deployments/${d.id}/stop`,
                { method: 'POST' },
              )
              setIsStopping(false)
            }}
            disabled={isStopping}
          >
            {isStopping ? 'Stopping…' : 'Stop'}
          </button>
        )}
      </div>
      <div className="mt-2 text-sm">
        <Link
          to="/deployments/$id"
          params={{ id: d.id }}
          className="text-blue-600 underline"
        >
          View deployment details
        </Link>
      </div>
    </div>
  )
}

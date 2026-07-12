import { useState, type FormEvent } from 'react'
import './App.css'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'
const DEFAULT_URL =
  'https://careers.nike.com/retail-assistant-athlete-16hrs-selfridges/job/R-81625'

interface GenerateResponse {
  emails: string[]
}

interface ValidationErrorItem {
  msg?: string
}

function extractErrorMessage(body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) {
    const detail = (body as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) {
      return (detail as ValidationErrorItem[])
        .map((item) => item.msg)
        .filter(Boolean)
        .join('; ')
    }
  }
  return 'Something went wrong while generating the email.'
}

function App() {
  const [url, setUrl] = useState(DEFAULT_URL)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emails, setEmails] = useState<string[]>([])
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)
    setEmails([])

    try {
      const response = await fetch(`${API_BASE_URL}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      })
      const body = await response.json()

      if (!response.ok) {
        throw new Error(extractErrorMessage(body))
      }

      setEmails((body as GenerateResponse).emails)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  async function handleCopy(email: string, index: number) {
    await navigator.clipboard.writeText(email)
    setCopiedIndex(index)
    setTimeout(() => {
      setCopiedIndex((current) => (current === index ? null : current))
    }, 2000)
  }

  return (
    <main id="app-main">
      <h1>📧 Cold Mail Generator</h1>
      <p className="subtitle">
        Paste a job posting URL and generate a cold outreach email backed by your portfolio.
      </p>

      <form className="url-form" onSubmit={handleSubmit}>
        <input
          type="url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Enter a job posting URL"
          required
        />
        <button type="submit" disabled={loading}>
          {loading ? 'Generating…' : 'Submit'}
        </button>
      </form>

      {error && <div className="error-banner">{error}</div>}

      {emails.length > 0 && (
        <div className="results">
          {emails.map((email, index) => (
            <div className="email-card" key={index}>
              <div className="email-card-header">
                <span>Email {index + 1}</span>
                <button type="button" onClick={() => handleCopy(email, index)}>
                  {copiedIndex === index ? 'Copied!' : 'Copy'}
                </button>
              </div>
              <pre>{email}</pre>
            </div>
          ))}
        </div>
      )}
    </main>
  )
}

export default App

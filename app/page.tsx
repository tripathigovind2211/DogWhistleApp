'use client'

import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileAudio,
  FileText,
  FileVideo,
  Gauge,
  KeyRound,
  Mic2,
  Radio,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Upload,
  Volume2,
  Wifi,
  X,
  Zap,
} from 'lucide-react'

type Severity = 'Low' | 'Medium' | 'High'

type Scan = {
  id: number
  title: string
  severity: Severity
  score: number
  literal: string
  subtext: string
  groups: string[]
  mccFlags: string[]
  dogWhistle: boolean
  derogatory: boolean
  source: string
  createdAt: string
}

const emptyScan: Scan = {
  id: 0,
  title: 'Awaiting signal',
  severity: 'Low',
  score: 0,
  literal: 'The command center is ready for a statement, voice command, or media file.',
  subtext: 'Dogwhistle and MCC indicators will appear here after a scan.',
  groups: [],
  mccFlags: [],
  dogWhistle: false,
  derogatory: false,
  source: 'No target',
  createdAt: 'READY',
}

export default function Page() {
  const [input, setInput] = useState('')
  const [key, setKey] = useState('')
  const [showKey, setShowKey] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [listening, setListening] = useState(false)
  const [status, setStatus] = useState('SYSTEM READY')
  const [loading, setLoading] = useState(false)
  const [scan, setScan] = useState<Scan>(emptyScan)
  const [history, setHistory] = useState<Scan[]>([])
  const [tab, setTab] = useState('Coded Language')
  const [error, setError] = useState('')
  const [cpu, setCpu] = useState(32)
  const [timecode, setTimecode] = useState('--:--')

  const fileRef = useRef<HTMLInputElement>(null)
  const recRef = useRef<{ stop: () => void } | null>(null)

  useEffect(() => {
    setKey(localStorage.getItem('dogwhistle-gemini-key') || '')
    const updateClock = () =>
      setTimecode(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
    updateClock()
    const cpuTimer = setInterval(() => setCpu(28 + Math.floor(Math.random() * 22)), 2200)
    const clockTimer = setInterval(updateClock, 15000)
    return () => {
      clearInterval(cpuTimer)
      clearInterval(clockTimer)
    }
  }, [])

  function saveKey(v: string) {
    setKey(v)
    if (v.trim()) localStorage.setItem('dogwhistle-gemini-key', v.trim())
    else localStorage.removeItem('dogwhistle-gemini-key')
  }

  function pickFile() {
    fileRef.current?.click()
  }

  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    if (f) {
      setFile(f)
      setStatus(`INGESTED // ${f.name.toUpperCase()}`)
      setError('')
    }
  }

  function listen() {
    const w = window as unknown as {
      SpeechRecognition?: new () => any
      webkitSpeechRecognition?: new () => any
    }
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition
    if (!SR) {
      setError('Voice recognition is unavailable. Try Chrome or Edge.')
      return
    }
    if (listening) {
      recRef.current?.stop()
      setListening(false)
      return
    }
    const r = new SR()
    recRef.current = r
    r.lang = 'en-IN'
    r.interimResults = true
    setListening(true)
    setStatus('LISTENING // SPEAK NOW')
    r.onresult = (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => {
      const text = Array.from(e.results)
        .map((x) => x[0].transcript)
        .join('')
      setInput(text)
    }
    r.onerror = () => {
      setListening(false)
      setStatus('MIC INPUT FAILED')
      setError('Microphone access was not available.')
    }
    r.onend = () => setListening(false)
    r.start()
  }

  async function analyze() {
    if (!key.trim()) {
      setError('Enter a Gemini API key in the secure access panel.')
      return
    }
    if (!input.trim() && !file) {
      setError('Add a statement, voice command, or media target first.')
      return
    }
    setLoading(true)
    setError('')
    setStatus('PROCESSING // DUAL SCAN')
    try {
      const prompt = `You are a neutral civic-language analysis agent. Return ONLY JSON with keys title, severity (Low|Medium|High), score (0-100), affectedGroups array, literalMeaning, subtextMeaning, dogWhistle boolean, derogatory boolean, mccFlags array, rationale. Analyze dog-whistle coded language and derogatory language simultaneously. Apply ECI Model Code of Conduct principles and current 2026 guidance: avoid caste/communal appeals, hatred or tension, private-life criticism, unverified allegations, corrupt practices, misuse of religion/national symbols and official machinery. State uncertainty. Content: ${input}`
      const parts: Array<Record<string, unknown>> = [{ text: prompt }]
      if (file) {
        parts.push({
          inline_data: {
            mime_type: file.type || 'application/octet-stream',
            data: await toBase64(file),
          },
        })
      }
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key.trim())}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
          }),
        }
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data?.error?.message || 'Gemini scan failed.')
      const p = JSON.parse(data.candidates?.[0]?.content?.parts?.[0]?.text)
      const next: Scan = {
        id: Date.now(),
        title: p.title || 'Untitled signal',
        severity: ['Low', 'Medium', 'High'].includes(p.severity) ? p.severity : 'Low',
        score: Math.max(0, Math.min(100, Number(p.score) || 0)),
        literal: p.literalMeaning || '',
        subtext: p.subtextMeaning || '',
        groups: p.affectedGroups || [],
        mccFlags: p.mccFlags || [],
        dogWhistle: !!p.dogWhistle,
        derogatory: !!p.derogatory,
        source: file?.name || 'Voice / text command',
        createdAt: 'JUST NOW',
      }
      setScan(next)
      setHistory((h) => [next, ...h])
      setStatus('SCAN COMPLETE // SIGNAL MAPPED')
    } catch (e) {
      setStatus('SCAN INTERRUPTED')
      setError(e instanceof Error ? e.message : 'Unexpected error')
    } finally {
      setLoading(false)
    }
  }

  const severityColor =
    scan.severity === 'High' ? 'red' : scan.severity === 'Medium' ? 'amber' : 'cyan'

  return (
    <main className="jarvis-hud min-h-screen text-slate-100">
      <div className="hud-grid" />
      <header className="hud-topbar">
        <div className="brand">
          <div className="brand-mark">
            <ShieldCheck size={18} />
          </div>
          <div>
            <strong>
              DOGWHISTLE<span>/AI</span>
            </strong>
            <small>JARVIS CIVIC INTELLIGENCE</small>
          </div>
        </div>
        <div className="system-stream">
          <span className="live-dot" /> SYSTEM ONLINE <b>CPU {cpu}%</b>
          <b>LAT 24MS</b>
          <b>NET SECURE</b>
        </div>
        <div className="top-actions">
          <span className="timecode">{timecode}</span>
          <Volume2 size={16} />
        </div>
      </header>

      <div className="hud-layout">
        <aside className="hud-panel ingest-panel">
          <PanelTitle icon={<Upload size={15} />} label="SIGNAL INGESTION" meta="INPUT_01" />
          <button
            className="drop-zone"
            onClick={pickFile}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              const f = e.dataTransfer.files?.[0]
              if (f) {
                setFile(f)
                setStatus(`INGESTED // ${f.name.toUpperCase()}`)
              }
            }}
          >
            <Upload size={22} />
            <strong>DROP TARGET HERE</strong>
            <small>or browse local memory</small>
            <span>TXT · MP3 · MP4 · WAV · MOV</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".txt,.md,.csv,.mp3,.wav,.mp4,.mov,.webm,.m4a"
            onChange={onFile}
          />
          <div className="queue-head">
            <span>EXTRACTION QUEUE</span>
            <span className="queue-count">{file ? '01' : '00'}</span>
          </div>
          {file ? (
            <div className="file-row">
              <div className="file-icon">
                {file.type.startsWith('audio') ? (
                  <FileAudio size={16} />
                ) : file.type.startsWith('video') ? (
                  <FileVideo size={16} />
                ) : (
                  <FileText size={16} />
                )}
              </div>
              <div className="file-info">
                <b>{file.name}</b>
                <small>{(file.size / 1024 / 1024).toFixed(2)} MB · PARSING</small>
                <div className="progress">
                  <i />
                </div>
              </div>
              <X size={14} onClick={() => setFile(null)} />
            </div>
          ) : (
            <div className="empty-queue">
              <ScanLine size={18} />
              <span>No active targets</span>
            </div>
          )}
          <div className="mini-status">
            <CheckCircle2 size={14} /> Local extraction ready
          </div>
        </aside>

        <section className="command-viewport">
          <div className="viewport-head">
            <PanelTitle icon={<Radio size={15} />} label="COMMAND VIEWPORT" meta="CORE_00" />
            <span className="secure">
              <Wifi size={13} /> ENCRYPTED
            </span>
          </div>
          <div className="orb-stage">
            <div
              className={`reactor ${listening ? 'reactor-listening' : loading ? 'reactor-processing' : ''}`}
              onClick={listen}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === ' ' && listen()}
            >
              <div className="ring ring-a" />
              <div className="ring ring-b" />
              <div className="ring ring-c" />
              <div className="reactor-core">
                <Mic2 size={28} />
                <small>{listening ? 'LISTENING' : loading ? 'PROCESSING' : 'CLICK TO SPEAK'}</small>
              </div>
            </div>
            <div className="orbit-label label-a">
              VOICE INPUT // {listening ? 'ACTIVE' : 'STANDBY'}
            </div>
            <div className="orbit-label label-b">NEURAL CORE // 2.5-FLASH</div>
          </div>
          <div className="terminal">
            <div className="terminal-line">
              <span className="prompt">JARVIS</span>
              <span className="terminal-copy">{status}</span>
              <i className="cursor" />
            </div>
            {input && <div className="terminal-input">&gt; {input}</div>}
          </div>
          <div className="suggestions">
            <button onClick={() => setInput('Run a dogwhistle scan on this statement')}>
              Run Dogwhistle Scan <ChevronRight size={13} />
            </button>
            <button onClick={() => setInput('Inspect ECI MCC indicators')}>
              Inspect MCC Indicators <ChevronRight size={13} />
            </button>
            <button onClick={() => setInput('Ingest audio target')}>
              Ingest Audio Target <ChevronRight size={13} />
            </button>
          </div>
          <div className="command-row">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a command or statement for analysis..."
              rows={2}
            />
            <button
              className={`send-button ${loading ? 'is-loading' : ''}`}
              onClick={analyze}
              disabled={loading}
            >
              <Send size={17} /> {loading ? 'SCANNING' : 'ANALYZE'}
            </button>
          </div>
          {error && (
            <div className="error-bar">
              <AlertTriangle size={15} /> {error}
            </div>
          )}
        </section>

        <aside className="hud-panel analytics-panel">
          <PanelTitle icon={<Gauge size={15} />} label="THREAT MATRIX" meta="LIVE_ANALYTICS" />
          <div className={`risk-gauge ${severityColor}`}>
            <div className="gauge-score">
              {scan.score}
              <small>/100</small>
            </div>
            <div className="gauge-label">{scan.severity.toUpperCase()} SIGNAL</div>
          </div>
          <div className="risk-legend">
            <span>LOW</span>
            <span>MED</span>
            <span>HIGH</span>
            <span>CRIT</span>
          </div>
          <div className="matrix-row">
            <span>
              <Zap size={14} /> Coded language
            </span>
            <b className={scan.dogWhistle ? 'flagged' : ''}>
              {scan.dogWhistle ? 'DETECTED' : 'CLEAR'}
            </b>
          </div>
          <div className="matrix-row">
            <span>
              <AlertTriangle size={14} /> Derogatory tone
            </span>
            <b className={scan.derogatory ? 'flagged' : ''}>
              {scan.derogatory ? 'DETECTED' : 'CLEAR'}
            </b>
          </div>
          <div className="tabs">
            {['Coded Language', 'ECI MCC Compliance', 'Audio Spectrum Analysis'].map((t) => (
              <button
                className={tab === t ? 'active' : ''}
                onClick={() => setTab(t)}
                key={t}
              >
                {t}
              </button>
            ))}
          </div>
          <div className="tab-output">
            {tab === 'Coded Language' && (
              <>
                <b>SUBTEXT INTERPRETATION</b>
                <p>{scan.subtext}</p>
                <small>
                  Affected: {scan.groups.length ? scan.groups.join(', ') : 'No groups identified'}
                </small>
              </>
            )}
            {tab === 'ECI MCC Compliance' && (
              <>
                <b>MCC INDICATORS</b>
                {scan.mccFlags.length ? (
                  <ul>
                    {scan.mccFlags.map((x) => (
                      <li key={x}>{x}</li>
                    ))}
                  </ul>
                ) : (
                  <p>No indicators flagged. Contextual review recommended.</p>
                )}
              </>
            )}
            {tab === 'Audio Spectrum Analysis' && (
              <>
                <b>MEDIA PIPELINE</b>
                <p>
                  Audio waveform and transcript extraction are routed through the same neutral
                  analysis layer.
                </p>
                <div className="spectrum">
                  {Array.from({ length: 22 }).map((_, i) => (
                    <i key={i} style={{ height: `${15 + ((i * 17) % 45)}%` }} />
                  ))}
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      <section className="bottom-strip">
        <div>
          <Activity size={15} /> <span>AGENT LOG</span>
          <b>{status}</b>
        </div>
        <div>
          <Cpu size={15} /> MODEL <b>GEMINI 2.5 FLASH</b>
        </div>
        <div>
          <KeyRound size={15} />{' '}
          <button className="key-toggle" onClick={() => setShowKey(!showKey)}>
            {showKey ? 'HIDE ACCESS KEY' : 'SECURE ACCESS KEY'}
          </button>
          {showKey && (
            <input
              className="key-input"
              type="password"
              value={key}
              onChange={(e) => saveKey(e.target.value)}
              placeholder="Paste Gemini API key"
            />
          )}
        </div>
        <div>
          <Search size={15} /> HISTORY <b>{history.length.toString().padStart(2, '0')}</b>
        </div>
      </section>
    </main>
  )
}

function PanelTitle({ icon, label, meta }: { icon: React.ReactNode; label: string; meta: string }) {
  return (
    <div className="panel-title">
      <span>
        {icon} {label}
      </span>
      <small>{meta}</small>
    </div>
  )
}

async function toBase64(file: File): Promise<string> {
  if (file.type.startsWith('text/') || /\.(txt|md|csv|srt|vtt)$/i.test(file.name)) {
    const text = await file.text()
    const bytes = new TextEncoder().encode(text)
    let binary = ''
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i])
    }
    return btoa(binary)
  }
  return new Promise<string>((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result).split(',')[1])
    r.onerror = reject
    r.readAsDataURL(file)
  })
}

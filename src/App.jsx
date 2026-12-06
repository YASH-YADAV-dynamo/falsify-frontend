import { useEffect, useState } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import Scene, { STATS } from './Scene.jsx'

const REPO = 'https://github.com/YASH-YADAV-dynamo/falsify'
// The same four commands work in bash, zsh and PowerShell.
const INSTALL = [`git clone ${REPO}`, 'cd falsify', 'cargo install --path crates/cli', 'falsify']

// One step per camera view in Scene.jsx, in the same order.
const STEPS = [
  {
    id: 'backtest',
    tag: 'Backtest',
    title: <>{STATS.backtest} on paper.</>,
    text: 'Every trade pays fees and slippage, and every setting you try is counted against you. A lucky one cannot hide.',
  },
  {
    id: 'sealed',
    tag: 'Holdout',
    title: <>The newest 20% stays sealed.</>,
    text: 'While you tune, falsify keeps the most recent data locked away. You get to open it once.',
  },
  {
    id: 'holdout',
    tag: 'Final exam',
    title: <>Opened once: <span className="neg">{STATS.holdout}</span>.</>,
    text: 'The idea that looked great fails on data it never saw. Better to find out here than with your money.',
  },
  {
    id: 'forecast',
    tag: 'Forecasts',
    title: <>Mark price and gas, with honest error bars.</>,
    text: 'p50, p90 and p99 bands, each checked against "nothing changes" on past data. If a model does not beat that, falsify says so.',
  },
]
const IDS = ['top', ...STEPS.map((s) => s.id), 'about', 'setup']

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (!e.isIntersecting) return
          e.target.classList.add('in')
          io.unobserve(e.target)
        }),
      { threshold: 0.35 },
    )
    document.querySelectorAll('section').forEach((s) => io.observe(s))
    return () => io.disconnect()
  }, [])
}

function useActive() {
  const [active, setActive] = useState(0)
  useEffect(() => {
    const on = () => {
      const mid = window.scrollY + window.innerHeight / 2
      setActive(IDS.reduce((n, id, k) => ((document.getElementById(id)?.offsetTop ?? Infinity) <= mid ? k : n), 0))
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return active
}

/** The hero's bottom strip is pinned to the screen and fades out over the first quarter screen of scroll. */
function useHeroFade() {
  useEffect(() => {
    const root = document.documentElement.style
    const on = () => {
      const v = Math.max(0, 1 - window.scrollY / (window.innerHeight * 0.25))
      root.setProperty('--hero', v.toFixed(3))
      root.setProperty('--hero-pe', v > 0.1 ? 'auto' : 'none')
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    window.addEventListener('resize', on)
    return () => {
      window.removeEventListener('scroll', on)
      window.removeEventListener('resize', on)
    }
  }, [])
}

function useSmoothScroll() {
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const lenis = new Lenis({ autoRaf: true, anchors: true, lerp: 0.07, wheelMultiplier: 0.9 })
    return () => lenis.destroy()
  }, [])
}

function Install() {
  const [done, setDone] = useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(INSTALL.join('\n'))
    setDone(true)
    setTimeout(() => setDone(false), 1400)
  }
  return (
    <div className="term">
      <div className="bar">
        <b /><b /><b />
        <button className="copy" onClick={copy}>{done ? 'copied' : 'copy'}</button>
      </div>
      <pre>{INSTALL.map((l) => <div key={l}><span className="g">$</span> {l}</div>)}</pre>
    </div>
  )
}

export default function App() {
  useSmoothScroll()
  useHeroFade()
  useReveal()
  const active = useActive()
  return (
    <>
      <Scene />
      <nav className="top">
        <a className="brand" href="#top"><i />falsify</a>
        <div className="links">
          <a href="#setup">Setup</a>
          <a className="gh" href={REPO} target="_blank" rel="noreferrer">GitHub ↗</a>
        </div>
      </nav>
      <div className="rail">
        {IDS.map((id, i) => <a key={id} href={`#${id}`} className={i === active ? 'on' : ''} aria-label={id} />)}
      </div>

      <main>
        <section id="top" className="hero">
          <div className="strip">
            <h1>Test a trading idea <span className="hl">before it costs you money.</span></h1>
            <a className="cue" href="#backtest">Scroll<span>↓</span></a>
          </div>
        </section>

        {STEPS.map((s) => (
          <section key={s.id} id={s.id} className="step">
            <div className="card">
              <p className="tag">{s.tag}</p>
              <h2>{s.title}</h2>
              <p className="lead">{s.text}</p>
            </div>
          </section>
        ))}

        <section id="about" className="step">
          <div className="card">
            <p className="tag">falsify</p>
            <h2>Built to break your idea before the market does.</h2>
            <p className="lead">For quants testing strategies and market makers sizing spreads. Runs on Linux, macOS and Windows.</p>
          </div>
        </section>

        <section id="setup" className="step">
          <div className="card wide">
            <h2>Install</h2>
            <Install />
            <p className="note">Needs <a href="https://rustup.rs" target="_blank" rel="noreferrer">Rust</a> and Git. AI keys and more in the <a href={`${REPO}#setup`} target="_blank" rel="noreferrer">README ↗</a></p>
          </div>
        </section>
      </main>

      <footer>
        <span>falsify is open source. Not financial advice.</span>
        <a href={REPO} target="_blank" rel="noreferrer">github.com/YASH-YADAV-dynamo/falsify</a>
      </footer>
    </>
  )
}

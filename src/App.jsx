import { useEffect, useState } from 'react'
import Scene from './Scene.jsx'

const REPO = 'https://github.com/YASH-YADAV-dynamo/falsify'
const CLONE = `git clone ${REPO}`
const IDS = ['top', 'test', 'predict', 'start']

function useReveal() {
  useEffect(() => {
    const io = new IntersectionObserver(
      (es) => es.forEach((e) => e.target.classList.toggle('in', e.isIntersecting)),
      { threshold: 0.3 },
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
      const i = IDS.reduce((n, id, k) => (document.getElementById(id).offsetTop <= mid ? k : n), 0)
      setActive(i)
    }
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return active
}

function Term({ children }) {
  return (
    <div className="term">
      <div className="bar"><b /><b /><b /></div>
      <pre>{children}</pre>
    </div>
  )
}

function CopyBox({ text }) {
  const [done, setDone] = useState(false)
  const copy = () => {
    navigator.clipboard?.writeText(text)
    setDone(true)
    setTimeout(() => setDone(false), 1400)
  }
  return (
    <div className="install">
      <code>{text}</code>
      <button onClick={copy}>{done ? 'copied' : 'copy'}</button>
    </div>
  )
}

export default function App() {
  useReveal()
  const active = useActive()
  return (
    <>
      <Scene />
      <nav className="top">
        <a className="brand" href="#top"><i />falsify</a>
        <a className="gh" href={REPO} target="_blank" rel="noreferrer">GitHub ↗</a>
      </nav>
      <div className="rail">
        {IDS.map((id, i) => <a key={id} href={`#${id}`} className={i === active ? 'on' : ''} aria-label={id} />)}
      </div>

      <section id="top">
        <div className="panel">
          <span className="eyebrow"><span className="pulse" />Open source · Rust CLI · Bybit data</span>
          <h1>Test a trading idea<br /><span className="hl">before it costs you money.</span></h1>
          <p className="lead"><strong>falsify backtests the way a skeptical quant would.</strong> Fees included, no peeking at the future, and a final exam your idea can only take once. It also forecasts mark price and gas for market makers.</p>
          <div className="btns">
            <a className="btn p" href="#start">Install in 1 minute</a>
            <a className="btn g" href={REPO} target="_blank" rel="noreferrer">View the code ↗</a>
          </div>
        </div>
      </section>

      <section id="test">
        <div className="panel right wide">
          <p className="tag">01 <span>/ 03</span> &nbsp;Honest backtests</p>
          <h2>It tells you the return,<br /><span className="hl">then why not to believe it.</span></h2>
          <p className="lead"><strong>Fees and slippage on every trade. The newest 20% of data stays sealed</strong> until you open it once. Every variation you try is counted against you.</p>
          <Term>{`$ falsify backtest sma_cross BTCUSDT --years 2

  return          `}<span className="r">-48.8%</span>{`   buy & hold `}<span className="r">-34.9%</span>{`
  deflated sharpe `}<span className="r">0.17</span>{`    `}<span className="d">(below 0.95: probably luck)</span>{`

  `}<span className="y">!</span>{` too few trades to trust this result
  `}<span className="y">!</span>{` holdout sealed: run `}<span className="g">--final</span>{` once, not twice

(ᵔᴥᵔ) I tried to break it. It broke itself first.`}</Term>
          <p className="without"><b>Without it</b>Most backtests are flattered by free trading and by trying 50 settings and showing the best one.</p>
        </div>
      </section>

      <section id="predict">
        <div className="panel wide">
          <p className="tag">02 <span>/ 03</span> &nbsp;For market makers and brokers</p>
          <h2>Mark price and gas,<br /><span className="hl">with the proof next to them.</span></h2>
          <p className="lead"><strong>Forecasts in basis points, checked against "nothing changes" on past data.</strong> If a model does not beat that baseline, the tool says so.</p>
          <Term>{`$ falsify predict gas --horizon 5

  base fee now   0.1 gwei   rising
  in 5 blocks    p50 0.1   p90 0.1   p99 0.2 gwei
  walk-forward   p50 error `}<span className="g">5.7%</span>{` vs naive 6.6%

  `}<span className="g">ok</span>{`  beats 'gas stays the same'
  `}<span className="g">ok</span>{`  p90 band is honest
  next block 0.132 gwei `}<span className="d">(exact)</span></Term>
          <p className="without"><b>Be honest</b>From 1-minute candles, mark price beats "stays put" only about one minute out. Tick data is next.</p>
        </div>
      </section>

      <section id="start">
        <div className="panel right wide">
          <p className="tag">03 <span>/ 03</span> &nbsp;Start</p>
          <h2>Talk your idea through.<br /><span className="hl">Then break it.</span></h2>
          <div className="who">
            <div><h3>Quants</h3><p>Describe an idea in your own language. An AI quant critiques it, then writes the strategy file.</p></div>
            <div><h3>Market makers and brokers</h3><p>Forecast mark price and gas cost to size spreads and hedges. Add your own model in one file.</p></div>
            <div><h3>Everyone</h3><p>Runs on Linux, macOS and Windows. Data is cached, so nothing downloads twice.</p></div>
          </div>
          <CopyBox text={CLONE} />
          <div className="btns"><a className="btn p" href={`${REPO}#setup`} target="_blank" rel="noreferrer">Setup for your OS ↗</a></div>
        </div>
      </section>

      <footer>
        <span>falsify · open source. Not financial advice.</span>
        <a href={REPO} target="_blank" rel="noreferrer">github.com/YASH-YADAV-dynamo/falsify</a>
      </footer>
    </>
  )
}

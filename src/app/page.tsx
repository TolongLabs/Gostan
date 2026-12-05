import Link from 'next/link'
import { Brand, Glyph } from '@/components/gostan/brand'
import { WebsiteHeader } from '@/components/gostan/website-header'
export default function HomePage() {
  return (
    <div className="ll-product ll-landing">
      <WebsiteHeader />
      <section className="ll-hero" aria-labelledby="last-metre">
        <h1 id="last-metre">
          Own the
          <br />
          Last Metre.
        </h1>
        <div className="ll-hero-links">
          <Link className="ll-hero-start" href="/plan">
            Start parking practice <Glyph name="arrow-right" size={16} />
          </Link>
          <a href="#parking-drill">
            Explore the drill <Glyph name="caret-down" size={16} />
          </a>
        </div>
      </section>
      <div className="ll-editorial">
        <section className="ll-intro" id="parking-drill">
          <div>
            <h2>Practise the Moment That Makes You Hesitate</h2>
            <p>
              A horn behind you. A gap that looks too tight. Tell Gostan which moment feels hard and rehearse it on a
              George Town shophouse street or in a market parking court.
            </p>
          </div>
          <Link className="ll-text-button" href="/plan">
            Try the parking drill
          </Link>
        </section>
        <div className="ll-story-grid">
          <section className="ll-driver-words">
            <small>The Driver’s Words</small>
            <blockquote>“Parking is fine until the car behind me honks.”</blockquote>
            <p>The horn adds pressure, so we’ll practise with a car moving closer behind you before adding the honk.</p>
          </section>
          <section className="ll-ladder">
            <h3>One Street, Three Conditions</h3>
            <ol>
              {['Three car lengths behind', 'Two car lengths behind', 'One short honk'].map((v, i) => (
                <li key={v}>
                  <span>0{i + 1}</span>
                  {v}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <section className="ll-two-devices">
          <div>
            <h3>Your Phone Is the Wheel</h3>
            <p>
              Drive using the keyboard, or pair your phone to steer. The street stays on your desktop. On the phone,
              turn to steer and use the pedals to move or brake.
            </p>
          </div>
          <div className="ll-phone-illustration" aria-hidden="true">
            <small>Phone Controller</small>
            <b>0°</b>
            <div>
              <span>Brake</span>
              <span>Move</span>
            </div>
          </div>
        </section>
      </div>
      <footer className="ll-footer">
        <div className="ll-footer-links">
          <Brand />
          <div className="ll-footer-practice">
            <b>Practice</b>
            <Link href="/plan">Practice Plan</Link>
            <Link href="/practice?course=parallel">Parallel Parking</Link>
            <Link href="/practice?course=reverse-bay">Reverse Bay Parking</Link>
            <Link href="/practice?course=training-range">JPJ-Style Training Range</Link>
            <Link href="/practice?course=range-hill">Hill Start</Link>
            <Link href="/journal/history">Session History</Link>
          </div>
          <div>
            <b>Insights</b>
            <Link href="/journal/analytics">Analytics</Link>
          </div>
          <div>
            <b>Controller</b>
            <Link href="/controller">Pair a Phone</Link>
          </div>
        </div>
        <span className="ll-footer-word" aria-hidden="true">
          Gostan
        </span>
      </footer>
    </div>
  )
}

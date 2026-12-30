import { Shields } from './Shields'
import { useState } from 'react'

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** The path a new user takes: plan the week, do the workout, watch it add up. */
const SLIDES = [
  {
    title: 'Plan your week.',
    body: 'Pick your workout days and how long. We build your workouts from the equipment you have.',
    art: (
      <div className="intro-days">
        {DAYS.map((d, i) => <span key={i} className={i < 5 ? 'on' : ''}>{d}</span>)}
      </div>
    ),
  },
  {
    title: 'Finish the timer.',
    body: 'Tap Start and work through your exercises. A day counts when the full timer ends. Rest days are free.',
    art: <div className="intro-ring">20:00</div>,
  },
  {
    title: 'Watch it grow.',
    body: 'Hit your weekly number to build a streak bonus. Miss a week and a shield protects it.',
    art: (
      <div className="intro-grow">
        <div className="intro-hearts"><Shields left={3} total={3} size={36} /></div>
        <div className="intro-tiers"><span>Week ✓</span><span>Month ✓</span><span>Quarter ✓</span><span>Year ✓</span></div>
      </div>
    ),
  },
]

/** Three short slides. `last` names the final button ("Set my goal" the first time, "Done" when replayed). */
export function Intro({ last, onDone }: { last: string; onDone(): void }) {
  const [i, setI] = useState(0)
  const slide = SLIDES[i]
  const final = i === SLIDES.length - 1
  return (
    <div className="overlay intro" role="dialog" aria-label="How Streak works">
      <div className="intro-body">
        <button className="chip intro-skip" onClick={onDone}>Skip</button>
        <div className="intro-art">{slide.art}</div>
        <h2>{slide.title}</h2>
        <p className="intro-text">{slide.body}</p>
        <div className="intro-dots" aria-hidden>
          {SLIDES.map((_, k) => <i key={k} className={k === i ? 'on' : ''} />)}
        </div>
        <div className="row">
          {i > 0 && <button className="btn ghost" onClick={() => setI(i - 1)}>Back</button>}
          <button className="btn primary big" onClick={() => (final ? onDone() : setI(i + 1))}>{final ? last : 'Next'}</button>
        </div>
      </div>
    </div>
  )
}

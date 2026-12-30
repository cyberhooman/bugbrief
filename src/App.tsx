import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  FilePenLine,
  ImagePlus,
  LockKeyhole,
  ShieldCheck,
  SquareDashed,
  X,
} from 'lucide-react'
import { compose, toMarkdown, type Edits, type Field } from './engine/agent.ts'
import { hideSelection, mask } from './engine/privacy.ts'
import { samples, type SampleID } from './engine/examples.ts'
import { decode, exampleScreenshot, scan, type Evidence } from './engine/evidence.ts'
import {
  capabilities,
  estimate,
  consult,
  answerText,
  refineGuide,
  local,
  type Plan,
} from './engine/guides.ts'
import { list, remove, similar, type Saved } from './engine/library.ts'
import { copyText } from './engine/export.ts'
import { GuideModal, Header, Modal, Picker, Trail } from './components/Elements.tsx'
import { Attachment, MaskEditor } from './components/Evidence.tsx'
import { EditDialog, Followup, Preview } from './components/Report.tsx'
import { Library, Past, Review } from './components/Publish.tsx'
import { History } from './components/History.tsx'
import { readSelection, saveSelection, createBook } from './engine/history.ts'
import { lookup } from '../shared/casebook.ts'
import { Related, Findings, CheckQuestion, InvestigationNote } from './components/Findings.tsx'
import { investigate, requestFor, recordCheck, withInvestigation } from './engine/investigate.ts'
import { type Answers, readFacts, classify, isDoubleReceipt, reportText } from './engine/observations.ts'

type Dialog =
  | 'help'
  | 'box'
  | 'image'
  | 'edit'
  | 'review'
  | 'past'
  | 'overwrite'
  | 'selection'
  | 'reset'
  | 'findings'
  | 'history'
  | undefined
type Pending = { message: string; action: () => void }
function App() {
  const [page, view] = useState<'desk' | 'saved'>('desk')
  const [sample, choose] = useState<SampleID | undefined>(samples[0].id)
  const [note, setNote] = useState<string>(samples[0].notes)
  const [answers, respond] = useState<Edits>({}),
    [edits, correct] = useState<Edits>({})
  const [image, attach] = useState<Evidence | undefined>(() => exampleScreenshot(samples[0].id))
  const [progress, update] = useState(0),
    [checked, verify] = useState(false)
  const [hidden, toggle] = useState(false),
    [drag, highlight] = useState(false)
  const [modal, show] = useState<Dialog>(),
    [key, select] = useState<Field>('title')
  const [initial, setMode] = useState<'download' | 'save'>('download')
  const [saved, store] = useState<Saved[]>([]),
    [viewing, open] = useState<string>(),
    [cap, setCap] = useState(local)
  const [copied, flag] = useState(false),
    [toast, say] = useState('')
  const [dirty, mark] = useState(false),
    [pending, queue] = useState<Pending>()
  const [selected, range] = useState<{ start: number; end: number }>()
  const area = useRef<HTMLTextAreaElement>(null),
    reader = useRef<AbortController | null>(null)
  const [returnToExport, resume] = useState(false)
  const [selection, selectHistory] = useState(readSelection)
  const personal = useMemo(() => createBook(saved, selection), [saved, selection])
  const [checks, setChecks] = useState<Answers>({})
  const [citation, setCitation] = useState('')
  const [ocrText, setOcrText] = useState('')
  const [initialized, ready] = useState(false)
  const [iteration, rerun] = useState(0)
  const base = useMemo(() => {
    const result = compose(note, edits, answers)
    if (ocrText && !edits.observed && answers.observed === ocrText) {
      result.sources.observed.forEach((source) => (source.origin = 'suggestion'))
    }
    return result
  }, [note, edits, answers, ocrText])
  const [remote, updatePlan] = useState<{ key: string; plan: Plan; connected: boolean }>()
  const genericCheckout = remote?.key.startsWith('checkout-') && !remote.plan.orderCheck
  const { topic, known } = requestFor(
    base,
    checks,
    !!(answers.context || edits.context),
    !genericCheckout,
  )
  const library = remote?.plan.library ?? cap.library
  const displayed = { ...cap, library, archive: cap.archive && library !== 'unavailable' }
  const planKey = topic + '-' + known + '-' + iteration
  const personalMode = cap.mode === 'local' && personal.records.length > 0
  const plan = useMemo(() => {
    const choice = remote?.key === planKey ? remote.plan : estimate({ topic, known })
    return personalMode ? { ...choice, index: lookup(personal, topic) } : choice
  }, [remote, planKey, topic, known, personalMode, personal])
  const planning = !initialized || (cap.planner && cap.mode !== 'local' && remote?.key !== planKey)
  const guide = refineGuide(plan.guide, base.report.expected, plan.library)
  const info = useMemo(() => investigate(base.report, checks, plan), [base, checks, plan])
  const fingerprint = info?.related.length
    ? JSON.stringify([
        info.library,
        info.index?.revision,
        info.index?.kind,
        info.related.slice(0, 5).map((m) => m.card),
      ])
    : ''
  const cite = !!citation && citation === fingerprint
  const setCite = (active: boolean) => setCitation(active ? fingerprint : '')
  const draft = useMemo(
    () =>
      withInvestigation(
        base,
        info,
        edits.title !== undefined ||
          (base.sources.title[0] !== base.sources.observed[0] && !!base.sources.title.length),
        cite,
      ),
    [base, info, edits, cite],
  )
  const checkedOut = Object.keys(checks).length > 0
  function changeChecks(newChecks: Answers) {
    setChecks(newChecks)
    setCite(false)
    mark(true)
    flag(false)
  }
  function clearEvidence() {
    setChecks({})
    setCite(false)
    setOcrText('')
  }
  function reloadGuide() {
    ready(false)
    void capabilities().then((state) => {
      setCap(state)
      rerun((n) => n + 1)
      ready(true)
    })
  }
  useEffect(() => {
    if (!cap.planner) return
    const task = new AbortController()
    const timer = setTimeout(
      () =>
        consult({ topic, known }, task.signal)
          .then((result) => {
            if (!task.signal.aborted) updatePlan({ key: planKey, plan: result, connected: true })
          })
          .catch(() => {
            if (task.signal.aborted) return
            const fallback = estimate({ topic, known })
            if (cap.mode !== 'local') fallback.library = 'unavailable'
            updatePlan({ key: planKey, plan: fallback, connected: false })
          }),
      180,
    )
    return () => {
      clearTimeout(timer)
      task.abort()
    }
  }, [topic, known, cap.planner, cap.mode, planKey])
  const found = useMemo(() => similar(draft.report, saved), [draft, saved])
  const past = saved.find((i) => i.id === viewing)
  const textCount = draft.findings.length + (note.match(/\[private hidden\]/g)?.length ?? 0),
    imageCount = image?.boxes.length || 0
  const active = !!note.trim() || Object.keys(answers).length > 0 || Object.keys(edits).length > 0
  const edited = Object.keys(edits).length > 0 || Object.keys(answers).length > 0 || checkedOut || cite
  const processing = image?.status === 'scanning'
  const newTab = (tab: 'desk' | 'saved') => {
    view(tab)
    window.scrollTo(0, 0)
  }
  function refresh() {
    return list()
      .then(store)
      .catch(() => say('Browser storage is unavailable. Download a copy instead.'))
  }
  useEffect(() => {
    void refresh()
    void capabilities().then((state) => {
      setCap(state)
      ready(true)
    })
    return () => reader.current?.abort()
  }, [])
  useEffect(() => {
    if (!toast && !copied) return
    const timer = setTimeout(() => {
      say('')
      flag(false)
    }, 3100)
    return () => clearTimeout(timer)
  }, [toast, copied])
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = true
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])
  function request(message: string, action: () => void) {
    queue({ message, action })
    show('overwrite')
  }
  function load(id?: SampleID) {
    const start = () => {
      reader.current?.abort()
      choose(id)
      setNote(samples.find((s) => s.id === id)?.notes ?? '')
      attach(id ? exampleScreenshot(id) : undefined)
      respond({})
      clearEvidence()
      correct({})
      mark(false)
      toggle(false)
      verify(false)
      range(undefined)
      view('desk')
      flag(false)
      say('')
      window.scrollTo(0, 0)
      if (!id) requestAnimationFrame(() => area.current?.focus())
    }
    if (dirty)
      request(
        'This replaces your current notes, edits and screenshot. Saved briefs stay in your library.',
        start,
      )
    else start()
  }
  function change(value: string) {
    const apply = () => {
      setNote(value)
      choose(undefined)
      mark(!!value || (!!image && image.status !== 'example'))
      range(undefined)
      if (image?.status === 'example' && !value.startsWith(note.slice(0, 25))) {
        attach(undefined)
        verify(false)
      }
      correct({})
      respond({})
      clearEvidence()
      flag(false)
    }
    if (edited)
      request('Changing the source resets the draft, including your answers and manual edits.', () => {
        apply()
        requestAnimationFrame(() => area.current?.focus())
      })
    else apply()
  }
  function clearImage() {
    reader.current?.abort()
    attach(undefined)
    verify(false)
    mark(true)
  }
  async function upload(file: File) {
    if (modal) return
    const task = new AbortController()
    reader.current?.abort()
    reader.current = task
    try {
      const evidence = await decode(file)
      if (task.signal.aborted) return
      if (sample && !dirty) {
        setNote('')
        respond({})
        clearEvidence()
        correct({})
        toggle(false)
      }
      choose(undefined)
      attach(evidence)
      verify(false)
      mark(true)
      update(0)
      range(undefined)
      const timeout = setTimeout(() => {
        if (reader.current === task) {
          task.abort()
          attach({ ...evidence, status: 'manual' })
          say('Please mark any private areas manually.')
        }
      }, 45000)
      try {
        const res = await scan(evidence, update, task.signal)
        if (!task.signal.aborted) {
          attach({ ...evidence, ...res, status: 'scanned' })
          say('Image read. Check the masks before export.')
        }
      } catch {
        if (!task.signal.aborted) {
          attach({ ...evidence, status: 'manual' })
          say('Automatic masks unavailable. Review the screenshot by hand.')
        }
      } finally {
        clearTimeout(timeout)
      }
    } catch (err) {
      if (!task.signal.aborted)
        say(
          err instanceof Error && err.message.startsWith('Choose')
            ? err.message
            : 'Could not read this image. Choose another PNG, JPEG or WebP.',
        )
    }
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = e.clipboardData?.files[0]
      if (page === 'desk' && !modal && file?.type.startsWith('image/')) {
        e.preventDefault()
        void upload(file)
      }
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  })
  function answer(field: Field, v: string) {
    const s = mask(v.trim())
    const a =
      field === 'context' && guide
        ? [draft.report.context, answerText(guide, s)].filter(Boolean).join('\n')
        : s
    const patch = { ...edits }
    delete patch[field]
    correct(patch)
    respond({ ...answers, [field]: a })
    mark(true)
    flag(false)
  }
  const inspect = (field: Field) => {
    select(field)
    show('edit')
  }
  const close = () => show(undefined)
  const viewPast = (id: string) => {
    open(id)
    show('past')
  }
  const exportBrief = (mode: 'save' | 'download') => {
    setMode(mode)
    show('review')
  }
  const focusImage = (fromExport = false) => {
    resume(fromExport)
    show('image')
  }
  const doneImage = () => {
    show(returnToExport ? 'review' : undefined)
    resume(false)
  }
  function maskText() {
    const field = area.current
    const span =
      field && field.selectionStart !== field.selectionEnd
        ? { start: field.selectionStart, end: field.selectionEnd }
        : selected
    if (!span || hidden) {
      show('selection')
      return
    }
    change(hideSelection(note, span.start, span.end))
    range(undefined)
  }
  return (
    <>
      <Header
        saved={saved.length}
        tab={page}
        view={newTab}
        help={() => show('help')}
        box={() => show('box')}
        cap={displayed}
      />
      <main>
        {page === 'desk' ? (
          <>
            <div className="desk-heading">
              <div className="desk-title">
                <h1>Report desk</h1>
                <Trail />
              </div>
              <Picker sample={sample} onPick={load} onNew={() => load()} />
            </div>
            <div className="workspace">
              <section className="intake" aria-label="Report source">
                <div
                  className={'card source' + (drag ? ' dragging' : '')}
                  onDragOver={(e) => {
                    if (e.dataTransfer.types.includes('Files')) {
                      e.preventDefault()
                      highlight(true)
                    }
                  }}
                  onDragLeave={(e) => {
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) highlight(false)
                  }}
                  onDrop={(e) => {
                    e.preventDefault()
                    highlight(false)
                    const file = e.dataTransfer.files[0]
                    if (file) void upload(file)
                  }}
                >
                  {drag && (
                    <div className="drag-label">
                      <ImagePlus />
                      Drop a screenshot
                    </div>
                  )}
                  <div className="source-head">
                    <div className="heading">
                      <FilePenLine size={19} />
                      <h2>
                        <label htmlFor="note">Raw notes</label>
                      </h2>
                    </div>
                    <button
                      className={'quiet manual' + (selected ? ' selected' : '')}
                      title="Replace selected text with a privacy label"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={maskText}
                    >
                      <SquareDashed size={15} />
                      Mask selection
                    </button>
                  </div>
                  <div className="entry">
                    <textarea
                      id="note"
                      value={hidden ? mask(note) : note}
                      readOnly={hidden}
                      maxLength={12000}
                      autoComplete="off"
                      spellCheck={false}
                      onSelect={(e) => {
                        const t = e.currentTarget
                        range(
                          t.selectionStart !== t.selectionEnd && !hidden
                            ? { start: t.selectionStart, end: t.selectionEnd }
                            : undefined,
                        )
                      }}
                      onChange={(e) => change(e.currentTarget.value)}
                      placeholder={
                        'Paste a message or describe what happened.\n\nWhat did you do? What did you see? What did you expect?'
                      }
                    />
                  </div>
                  <div className="source-foot">
                    <button
                      className="toggle-mask"
                      aria-pressed={hidden}
                      onClick={() => {
                        toggle(!hidden)
                        range(undefined)
                      }}
                    >
                      {hidden ? <Eye size={15} /> : <EyeOff size={15} />}
                      {hidden
                        ? 'Show original'
                        : textCount === 1
                          ? '1 ' + (draft.findings[0]?.kind || 'detail') + ' masked in draft'
                          : textCount
                            ? textCount + ' details masked in draft'
                            : 'Preview masked text'}
                    </button>
                    <span className="counter">{note.length.toLocaleString()} / 12,000</span>
                  </div>
                  <Attachment
                    value={image}
                    progress={progress}
                    select={upload}
                    remove={clearImage}
                    review={() => focusImage()}
                    reviewed={checked}
                  />
                </div>
                {planning && (active || image?.hint) ? (
                  <div className="new-hint" role="status">
                    <ShieldCheck size={18} /> Checking the guide…
                  </div>
                ) : info?.prompt ? (
                  <CheckQuestion
                    source={info.library}
                    question={info.prompt}
                    answer={(value) => changeChecks(recordCheck(checks, info.prompt!, value))}
                    canRevise={info.prompt.key !== 'count'}
                    revise={() => show('findings')}
                  />
                ) : info?.receipt && !plan.next ? (
                  <InvestigationNote info={info} open={() => show('findings')} />
                ) : active || (image && !processing) ? (
                  <Followup
                    key={String(plan.next) + guide?.name}
                    next={plan.next}
                    answer={answer}
                    guide={guide}
                    reset={() => inspect('frequency')}
                    origin={plan.library}
                    hint={!draft.report.observed ? image?.hint : undefined}
                    addHint={() => {
                      setOcrText(image?.hint || '')
                      answer('observed', image?.hint || '')
                    }}
                  />
                ) : (
                  <div className="new-hint">
                    <ShieldCheck size={19} />
                    <p>
                      Your notes and screenshots stay in this browser. Select text to hide sensitive
                      details before export.
                    </p>
                  </div>
                )}
              </section>
              <Preview
                draft={draft}
                active={active}
                changed={edited}
                inspect={inspect}
                reading={processing || planning}
                insight={
                  info && !planning ? (
                    <Related info={info} open={() => show('findings')} cited={cite} />
                  ) : undefined
                }
                count={textCount + imageCount}
                copied={copied}
                reset={() => show('reset')}
                review={exportBrief}
                like={found?.report.title}
                openSimilar={() => {
                  if (found) viewPast(found.id)
                }}
                copy={async () => {
                  try {
                    await copyText(toMarkdown(draft.report))
                    flag(true)
                    say('Copied report text only')
                  } catch {
                    say('Clipboard unavailable. Use Review & export.')
                  }
                }}
              />
            </div>
          </>
        ) : (
          <Library
            items={saved}
            view={viewPast}
            back={() => newTab('desk')}
            count={personalMode ? personal.records.length : 0}
            configure={() => show('history')}
          />
        )}
        <footer>
          <span>
            <LockKeyhole size={14} />
            Private by default. Review before sharing.
          </span>
          <button onClick={() => show('help')}>
            How it works <ArrowSmall />
          </button>
        </footer>
      </main>
      {modal === 'edit' && (
        <EditDialog
          field={key}
          draft={draft}
          fixes={edits}
          original={withInvestigation(compose(note, {}, answers), info, false, cite)}
          save={(patch) => {
            if (
              patch.observed !== edits.observed ||
              patch.context !== edits.context ||
              patch.steps !== edits.steps ||
              patch.title !== edits.title
            ) {
              const revised = compose(note, patch, answers).report
              if (
                classify(revised) !== 'checkout' ||
                !isDoubleReceipt(reportText(revised)) ||
                JSON.stringify(readFacts(revised)) !== JSON.stringify(readFacts(base.report))
              )
                setChecks({})
              setCite(false)
            }
            correct(patch)
            mark(true)
            flag(false)
            close()
          }}
          close={close}
        />
      )}
      {modal === 'image' && image && (
        <MaskEditor
          value={image}
          save={(boxes) => {
            attach({ ...image, boxes })
            verify(true)
            mark(true)
            doneImage()
          }}
          close={doneImage}
        />
      )}
      {modal === 'review' && (
        <Review
          report={draft.report}
          image={image}
          profile={info ? { topic: info.topic, signs: info.conflict ? [] : info.signs } : undefined}
          box={displayed.archive}
          counts={{ text: textCount, image: imageCount }}
          initial={initial}
          close={close}
          editImage={() => focusImage(true)}
          finish={(msg) => {
            if (msg.startsWith('Saved in this')) {
              void refresh()
              mark(false)
            }
            say(msg)
            close()
          }}
        />
      )}
      {modal === 'past' && past && (
        <Past
          item={past}
          close={close}
          notify={say}
          remove={async () => {
            try {
              await remove(past.id)
              if (selection.keys.includes(past.id)) {
                const next = {
                  ...selection,
                  revision: Math.min(selection.revision + 1, 999999),
                  keys: selection.keys.filter((id) => id !== past.id),
                }
                selectHistory(next)
                setCite(false)
                try {
                  saveSelection(next)
                } catch {
                  /* Removed reports cannot be matched. */
                }
              }
              await refresh()
              close()
              say('Brief deleted')
            } catch {
              say('Could not delete this brief.')
            }
          }}
        />
      )}
      {modal === 'history' && (
        <History
          items={saved}
          local={cap.mode === 'local'}
          selection={selection}
          close={close}
          apply={(next) => {
            saveSelection(next)
            selectHistory(next)
            setCite(false)
            close()
            say(next.keys.length ? 'Comparison history updated' : 'Using example history')
          }}
        />
      )}
      {modal === 'findings' && info && (
        <Findings
          info={info}
          cite={cite}
          canReset={checkedOut}
          setCite={(value) => {
            setCite(value)
            mark(true)
            flag(false)
          }}
          change={(count) => {
            changeChecks({ count })
            close()
          }}
          reset={() => {
            changeChecks({})
            close()
          }}
          close={close}
        />
      )}
      {(modal === 'help' || modal === 'box') && (
        <GuideModal
          close={close}
          box={modal === 'box'}
          cap={displayed}
          topic={topic}
          known={known}
          connected={remote?.key === planKey && remote.connected}
          index={plan.index}
          planning={planning}
          reload={reloadGuide}
        />
      )}
      {modal === 'selection' && (
        <Modal title="Hide a detail" close={close}>
          <div className="explain">
            <p>
              Select text in your original notes, then choose Mask selection. This permanently replaces
              that text in the notes.
            </p>
            <p>
              To keep the original while hiding it in the draft, put double brackets around it, like{' '}
              <code>[[a private name]]</code>.
            </p>
          </div>
          <div className="modal-foot">
            <button
              className="btn primary"
              onClick={() => {
                close()
                toggle(false)
                requestAnimationFrame(() => area.current?.focus())
              }}
            >
              <Check size={17} />
              Back to notes
            </button>
          </div>
        </Modal>
      )}
      {(modal === 'overwrite' || modal === 'reset') && (
        <Modal title={modal === 'reset' ? 'Reset your changes?' : 'Replace current work?'} close={close}>
          <div className="explain">
            <p>
              {modal === 'reset'
                ? 'This removes manual edits and answers. The original notes and screenshot stay in place.'
                : pending?.message}
            </p>
          </div>
          <div className="modal-foot">
            <button className="btn subtle" onClick={close}>
              Cancel
            </button>
            <button
              className="btn primary"
              onClick={() => {
                if (modal === 'reset') {
                  correct({})
                  respond({})
                  clearEvidence()
                  flag(false)
                } else pending?.action()
                close()
                queue(undefined)
              }}
            >
              {modal === 'reset' ? 'Reset draft' : 'Replace'}
            </button>
          </div>
        </Modal>
      )}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {toast}
          <button aria-label="Dismiss message" onClick={() => say('')}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  )
}
function ArrowSmall() {
  return <span aria-hidden="true">↗</span>
}
export default App

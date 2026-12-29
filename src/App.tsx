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
  signals,
  estimate,
  consult,
  answerText,
  local,
  type Plan,
} from './engine/guides.ts'
import { list, remove, similar, type Saved } from './engine/library.ts'
import { copyText } from './engine/export.ts'
import { GuideModal, Header, Modal, Picker, Trail } from './components/Elements.tsx'
import { Attachment, MaskEditor } from './components/Evidence.tsx'
import { EditDialog, Followup, Preview } from './components/Report.tsx'
import { Library, Past, Review } from './components/Publish.tsx'

type Dialog =
  'help' | 'box' | 'image' | 'edit' | 'review' | 'past' | 'overwrite' | 'selection' | 'reset' | undefined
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
  const draft = useMemo(() => compose(note, edits, answers), [note, edits, answers])
  const { topic, known } = signals(
    draft.report.title + ' ' + draft.report.observed + ' ' + draft.report.steps,
    draft.missing,
    !!(answers.context || edits.context),
  )
  const [remote, updatePlan] = useState<{ key: string; plan: Plan; connected: boolean }>()
  const library = remote?.plan.library ?? cap.library
  const displayed = { ...cap, library, archive: cap.archive && library !== 'unavailable' }
  const planKey = topic + '-' + known
  const plan = remote?.key === planKey ? remote.plan : estimate({ topic, known })
  const guide = plan.guide ?? undefined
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
  const edited = Object.keys(edits).length > 0 || Object.keys(answers).length > 0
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
    void capabilities().then(setCap)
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
                {active || image?.hint ? (
                  <Followup
                    key={String(plan.next) + guide?.name}
                    next={plan.next}
                    answer={answer}
                    guide={guide}
                    reset={() => inspect('frequency')}
                    origin={plan.library}
                    hint={!draft.report.observed ? image?.hint : undefined}
                    addHint={() => answer('observed', image?.hint || '')}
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
                reading={processing}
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
          <Library items={saved} view={viewPast} back={() => newTab('desk')} />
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
          original={compose(note, {}, answers)}
          save={(patch) => {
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
              await refresh()
              close()
              say('Brief deleted')
            } catch {
              say('Could not delete this brief.')
            }
          }}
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

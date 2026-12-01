import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Pencil, X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { fetchLifeline, saveLifeline, type LifelineProfile } from '../lib/lifelineData'
import { getCurrentYearInTimeZone, getLifelineProgress, getLifelineValidationError } from '../lib/lifeline'

type LifelineDialogMode = 'loading' | 'error' | 'setup' | 'view' | 'edit'

type LifelineForm = {
    birthYear: string
    lifeExpectancy: string
}

function getTentativeYearOfDeath(form: LifelineForm) {
    if (!form.birthYear.trim() || !form.lifeExpectancy.trim()) return null
    const birthYear = Number(form.birthYear)
    const lifeExpectancy = Number(form.lifeExpectancy)
    if (!Number.isInteger(birthYear) || !Number.isInteger(lifeExpectancy)) return null
    return birthYear + lifeExpectancy
}

export function LifelineDialog({
    open,
    onOpenChange,
    now,
}: {
    open: boolean
    onOpenChange: (open: boolean) => void
    now: Date
}) {
    const { session } = useAuth()
    const userId = session?.user.id
    const dialogRef = useRef<HTMLDialogElement | null>(null)
    const birthYearRef = useRef<HTMLInputElement | null>(null)
    const [mode, setMode] = useState<LifelineDialogMode>('loading')
    const [profile, setProfile] = useState<LifelineProfile | null>(null)
    const [form, setForm] = useState<LifelineForm>({ birthYear: '', lifeExpectancy: '' })
    const [error, setError] = useState('')
    const [toast, setToast] = useState('')
    const [saving, setSaving] = useState(false)
    const [retryCount, setRetryCount] = useState(0)
    const currentYearResult = (() => {
        try {
            return { year: getCurrentYearInTimeZone(now, profile?.timezone), error: '' }
        } catch {
            return { year: null, error: 'The current year could not be determined from your time zone.' }
        }
    })()

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return
        if (open && !dialog.open) dialog.showModal()
        if (!open && dialog.open) dialog.close()
    }, [open])

    useEffect(() => {
        if (!open || !userId) return

        let active = true
        void fetchLifeline(userId)
            .then((loadedProfile) => {
                if (!active) return
                setProfile(loadedProfile)
                setForm(loadedProfile.birth_year === null || loadedProfile.death_year === null
                    ? { birthYear: '', lifeExpectancy: '' }
                    : {
                        birthYear: String(loadedProfile.birth_year),
                        lifeExpectancy: String(loadedProfile.death_year - loadedProfile.birth_year),
                    })
                setMode(loadedProfile.birth_year === null ? 'setup' : 'view')
            })
            .catch((loadError: unknown) => {
                if (!active) return
                setError(loadError instanceof Error ? loadError.message : 'Unable to load your Lifeline. Please try again.')
                setMode('error')
            })

        return () => {
            active = false
        }
    }, [open, retryCount, userId])

    useEffect(() => {
        if (mode !== 'setup' && mode !== 'edit') return
        birthYearRef.current?.focus()
    }, [mode])

    useEffect(() => {
        if (!toast) return
        const timer = window.setTimeout(() => setToast(''), 2500)
        return () => window.clearTimeout(timer)
    }, [toast])

    function closeDialog() {
        setProfile(null)
        setMode('loading')
        setForm({ birthYear: '', lifeExpectancy: '' })
        setError('')
        setToast('')
        onOpenChange(false)
    }

    function startEditing() {
        if (!profile || profile.birth_year === null || profile.death_year === null) return
        setToast('')
        setForm({
            birthYear: String(profile.birth_year),
            lifeExpectancy: String(profile.death_year - profile.birth_year),
        })
        setError('')
        setMode('edit')
    }

    function cancelForm() {
        setError('')
        if (mode === 'setup') {
            closeDialog()
            return
        }
        if (profile?.birth_year !== null && profile?.death_year !== null && profile) {
            setForm({
                birthYear: String(profile.birth_year),
                lifeExpectancy: String(profile.death_year - profile.birth_year),
            })
        }
        setMode('view')
    }

    async function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (saving || currentYearResult.year === null) return

        if (!userId) {
            setError('Sign in to save your Lifeline.')
            return
        }

        const validationError = getLifelineValidationError(
            form.birthYear,
            form.lifeExpectancy,
            currentYearResult.year,
        )
        if (validationError) {
            setError(validationError)
            return
        }

        setSaving(true)
        setError('')
        let saved = false
        try {
            await saveLifeline(Number(form.birthYear), Number(form.lifeExpectancy))
            saved = true
            const refreshedProfile = await fetchLifeline(userId)
            const birthYear = refreshedProfile.birth_year
            const deathYear = refreshedProfile.death_year
            if (birthYear === null || deathYear === null) {
                throw new Error('Lifeline was saved, but the updated values could not be loaded. Close and reopen to refresh.')
            }
            setProfile(refreshedProfile)
            setForm({
                birthYear: String(birthYear),
                lifeExpectancy: String(deathYear - birthYear),
            })
            setToast('Lifeline saved.')
            setMode('view')
        } catch (saveError) {
            setError(saved
                ? 'Lifeline was saved, but the updated values could not be loaded. Close and reopen to refresh.'
                : saveError instanceof Error
                    ? saveError.message
                    : 'Unable to save your Lifeline. Please check the values and try again.')
        } finally {
            setSaving(false)
        }
    }

    const lifelineBirthYear = profile?.birth_year ?? null
    const lifelineDeathYear = profile?.death_year ?? null
    const progress = lifelineBirthYear !== null && lifelineDeathYear !== null && currentYearResult.year !== null
        ? getLifelineProgress(lifelineBirthYear, lifelineDeathYear, currentYearResult.year)
        : null

    return (
        <dialog
            id="lifeline-dialog"
            className="manage-dialog lifeline-dialog"
            ref={dialogRef}
            aria-labelledby="lifeline-dialog-title"
            aria-modal="true"
            onClose={closeDialog}
        >
            <div className="manage-form">
                <header className="manage-dialog-header">
                    <div>
                        <p className="eyebrow">PRIVATE / DISPLAY ONLY</p>
                        <h2 id="lifeline-dialog-title">Lifeline</h2>
                    </div>
                    <div className="lifeline-dialog-actions">
                        {mode === 'view' && (
                            <button
                                type="button"
                                className="dialog-close-button"
                                aria-label="Edit Lifeline"
                                onClick={startEditing}
                            >
                                <Pencil size={17} aria-hidden="true" />
                            </button>
                        )}
                        <button
                            type="button"
                            className="dialog-close-button"
                            aria-label="Close Lifeline"
                            onClick={closeDialog}
                        >
                            <X size={19} aria-hidden="true" />
                        </button>
                    </div>
                </header>

                {mode === 'loading' ? (
                    <p className="lifeline-message" role="status">Loading your Lifeline...</p>
                ) : mode === 'error' ? (
                    <div className="lifeline-message">
                        <p className="lifeline-error" role="alert">{error}</p>
                        <button
                            type="button"
                            className="secondary-button"
                            onClick={() => {
                                setError('')
                                setMode('loading')
                                setRetryCount((count) => count + 1)
                            }}
                        >
                            Try again
                        </button>
                    </div>
                ) : mode === 'setup' || mode === 'edit' ? (
                    <form className="lifeline-form" onSubmit={(event) => void handleSave(event)} noValidate>
                        <label htmlFor="lifeline-birth-year">Birth year</label>
                        <input
                            id="lifeline-birth-year"
                            ref={birthYearRef}
                            type="number"
                            inputMode="numeric"
                            min={1900}
                            max={currentYearResult.year ?? undefined}
                            step="1"
                            value={form.birthYear}
                            onChange={(event) => {
                                setForm((current) => ({ ...current, birthYear: event.target.value }))
                                setError('')
                            }}
                        />
                        <label htmlFor="lifeline-life-expectancy">Life expectancy (years)</label>
                        <input
                            id="lifeline-life-expectancy"
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={130}
                            step="1"
                            value={form.lifeExpectancy}
                            onChange={(event) => {
                                setForm((current) => ({ ...current, lifeExpectancy: event.target.value }))
                                setError('')
                            }}
                        />
                        <p className="lifeline-estimate" aria-live="polite">
                            Tentative Year of Death: {getTentativeYearOfDeath(form) ?? '—'}
                        </p>
                        <p className="lifeline-help">Use your best estimate. You can change it any time.</p>
                        {currentYearResult.error && <p className="lifeline-error" role="alert">{currentYearResult.error}</p>}
                        {error && <p className="lifeline-error" role="alert">{error}</p>}
                        <div className="manage-form-actions">
                            <button type="button" className="secondary-button" onClick={cancelForm} disabled={saving}>
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="primary-button"
                                disabled={saving || currentYearResult.year === null}
                            >
                                {saving ? 'Saving...' : 'Save Lifeline'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="lifeline-view">
                        {toast && <p className="lifeline-toast" role="status">{toast}</p>}
                        {currentYearResult.error ? (
                            <p className="lifeline-error" role="alert">{currentYearResult.error}</p>
                        ) : progress && lifelineBirthYear !== null && lifelineDeathYear !== null ? (
                            <>
                                <svg
                                    className="lifeline-ring"
                                    viewBox="0 0 320 320"
                                    role="img"
                                    aria-label={`${progress.filled} of ${progress.total} years complete`}
                                >
                                    <g transform="translate(160 160)">
                                        {Array.from({ length: progress.total }, (_, index) => {
                                            const major = (index + 1) % 10 === 0
                                            const current = index === progress.currentIndex
                                            const filled = index < progress.filled
                                            const dense = progress.total >= 100
                                            const angle = (index / progress.total) * 360
                                            const length = major ? 16 : 10
                                            let width = dense ? 1.1 : 1.5
                                            if (major) width = dense ? 1.8 : 2.4
                                            if (filled) width = dense ? 2.3 : 3.2
                                            if (current) width = dense ? 3.5 : 4.5

                                            return (
                                                <rect
                                                    key={index}
                                                    className={`lifeline-tick${filled ? ' is-filled' : ''}${current ? ' is-current' : ''}${major ? ' is-major' : ''}`}
                                                    x={-width / 2}
                                                    y={-145}
                                                    width={width}
                                                    height={length}
                                                    rx={width / 2}
                                                    transform={`rotate(${angle})`}
                                                    style={{ animationDelay: `${Math.min(index * 4, 360)}ms` }}
                                                />
                                            )
                                        })}
                                    </g>
                                </svg>
                                <p className="lifeline-caption">
                                    Born {lifelineBirthYear} - Tentative Year of Death {lifelineDeathYear}
                                </p>
                                {progress.passed && (
                                    <div className="lifeline-passed">
                                        <p>Your Tentative Year of Death has passed. Update your estimate.</p>
                                        <button type="button" className="secondary-button" onClick={startEditing}>
                                            Update estimate
                                        </button>
                                    </div>
                                )}
                            </>
                        ) : (
                            <p className="lifeline-error" role="alert">Your Lifeline could not be displayed.</p>
                        )}
                    </div>
                )}
            </div>
        </dialog>
    )
}

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { X } from 'lucide-react'
import { useAuth } from '../auth/useAuth'
import { usePersonalDataEncryption } from '../auth/PersonalDataEncryptionContext'
import { decryptPersonalText, encryptPersonalText, isEncryptedText } from '../lib/personalDataEncryption'
import { supabase } from '../lib/supabaseClient'

export type AffirmationsDialogMode = 'closed' | 'view' | 'edit'

const affirmationsContext = 'affirmations.encrypted_content'

function parseAffirmations(value: string) {
    let parsed: unknown
    try {
        parsed = JSON.parse(value)
    } catch (error) {
        throw new Error('Your saved affirmations are invalid. You can replace them by editing the list.', { cause: error })
    }

    if (!Array.isArray(parsed) || !parsed.every((affirmation) => typeof affirmation === 'string')) {
        throw new Error('Your saved affirmations have an invalid format. You can replace them by editing the list.')
    }

    return parsed.map((affirmation: string) => affirmation.trim()).filter(Boolean)
}

function getErrorMessage(error: unknown) {
    return error instanceof Error ? error.message : 'Unable to process your affirmations.'
}

export function AffirmationsDialog({
    mode,
    onModeChange,
}: {
    mode: AffirmationsDialogMode
    onModeChange: (mode: AffirmationsDialogMode) => void
}) {
    const { session } = useAuth()
    const { isEnabled } = usePersonalDataEncryption()
    const dialogRef = useRef<HTMLDialogElement | null>(null)
    const [loadedData, setLoadedData] = useState<{ userId: string; affirmations: string[] } | null>(null)
    const [draft, setDraft] = useState<{ userId: string; value: string } | null>(null)
    const [loadStatus, setLoadStatus] = useState<{ userId: string; status: 'ready' | 'error' } | null>(null)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const userId = session?.user.id
    const isOpen = mode !== 'closed'
    const loading = isOpen && isEnabled && Boolean(userId) && loadStatus?.userId !== userId
    const currentDraft = draft && draft.userId === userId ? draft.value : ''
    const currentAffirmations = loadedData && loadStatus && loadedData.userId === userId && loadStatus.userId === userId && loadStatus.status === 'ready'
        ? loadedData.affirmations
        : []

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return
        if (isOpen && !dialog.open) dialog.showModal()
        if (!isOpen && dialog.open) dialog.close()
    }, [isOpen])

    useEffect(() => {
        if (!isOpen || !isEnabled || !userId) return
        const accountUserId: string = userId

        let active = true

        async function loadAffirmations() {
            const { data, error: queryError } = await supabase
                .from('affirmations')
                .select('encrypted_content')
                .eq('user_id', accountUserId)
                .maybeSingle()

            if (queryError) throw new Error(`Unable to load affirmations: ${queryError.message}`)

            let loaded: string[] = []
            if (data) {
                if (!isEncryptedText(data.encrypted_content)) {
                    throw new Error('Saved affirmations are not encrypted. They were not displayed.')
                }
                const decrypted = await decryptPersonalText(data.encrypted_content, accountUserId, affirmationsContext)
                loaded = parseAffirmations(decrypted)
            }

            if (!active) return
            setLoadedData({ userId: accountUserId, affirmations: loaded })
            setDraft({ userId: accountUserId, value: loaded.join('\n') })
            setLoadStatus({ userId: accountUserId, status: 'ready' })
        }

        void loadAffirmations()
            .catch((loadError: unknown) => {
                if (!active) return
                setError(getErrorMessage(loadError))
                setLoadStatus({ userId: accountUserId, status: 'error' })
            })

        return () => {
            active = false
        }
    }, [isEnabled, isOpen, userId])

    async function handleSave(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        if (!userId || saving || !isEnabled) return

        setSaving(true)
        setError('')
        try {
            const nextAffirmations = currentDraft.split('\n').map((line) => line.trim()).filter(Boolean)
            const encryptedContent = await encryptPersonalText(
                JSON.stringify(nextAffirmations),
                userId,
                affirmationsContext,
            )
            if (!isEncryptedText(encryptedContent)) {
                throw new Error('Affirmations could not be encrypted. Enable and unlock personal-data encryption first.')
            }

            const { error: saveError } = await supabase
                .from('affirmations')
                .upsert({
                    user_id: userId,
                    encrypted_content: encryptedContent,
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'user_id' })

            if (saveError) throw new Error(`Unable to save affirmations: ${saveError.message}`)

            setLoadedData({ userId, affirmations: nextAffirmations })
            setDraft({ userId, value: nextAffirmations.join('\n') })
            setLoadStatus({ userId, status: 'ready' })
            onModeChange('view')
        } catch (saveError) {
            setError(getErrorMessage(saveError))
        } finally {
            setSaving(false)
        }
    }

    return (
        <dialog
            className="manage-dialog affirmations-dialog"
            ref={dialogRef}
            aria-labelledby="affirmations-dialog-title"
            onClose={() => {
                setLoadedData(null)
                setDraft(null)
                setLoadStatus(null)
                setError('')
                onModeChange('closed')
            }}
        >
            <div className="manage-form">
                <header className="manage-dialog-header">
                    <div>
                        <p className="eyebrow">LEVELUP / PRIVATE DATA</p>
                        <h2 id="affirmations-dialog-title">Affirmations</h2>
                    </div>
                    <button
                        type="button"
                        className="dialog-close-button"
                        aria-label="Close affirmations"
                        onClick={() => onModeChange('closed')}
                    >
                        <X size={19} aria-hidden="true" />
                    </button>
                </header>

                {!isEnabled ? (
                    <div className="affirmations-encryption-notice">
                        <p>Enable personal-data encryption before setting affirmations. They are encrypted with your account passphrase before being saved.</p>
                        <Link to="/settings" onClick={() => onModeChange('closed')}>Open encryption settings</Link>
                    </div>
                ) : loading ? (
                    <p className="affirmations-message" role="status">Loading your affirmations...</p>
                ) : mode === 'edit' ? (
                    <form className="affirmations-form" onSubmit={(event) => void handleSave(event)}>
                        <label htmlFor="affirmations-editor">One affirmation per line</label>
                        <textarea
                            id="affirmations-editor"
                            value={currentDraft}
                            onChange={(event) => {
                                if (userId) setDraft({ userId, value: event.target.value })
                            }}
                            placeholder={'I am making progress every day.\nI can handle challenges with patience.'}
                            rows={8}
                        />
                        <p className="affirmations-note">Encrypted on this device with your account passphrase before it reaches the database.</p>
                        {error && <p className="affirmations-error" role="alert">{error}</p>}
                        <div className="manage-form-actions">
                            <button type="button" className="secondary-button" onClick={() => onModeChange('view')} disabled={saving}>
                                Cancel
                            </button>
                            <button type="submit" className="primary-button" disabled={saving}>
                                {saving ? 'Saving...' : 'Save affirmations'}
                            </button>
                        </div>
                    </form>
                ) : (
                    <div className="affirmations-view">
                        {error && <p className="affirmations-error" role="alert">{error}</p>}
                        {currentAffirmations.length > 0 ? (
                            <ul className="affirmations-list">
                                {currentAffirmations.map((affirmation, index) => (
                                    <li key={`${index}-${affirmation}`}>{affirmation}</li>
                                ))}
                            </ul>
                        ) : (
                            <p className="affirmations-message">No affirmations yet. Add a few words to guide your day.</p>
                        )}
                        <div className="manage-form-actions">
                            <button type="button" className="primary-button" onClick={() => onModeChange('edit')}>
                                Set affirmations
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </dialog>
    )
}

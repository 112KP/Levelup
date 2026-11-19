import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Capacitor } from '@capacitor/core'
import { Share } from '@capacitor/share'
import { Backpack, CircleUserRound, LogOut, RefreshCw, ScrollText, Share2, ShieldCheck } from 'lucide-react'
import { HashRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './auth/useAuth'
import { CornerFrame } from './components/status/CornerFrame'
import { StatusWindow } from './components/status/StatusWindow'
import { ManageDungeonsPage } from './pages/ManageDungeonsPage'
import { HistoryPage } from './pages/HistoryPage'
import { HomePage } from './pages/HomePage'
import { ItemsPage } from './pages/ItemsPage'
import { InventoryPage } from './pages/InventoryPage'
import { ManageQuestsPage } from './pages/ManageQuestsPage'
import { SkillsPage } from './pages/SkillsPage'
import { TitlesPage } from './pages/TitlesPage'
import { DeleteAccountPage } from './pages/DeleteAccountPage'
import { ResetAccountPage } from './pages/ResetAccountPage'
import { SettingsPage } from './pages/SettingsPage'
import { ManualPage } from './pages/ManualPage'
import { TimezoneProvider } from './auth/TimezoneProvider'
import { AbilityStreakProvider } from './auth/AbilityStreakProvider'
import { PersonalDataEncryptionProvider } from './auth/PersonalDataEncryptionProvider'
import { AffirmationsDialog, type AffirmationsDialogMode } from './components/AffirmationsDialog'
import { supabase } from './lib/supabaseClient'
import { decryptPersonalText, encryptPersonalText } from './lib/personalDataEncryption'
import {
    signInWithGoogle,
    signInWithPassword,
    signUpWithPassword,
} from './services/authService'
import './App.css'

const appUrl = 'https://112kp.github.io/Levelup/'

const navItems = [
    { to: '/', label: 'Home' },
    { to: '/profile', label: 'View Profile' },
    { to: '/quests/manage', label: 'Manage Quests' },
    { to: '/dungeons/manage', label: 'Manage Dungeons' },
    { to: '/inventory/manage', label: 'Manage Inventory' },
    { to: '/skills', label: 'Skills' },
    { to: '/titles', label: 'Titles' },
    { to: '/history', label: 'History' },
    { to: '/settings', label: 'Settings' },
    { to: '/manual', label: 'Player Manual' },
]

type ProfileNavigationMenuProps = {
    showRefresh: boolean
    refreshing: boolean
    onRefresh: () => void
    onOpenAffirmations: (mode: AffirmationsDialogMode) => void
}

function ProfileNavigationMenu({ showRefresh, refreshing, onRefresh, onOpenAffirmations }: ProfileNavigationMenuProps) {
    const { logout } = useAuth()
    const [open, setOpen] = useState(false)
    const [logoutError, setLogoutError] = useState('')
    const [shareFeedback, setShareFeedback] = useState<{ message: string; isError: boolean } | null>(null)
    const [signingOut, setSigningOut] = useState(false)
    const menuRef = useRef<HTMLDivElement | null>(null)

    useEffect(() => {
        if (!open) return
        function handlePointerDown(event: PointerEvent) {
            if (!menuRef.current?.contains(event.target as Node)) setOpen(false)
        }
        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('pointerdown', handlePointerDown)
        document.addEventListener('keydown', handleKeyDown)
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown)
            document.removeEventListener('keydown', handleKeyDown)
        }
    }, [open])

    async function handleLogout() {
        setLogoutError('')
        setSigningOut(true)
        try {
            await logout()
            setOpen(false)
        } catch {
            setLogoutError('Unable to sign out. Please try again.')
        } finally {
            setSigningOut(false)
        }
    }

    async function copyAppLink() {
        setShareFeedback(null)
        try {
            try {
                await navigator.clipboard.writeText(appUrl)
            } catch {
                const textArea = document.createElement('textarea')
                textArea.value = appUrl
                textArea.style.position = 'fixed'
                textArea.style.opacity = '0'
                document.body.appendChild(textArea)
                try {
                    textArea.select()
                    if (!document.execCommand('copy')) throw new Error('Clipboard copy was not successful.')
                } finally {
                    textArea.remove()
                }
            }
            setShareFeedback({ message: 'App link copied.', isError: false })
        } catch {
            setShareFeedback({ message: 'Unable to copy the app link. Please try again.', isError: true })
        }
    }

    async function handleShareApp() {
        setShareFeedback(null)
        try {
            if (Capacitor.isNativePlatform()) {
                await Share.share({
                    title: 'Levelup',
                    text: 'Check out Levelup!',
                    url: appUrl,
                    dialogTitle: 'Share Levelup',
                })
            } else if (navigator.share) {
                await navigator.share({
                    title: 'Levelup',
                    text: 'Check out Levelup!',
                    url: appUrl,
                })
            } else {
                await copyAppLink()
                return
            }
            setOpen(false)
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') return
            setShareFeedback({ message: 'Unable to open the share menu. You can copy the app link instead.', isError: true })
        }
    }

    return (
        <div className="workspace-header-actions">
            {showRefresh && (
                <>
                    <NavLink
                        to="/inventory"
                        className="home-refresh-button"
                        aria-label="Inventory"
                        title="Inventory"
                    >
                        <Backpack size={19} aria-hidden="true" />
                    </NavLink>
                    <button
                        className="home-refresh-button"
                        type="button"
                        aria-label="Open affirmations"
                        title="Affirmations"
                        onClick={() => onOpenAffirmations('view')}
                    >
                        <ScrollText size={19} aria-hidden="true" />
                    </button>
                    <button
                        className={`home-refresh-button${refreshing ? ' is-refreshing' : ''}`}
                        type="button"
                        aria-label="Refresh home"
                        title="Refresh home"
                        disabled={refreshing}
                        onClick={onRefresh}
                    >
                        <RefreshCw size={19} aria-hidden="true" />
                    </button>
                </>
            )}
            <div className="profile-menu-anchor" ref={menuRef}>
                <button
                    className="profile-button"
                    type="button"
                    aria-label="Open navigation menu"
                    aria-haspopup="true"
                    aria-expanded={open}
                    aria-controls="profile-menu"
                    onClick={() => setOpen((current) => !current)}
                >
                    <CircleUserRound size={22} aria-hidden="true" />
                </button>
                {open && (
                    <>
                        <button className="profile-menu-backdrop" type="button" aria-label="Close navigation menu" onClick={() => setOpen(false)} />
                        <nav className="profile-menu" id="profile-menu" aria-label="Main navigation">
                            {navItems.map(({ to, label }) => (
                                <NavLink
                                    key={to}
                                    to={to}
                                    end={to === '/' || to === '/inventory'}
                                    className={({ isActive }) => isActive ? 'profile-menu-link is-active' : 'profile-menu-link'}
                                    onClick={() => setOpen(false)}
                                >
                                    {label}
                                </NavLink>
                            ))}
                            <button
                                className="profile-menu-link profile-menu-action"
                                type="button"
                                onClick={() => {
                                    setOpen(false)
                                    onOpenAffirmations('edit')
                                }}
                            >
                                <ScrollText size={16} aria-hidden="true" />
                                <span>Set Affirmations</span>
                            </button>
                            <button
                                className="profile-menu-link profile-menu-logout"
                                type="button"
                                disabled={signingOut}
                                onClick={() => void handleLogout()}
                            >
                                <LogOut size={16} aria-hidden="true" />
                                <span>{signingOut ? 'Signing out...' : 'Sign out'}</span>
                            </button>
                            <button className="profile-menu-link profile-menu-action" type="button" onClick={() => void handleShareApp()}>
                                <Share2 size={16} aria-hidden="true" />
                                <span>Share App</span>
                            </button>
                            {shareFeedback && (
                                <p className={`profile-menu-feedback${shareFeedback.isError ? ' is-error' : ''}`} role={shareFeedback.isError ? 'alert' : 'status'}>
                                    {shareFeedback.message}
                                </p>
                            )}
                            {logoutError && <p className="profile-menu-error" role="alert">{logoutError}</p>}
                            <a className="profile-menu-link" href={`${import.meta.env.BASE_URL}privacy-policy.html`}>
                                Privacy policy
                            </a>
                        </nav>
                    </>
                )}
            </div>
        </div>
    )
}

function AuthScreen() {
    const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [busy, setBusy] = useState(false)

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setError('')
        setMessage('')

        if (!email.trim() || password.length < 8) {
            setError('Enter a valid email and a password with at least 8 characters.')
            return
        }

        setBusy(true)
        const result =
            mode === 'sign-in'
                ? await signInWithPassword(email.trim(), password)
                : await signUpWithPassword(email.trim(), password)
        setBusy(false)

        if (result.error) {
            setError(result.error.message)
            return
        }

        if (mode === 'sign-up' && !result.data.session) {
            setMessage('Check your email to confirm your account before signing in.')
        }
    }

    async function handleGoogleSignIn() {
        setError('')
        setBusy(true)
        const { error: googleError } = await signInWithGoogle()
        setBusy(false)

        if (googleError) {
            setError(googleError.message)
        }
    }

    return (
        <main className="auth-layout">
            <section className="auth-intro">
                <p className="eyebrow">LEVELUP / PRIVATE WORKSPACE</p>
                <h1>Make progress visible.</h1>
                <p className="intro-copy">
                    A focused home for the work, ideas, and milestones you want to keep
                    moving.
                </p>
            </section>

            <section className="auth-panel" aria-labelledby="auth-title">
                <div className="panel-heading">
                    <div className="icon-mark" aria-hidden="true">
                        <ShieldCheck size={20} />
                    </div>
                    <div>
                        <p className="eyebrow">WELCOME BACK</p>
                        <h2 id="auth-title">
                            {mode === 'sign-in' ? 'Sign in' : 'Create your account'}
                        </h2>
                    </div>
                </div>

                <form onSubmit={handleSubmit} className="auth-form">
                    <label htmlFor="email">Email</label>
                    <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />

                    <label htmlFor="password">Password</label>
                    <input
                        id="password"
                        type="password"
                        minLength={8}
                        autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />

                    {error && <p className="form-message error">{error}</p>}
                    {message && <p className="form-message success">{message}</p>}

                    <button type="submit" className="primary-button" disabled={busy}>
                        {busy ? 'Working...' : mode === 'sign-in' ? 'Sign in' : 'Sign up'}
                    </button>
                </form>

                <div className="divider">
                    <span>or</span>
                </div>

                <button
                    type="button"
                    className="secondary-button"
                    onClick={handleGoogleSignIn}
                    disabled={busy}
                >
                    Continue with Google
                </button>

                <p className="auth-switch">
                    {mode === 'sign-in' ? 'New to Levelup?' : 'Already have an account?'}{' '}
                    <button
                        type="button"
                        className="text-button"
                        onClick={() => {
                            setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
                            setError('')
                            setMessage('')
                        }}
                    >
                        {mode === 'sign-in' ? 'Create an account' : 'Sign in'}
                    </button>
                </p>
                <p className="auth-legal-links">
                    <a href={`${import.meta.env.BASE_URL}privacy-policy.html`}>Privacy policy</a>
                    <span aria-hidden="true">·</span>
                    <a href={`${import.meta.env.BASE_URL}delete-account.html`}>Request account deletion</a>
                </p>
            </section>
        </main>
    )
}

function WelcomePlayerDialog({ userId }: { userId: string }) {
    const dialogRef = useRef<HTMLDialogElement | null>(null)
    const nameInputRef = useRef<HTMLInputElement | null>(null)
    const [profileName, setProfileName] = useState<string | null>(null)
    const [playerName, setPlayerName] = useState('')
    const [profileError, setProfileError] = useState('')
    const [saveError, setSaveError] = useState('')
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [retry, setRetry] = useState(0)
    const needsWelcome = !loading && (Boolean(profileError) || !profileName?.trim())

    useEffect(() => {
        let active = true

        async function loadProfile() {
            setLoading(true)
            setProfileName(null)

            try {
                const retryDelays = [500, 1000, 2000]
                let retryIndex = 0

                while (active) {
                    const { data, error } = await supabase
                        .from('profiles')
                        .select('display_name')
                        .eq('user_id', userId)
                        .maybeSingle()

                    if (error && /jwt issued at future/i.test(error.message)) {
                        const delay = retryDelays[retryIndex]
                        if (delay !== undefined) {
                            retryIndex += 1
                            await new Promise<void>((resolve) => window.setTimeout(resolve, delay))
                            continue
                        }
                    }

                    if (!active) return
                    if (error) {
                        setProfileError(error.message)
                    } else if (!data) {
                        setProfileError('Your player profile could not be found.')
                    } else {
                        const displayName = await decryptPersonalText(data.display_name, userId, 'profiles.display_name')
                        if (!active) return
                        setProfileError('')
                        setProfileName(displayName)
                        setPlayerName(displayName ?? '')
                    }
                    break
                }
            } catch (error) {
                if (active) {
                    setProfileError(error instanceof Error ? error.message : 'Unable to load your player profile.')
                }
            } finally {
                if (active) setLoading(false)
            }
        }

        void loadProfile()
        return () => {
            active = false
        }
    }, [userId, retry])

    useEffect(() => {
        const dialog = dialogRef.current
        if (!dialog) return

        if (needsWelcome) {
            if (!dialog.open) dialog.showModal()
            if (!profileError) nameInputRef.current?.focus()
        } else if (dialog.open) {
            dialog.close()
        }
    }, [needsWelcome, profileError])

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const displayName = playerName.trim()
        if (!displayName || saving) {
            setSaveError('Enter a player name to continue.')
            return
        }

        setSaving(true)
        setSaveError('')
        try {
            const encryptedDisplayName = await encryptPersonalText(displayName, userId, 'profiles.display_name')
            const { data, error } = await supabase
                .from('profiles')
                .update({ display_name: encryptedDisplayName })
                .eq('user_id', userId)
                .select('user_id')
                .maybeSingle()

            if (error) throw error
            if (!data) throw new Error('Your player profile could not be found.')
            setProfileName(displayName)
        } catch (error) {
            setSaveError(error instanceof Error ? error.message : 'Unable to save your player name.')
        } finally {
            setSaving(false)
        }
    }

    return (
        <dialog
            className="welcome-dialog"
            ref={dialogRef}
            aria-labelledby="welcome-player-title"
            onCancel={(event) => event.preventDefault()}
        >
            <div className="welcome-dialog-content">
                {profileError ? (
                    <>
                        <p className="eyebrow">LEVELUP / PLAYER SETUP</p>
                        <h2 id="welcome-player-title">We couldn&apos;t load your profile</h2>
                        <p className="welcome-dialog-copy" role="alert">{profileError}</p>
                        <button
                            className="primary-button"
                            type="button"
                            disabled={loading}
                            onClick={() => setRetry((current) => current + 1)}
                        >
                            {loading ? 'Trying again...' : 'Try again'}
                        </button>
                    </>
                ) : (
                    <form onSubmit={handleSubmit}>
                        <p className="eyebrow">LEVELUP / PLAYER SETUP</p>
                        <h2 id="welcome-player-title">Welcome to the world!</h2>
                        <p className="welcome-dialog-copy">Choose a name for your player.</p>
                        <label htmlFor="welcome-player-name">Player name</label>
                        <input
                            ref={nameInputRef}
                            id="welcome-player-name"
                            type="text"
                            autoComplete="nickname"
                            value={playerName}
                            onChange={(event) => {
                                setPlayerName(event.target.value)
                                setSaveError('')
                            }}
                            required
                        />
                        {saveError && <p className="welcome-dialog-error" role="alert">{saveError}</p>}
                        <button className="primary-button" type="submit" disabled={saving}>
                            {saving ? 'Saving...' : 'Enter the world'}
                        </button>
                    </form>
                )}
            </div>
        </dialog>
    )
}

function AppShell() {
    const { session, refreshSession } = useAuth()
    const location = useLocation()
    const isWideManagementPage = ['/quests/manage', '/inventory', '/dungeons/manage', '/manual']
        .some((path) => location.pathname === path || location.pathname.startsWith(`${path}/`))
    const [homeRefresh, setHomeRefresh] = useState<(() => Promise<void>) | null>(null)
    const [refreshing, setRefreshing] = useState(false)
    const [affirmationsDialogMode, setAffirmationsDialogMode] = useState<AffirmationsDialogMode>('closed')
    const registerHomeRefresh = useCallback((refresh: (() => Promise<void>) | null) => {
        setHomeRefresh(() => refresh)
    }, [])

    async function refreshHome() {
        if (!homeRefresh || refreshing) return
        setRefreshing(true)
        try {
            if (await refreshSession()) {
                await homeRefresh()
            }
        } finally {
            setRefreshing(false)
        }
    }

    const routeContent = (
        <Routes>
            <Route path="/" element={<HomePage onRefreshReady={registerHomeRefresh} />} />
            <Route path="/home" element={<Navigate to="/" replace />} />
            <Route path="/profile" element={<StatusWindow />} />
            <Route path="/quests" element={<Navigate to="/quests/manage" replace />} />
            <Route path="/quests/manage/new" element={<ManageQuestsPage />} />
            <Route path="/quests/manage/:questId/edit" element={<ManageQuestsPage />} />
            <Route path="/quests/manage" element={<ManageQuestsPage />} />
            <Route path="/today" element={<Navigate to="/" replace />} />
            <Route path="/titles" element={<TitlesPage />} />
            <Route path="/skills" element={<SkillsPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/inventory/manage/new" element={<ItemsPage />} />
            <Route path="/inventory/manage/:itemId/edit" element={<ItemsPage />} />
            <Route path="/inventory/manage" element={<ItemsPage />} />
            <Route path="/items" element={<Navigate to="/inventory/manage" replace />} />
            <Route path="/dungeons" element={<Navigate to="/dungeons/manage" replace />} />
            <Route path="/dungeons/manage/new" element={<ManageDungeonsPage />} />
            <Route path="/dungeons/manage/:dungeonId/edit" element={<ManageDungeonsPage />} />
            <Route path="/dungeons/manage" element={<ManageDungeonsPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/manual" element={<ManualPage />} />
            <Route path="/delete-account" element={<DeleteAccountPage />} />
            <Route path="/reset-account" element={<ResetAccountPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
    )

    return (
        <div className={`workspace-shell${isWideManagementPage ? ' wide-management-shell' : ''}`}>
            {session && <WelcomePlayerDialog userId={session.user.id} />}
            <header className="workspace-header">
                <NavLink to="/" className="workspace-brand">LEVELUP <i>/</i> SYSTEM</NavLink>
                <ProfileNavigationMenu
                    showRefresh={location.pathname === '/'}
                    refreshing={refreshing}
                    onRefresh={() => void refreshHome()}
                    onOpenAffirmations={setAffirmationsDialogMode}
                />
            </header>
            <AffirmationsDialog mode={affirmationsDialogMode} onModeChange={setAffirmationsDialogMode} />

            <main className="management-main">
                {location.pathname === '/profile'
                    ? routeContent
                    : <CornerFrame className="management-frame">{routeContent}</CornerFrame>}
            </main>
        </div>
    )
}

function App() {
    const { session, loading, authError, refreshError } = useAuth()

    if (loading) {
        return <main className="loading-screen">Loading your workspace...</main>
    }

    if (!session) {
        return (
            <>
                {authError && (
                    <p className="auth-startup-error" role="alert">
                        Authentication could not be restored: {authError}
                    </p>
                )}
                <AuthScreen />
            </>
        )
    }

    return (
        <>
            {refreshError && (
                <p className="auth-startup-error" role="alert">
                    Authentication warning: {refreshError}
                </p>
            )}
            <HashRouter>
                <PersonalDataEncryptionProvider>
                    <TimezoneProvider>
                        <AbilityStreakProvider>
                            <AppShell />
                        </AbilityStreakProvider>
                    </TimezoneProvider>
                </PersonalDataEncryptionProvider>
            </HashRouter>
        </>
    )
}

export default App

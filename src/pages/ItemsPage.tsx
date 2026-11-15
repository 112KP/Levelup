import { useCallback, useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import {
    buildItemEffectJson,
    createItem,
    deleteItem,
    fetchItems,
    formatEquipmentAbilitySummary,
    formatItemUseEffectSummary,
    normalizeItemEffects,
    toggleEquip,
    updateItem,
} from '../lib/items'
import type { ItemEffects } from '../lib/items'
import { EffectBuilder } from '../components/items/EffectBuilder'
import type { ItemRow, ItemType } from '../types/database.types'
import { VITAL_LABELS } from '../lib/vitals'

const rarityColors: Record<string, string> = {
    common: 'gray',
    rare: 'blue',
    epic: 'purple',
    legendary: 'gold',
}

const defaultForm = {
    name: '',
    description: '',
    item_type: 'equipment' as ItemType,
    rarity: 'common' as ItemRow['rarity'],
    quantity: 1,
    is_equipped: false,
    stat_bonus: {} as ItemEffects,
}

function getItemForm(item: ItemRow) {
    return {
        name: item.name,
        description: item.description ?? '',
        item_type: item.item_type,
        rarity: item.rarity,
        quantity: item.quantity,
        is_equipped: item.is_equipped && item.quantity > 0,
        stat_bonus: normalizeItemEffects(item.stat_bonus),
    }
}

export function ItemsPage() {
    const { session } = useAuth()
    const navigate = useNavigate()
    const location = useLocation()
    const { itemId } = useParams<{ itemId: string }>()
    const userId = session?.user.id ?? ''
    const editingId = itemId ?? null
    const isFormPage = location.pathname !== '/inventory/manage'
    const [items, setItems] = useState<ItemRow[]>([])
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')
    const [formError, setFormError] = useState('')
    const [filter, setFilter] = useState<'all' | ItemType>('all')
    const [effectFilter, setEffectFilter] = useState<'all' | 'hp' | 'mp' | 'emotion' | 'energy' | 'fatigue' | 'gold'>('all')
    const [form, setForm] = useState(defaultForm)
    const [busy, setBusy] = useState(false)
    const [busyItemId, setBusyItemId] = useState<string | null>(null)

    useEffect(() => {
        const previousTitle = document.title
        document.title = 'Manage Inventory | Levelup'
        return () => {
            document.title = previousTitle
        }
    }, [])

    const loadItems = useCallback(async () => {
        if (!userId) return
        setLoading(true)
        const { data, error: queryError } = await fetchItems(userId)
        if (queryError) {
            setError(queryError.message || 'Unable to load items.')
            setLoading(false)
            return
        }
        setItems(data ?? [])
        setError('')
        setLoading(false)
    }, [userId])

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        void loadItems()
    }, [loadItems])

    useEffect(() => {
        if (!itemId || loading) return
        const item = items.find((entry) => entry.id === itemId)
        if (item) {
            // eslint-disable-next-line react-hooks/set-state-in-effect
            setForm(getItemForm(item))
            setFormError('')
        } else {
            setFormError('Item not found.')
        }
    }, [itemId, items, loading])

    const filteredItems = items.filter((item) =>
        (filter === 'all' || item.item_type === filter)
        && (effectFilter === 'all' || normalizeItemEffects(item.stat_bonus)[effectFilter] !== undefined),
    )

    function resetForm() {
        setForm(defaultForm)
        setFormError('')
    }

    function openCreateForm() {
        resetForm()
        setError('')
        navigate('/inventory/manage/new')
    }

    function handleEdit(item: ItemRow) {
        setForm(getItemForm(item))
        setError('')
        setFormError('')
        navigate(`/inventory/manage/${item.id}/edit`)
    }

    function closeForm() {
        resetForm()
        navigate('/inventory/manage')
    }

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault()
        setBusy(true)
        setFormError('')

        const quantity = Math.max(0, Math.trunc(Number(form.quantity) || 0))
        const payload = {
            name: form.name.trim(),
            description: form.description.trim() || null,
            item_type: form.item_type,
            rarity: form.rarity,
            quantity,
            is_equipped: form.is_equipped && quantity > 0,
            stat_bonus: buildItemEffectJson(form.stat_bonus),
        }

        if (!payload.name) {
            setFormError('Item name is required.')
            setBusy(false)
            return
        }

        let result
        try {
            result = editingId
                ? await updateItem(editingId, payload)
                : await createItem({ ...payload, user_id: userId })
        } catch (saveError) {
            setFormError(saveError instanceof Error ? saveError.message : 'The item could not be saved.')
            setBusy(false)
            return
        }
        if (result.error) {
            setFormError(result.error.message || 'The item could not be saved.')
            setBusy(false)
            return
        }

        setBusy(false)
        await loadItems()
        navigate('/inventory/manage')
    }

    async function handleToggle(item: ItemRow) {
        setBusyItemId(item.id)
        const { error: toggleError } = await toggleEquip(item.id, !item.is_equipped)
        if (toggleError) {
            setError(toggleError.message || 'Unable to toggle equipped state.')
            setBusyItemId(null)
            return
        }
        setBusyItemId(null)
        await loadItems()
    }

    async function handleDelete(id: string) {
        const confirmed = window.confirm('Delete this item?')
        if (!confirmed) return
        const { error: deleteError } = await deleteItem(id)
        if (deleteError) {
            setError(deleteError.message || 'Unable to delete item.')
            return
        }
        await loadItems()
    }

    return (
        <section className="screen-page manage-screen" aria-labelledby="inventory-title">
            <header className="screen-header">
                {isFormPage ? (
                    <div>
                        <p className="eyebrow">INVENTORY RECORD</p>
                        <h2 id="inventory-title">{editingId ? 'Edit item' : 'New item'}</h2>
                    </div>
                ) : (
                    <>
                        <div>
                            <p className="eyebrow">INVENTORY MANAGEMENT</p>
                            <h2 id="inventory-title">Manage Inventory</h2>
                        </div>
                        <button type="button" className="primary-button manage-create-button" onClick={openCreateForm}>
                            <Plus size={17} aria-hidden="true" /> New Item
                        </button>
                    </>
                )}
            </header>

            {!isFormPage && (
                <>
                    {error && <p className="status-error" role="alert">{error}</p>}

                    <div className="controls-row">
                <select aria-label="Filter by item type" className="field-input" value={filter} onChange={(event) => setFilter(event.target.value as 'all' | ItemType)}>
                    <option value="all">All item types</option>
                    <option value="equipment">Equipment</option>
                    <option value="consumable">Consumable</option>
                    <option value="material">Material</option>
                </select>
                <select aria-label="Filter by effect" className="field-input" value={effectFilter} onChange={(event) => setEffectFilter(event.target.value as typeof effectFilter)}>
                    <option value="all">All effects</option>
                    <option value="hp">{VITAL_LABELS.body}</option>
                    <option value="mp">{VITAL_LABELS.mind}</option>
                    <option value="emotion">{VITAL_LABELS.emotion}</option>
                    <option value="energy">{VITAL_LABELS.energy}</option>
                    <option value="fatigue">{VITAL_LABELS.fatigue}</option>
                    <option value="gold">Gold</option>
                </select>
                    </div>

                    <div className="panel-block stretch">
                <h3>All Items</h3>
                {loading ? (
                    <p className="status-empty">Loading inventory...</p>
                ) : filteredItems.length === 0 ? (
                    <p className="status-empty">
                        {effectFilter === 'all'
                            ? 'No items in this category.'
                            : `No items with a ${effectFilter === 'hp'
                                ? VITAL_LABELS.body
                                : effectFilter === 'mp'
                                    ? VITAL_LABELS.mind
                                    : effectFilter === 'fatigue'
                                        ? VITAL_LABELS.fatigue
                                        : effectFilter === 'gold'
                                            ? 'Gold'
                                            : VITAL_LABELS[effectFilter]
                            } effect match these filters.`}
                    </p>
                ) : (
                    <div className="grouped-list">
                        {(['equipment', 'consumable', 'material'] as const).map((groupKey) => {
                            const groupItems = filteredItems.filter((item) => item.item_type === groupKey)
                            if (groupItems.length === 0) return null
                            return (
                                <div key={groupKey} className="recurrence-group">
                                    <h4>{groupKey}</h4>
                                    <div className="table-shell">
                                        <table>
                                            <thead>
                                                <tr>
                                                    <th>Name</th>
                                                    <th>Rarity</th>
                                                    <th>Qty</th>
                                                    <th>State</th>
                                                    <th>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {groupItems.map((item) => {
                                                    const useEffectSummary = formatItemUseEffectSummary(item.stat_bonus)
                                                    const abilitySummary = item.item_type === 'equipment'
                                                        ? formatEquipmentAbilitySummary(item.stat_bonus)
                                                        : ''
                                                    return (
                                                    <tr key={item.id}>
                                                        <td>
                                                            <strong>{item.name}</strong>
                                                            <div className="item-effect-summary">{useEffectSummary || 'No configured use effect.'}</div>
                                                            {abilitySummary && <div className="item-effect-summary">Passive ability display: {abilitySummary}</div>}
                                                            {item.description && <div className="muted-copy">{item.description}</div>}
                                                        </td>
                                                        <td><span className={`rarity-badge ${rarityColors[item.rarity]}`}>{item.rarity}</span></td>
                                                        <td>{item.quantity}</td>
                                                        <td>
                                                            <button type="button" className={`toggle-pill ${item.is_equipped ? 'on' : 'off'}`} disabled={busyItemId === item.id || (item.quantity < 1 && !item.is_equipped)} onClick={() => void handleToggle(item)}>
                                                                {item.is_equipped ? 'Equipped' : 'Unequipped'}
                                                            </button>
                                                        </td>
                                                        <td>
                                                            <div className="inline-actions">
                                                                <button type="button" className="link-button" onClick={() => handleEdit(item)}>Edit</button>
                                                                <button type="button" className="link-button danger" onClick={() => void handleDelete(item.id)}>Delete</button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )})}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                )}
                    </div>
                </>
            )}

            {isFormPage && (
                <form className="manage-form manage-page-form entity-form" onSubmit={handleSubmit}>
                    <div className="field-group">
                        <label htmlFor="inventory-item-name">Name</label>
                        <input id="inventory-item-name" className="field-input" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                    </div>
                    <div className="field-group">
                        <label htmlFor="inventory-item-description">Description</label>
                        <textarea id="inventory-item-description" className="field-input" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                    </div>
                    <div className="field-group inline-grid two-up">
                        <div>
                            <label htmlFor="inventory-item-type">Type</label>
                            <select id="inventory-item-type" className="field-input" value={form.item_type} onChange={(event) => setForm({ ...form, item_type: event.target.value as ItemType })}>
                                <option value="equipment">Equipment</option>
                                <option value="consumable">Consumable</option>
                                <option value="material">Material</option>
                            </select>
                        </div>
                        <div>
                            <label htmlFor="inventory-item-rarity">Rarity</label>
                            <select id="inventory-item-rarity" className="field-input" value={form.rarity} onChange={(event) => setForm({ ...form, rarity: event.target.value as ItemRow['rarity'] })}>
                                <option value="common">Common</option>
                                <option value="rare">Rare</option>
                                <option value="epic">Epic</option>
                                <option value="legendary">Legendary</option>
                            </select>
                        </div>
                    </div>
                    <div className="field-group inline-grid two-up">
                        <div>
                            <label htmlFor="inventory-item-quantity">Quantity</label>
                            <input
                                id="inventory-item-quantity"
                                className="field-input"
                                type="number"
                                min="0"
                                step="1"
                                value={form.quantity}
                                onChange={(event) => {
                                    const quantity = Math.max(0, Math.trunc(Number(event.target.value) || 0))
                                    setForm((current) => ({
                                        ...current,
                                        quantity,
                                        is_equipped: quantity > 0 && current.is_equipped,
                                    }))
                                }}
                            />
                        </div>
                        <div className="checkbox-row">
                            <label><input type="checkbox" checked={form.is_equipped && Number(form.quantity) > 0} disabled={Number(form.quantity) < 1} onChange={(event) => setForm({ ...form, is_equipped: event.target.checked })} /> Equipped</label>
                        </div>
                    </div>
                    <EffectBuilder
                        key={`${editingId ?? 'new'}-${form.item_type}`}
                        effects={form.stat_bonus}
                        onChange={(stat_bonus) => setForm((current) => ({ ...current, stat_bonus }))}
                    />

                    {formError && <p className="status-error" role="alert">{formError}</p>}

                    <footer className="manage-form-actions">
                        <button type="button" className="secondary-button" onClick={closeForm}>Cancel</button>
                        <button type="submit" className="primary-button" disabled={busy}>{busy ? 'Saving...' : editingId ? 'Save item' : 'Create item'}</button>
                    </footer>
                </form>
            )}
        </section>
    )
}

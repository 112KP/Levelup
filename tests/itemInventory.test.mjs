import assert from 'node:assert/strict'
import test from 'node:test'
import { getInventoryItemCounts, getInventoryItems, getVitalDecreaseConfirmation } from '../src/lib/itemInventory.ts'

const item = (overrides) => ({
    id: 'item-id',
    user_id: 'player-id',
    name: 'Test item',
    description: null,
    item_type: 'consumable',
    rarity: 'common',
    quantity: 1,
    is_equipped: false,
    stat_bonus: {},
    created_at: '',
    updated_at: '',
    ...overrides,
})

test('all inventory tabs include only stocked and equipped items', () => {
    const items = [
        item({ id: 'equipped-gear', item_type: 'equipment', quantity: 2, is_equipped: true }),
        item({ id: 'unequipped-gear', item_type: 'equipment' }),
        item({ id: 'equipped-consumable', quantity: 3, is_equipped: true }),
        item({ id: 'unequipped-consumable', quantity: 2 }),
        item({ id: 'used-consumable', quantity: 0 }),
        item({ id: 'equipped-material', item_type: 'material', quantity: 2, is_equipped: true }),
        item({ id: 'unequipped-material', item_type: 'material' }),
        item({ id: 'depleted-gear', item_type: 'equipment', quantity: 0, is_equipped: true }),
        item({ id: 'depleted-material', item_type: 'material', quantity: 0, is_equipped: true }),
    ]

    assert.deepEqual(getInventoryItems(items, 'equipment').map(({ id }) => id), ['equipped-gear'])
    assert.deepEqual(getInventoryItems(items, 'consumable').map(({ id }) => id), ['equipped-consumable'])
    assert.deepEqual(getInventoryItems(items, 'material').map(({ id }) => id), ['equipped-material'])
    assert.deepEqual(getInventoryItemCounts(items), { equipment: 1, consumable: 1, material: 1 })
})

test('vital decreases require confirmation and use player-facing labels', () => {
    assert.equal(
        getVitalDecreaseConfirmation({ hp: -15 }),
        'This will reduce Body by 15. Use anyway?',
    )
    assert.equal(
        getVitalDecreaseConfirmation({ hp: -15, energy: -10 }),
        'This will reduce Body by 15 and Energy by 10. Use anyway?',
    )
    assert.equal(getVitalDecreaseConfirmation({ energy: 10, strength: 2 }), null)
})

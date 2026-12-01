import assert from 'node:assert/strict'
import test from 'node:test'
import {
    getCurrentYearInTimeZone,
    getLifelineProgress,
    getLifelineValidationError,
} from '../src/lib/lifeline.ts'

test('a born-1990, 80-year Lifeline shows 36 complete years in 2026', () => {
    const progress = getLifelineProgress(1990, 2070, 2026)

    assert.deepEqual(progress, {
        total: 80,
        filled: 36,
        currentIndex: 36,
        passed: false,
    })
    assert.ok(progress.currentIndex >= progress.filled)
})

test('the current calendar year stays empty until the year changes', () => {
    const beforeNewYear = new Date('2026-12-31T23:59:59-05:00')
    const afterNewYear = new Date('2027-01-01T00:00:00-05:00')
    const oldYear = getLifelineProgress(
        1990,
        2070,
        getCurrentYearInTimeZone(beforeNewYear, 'America/New_York'),
    )
    const newYear = getLifelineProgress(
        1990,
        2070,
        getCurrentYearInTimeZone(afterNewYear, 'America/New_York'),
    )

    assert.equal(oldYear.filled, 36)
    assert.equal(oldYear.currentIndex, 36)
    assert.equal(newYear.filled, 37)
    assert.equal(newYear.currentIndex, 37)
})

test('birth year has no completed ticks and the current year is marked', () => {
    assert.deepEqual(getLifelineProgress(2026, 2106, 2026), {
        total: 80,
        filled: 0,
        currentIndex: 0,
        passed: false,
    })
})

test('the ring is complete at and after the tentative year of death', () => {
    assert.deepEqual(getLifelineProgress(1990, 2070, 2070), {
        total: 80,
        filled: 80,
        currentIndex: null,
        passed: true,
    })
    assert.deepEqual(getLifelineProgress(1990, 2070, 2071), {
        total: 80,
        filled: 80,
        currentIndex: null,
        passed: true,
    })
})

test('large Lifelines retain a tick for every year', () => {
    const progress = getLifelineProgress(1900, 2030, 2000)

    assert.equal(progress.total, 130)
    assert.equal(progress.filled, 100)
    assert.equal(progress.currentIndex, 100)
})

test('invalid Lifeline years are rejected', () => {
    assert.throws(() => getLifelineProgress(1899, 2070, 2026), /Invalid Lifeline years/)
    assert.throws(() => getLifelineProgress(1990, 1990, 2026), /Invalid Lifeline years/)
    assert.throws(() => getLifelineProgress(1990, 2070, 2026.5), /Invalid Lifeline years/)
})

test('Lifeline form validation matches the RPC input limits', () => {
    assert.match(getLifelineValidationError('2027', '80', 2026), /birth year/i)
    assert.match(getLifelineValidationError('1899', '80', 2026), /birth year/i)
    assert.match(getLifelineValidationError('1990', '0', 2026), /life expectancy/i)
    assert.match(getLifelineValidationError('1990', '131', 2026), /life expectancy/i)
    assert.match(getLifelineValidationError('1990.5', '80', 2026), /whole number/i)
    assert.match(getLifelineValidationError('1990', '80.5', 2026), /whole number/i)
    assert.equal(getLifelineValidationError('1990', '80', 2026), null)
})

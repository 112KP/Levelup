export type LifelineProgress = {
    total: number
    filled: number
    currentIndex: number | null
    passed: boolean
}

export function getLifelineValidationError(
    birthYearValue: string,
    lifeExpectancyValue: string,
    currentYear: number,
) {
    if (!birthYearValue.trim()) return 'Enter a birth year.'
    const birthYear = Number(birthYearValue)
    if (!Number.isInteger(birthYear)) return 'Birth year must be a whole number.'
    if (birthYear < 1900 || birthYear > currentYear) {
        return 'Birth year must be between 1900 and the current year.'
    }

    if (!lifeExpectancyValue.trim()) return 'Enter a life expectancy.'
    const lifeExpectancy = Number(lifeExpectancyValue)
    if (!Number.isInteger(lifeExpectancy)) return 'Life expectancy must be a whole number.'
    if (lifeExpectancy < 1 || lifeExpectancy > 130) {
        return 'Life expectancy must be from 1 to 130 years.'
    }

    return null
}

export function getLifelineProgress(
    birth_year: number,
    death_year: number,
    currentYear: number,
): LifelineProgress {
    if (
        !Number.isInteger(birth_year)
        || !Number.isInteger(death_year)
        || !Number.isInteger(currentYear)
        || birth_year < 1900
        || death_year <= birth_year
    ) {
        throw new Error('Invalid Lifeline years.')
    }

    const total = death_year - birth_year
    const passed = currentYear >= death_year
    const filled = passed ? total : Math.min(total, Math.max(0, currentYear - birth_year))
    const currentIndex = !passed && currentYear >= birth_year
        ? currentYear - birth_year
        : null

    return { total, filled, currentIndex, passed }
}

export function getCurrentYearInTimeZone(now: Date, timeZone?: string | null) {
    if (!timeZone) return now.getFullYear()

    const year = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
    }).formatToParts(now).find((part) => part.type === 'year')?.value
    const currentYear = Number(year)

    if (!Number.isInteger(currentYear)) {
        throw new Error('The current year could not be determined.')
    }

    return currentYear
}

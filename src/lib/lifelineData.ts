import { supabase } from './supabaseClient'
import type { ProfileRow } from '../types/database.types'

export type LifelineProfile = Pick<ProfileRow, 'birth_year' | 'death_year' | 'timezone'>

export async function fetchLifeline(userId: string): Promise<LifelineProfile> {
    const { data, error } = await supabase
        .from('profiles')
        .select('birth_year,death_year,timezone')
        .eq('user_id', userId)
        .maybeSingle()

    if (error) throw new Error('Unable to load your Lifeline. Please try again.')
    if (!data) throw new Error('Your player profile is unavailable.')

    return data
}

export async function saveLifeline(birthYear: number, lifeExpectancy: number) {
    const { error } = await supabase.rpc('set_lifeline', {
        p_birth_year: birthYear,
        p_life_expectancy: lifeExpectancy,
    })

    if (error) throw new Error('Unable to save your Lifeline. Please check the values and try again.')
}

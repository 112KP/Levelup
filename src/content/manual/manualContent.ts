import type { StreakMilestoneRow } from '../../types/database.types'
import { getAbilityLabel } from '../../lib/abilities'
import { GAME_RULES, getRankForLevel, getVitalCeilingIncrease, getXpFormulaLabel, getXpNeededAtLevel } from '../../lib/gameRules'

export type MetricEntry = {
    id: string
    title: string
    definition: string
    where: string
    goesUp: string
    goesDown: string
    limits: string
    connectsTo: string
    example: string
    tip: string
}

export type ManualSection = {
    id: string
    title: string
    intro: string
    notes: Array<{ title: string; text: string }>
    metrics?: MetricEntry[]
    diagram?: 'big-picture' | 'streak-timeline' | 'shield-decision' | 'vital-bar' | 'ability-map'
}

const xpFormula = getXpFormulaLabel()
const firstLevelThreshold = GAME_RULES.progression.rankThresholds.at(-1)?.level ?? GAME_RULES.progression.startingLevel
const rankThresholdText = [...GAME_RULES.progression.rankThresholds]
    .reverse()
    .map(({ rank, level }) => `${rank} at ${level}`)
    .join(', ')
const nextLevel = GAME_RULES.progression.startingLevel + 1
const nextLevelXp = getXpNeededAtLevel(nextLevel)
const exampleXpReward = GAME_RULES.progression.startingXpToNext + GAME_RULES.progression.exampleRewardBonus
const rankTen = GAME_RULES.progression.rankThresholds.find(({ rank }) => rank === 'D')
const vitalityIncrease = getVitalCeilingIncrease(1)
const maxItemEffect = GAME_RULES.itemEffects.maximum
const minItemEffect = GAME_RULES.itemEffects.minimum

function metric(
    id: string,
    title: string,
    definition: string,
    where: string,
    goesUp: string,
    goesDown: string,
    limits: string,
    connectsTo: string,
    example: string,
    tip: string,
): MetricEntry {
    return { id, title, definition, where, goesUp, goesDown, limits, connectsTo, example, tip }
}

function getAbilityMetrics() {
    const abilities = [
        {
            name: 'Strength',
            ceiling: 'Body and Mind',
            example: `One ${getAbilityLabel('strength')} point raises both the Body and Mind ceilings by ${vitalityIncrease}.`,
        },
        {
            name: 'Agility',
            ceiling: 'Body and Mind',
            example: `One ${getAbilityLabel('agility')} point raises both the Body and Mind ceilings by ${vitalityIncrease}.`,
        },
        {
            name: 'Sense',
            ceiling: 'Emotion',
            example: `One ${getAbilityLabel('sense')} point raises the Emotion ceiling by ${vitalityIncrease}.`,
        },
        {
            name: 'Vitality',
            ceiling: 'Energy',
            example: `One ${getAbilityLabel('vitality')} point raises the Energy ceiling by ${vitalityIncrease}.`,
        },
        {
            name: 'Intelligence',
            ceiling: 'Mind',
            example: `One ${getAbilityLabel('intelligence')} point raises the Mind ceiling by ${vitalityIncrease}.`,
        },
    ] as const

    return abilities.map(({ name, ceiling, example }) => metric(
        `ability-${name.toLowerCase()}`,
        name,
        `${name} is one of your five abilities. It also helps set your ${ceiling} ceiling.`,
        'Profile, in the Attributes area.',
        `A streak milestone tagged to ${name} adds its milestone points directly to ${name}. A point can also be allocated from an available balance.`,
        'The normal game rules do not decrease abilities. Resetting progress returns abilities to their starting values.',
        `Starts at ${GAME_RULES.abilities.startingValue}. No upper limit is defined in the current rules.`,
        `${ceiling} ceiling. Ability points increase a ceiling; they do not refill the current vital.`,
        example,
        `Tag quests with ${name} when you want them to count toward the ${name} streak.`,
    ))
}

function getStreakMetrics(milestones: StreakMilestoneRow[]) {
    const firstMilestone = milestones[0]
    const milestoneExample = firstMilestone
        ? `At the ${firstMilestone.days}-day milestone, you receive ${firstMilestone.points} points for that ability.`
        : 'Milestone rewards are loaded from the game configuration.'
    const milestoneList = milestones.length
        ? milestones.map(({ days, points }) => `${days} days: ${points} points`).join('; ')
        : 'Milestones are unavailable until the milestone list loads.'

    return [
        metric(
            'ability-streak',
            'Ability streak',
            'A count of consecutive player-local days with at least one completed quest tagged to that ability.',
            'Under each ability on your Profile.',
            'Complete any quest tagged to that ability on a day when it has not yet received a hit.',
            'After a missed day, the next streak refresh returns the count to the last milestone already paid. It returns to zero if none was paid.',
            'No maximum streak length is defined. One or more matching completions in a day count as one hit.',
            'A hit advances that ability toward its next configured milestone. One quest can count for several tagged abilities.',
            'If you complete two Strength-tagged quests today, the Strength streak increases by one day, not two.',
            'A skipped quest does not itself break a streak. What matters is whether the day ends without any completed quest tagged to that ability.',
        ),
        metric(
            'streak-milestone',
            'Streak milestone',
            'A configured streak length that pays ability points once for that ability.',
            'Next milestone under each ability, and as a notice after a qualifying completion.',
            'Reach the next configured milestone with an eligible quest completion.',
            'The already paid milestone is not taken back after a miss. Your current streak falls back to it.',
            `The current configured milestones are: ${milestoneList}.`,
            'Milestone points go directly to the matching ability and raise its related vital ceiling.',
            milestoneExample,
            'Milestones differ in size. Check the “Next” value under each ability to see what is coming.',
        ),
        metric(
            'ability-points',
            'Points ready to allocate',
            'An older, separate balance of ability points that you can spend with the plus buttons.',
            'A banner on Profile when the balance is greater than zero.',
            'No current gameplay action adds to this balance. Streak milestones go straight to an ability instead.',
            'Each allocation spends the selected number of available points.',
            'The balance cannot go below zero. One plus-button press spends one point.',
            'Spending raises an ability and can raise its related vital ceiling. It does not refill current vitals.',
            `If you have one available point, using a plus button spends ${GAME_RULES.abilities.baseAllocationCost} point and increases one ability by ${GAME_RULES.abilities.baseAllocationCost}.`,
            'If the banner is not visible, you have no points to allocate. Continue ability streaks to earn milestone points directly.',
        ),
    ]
}

function getVitalMetrics() {
    const { startingCeiling, ceilingPerAbilityPoint, fatigueMinimum, fatigueMaximum } = GAME_RULES.vitals
    const bodyGain = getVitalCeilingIncrease(2)
    const mindGain = getVitalCeilingIncrease(3)
    const names = ['Body', 'Mind', 'Emotion', 'Energy'] as const
    const definitions: Record<typeof names[number], { ceiling: string; sources: string }> = {
        Body: {
            ceiling: `Strength and Agility above ${GAME_RULES.abilities.startingValue}.`,
            sources: 'Quest rewards, skipped-quest penalties, consumable effects, and dungeon-clear effects.',
        },
        Mind: {
            ceiling: `Strength, Agility, and Intelligence above ${GAME_RULES.abilities.startingValue}.`,
            sources: 'Quest rewards, skipped-quest penalties, consumable effects, and dungeon-clear effects.',
        },
        Emotion: {
            ceiling: `Sense above ${GAME_RULES.abilities.startingValue}.`,
            sources: 'Quest rewards, skipped-quest penalties, consumable effects, and dungeon-clear effects.',
        },
        Energy: {
            ceiling: `Vitality above ${GAME_RULES.abilities.startingValue}.`,
            sources: 'Quest rewards, skipped-quest penalties, consumable effects, and dungeon-clear effects.',
        },
    }

    const metrics = names.map((name) => {
        const { ceiling, sources } = definitions[name]
        const formula = name === 'Body'
            ? `${startingCeiling} + ${ceilingPerAbilityPoint} × (Strength − ${GAME_RULES.abilities.startingValue}) + ${ceilingPerAbilityPoint} × (Agility − ${GAME_RULES.abilities.startingValue})`
            : name === 'Mind'
                ? `${startingCeiling} + ${ceilingPerAbilityPoint} × (Strength − ${GAME_RULES.abilities.startingValue}) + ${ceilingPerAbilityPoint} × (Agility − ${GAME_RULES.abilities.startingValue}) + ${ceilingPerAbilityPoint} × (Intelligence − ${GAME_RULES.abilities.startingValue})`
                : `${startingCeiling} + ${ceilingPerAbilityPoint} × (${name === 'Emotion' ? 'Sense' : 'Vitality'} − ${GAME_RULES.abilities.startingValue})`
        const example = name === 'Body'
            ? `At the starting ability values, Body is ${startingCeiling} / ${startingCeiling}. One Strength and one Agility point raise its ceiling by ${bodyGain}, but do not change the current value.`
            : name === 'Mind'
                ? `At the starting ability values, Mind is ${startingCeiling} / ${startingCeiling}. One point in each of Strength, Agility, and Intelligence raises its ceiling by ${mindGain}, but does not refill Mind.`
                : `At the starting ability values, ${name} is ${startingCeiling} / ${startingCeiling}. One point in ${name === 'Emotion' ? 'Sense' : 'Vitality'} raises its ceiling by ${ceilingPerAbilityPoint}, but does not refill the current value.`
        return metric(
            `vital-${name.toLowerCase()}`,
            name,
            `${name} is a current vital with a separate ceiling. Your bar shows current value / ceiling.`,
            'Profile, in the Vitals area. Effect amounts also appear on quests, items, and dungeon clears.',
            `${sources} Current value stops at the ceiling.`,
            `Skipped-quest penalties, consumable effects, and dungeon-clear effects can reduce it. Current value never falls below zero.`,
            `Current value is clamped from zero to the ceiling. Ceiling = ${formula}. It uses ${ceiling}.`,
            'Related abilities determine only the ceiling. XP and levels do not restore current vitals.',
            example,
            'A larger ceiling is extra capacity, not a refill. Use an effect that restores this vital to fill the bar.',
        )
    })

    metrics.push(metric(
        'fatigue',
        'Fatigue',
        'A separate measure shown as current fatigue out of its maximum.',
        'Profile, in the Vitals area. Quest and item forms also show fatigue effects.',
        'A consumable or dungeon-clear effect can raise it.',
        'Quest completion can restore fatigue. Consumable and dungeon effects can also lower it.',
        `Clamped from ${fatigueMinimum} to ${fatigueMaximum}. The bar color changes at ${GAME_RULES.vitals.fatigueColorThresholds.medium} and ${GAME_RULES.vitals.fatigueColorThresholds.high}; these colors are visual cues only. It does not use an ability ceiling.`,
        'Fatigue is independent of Body, Mind, Emotion, and Energy. The current UI does not show a gameplay penalty tied to fatigue.',
        `At ${fatigueMaximum} fatigue, a restore of ${fatigueMaximum} would bring it to ${fatigueMinimum}.`,
        'Read the configured fatigue effect before using an item or clearing a dungeon.',
    ))
    return metrics
}

function getTitleMetrics() {
    const levelTitles = GAME_RULES.titles.levelUnlocks.map(({ name, level, bonus }) => {
        const bonusText = bonus ? ` It stores a ${bonus.ability} bonus of ${bonus.amount}.` : ''
        return `${name} unlocks at level ${level}.${bonusText}`
    }).join(' ')
    const streakTitle = GAME_RULES.titles.streakUnlock

    return [
        metric(
            'title',
            'Title',
            'A title is an unlockable name you can equip to show on your Profile.',
            'The active title appears below your name on Profile. Manage unlocked titles on the Titles page.',
            'The game checks for level titles when rewards are applied. Use “Check for new titles” to recheck unlocks.',
            'You can unequip the active title. This does not remove an unlocked title.',
            'Only one title can be active at a time. A title’s displayed bonus is not applied to gameplay.',
            'Titles reflect progression and change the displayed profile title only.',
            `${levelTitles} ${streakTitle.name} unlocks after ${streakTitle.days} consecutive quest-completion days.`,
            'Choose a title for display. Do not rely on its listed bonus to change your abilities.',
        ),
        metric(
            'title-bonus',
            'Title bonus',
            'A bonus ability and amount stored as title information.',
            'On each title card, under Bonus.',
            'The configured title records can display a bonus when unlocked.',
            'No game action applies or removes the bonus from your abilities.',
            'The displayed number is metadata only in the current implementation.',
            'It does not change ability values, vital ceilings, or rewards.',
            'Equipping a title with a displayed bonus leaves the ability value unchanged.',
            'Treat this as “for reference only.”',
        ),
    ]
}

export function getManualSections(milestones: StreakMilestoneRow[]): ManualSection[] {
    const progressionMetrics = [
        metric(
            'level',
            'Level',
            'Your overall progression level.',
            'Profile, beside the Experience bar.',
            'Earn XP from completed quests and cleared dungeons. When XP and Career are linked, a level-up also requires Career to reach the same target.',
            'Normal rewards do not lower your level. Resetting progress returns it to its starting level.',
            `Starts at ${GAME_RULES.progression.startingLevel}. No upper limit is defined.`,
            'Level determines your Rank and can unlock titles.',
            `At level ${GAME_RULES.progression.startingLevel}, the next level needs ${GAME_RULES.progression.startingXpToNext} XP. A reward of ${exampleXpReward} XP would leave ${GAME_RULES.progression.exampleRewardBonus} XP toward level ${nextLevel}, which needs ${nextLevelXp} XP.`,
            'Your XP bar shows progress toward the next level, not total XP earned over your account.',
        ),
        metric(
            'xp',
            'XP',
            'Experience points that move you toward your next level.',
            'Profile’s Experience bar and quest or dungeon reward summaries.',
            'Complete a quest or clear a dungeon with an XP reward.',
            'When unlinked, the required XP is subtracted at level-up and the remainder carries forward. When linked, XP stops at the target while Career catches up, and excess XP rewards are discarded.',
            `Starts at ${GAME_RULES.progression.startingXp}; the next threshold follows ${xpFormula}.`,
            'XP raises Level, which can change Rank and unlock titles. XP does not refill vitals.',
            `When unlinked, a reward of ${exampleXpReward} XP at level ${GAME_RULES.progression.startingLevel} reaches level ${nextLevel} and leaves ${GAME_RULES.progression.exampleRewardBonus} / ${nextLevelXp} XP toward the following level.`,
            'When linked, the XP bar can remain full until Career reaches the same target.',
        ),
        metric(
            'career-experience',
            'Career Experience',
            'A separate progress track that uses the same next-level target as XP.',
            'Profile, directly below the Experience bar. Career XP rewards are configured on quests and dungeons.',
            'Complete quests or clear dungeons with Career XP rewards.',
            'Career XP is not removed when the character levels while progress is unlinked. When linked, Career XP is spent by a level-up.',
            'The target is the current XP-to-next-level threshold. Career XP does not raise a separate Career level.',
            'Career XP never contributes to Mind or ability stats. Linking it to XP makes both tracks necessary for level-ups.',
            'If the current target is 283, both XP and Career must reach 283 while linked. When unlinked, only XP controls character levels.',
            'Check the Profile toggle to see whether the two progress tracks are linked.',
        ),
        metric(
            'linked-progression',
            'Linked XP and Career',
            'A Profile setting that requires both bars to reach the current target before a level-up.',
            'Profile, next to the Career Experience bar.',
            'Turn the setting on to require both XP and Career progress. Turn it off to let XP level the character independently.',
            'Changing the setting does not remove either progress balance.',
            'With linked progress, XP stops at the target and excess XP rewards are discarded. Career progress can continue earning until it catches up.',
            'When unlinked, XP controls levels and Career XP carries forward. Both use the current level’s next target.',
            'At a target of 283, linked progress levels the character only after XP and Career each reach 283.',
            'Use Linked when you want both kinds of progress to be required for every level.',
        ),
        metric(
            'rank',
            'Rank',
            'A letter showing your progression band.',
            'Profile badge and dungeon cards.',
            'Your profile rank rises automatically when your level crosses a rank threshold.',
            'It does not decrease except when you reset progress.',
            `Profile thresholds: E below ${firstLevelThreshold}; ${rankThresholdText}. Dungeon rank is selected separately.`,
            'Profile rank follows Level. Dungeon rank is a label and does not change game mechanics.',
            `Reaching level ${rankTen?.level ?? firstLevelThreshold} gives profile Rank ${getRankForLevel(rankTen?.level ?? firstLevelThreshold)}.`,
            'Dungeon rank is for organizing your goal; it does not multiply its reward.',
        ),
        metric(
            'gold',
            'Gold',
            'Your Gold balance.',
            'Profile footer and quest/dungeon reward summaries.',
            'Quest completion and dungeon clears add configured gold. A consumable can also add gold.',
            'Skipped quests can apply a gold penalty. A consumable effect can reduce gold.',
            `Gold cannot go below ${GAME_RULES.gold.minimum}. No upper limit is defined.`,
            'Gold is recorded as a balance. No purchase flow is currently present.',
            `If you have ${GAME_RULES.gold.exampleStartingBalance} gold and a skip penalty of ${GAME_RULES.gold.examplePenalty}, your balance becomes ${GAME_RULES.gold.minimum}, not a negative amount.`,
            'Skipping a quest automatically applies any configured vital or gold penalties; those effects are not shown on the Home quest card.',
        ),
    ]

    const abilityMetrics = getAbilityMetrics()
    const streakMetrics = getStreakMetrics(milestones)
    const vitalMetrics = getVitalMetrics()
    const titleMetrics = getTitleMetrics()
    const milestoneList = milestones.length
        ? milestones.map(({ days, points }) => `${days} days → ${points} points`).join(', ')
        : 'The configured milestones load from the game.'
    const titleUnlockList = GAME_RULES.titles.levelUnlocks
        .map(({ name, level }) => `${name} at level ${level}`)
        .join('; ')
    const streakTitle = GAME_RULES.titles.streakUnlock

    return [
        {
            id: 'welcome',
            title: 'Welcome and the big picture',
            intro: 'Levelup turns your real work into a simple loop. Set up quests that matter, complete them, and use your status screen to understand what changed.',
            notes: [
                { title: 'The loop', text: 'Quests and dungeons can award XP, Career XP, and gold. XP moves your level and rank; optionally, link XP and Career so both are needed for level-ups. Ability tags connect completed quests to separate streaks. Milestones add points directly to abilities. Abilities raise vital ceilings. Quest effects, consumables, and dungeon clears can change current vitals.' },
                { title: 'Use the app honestly', text: 'Some fields are for organization only. Difficulty, target, unit, dungeon rank, skill details, and title bonuses do not add hidden effects. This guide calls those out where they appear.' },
            ],
            diagram: 'big-picture',
        },
        {
            id: 'day',
            title: 'A day in the game',
            intro: 'Start on Home. Your daily quests are listed for your current game day.',
            notes: [
                { title: 'Make a quest useful', text: 'Give it a clear name, choose one or more ability tags, and set a reward that reflects what you want to reinforce. Difficulty and goal text help you organize the task, but do not change its reward.' },
                { title: 'Complete or skip', text: 'Complete a quest to receive its configured XP, Career XP, gold, vital effects, fatigue restoration, and ability streak credit. Skip applies any configured vital or gold penalties. A completed or skipped quest cannot be resolved again.' },
                { title: 'Check the result', text: 'Read the toast and your Profile. The XP bar may have rolled over to the next level; vital bars may stop at their ceilings; streaks update by tagged ability.' },
            ],
        },
        {
            id: 'character',
            title: 'Your character: Level, XP, Rank, Gold, and Title',
            intro: 'Your Profile is the best place to see progression and current status together.',
            notes: [
                { title: 'Progression', text: `Each next XP target follows ${xpFormula}. At level-up, the app subtracts the old target and keeps the remainder. Rank thresholds are loaded from shared game rules.` },
                { title: 'Titles', text: `Current automatic unlocks: ${titleUnlockList}. ${streakTitle.name} unlocks after ${streakTitle.days} consecutive quest-completion days. A title can be equipped for display.` },
            ],
            metrics: progressionMetrics,
        },
        {
            id: 'abilities',
            title: 'Abilities',
            intro: 'Abilities are Strength, Agility, Sense, Vitality, and Intelligence. Tag quests carefully: tags choose which streaks can advance. Career is now a separate experience track.',
            notes: [
                { title: 'How points arrive', text: 'A streak milestone awards its points directly to the matching ability. The separate “Points ready to allocate” balance only appears if it is already positive; you can spend that balance with the plus buttons.' },
                { title: 'What abilities do', text: 'Abilities raise vital ceilings only. They do not refill current vitals, and leveling up does not change them by itself. Career is not an ability and does not affect Mind.' },
            ],
            metrics: abilityMetrics,
        },
        {
            id: 'streaks',
            title: 'Streaks and milestones',
            intro: 'Each ability has its own streak. One completed quest can count for every ability tag on that quest, but each ability can receive only one hit per day.',
            notes: [
                { title: 'Milestone schedule', text: milestoneList },
                { title: 'A miss and the fallback', text: 'When an ability has a missed day, its current count falls back to the last milestone already paid. The milestone reward stays yours. A day is not considered missed until it has ended in your game time zone.' },
            ],
            metrics: streakMetrics,
            diagram: 'streak-timeline',
        },
        {
            id: 'shields',
            title: 'Shields',
            intro: 'There is no shield mechanic in the current app.',
            notes: [
                { title: 'No shield pool', text: 'The current Profile does not show shields. No level-up grants shields, and no daily shield decision protects streaks. If a day ends without a hit for an ability, that ability falls back to its last paid milestone.' },
            ],
            metrics: [
                metric(
                    'shield',
                    'Shield',
                    'A shield is not an implemented player resource in the current app.',
                    'Nowhere in the active app.',
                    'Nothing awards shields.',
                    'Nothing spends shields.',
                    'No shield counter, cap, or state exists.',
                    'A missed ability day falls back to the last paid milestone without shield protection.',
                    'If a day has no tagged quest completion, the streak fallback still happens; no shield is consumed.',
                    'Do not plan around a shield mechanic. It is not available.',
                ),
            ],
            diagram: 'shield-decision',
        },
        {
            id: 'vitals',
            title: 'Vitals: Body, Mind, Emotion, Energy, and Fatigue',
            intro: 'The first four bars show current value against a ceiling. Fatigue is separate.',
            notes: [
                { title: 'Ceilings', text: `Vitals start with a ceiling of ${GAME_RULES.vitals.startingCeiling}. Ability points raise the related ceiling by ${GAME_RULES.vitals.ceilingPerAbilityPoint} per point, but do not raise the current value. When a ceiling changes, the current value is only clamped down if it is now above that ceiling.` },
                { title: 'Effects', text: 'Quest completion can restore vitals and reduce fatigue. Skipping can reduce vitals and gold. Consumable and dungeon effects can raise or lower vitals and fatigue within their limits.' },
            ],
            metrics: vitalMetrics,
            diagram: 'vital-bar',
        },
        {
            id: 'quests',
            title: 'Quests',
            intro: 'Quests are the main way you record daily action. Their tags, recurrence, rewards, and penalties control what completion does.',
            notes: [
                { title: 'Types', text: 'Daily quests are generated for the day. Weekly quests are generated once per Monday–Sunday week when your board loads and stay there through the week. Add a One-time quest to today. There is no on-demand type.' },
                { title: 'Difficulty, target, and unit', text: 'Easy, Medium, and Hard are labels only. Target and Unit are for reference only; they do not affect rewards or completion. Quests are completed with a single action.' },
                { title: 'Ability tags', text: 'Choose at least one ability for each managed quest. On completion, the quest credits each tagged ability at most once that day. No tag means no streak credit.' },
                { title: 'Skip', text: 'You can manually skip a pending quest at any time; this immediately applies its configured vital and gold penalties. An unfinished weekly quest is automatically marked Skipped after Sunday when your board next loads. Skipping one quest does not itself break a streak if you complete another quest tagged to that ability before the day ends.' },
                { title: 'Add quest and repeats', text: 'Weekly quests load automatically once per Monday–Sunday week. A weekly quest stays pending across days until you complete or manually skip it, or until the week ends. You can add a One-time quest once per day. There is no repeat-until-20 behavior or remove-extra-copy action.' },
                { title: 'Rewards', text: 'Every completion pays the configured XP, Career XP, and gold and applies configured vital rewards and fatigue restoration. Career XP contributes only to its separate Profile bar. Current vitals stop at their ceiling.' },
            ],
            metrics: [
                metric('quest-difficulty', 'Quest difficulty', 'An Easy, Medium, or Hard label you choose for organization.', 'Quest cards and quest setup.', 'You can change the label when editing the quest.', 'You can change it back when editing.', 'Only the three labels are available.', 'It does not change XP, gold, vitals, or streak credit.', 'An Easy and a Hard quest with the same configured rewards pay the same rewards.', 'Use difficulty to sort or communicate effort, not to predict rewards.'),
                metric('quest-name', 'Quest name', 'The short name shown on the quest card.', 'Home and Manage quests.', 'Create a quest or edit its name.', 'Edit it to a different name.', `The name can be up to ${GAME_RULES.quests.nameMaxLength} characters.`, 'It identifies the quest in notices and history; the name itself does not change rewards.', 'Changing a quest name does not change its XP reward.', 'Use a short action phrase that is easy to recognize.'),
                metric('quest-target', 'Target and Unit', 'Reference text for the goal you want to complete.', 'Quest card and quest setup.', 'You can edit the target or unit in the quest form.', 'You can edit them again.', 'Target is saved as a positive value. There is no progress-tracking action on the current board.', 'They do not change rewards or completion checks.', 'A target of 10 pages does not award more XP than a target of 1 page unless you also change the reward.', 'Use the description to clarify what counts as complete.'),
                metric('quest-type', 'Quest type', 'A recurrence setting: Daily, Weekly, or One-time.', 'Quest setup and quest cards.', 'You can select a recurrence when creating or editing a quest.', 'You can change it when editing.', 'Daily quests generate each day; Weekly quests generate once per Monday–Sunday week. One-time quests can be added from Home once per day. There is no On-demand option.', 'Recurrence determines how a quest gets onto the board, not its reward size.', 'An active Weekly quest appears automatically when the board loads during each new week.', 'Use Daily for repeated daily entries, Weekly for one entry per week, and One-time for quests you choose to add.'),
            ],
        },
        {
            id: 'dungeons',
            title: 'Dungeons',
            intro: 'A dungeon is a larger goal with optional deadline and configured completion rewards.',
            notes: [
                { title: 'Status', text: 'A new dungeon is Open. Start moves it to In progress. Abandon moves an open or in-progress dungeon to Failed. Clear is available only while it is in progress. Clearing pays configured XP, Career XP, gold, and effects once.' },
                { title: 'Rank and deadline', text: 'Dungeon rank is a planning label and does not affect its rewards. A deadline shows days remaining or Overdue; being overdue does not automatically fail the dungeon.' },
            ],
            metrics: [
                metric('dungeon-rank', 'Dungeon rank', 'A letter label you choose for a dungeon.', 'Dungeon card and setup form.', 'You can change it while editing.', 'You can change it while editing.', `Available labels: ${GAME_RULES.dungeons.ranks.join(', ')}.`, 'It does not affect rewards or status changes.', 'An E-rank dungeon and an S-rank dungeon with the same configured rewards pay the same amount.', 'Use this as a planning label only.'),
                metric('dungeon-status', 'Dungeon status', 'The current stage of a dungeon: Open, In progress, Cleared, or Failed.', 'Dungeon manager and active-dungeon strip on Home.', 'Start changes Open to In progress. Clear changes In progress to Cleared.', 'Abandon changes Open or In progress to Failed. Status does not automatically change after the deadline.', 'Clear is enabled only while in progress. A cleared dungeon cannot pay again.', 'Status controls available actions; Clear pays configured XP, Career XP, gold, and effects.', 'Starting makes Clear available; clearing resolves the reward one time.', 'Set a status using the available actions; it is not editable as plain text.'),
                metric('dungeon-deadline', 'Dungeon deadline', 'A date used to display time remaining or Overdue.', 'Dungeon card and setup form.', 'You can set or change the date in the dungeon editor.', 'You can clear the date in the editor.', `No deadline is also allowed. Dungeon names can be up to ${GAME_RULES.dungeons.nameMaxLength} characters. The date does not automatically fail a dungeon.`, 'It is a reminder, not an automatic penalty or reward.', 'An overdue dungeon stays open or in progress until you change its status.', 'Use the deadline as a planning prompt, not a game timer.'),
            ],
        },
        {
            id: 'inventory',
            title: 'Inventory and items',
            intro: 'Inventory stores items you create. The current app does not award items through quests or dungeon clears.',
            notes: [
                { title: 'Quick access', text: 'Inventory opens from Home and has Equipment, Consumables, and Materials tabs. Every tab shows equipped items with quantity remaining. All three item types must be equipped and have stock to use.' },
                { title: 'Use item effects', text: `Using any equipped item consumes one, applies its configured current-vital, Fatigue, and Gold effects, and records an item-use event. Equipment must be equipped to use and is consumed just like Consumables and Materials. The final use automatically unequips the item. A negative Body, Mind, Emotion, or Energy effect asks for confirmation first. Each effect is limited to ${minItemEffect} through ${maxItemEffect}; current values are clamped to their valid ranges.` },
                { title: 'Manage and equip', text: 'Manage Inventory lets you equip or unequip Equipment, Materials, and Consumables. Items with zero quantity cannot be equipped or used. Positive Equipment ability bonuses remain display-only; item use changes current vitals, Fatigue, and Gold, not ability attributes.' },
                { title: 'Rarity', text: 'Common, Rare, Epic, and Legendary are display categories. Rarity does not change an item effect.' },
            ],
            metrics: [
                metric('item-type', 'Item type', 'An item category: Equipment, Consumable, or Material.', 'Inventory tabs, item cards, and Manage Inventory.', 'Choose the category when creating or editing an item.', 'Change the category in the editor.', 'Every item must be equipped and have quantity remaining to use.', 'All three item types apply configured current-vital, Fatigue, and Gold effects and consume one unit on use.', 'Using equipped Equipment now consumes one item, just like using a Material or Consumable.', 'Equip an item and check that its quantity is above zero before using it.'),
                metric('item-effect', 'Item effect', 'A configured change to current Body, Mind, Emotion, Energy, Fatigue, or Gold.', 'Manage Inventory Effect Builder and inventory item card.', 'All three item types apply their configured effects when used.', 'Negative values lower the relevant current value or balance; negative Body, Mind, Emotion, or Energy asks for confirmation.', `Item effects are clamped from ${minItemEffect} to ${maxItemEffect}. Vitals, Fatigue, and Gold also use their own floors and ceilings. Equipment ability bonuses remain positive-only display values and are not applied to ability attributes.`, 'Using an item changes current vitals, Fatigue, and Gold, not ability attributes.', `An effect above ${maxItemEffect} is capped at ${maxItemEffect} before the current vital or balance is clamped.`, 'Read the configured effect summary before using an item.'),
                metric('item-quantity', 'Quantity', 'How many copies of an item are recorded.', 'Inventory cards and Manage Inventory.', 'You can set the quantity while creating or editing an item.', 'Using any equipped item reduces quantity by one.', 'Quantity cannot be negative. Every item type needs at least one unit and must be equipped to use.', 'The final use reduces quantity to zero and automatically unequips the item; depleted items remain in Manage Inventory but are hidden from Inventory tabs.', `Using one item from a quantity of ${GAME_RULES.examples.itemQuantity} leaves ${GAME_RULES.examples.itemQuantity - 1}.`, 'Check the quantity and equipped state before using an item.'),
                metric('item-rarity', 'Rarity', 'A category shown as Common, Rare, Epic, or Legendary.', 'Inventory item form and table.', 'You can select it when creating or editing an item.', 'You can select a different rarity when editing.', 'Four labels are available.', 'Rarity is display-only and does not affect item effects.', 'A Legendary item with no effect still has no effect.', 'Choose rarity for your own organization.'),
            ],
        },
        {
            id: 'skills',
            title: 'Skills',
            intro: 'The Skills page stores descriptive skill records. Skills cannot currently be activated.',
            notes: [
                { title: 'For reference only', text: 'Active/Passive type, skill level, linked stat, Body, Mind, Emotion, and Energy costs, and cooldown are stored and displayed only. The app has no action that uses a skill, spends these vitals, checks cooldown, or applies linked-stat effects.' },
            ],
            metrics: [
                metric('skill', 'Skill', 'A saved description of a skill; it is not an ability you can activate in the current app.', 'Skills page.', 'Create a skill or edit its fields.', 'Edit or delete the saved record.', 'Skill level must be at least one; vital costs and cooldown cannot be negative.', 'Type, level, linked stat, vital costs, and cooldown have no gameplay effect.', 'A skill with a Mind cost and cooldown does not spend Mind or start a timer.', 'Treat skill records as notes until the app adds a skill-use action.'),
                metric('skill-type', 'Skill type', 'The Active or Passive label on a skill.', 'Skills filter, list, and editor.', 'Choose a type in the editor.', 'Choose a different type in the editor.', 'Active and Passive are the available values.', 'For reference only; no skills are activated or automatically applied.', 'Marking a skill Active does not add a button to use it.', 'Use the type to organize your notes.'),
                metric('skill-level', 'Skill level', 'A number stored on a skill record.', 'Skills list and editor.', 'Edit the skill level.', 'Edit the skill level.', 'Must be at least one.', 'For reference only; it does not follow your player Level.', 'Raising a skill’s level does not change your player Level or abilities.', 'Do not confuse skill level with player Level.'),
                metric('skill-cost-cooldown', 'Vital costs and cooldown', 'Stored numbers describing a skill’s intended vital costs and reuse delay.', 'Skills list and editor.', 'Edit the values.', 'Edit the values.', 'Every cost and cooldown must be nonnegative.', 'For reference only; no gameplay action spends these vitals or enforces cooldown.', `A listed Mind cost of ${GAME_RULES.examples.skillMindCost} leaves your Mind unchanged because skills cannot be used.`, 'These values describe intent only in the current app.'),
            ],
        },
        {
            id: 'titles',
            title: 'Titles',
            intro: 'Titles are display labels that you can equip after unlocking.',
            notes: [
                { title: 'Unlocks', text: `${titleUnlockList}. ${streakTitle.name} unlocks at ${streakTitle.days} days of at least one quest completion per day. This is separate from ability streaks.` },
                { title: 'Bonus text', text: 'Some titles show a bonus ability and amount. The current app stores and displays that text but does not add the bonus to your ability.' },
            ],
            metrics: titleMetrics,
        },
        {
            id: 'lifeline',
            title: 'Lifeline',
            intro: 'Lifeline is a private, display-only estimate shown from Home.',
            notes: [
                { title: 'Set or change your estimate', text: 'Enter your birth year and life expectancy. The ring marks elapsed calendar years and leaves the current year unfilled until it ends.' },
                { title: 'Display only', text: 'Lifeline does not change progression, quests, streaks, shields, vitals, titles, or rewards. It is not recorded in History or shared with other players.' },
            ],
            metrics: [
                metric(
                    'lifeline',
                    'Lifeline',
                    'A private estimate displayed as a ring of calendar-year ticks.',
                    'Home, from the Lifeline icon in the top bar.',
                    'Save or update your estimate.',
                    'Change your estimate at any time.',
                    'Birth year must be valid; life expectancy must be a whole number within the allowed range.',
                    'Display only. It does not affect game progression or rewards and is not shown in History or shared views.',
                    'The current calendar year remains unfilled until that year ends.',
                    'Use your best estimate; it is tentative and can be changed.',
                ),
            ],
        },
        {
            id: 'history',
            title: 'History',
            intro: 'History is a paged activity list, newest entries first.',
            notes: [
                { title: 'What appears', text: 'The current history can record XP gains, level-ups, rank changes, ability point changes, penalties, completed quests, streak milestones, and dungeon clears.' },
                { title: 'What does not appear', text: 'Item use and shield use are not recorded. There is no shield system. The app also has no active purchase flow.' },
            ],
            metrics: [
                metric('history', 'History', 'A list of selected recorded game events.', 'History → Activity log.', 'A tracked event occurs, such as a quest completion, XP reward, level-up, penalty, milestone, or dungeon clear.', 'History entries are not a live ledger of every field change. The list is paged.', `The page shows ${GAME_RULES.history.pageSize} entries at a time.`, 'Use descriptions and amounts to review recorded events; item use is not recorded.', 'A dungeon clear can appear in history, but using a Consumable does not.', 'Use Profile for current values and History for the events the app records.'),
            ],
        },
        {
            id: 'settings',
            title: 'Profile, time zone, and settings',
            intro: 'Settings lets you set the displayed profile name and choose a time zone. The time zone controls the date boundary used by the board and streaks.',
            notes: [
                { title: 'Time zone caveat', text: 'The browser time zone is synced when the app loads. This can overwrite a different time zone you selected in Settings. Streaks and daily quest dates use the profile time zone; the Iron Will title check currently uses Eastern time.' },
                { title: 'Reset progress', text: 'Resetting progress clears level, XP, abilities, vitals, Fatigue, Gold, rank, active title, streaks, quest history, activity history, and dungeon progress. It retains your profile name, time zone, quest templates, skills, items, dungeons, and unlocked titles.' },
            ],
            metrics: [
                metric('timezone', 'Time zone', 'The local time zone used to determine your current game day.', 'Settings, beside Timezone.', 'Choose a time zone in Settings.', 'Choose a different zone; however, app load may sync the browser zone over your selection.', 'Choose a time zone available in Settings.', 'Sets the daily quest date and ability-streak day. The seven-day title check currently uses Eastern time instead.', 'Changing zones can shift which local date the app considers today.', 'Keep your browser and selected time zones aligned if you want the setting to persist.'),
                metric('profile-name', 'Profile name', 'The name shown at the top of your Profile.', 'Settings and Profile.', 'Edit the name and select Save profile name.', 'Replace it with a different value or clear it.', `The form allows up to ${GAME_RULES.profile.displayNameMaxLength} characters. A blank name displays as Unnamed Player.`, 'Display only; it does not affect rewards or progression.', 'Saving a name changes the Profile heading but not your Level or Rank.', 'Choose a name that helps you recognize your record.'),
            ],
        },
        {
            id: 'glossary',
            title: 'Glossary A to Z',
            intro: 'Search for a term or browse the list. Each term opens the manual section that explains it.',
            notes: [],
        },
        {
            id: 'faq',
            title: 'FAQ',
            intro: 'These answers describe behaviors that can look surprising at first.',
            notes: [
                { title: 'Why did my streak fall back?', text: 'The day ended without a completed quest tagged to that ability. The current count returns to the last milestone already paid, or zero if none was paid. Skipping one quest is not itself the cause if another matching quest was completed that day.' },
                { title: 'Why is my bar not full after leveling?', text: 'Leveling changes XP, not current vitals. It also does not refill a vital when its ceiling increases. A larger ceiling gives more capacity; current value changes only through configured effects.' },
                { title: 'Why did a quest not count toward a streak?', text: 'Only completed quests count. The quest must have that ability tag, and a given ability can receive only one hit per day. Difficulty, target, and unit do not grant streak credit.' },
                { title: 'What does Skipped mean?', text: 'Skipped is the player-facing label for a failed quest log. Its configured vital and Gold penalties apply immediately. It does not count as a completion.' },
                { title: 'Why did my title bonus not change my ability?', text: 'Title bonus values are displayed as reference only. Equipping the title changes the title shown on your Profile, not your ability value.' },
                { title: 'Why did using Equipment not change my abilities?', text: 'Using equipped Equipment applies its configured current-vital, Fatigue, and Gold effects and consumes one quantity. It does not change ability attributes; ability points come from streak milestones.' },
                { title: 'Why did my chosen time zone change back?', text: 'The app syncs your browser time zone on load. If it differs from the saved setting, the browser time zone can replace it.' },
            ],
        },
    ]
}

export type GlossaryTerm = {
    term: string
    definition: string
    section: string
}

const baseGlossary: GlossaryTerm[] = [
    { term: 'Ability', definition: 'One of Strength, Agility, Sense, Vitality, or Intelligence.', section: 'abilities' },
    { term: 'Ability points', definition: 'Points awarded at streak milestones directly to the matching ability. Any available allocation balance is separate.', section: 'abilities' },
    { term: 'Active title', definition: 'The unlocked title currently shown on your Profile.', section: 'titles' },
    { term: 'Body cost', definition: 'A stored skill field; it does not spend Body in the current app.', section: 'skills' },
    { term: 'Add quest', definition: 'Adds an eligible One-time quest to today, once per quest per day.', section: 'quests' },
    { term: 'Career Experience', definition: 'A separate progress track that uses the current next-level XP target and can be linked to XP for level-ups.', section: 'character' },
    { term: 'Clear', definition: 'Resolves an in-progress dungeon as cleared and grants its configured rewards once.', section: 'dungeons' },
    { term: 'Cooldown', definition: 'A stored skill field; it is for reference only.', section: 'skills' },
    { term: 'Difficulty', definition: 'Easy, Medium, or Hard label. It does not change gameplay.', section: 'quests' },
    { term: 'Dungeon', definition: 'A larger goal with status, optional deadline, rank label, and clear rewards.', section: 'dungeons' },
    { term: 'Emotion', definition: 'A current vital with a ceiling raised by Sense.', section: 'vitals' },
    { term: 'Emotion cost', definition: 'A stored skill field; it does not spend Emotion in the current app.', section: 'skills' },
    { term: 'Energy cost', definition: 'A stored skill field; it does not spend Energy in the current app.', section: 'skills' },
    { term: 'Equipment', definition: 'An item that can be marked equipped. Its displayed effect is not applied.', section: 'inventory' },
    { term: 'Fatigue', definition: 'A separate value from zero to its maximum; quest completion can restore it.', section: 'vitals' },
    { term: 'Gold', definition: 'A balance raised by quest and dungeon rewards and lowered by penalties or item effects.', section: 'character' },
    { term: 'History', definition: 'A paged list of selected recorded events.', section: 'history' },
    { term: 'Intelligence', definition: 'An ability that raises the Mind ceiling.', section: 'abilities' },
    { term: 'Level', definition: 'Your overall progression level, raised by XP rewards.', section: 'character' },
    { term: 'Lifeline', definition: 'A private, display-only estimate shown as a calendar-year ring.', section: 'lifeline' },
    { term: 'Material', definition: 'An inventory item with no implemented use effect.', section: 'inventory' },
    { term: 'Milestone', definition: 'A configured streak length that awards points to its ability.', section: 'streaks' },
    { term: 'Mind', definition: 'A current vital with a ceiling raised by Strength, Agility, and Intelligence.', section: 'vitals' },
    { term: 'Mind cost', definition: 'A stored skill field; it does not spend Mind in the current app.', section: 'skills' },
    { term: 'One-time', definition: 'A quest recurrence that can be added to today once on that day.', section: 'quests' },
    { term: 'Overdue', definition: 'A dungeon deadline has passed. This does not automatically fail the dungeon.', section: 'dungeons' },
    { term: 'Points ready to allocate', definition: 'A separate balance that appears only when positive; spend it with an ability plus button.', section: 'abilities' },
    { term: 'Rank', definition: 'A letter progression band based on player Level. Dungeon rank is a separate label.', section: 'character' },
    { term: 'Rarity', definition: 'Common, Rare, Epic, or Legendary item label. It does not change effects.', section: 'inventory' },
    { term: 'Sense', definition: 'An ability that raises the Emotion ceiling.', section: 'abilities' },
    { term: 'Shield', definition: 'Not implemented in the current app.', section: 'shields' },
    { term: 'Skill', definition: 'A saved description; there is no skill-use action.', section: 'skills' },
    { term: 'Skipped', definition: 'A quest marked failed; configured penalties apply immediately.', section: 'quests' },
    { term: 'Streak', definition: 'Consecutive local days with a completed quest tagged to an ability.', section: 'streaks' },
    { term: 'Strength', definition: 'An ability that raises Body and Mind ceilings.', section: 'abilities' },
    { term: 'Target', definition: 'Reference-only quest goal number; it does not affect rewards or completion.', section: 'quests' },
    { term: 'Title', definition: 'An unlockable display label you can equip.', section: 'titles' },
    { term: 'Unit', definition: 'Reference-only text beside a quest target.', section: 'quests' },
    { term: 'Vitality', definition: 'An ability that raises the Energy ceiling.', section: 'abilities' },
    { term: 'Energy', definition: 'A current vital with a ceiling raised by Vitality.', section: 'vitals' },
    { term: 'Body', definition: 'A current vital with a ceiling raised by Strength and Agility.', section: 'vitals' },
    { term: 'XP', definition: 'Experience points that move you toward the next Level.', section: 'character' },
]

const sectionTerms: Record<string, Array<[string, string]>> = {
    day: [
        ['Home', 'Your daily quest board and active dungeon reminders.'],
        ['View Profile', 'Opens your current status, abilities, and vitals.'],
        ['Manage Quests', 'Opens the quest setup and editing page.'],
        ['Manage Dungeons', 'Opens the dungeon setup and status page.'],
        ['Player Manual', 'Opens this guide.'],
        ['Titles', 'Opens your unlocked title list.'],
        ['Inventory', 'Opens the quick-access item tabs.'],
        ['Manage Inventory', 'Opens the item editor, filters, and Equipped toggles.'],
        ['Skills', 'Opens saved skill records.'],
        ['History', 'Opens the activity log.'],
        ['Settings', 'Opens profile name and time zone settings.'],
        ['Sign out', 'Signs out of your account.'],
        ['To-Do', 'Quest logs waiting for a completion or skip action.'],
        ['Done', 'Quest logs completed today, plus weekly quests completed during the current week.'],
        ['Skipped', 'Quest logs skipped today, plus weekly quests skipped during the current week.'],
        ['Complete', 'Resolves a pending quest as completed and applies rewards.'],
        ['Skip', 'Resolves a pending quest as skipped and applies its penalties.'],
        ['Refresh home', 'Reloads today’s quest board and related data.'],
        ['Add quest to today', 'The dialog heading for manually adding a quest to the current day.'],
    ],
    quests: [
        ['Daily', 'An active daily quest is generated for each game day.'],
        ['Weekly', 'An active quest generated once per Monday–Sunday week when your board loads. It stays on your board throughout the week and is marked Skipped after Sunday if unfinished.'],
        ['Morning', 'A quest time-of-day label.'],
        ['Afternoon', 'A quest time-of-day label.'],
        ['Evening', 'A quest time-of-day label.'],
        ['Night', 'A quest time-of-day label.'],
        ['Enrolled', 'The quest is active and eligible for automatic generation according to its recurrence.'],
        ['Not enrolled', 'The quest is inactive and not generated automatically.'],
        ['On skip', 'A configured vital penalty applied when a quest is skipped.'],
        ['No ability', 'A displayed state for a quest without ability tags; it receives no streak credit.'],
        ['On-demand', 'Not an available recurrence in the current app.'],
        ['No quests to do today', 'The Home To-Do list has no daily or one-time quests for today, or weekly quests for the current week.'],
        ['No quests completed yet today', 'The Home Done list has no daily quests completed today or weekly quests completed this week.'],
        ['No quests skipped today', 'The Home Skipped list has no daily quests skipped today or weekly quests skipped this week.'],
        ['Quest Log', 'A Profile dialog showing logged quest instances, dates, statuses, current quest details, and configured effects.'],
        ['Points ready to allocate', 'A Profile banner shown only when your older available point balance is positive.'],
    ],
    streaks: [
        ['Hit secured', 'At least one matching quest completion has credited the ability today.'],
        ['Hit not secured', 'No matching quest completion has credited the ability today yet.'],
        ['Next', 'The next configured milestone for that ability.'],
        ['No upcoming milestone', 'There is no higher milestone configured beyond the current streak.'],
        ['Allocate one point', 'Uses one point from the separate available balance on the chosen ability.'],
    ],
    shields: [
        ['Shield', 'A proposed mechanic that does not exist in the current app.'],
    ],
    dungeons: [
        ['Open', 'A dungeon not yet started.'],
        ['In progress', 'A started dungeon; Clear is available.'],
        ['Cleared', 'A dungeon whose clear rewards have been paid.'],
        ['Failed', 'An abandoned dungeon.'],
        ['No deadline', 'The dungeon has no deadline date set.'],
        ['Days left', 'The calendar-day difference between today and the deadline.'],
        ['Abandon', 'Changes an open or in-progress dungeon to Failed.'],
        ['Start', 'Moves an Open dungeon to In progress.'],
        ['Clear', 'Pays dungeon rewards and changes an in-progress dungeon to Cleared.'],
    ],
    inventory: [
        ['Consumable', 'An equipped item that applies its configured effects and uses one quantity each time it is used.'],
        ['Equipped', 'An item state required to use any item type; the Inventory tabs show equipped items with quantity remaining.'],
        ['Unequipped', 'An item not marked equipped.'],
        ['Quantity', 'The number of copies recorded.'],
        ['Use', 'Applies an equipped item’s configured vital, Fatigue, and Gold effects, consumes one quantity, and logs the use.'],
        ['Common', 'An item rarity label.'],
        ['Rare', 'An item rarity label.'],
        ['Epic', 'An item rarity label.'],
        ['Legendary', 'An item rarity label.'],
        ['All item types', 'Manage Inventory filter that includes every item category.'],
        ['All effects', 'Manage Inventory filter that includes every effect category.'],
        ['Effect Builder', 'The item form for configuring current-vital, Fatigue, and Gold effects.'],
        ['Equipment', 'An item type that must be equipped and have quantity remaining to use; positive ability bonuses are display-only.'],
    ],
    skills: [
        ['Active', 'A skill type label; no activation action exists.'],
        ['Passive', 'A skill type label; no automatic effect exists.'],
        ['Linked stat', 'A stored field with no gameplay effect.'],
        ['Level', 'A skill field only; it does not change your player Level.'],
        ['Cooldown (minutes)', 'A skill field for reference only.'],
    ],
    titles: [
        ['Rising Hunter', 'A title unlocked at its configured level threshold.'],
        ['Veteran Hunter', 'A title unlocked at its configured level threshold.'],
        ['Elite Hunter', 'A title unlocked at its configured level threshold; its bonus is metadata only.'],
        ['Monarch', 'A title unlocked at its configured level threshold; its bonus is metadata only.'],
        ['Iron Will', 'A title unlocked for a consecutive quest-completion streak; its bonus is metadata only.'],
        ['Equipped', 'This title is selected for display.'],
        ['Bonus', 'A title field shown for reference only.'],
        ['Check for new titles', 'Asks the app to check whether configured titles have unlocked.'],
        ['Unequip', 'Removes the title from your Profile display without removing the unlock.'],
    ],
    history: [
        ['XP gain', 'A recorded XP reward event.'],
        ['Level up', 'A recorded player level-up event.'],
        ['Stat change', 'A recorded ability or rank-related update.'],
        ['Penalty', 'A recorded skipped-quest penalty.'],
        ['Quest complete', 'A recorded quest completion.'],
        ['Dungeon clear', 'A recorded dungeon clear.'],
        ['Streak milestone', 'A recorded streak milestone reward.'],
        ['Purchase', 'A possible history event label with no current purchase flow.'],
        ['Previous', 'Moves to the prior page of history.'],
        ['Next', 'Moves to the next page of history, or displays the next streak milestone under an ability.'],
    ],
    settings: [
        ['Timezone', 'The local time zone used for daily quest and streak dates, with the browser-sync caveat described in Settings.'],
        ['Profile name', 'The name shown on your Profile.'],
        ['Reset account progress', 'Resets progress while retaining listed templates and records.'],
        ['Delete account', 'Opens the account-deletion flow; this is separate from resetting progress.'],
        ['Save profile name', 'Saves the profile name shown on your Profile.'],
    ],
}

export function getGlossaryTerms() {
    const extraTerms = Object.entries(sectionTerms).flatMap(([section, terms]) =>
        terms.map(([term, definition]) => ({ term, definition, section })),
    )
    const unique = new Map<string, GlossaryTerm>()
    for (const entry of [...baseGlossary, ...extraTerms]) {
        const key = `${entry.section}:${entry.term.toLocaleLowerCase()}`
        if (!unique.has(key)) unique.set(key, entry)
    }
    return [...unique.values()].sort((left, right) => left.term.localeCompare(right.term))
}

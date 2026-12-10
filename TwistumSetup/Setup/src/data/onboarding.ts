export const onboardingTitle = 'TWISTUM'
export const onboardingHeading = 'Set up your system'
export const onboardingPrompt = 'What will you use Twistum for?'

export const onboardingOptions = [
  {
    key: 'Development',
    description: 'Code, tools, and a focused setup.',
  },
  {
    key: 'Gaming',
    description: 'Performance-first configuration for play.',
  },
  {
    key: 'Study',
    description: 'A calm workspace for learning and notes.',
  },
  {
    key: 'General',
    description: 'A balanced default for everyday use.',
  },
] as const

export type OnboardingOption = (typeof onboardingOptions)[number]['key']

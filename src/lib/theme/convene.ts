import { defineTheme } from '@astryxdesign/core/theme'

/** Keep name `neutral` so theme-neutral CSS @scope applies. */
export const conveneTheme = defineTheme({
  name: 'neutral',
  tokens: {
    '--color-accent': '#1A73E8',
    '--color-background-brand': '#1A73E8',
    '--radius-container': '16px',
    '--radius-button': '999px',
  },
})

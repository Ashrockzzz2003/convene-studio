import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { TextInput } from '@astryxdesign/core/TextInput'

export function HubSearchBar() {
  const [value, setValue] = useState('')
  const navigate = useNavigate()

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void navigate({ to: '/hub/venues', search: { q: value } })
      }}
    >
      <TextInput
        label="Search venues and events"
        isLabelHidden
        value={value}
        onChange={setValue}
        placeholder="Search venues, events…"
        startIcon="search"
        hasClear
      />
    </form>
  )
}

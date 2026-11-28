import { Loader, Text, TextInput } from '@mantine/core'
import { memo, useState } from 'react'
import { emptyCell } from '#/components/admin/emptyCell'
import { m } from '#/paraglide/messages'

export type RoomInputProps = {
  /** Registration id. */
  id: string
  /** Member name, for the field's accessible label. */
  name: string
  /** The saved room. */
  value: string | null
  /** Read-only text instead of the field (retreat finished, registration not approved / official). */
  readOnly: boolean
  /** Saves the room; rejects when the Worker refuses (the page shows that error). */
  onCommit: (id: string, room: string) => Promise<unknown>
}

/**
 * Room cell (R31): type, then Enter or leave the field to save. The typed text is
 * local until it is saved; the saved value always comes from the query, so a
 * failed save keeps the text for another try.
 */
export const RoomInput = memo(function RoomInput({ id, name, value, readOnly, onCommit }: RoomInputProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  if (readOnly) return <Text size="sm">{emptyCell(value)}</Text>

  const commit = async () => {
    if (draft === null || saving) return
    if (draft.trim() === (value ?? '')) {
      setDraft(null)
      return
    }
    setSaving(true)
    try {
      await onCommit(id, draft)
      setDraft(null)
    } catch {
      // The page shows the mutation's error; the draft stays so the user can retry.
    } finally {
      setSaving(false)
    }
  }

  return (
    <TextInput
      size="xs"
      w={110}
      aria-label={m.retreat_orglist_room_aria({ name })}
      value={draft ?? value ?? ''}
      readOnly={saving}
      rightSection={saving ? <Loader size={12} /> : null}
      onChange={(event) => setDraft(event.currentTarget.value)}
      onBlur={() => void commit()}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur()
      }}
    />
  )
})

import { Alert, Button, Stack } from '@mantine/core'
import { useRef, useState, type ChangeEvent } from 'react'
import { m } from '#/paraglide/messages'
import type { ImportRoomsResult } from '#/repositories/retreatExportRepo'
import { importRetreatRooms } from '#/use-cases/importRetreatRooms'

export type RetreatImportRoomsButtonProps = {
  retreatId: string
  disabled?: boolean
  onImported?: () => void
}

type Feedback = { color: 'green' | 'yellow' | 'red'; lines: string[] }

function toFeedback(result: ImportRoomsResult): Feedback {
  const ok = result.updated.length
  const fail = result.errors.length
  if (fail === 0) return { color: 'green', lines: [m.retreat_export_import_success({ count: ok })] }
  return {
    color: ok > 0 ? 'yellow' : 'red',
    lines: [
      m.retreat_export_import_partial({ ok, fail }),
      ...result.errors.map((e) => m.retreat_export_import_row_error({ row: e.row, message: e.message })),
    ],
  }
}

export function RetreatImportRoomsButton({ retreatId, disabled, onImported }: RetreatImportRoomsButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [feedback, setFeedback] = useState<Feedback | null>(null)

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    setFeedback(null)
    setLoading(true)
    try {
      const result = await importRetreatRooms({ retreatId, file: await file.arrayBuffer() })
      setFeedback(toFeedback(result))
      if (result.updated.length > 0) onImported?.()
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : m.retreat_export_import_error_generic()
      setFeedback({ color: 'red', lines: [message] })
    } finally {
      setLoading(false)
      input.value = ''
    }
  }

  return (
    <Stack gap="xs">
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls"
        hidden
        data-testid="retreat-import-rooms-input"
        onChange={(event) => void onFile(event)}
      />
      <Button
        variant="default"
        disabled={disabled}
        loading={loading}
        title={m.retreat_export_import_hint()}
        onClick={() => inputRef.current?.click()}
      >
        {m.retreat_export_import_rooms()}
      </Button>
      {feedback && (
        <Alert color={feedback.color} role="alert" withCloseButton onClose={() => setFeedback(null)}>
          <Stack gap={4}>
            {feedback.lines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </Stack>
        </Alert>
      )}
    </Stack>
  )
}

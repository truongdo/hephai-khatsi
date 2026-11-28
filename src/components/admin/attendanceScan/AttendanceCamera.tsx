import { Alert, Box } from '@mantine/core'
import { useEffect, useRef, useState } from 'react'
import { m } from '#/paraglide/messages'

type AttendanceCameraProps = {
  /** Camera runs only while a session is selected. */
  active: boolean
  onDecode: (qrToken: string) => void
}

/** Continuous QR scanning on the rear camera; the scanner library loads on first use. */
export function AttendanceCamera({ active, onDecode }: AttendanceCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  // The scanner is created once per `active` change; it calls the latest handler.
  const onDecodeRef = useRef(onDecode)
  onDecodeRef.current = onDecode
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const video = videoRef.current
    if (!active || !video) return
    let cancelled = false
    let stop = () => {}

    void import('qr-scanner')
      .then(async ({ default: QrScanner }) => {
        if (cancelled) return
        const scanner = new QrScanner(
          video,
          (result) => onDecodeRef.current(result.data),
          {
            preferredCamera: 'environment',
            maxScansPerSecond: 5,
            highlightScanRegion: true,
            returnDetailedScanResult: true,
          },
        )
        stop = () => {
          scanner.stop()
          scanner.destroy()
        }
        await scanner.start()
        if (cancelled) stop()
        else setFailed(false)
      })
      .catch(() => {
        if (!cancelled) setFailed(true)
      })

    return () => {
      cancelled = true
      stop()
    }
  }, [active])

  if (failed) {
    return (
      <Alert color="red" role="alert">
        {m.retreat_attendance_camera_error()}
      </Alert>
    )
  }

  return (
    <Box
      style={{
        borderRadius: 'var(--mantine-radius-md)',
        overflow: 'hidden',
        background: 'var(--mantine-color-dark-9)',
        aspectRatio: '1 / 1',
        maxHeight: 360,
        width: '100%',
      }}
    >
      <video
        ref={videoRef}
        aria-label={m.retreat_attendance_camera_hint()}
        muted
        playsInline
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
    </Box>
  )
}

import { Alert, Button, Stack, Text, TextInput, Title } from '@mantine/core'
import { DateInput } from '@mantine/dates'
import { useState, type FormEvent } from 'react'
import { isDomainError } from '#/domain/errors'
import type { MemberSessionStartOutcome } from '#/repositories/publicRetreatRepo'
import { normalizeVnPhone } from '#/domain/normalize'
import { m } from '#/paraglide/messages'
import { memberVerifyErrorMessage } from './memberVerifyError'

export type MemberVerifyFormProps = {
  /** Step 1: does a member own this (normalized) phone number? */
  onStart: (phone: string) => Promise<MemberSessionStartOutcome>
  /** Step 2: resolves once the session is stored; the caller navigates on. */
  onVerify: (input: { phone: string; cccd: string; ngaySinh: string }) => Promise<void>
  /** Phone not found: the caller decides (e.g. open the new member form). Default: show a hint. */
  onNotFound?: (phone: string) => void
}

type Step = 'phone' | 'identity'

export function MemberVerifyForm({ onStart, onVerify, onNotFound }: MemberVerifyFormProps) {
  const [step, setStep] = useState<Step>('phone')
  const [phone, setPhone] = useState('')
  const [normalizedPhone, setNormalizedPhone] = useState('')
  const [cccd, setCccd] = useState('')
  const [ngaySinh, setNgaySinh] = useState('')
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [pending, setPending] = useState(false)

  async function submitPhone() {
    let normalized: string
    try {
      normalized = normalizeVnPhone(phone)
    } catch (err) {
      if (!isDomainError(err)) throw err
      setPhoneError(m.filler_error_phone_invalid())
      return
    }
    setPhoneError(null)
    setNormalizedPhone(normalized)
    const outcome = await onStart(normalized)
    if (outcome === 'found') {
      setStep('identity')
    } else if (onNotFound) {
      onNotFound(normalized)
    } else {
      setNotFound(true)
    }
  }

  async function submitIdentity() {
    await onVerify({ phone: normalizedPhone, cccd: cccd.trim(), ngaySinh })
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotFound(false)
    setPending(true)
    try {
      await (step === 'phone' ? submitPhone() : submitIdentity())
    } catch (err) {
      setError(memberVerifyErrorMessage(err))
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <Title order={2}>{m.retreat_portal_verify_title()}</Title>

        {error ? <Alert color="red">{error}</Alert> : null}
        {notFound ? <Alert color="yellow">{m.retreat_portal_new_member_hint()}</Alert> : null}

        <TextInput
          label={m.retreat_portal_field_phone()}
          size="md"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          readOnly={step === 'identity'}
          onChange={(event) => setPhone(event.currentTarget.value)}
          error={phoneError}
        />

        {step === 'identity' ? (
          <>
            <Text size="sm">{m.retreat_portal_found_prompt()}</Text>
            <Button
              type="button"
              variant="subtle"
              size="compact-md"
              onClick={() => {
                setStep('phone')
                setCccd('')
                setNgaySinh('')
                setError(null)
              }}
            >
              {m.retreat_portal_change_phone()}
            </Button>
            <TextInput
              label={m.retreat_portal_field_cccd()}
              size="md"
              inputMode="numeric"
              value={cccd}
              onChange={(event) => setCccd(event.currentTarget.value)}
            />
            <DateInput
              label={m.retreat_portal_field_ngay_sinh()}
              size="md"
              valueFormat="DD-MM-YYYY"
              placeholder={m.filler_ph_date_dmy()}
              value={ngaySinh || null}
              onChange={(value) => setNgaySinh(value ?? '')}
            />
          </>
        ) : null}

        <Button
          type="submit"
          size="md"
          loading={pending}
          disabled={step === 'identity' && (!cccd.trim() || !ngaySinh)}
        >
          {m.retreat_portal_continue()}
        </Button>
      </Stack>
    </form>
  )
}

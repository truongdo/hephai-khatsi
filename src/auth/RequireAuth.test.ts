import { describe, expect, it } from 'vitest'
import { isPublicAuthPath } from '#/auth/RequireAuth'

describe('isPublicAuthPath', () => {
  it('allows login and filler paths', () => {
    expect(isPublicAuthPath('/login')).toBe(true)
    expect(isPublicAuthPath('/f/abc')).toBe(true)
    expect(isPublicAuthPath('/f/abc/edit/member')).toBe(true)
  })

  it('allows the member retreat portal and certificate lookup', () => {
    expect(isPublicAuthPath('/k')).toBe(true)
    expect(isPublicAuthPath('/k/verify')).toBe(true)
    expect(isPublicAuthPath('/k/cua-toi')).toBe(true)
    expect(isPublicAuthPath('/cn/2026-0001')).toBe(true)
    expect(isPublicAuthPath('/khac')).toBe(false)
  })

  it('requires auth for home, admin, and other app paths', () => {
    expect(isPublicAuthPath('/')).toBe(false)
    expect(isPublicAuthPath('/admin')).toBe(false)
    expect(isPublicAuthPath('/admin/temples')).toBe(false)
  })
})

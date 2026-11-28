import type { InfiniteData } from '@tanstack/react-query'
import type { RetreatRegistration } from '#/domain/retreatRegistration'
import type { ListOrgListsResult } from '#/repositories/retreatOrgListRepo'
import type { RegistrationListResult } from '#/repositories/retreatRegistrationRepo'

type RoomUpdate = Pick<RetreatRegistration, 'id' | 'room' | 'updatedAt'>

/** Tổng hợp pages with the new room on the registration (identity kept when it is not there). */
export function withRoomInSummary(
  data: InfiniteData<ListOrgListsResult, string | undefined> | undefined,
  update: RoomUpdate,
): InfiniteData<ListOrgListsResult, string | undefined> | undefined {
  if (!data) return data
  return {
    ...data,
    pages: data.pages.map((page) => {
      const accepted = page.accepted
      if (!accepted?.items.some((item) => item.registration.id === update.id)) return page
      return {
        ...page,
        accepted: {
          ...accepted,
          items: accepted.items.map((item) =>
            item.registration.id === update.id
              ? {
                  ...item,
                  registration: { ...item.registration, room: update.room, updatedAt: update.updatedAt },
                }
              : item,
          ),
        },
      }
    }),
  }
}

/** Đăng ký pages with the new room on the registration. */
export function withRoomInRegistrationList(
  data: InfiniteData<RegistrationListResult, string | undefined> | undefined,
  update: RoomUpdate,
): InfiniteData<RegistrationListResult, string | undefined> | undefined {
  if (!data) return data
  return {
    ...data,
    pages: data.pages.map((page) =>
      page.items.some((item) => item.registration.id === update.id)
        ? {
            ...page,
            items: page.items.map((item) =>
              item.registration.id === update.id
                ? {
                    ...item,
                    registration: { ...item.registration, room: update.room, updatedAt: update.updatedAt },
                  }
                : item,
            ),
          }
        : page,
    ),
  }
}

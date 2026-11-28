import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { RetreatAction } from '#/domain/retreatAction'
import {
  retreatOrgListRepo,
  type AcceptedAttendee,
  type ListOrgListsResult,
} from '#/repositories/retreatOrgListRepo'
import { retreatOrgListKeys } from './retreatOrgListKeys'

const ACCEPTED_PAGE_SIZE = 50
const ACTIONS_PAGE_SIZE = 20

/** The org list rows of one retreat, without the accepted attendees (the Đăng ký strip). */
export function retreatOrgListQuery(retreatId: string) {
  return queryOptions({
    queryKey: retreatOrgListKeys.list(retreatId),
    queryFn: () => retreatOrgListRepo.list({ retreatId }),
    staleTime: 30_000,
  })
}

export type RetreatSummaryView = Pick<
  ListOrgListsResult,
  'items' | 'notAcceptedOrgUnits' | 'acceptedListCount'
> & {
  /** Accepted attendees of every loaded page, in the Worker's order. */
  attendees: AcceptedAttendee[]
}

// Module-level so Query keeps the result's identity while the pages are unchanged.
function selectSummaryView(data: { pages: ListOrgListsResult[] }): RetreatSummaryView {
  const [first] = data.pages
  return {
    items: first?.items ?? [],
    notAcceptedOrgUnits: first?.notAcceptedOrgUnits ?? [],
    acceptedListCount: first?.acceptedListCount ?? 0,
    attendees: data.pages.flatMap((page) => page.accepted?.items ?? []),
  }
}

/** Tổng hợp: one request holds the org table and the first page of accepted attendees. */
export function retreatSummaryQuery(retreatId: string) {
  return infiniteQueryOptions({
    queryKey: retreatOrgListKeys.accepted(retreatId),
    queryFn: ({ pageParam }) =>
      retreatOrgListRepo.list({
        retreatId,
        includeAccepted: true,
        limit: ACCEPTED_PAGE_SIZE,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.accepted?.nextCursor ?? undefined,
    select: selectSummaryView,
    staleTime: 30_000,
  })
}

// Module-level so Query keeps the result's identity while the pages are unchanged.
function selectActions(data: { pages: { items: RetreatAction[] }[] }): RetreatAction[] {
  return data.pages.flatMap((page) => page.items)
}

/** Lịch sử thao tác, newest first as the Worker returns it. */
export function retreatActionsQuery(retreatId: string) {
  return infiniteQueryOptions({
    queryKey: retreatOrgListKeys.actions(retreatId),
    queryFn: ({ pageParam }) =>
      retreatOrgListRepo.listActions({ retreatId, limit: ACTIONS_PAGE_SIZE, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    select: selectActions,
    staleTime: 30_000,
  })
}

// 차단 목록 쿼리와 차단 풀기·차단하기·신고하기 뮤테이션. 차단한 뒤 다시 받을 화면(건물·친구·소식·내 방명록)은 메뉴를 연 화면이 정한다
import type { BlockList, ReportReason } from '@starlit-days/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import * as api from './api';

export const blockKeys = {
  list: ['blocks'] as const,
};

// 늦게 차단한 순이다
export function useBlocksQuery() {
  const { withSession } = useAuth();
  return useQuery({
    queryKey: blockKeys.list,
    queryFn: () => withSession(api.fetchBlocks),
  });
}

// 차단을 풀고 목록에서 뺀다. 다른 기기에서 먼저 풀었으면(404) 목록에서 빼기만 한다
export function useUnblock() {
  const { withSession } = useAuth();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      withSession((token) => api.unblockMember(token, id)).catch(
        (caught: unknown) => {
          if (!(caught instanceof ApiError && caught.status === 404))
            throw caught;
        },
      ),
    onSuccess: (_, id) =>
      client.setQueryData<BlockList>(
        blockKeys.list,
        (now) => now && { blocks: now.blocks.filter((b) => b.id !== id) },
      ),
  });
}

// 화면에 보인 자리(건물 칸, 방 열쇠, 방명록 글, 응원)로 회원을 차단한다. 이미 차단했어도 그대로 성공한다
export function useBlockMember() {
  const { withSession } = useAuth();
  return useMutation({
    mutationFn: (target: api.BlockTarget) =>
      withSession((token) => api.blockMember(token, target)),
  });
}

// 방명록 글이면 그 글을, 아니면 그 회원의 닉네임을 신고한다
export function useReportMember() {
  const { withSession } = useAuth();
  return useMutation({
    mutationFn: ({
      target,
      reason,
    }: {
      target: api.BlockTarget;
      reason: ReportReason;
    }) => withSession((token) => api.reportMember(token, target, reason)),
  });
}

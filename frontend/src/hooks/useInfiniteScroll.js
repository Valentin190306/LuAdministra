import { useEffect, useMemo, useRef } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../api/client';

export function useInfiniteScroll(queryKey, buildUrl, { pageSize = 50 } = {}) {
  const query = useInfiniteQuery({
    queryKey: [...queryKey, { pageSize }],
    queryFn: ({ pageParam, signal }) => api.get(buildUrl(pageParam, pageSize), { signal }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => {
      const next = lastPage.page + 1;
      return next < lastPage.totalPages ? next : undefined;
    },
  });

  const data = useMemo(() => {
    if (!query.data) return null;
    const seen = new Set();
    const result = [];
    for (const page of query.data.pages) {
      for (const item of page.content ?? []) {
        const key = item?.id;
        if (key != null) {
          if (seen.has(key)) continue;
          seen.add(key);
        }
        result.push(item);
      }
    }
    return result;
  }, [query.data]);

  const sentinelRef = useRef(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;

  useEffect(() => {
    if (!hasNextPage || isFetchingNextPage) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage().catch(() => {});
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, data]);

  return {
    data,
    loading: query.isFetching,
    hasMore: query.hasNextPage,
    error: query.error,
    sentinelRef,
    refetch: query.refetch,
  };
}

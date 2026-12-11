import type { InfiniteData, UseInfiniteQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Page, Post } from '../../shared/types';
import { errorMessage } from '../lib/api';
import { ErrorState } from './EmptyState';
import { InfiniteSentinel } from './InfiniteSentinel';
import { PostCard } from './PostCard';
import { FeedSkeleton } from './Skeletons';

export function PostList({ query, empty }: { query: UseInfiniteQueryResult<InfiniteData<Page<Post>>>; empty: ReactNode }) {
  if (query.isLoading) return <FeedSkeleton />;
  if (query.isError && !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => query.refetch()} />;
  const posts = query.data?.pages.flatMap((p) => p.items) ?? [];
  if (!posts.length) return <>{empty}</>;
  return (
    <div className="post-list">
      {posts.map((p) => (
        <PostCard key={p.id} post={p} />
      ))}
      <InfiniteSentinel onVisible={() => query.hasNextPage && !query.isFetchingNextPage && query.fetchNextPage()} loading={query.isFetchingNextPage} done={!query.hasNextPage} />
    </div>
  );
}

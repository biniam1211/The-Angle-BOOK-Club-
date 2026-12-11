import {
  type InfiniteData,
  type QueryClient,
  QueryClient as QC,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type {
  AppNotification,
  Badge,
  Book,
  BookDetail,
  Comment,
  Me,
  Message,
  Page,
  Post,
  Profile,
  ShelfEntry,
  ShelfStatus,
  Thread,
  UserSummary,
} from '../../shared/types';
import { ApiError, del, get, patch, post, put, setUnauthorizedHandler } from './api';

export const queryClient = new QC({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 10 * 60_000,
      refetchOnWindowFocus: true,
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
    },
    mutations: { retry: false },
  },
});

setUnauthorizedHandler(() => {
  queryClient.setQueryData(['me'], null);
});

// ---------- session ----------

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => (await get<{ user: Me | null }>('/auth/me')).user,
    staleTime: 5 * 60_000,
  });
}

export function useSessionUser(): Me {
  const { data } = useMe();
  if (!data) throw new Error('useSessionUser used outside a signed-in route');
  return data;
}

export function setMe(qc: QueryClient, me: Me | null) {
  qc.setQueryData(['me'], me);
}

export async function signOut(qc: QueryClient) {
  await post('/auth/logout').catch(() => {});
  qc.clear();
  qc.setQueryData(['me'], null);
}

// ---------- post cache helpers ----------

type PostPages = InfiniteData<Page<Post>>;
const POST_LISTS = [['feed'], ['userPosts'], ['bookPosts']];

export function patchPost(qc: QueryClient, id: string, fn: (p: Post) => Post) {
  for (const key of POST_LISTS) {
    qc.setQueriesData<PostPages>({ queryKey: key }, (data) =>
      data
        ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.map((p) => (p.id === id ? fn(p) : p)) })) }
        : data,
    );
  }
  qc.setQueryData<Post>(['post', id], (p) => (p ? fn(p) : p));
}

export function removePost(qc: QueryClient, id: string) {
  for (const key of POST_LISTS) {
    qc.setQueriesData<PostPages>({ queryKey: key }, (data) =>
      data ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.filter((p) => p.id !== id) })) } : data,
    );
  }
  qc.removeQueries({ queryKey: ['post', id] });
}

export function prependPost(qc: QueryClient, p: Post) {
  const keys: unknown[][] = [['feed', 'following'], ['feed', 'discover'], ['userPosts', p.author.username]];
  if (p.book) keys.push(['bookPosts', p.book.id]);
  for (const key of keys) {
    qc.setQueryData<PostPages>(key, (data) =>
      data && data.pages.length
        ? { ...data, pages: [{ ...data.pages[0]!, items: [p, ...data.pages[0]!.items] }, ...data.pages.slice(1)] }
        : data,
    );
  }
}

function pagedPosts(key: unknown[], path: string, enabled = true) {
  return {
    queryKey: key,
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }: { pageParam: string | null; signal: AbortSignal }) =>
      get<Page<Post>>(`${path}${path.includes('?') ? '&' : '?'}limit=15${pageParam ? `&cursor=${pageParam}` : ''}`, signal),
    getNextPageParam: (last: Page<Post>) => last.nextCursor,
  };
}

// ---------- feed & posts ----------

export const useFeed = (tab: 'following' | 'discover') => useInfiniteQuery(pagedPosts(['feed', tab], `/feed?tab=${tab}`));
export const useUserPosts = (username: string) =>
  useInfiniteQuery(pagedPosts(['userPosts', username], `/users/${encodeURIComponent(username)}/posts`));
export const useBookPosts = (bookId: string) => useInfiniteQuery(pagedPosts(['bookPosts', bookId], `/books/${bookId}/posts`));

export const usePost = (id: string) =>
  useQuery({ queryKey: ['post', id], queryFn: ({ signal }) => get<Post>(`/posts/${id}`, signal) });

export function useLike() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: Post) =>
      p.liked ? del<{ liked: boolean; likeCount: number }>(`/posts/${p.id}/like`) : put<{ liked: boolean; likeCount: number }>(`/posts/${p.id}/like`),
    onMutate: (p) => {
      patchPost(qc, p.id, (x) => ({ ...x, liked: !p.liked, likeCount: x.likeCount + (p.liked ? -1 : 1) }));
    },
    onError: (_e, p) => patchPost(qc, p.id, (x) => ({ ...x, liked: p.liked, likeCount: p.likeCount })),
    onSuccess: (res, p) => patchPost(qc, p.id, (x) => ({ ...x, ...res })),
  });
}

export function useCreatePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { text: string; bookId?: string | null }) => post<Post>('/posts', body),
    onSuccess: (p) => {
      prependPost(qc, p);
      qc.invalidateQueries({ queryKey: ['profile', p.author.username] });
    },
  });
}

export function useEditPost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, text }: { id: string; text: string }) => patch<Post>(`/posts/${id}`, { text }),
    onSuccess: (p) => patchPost(qc, p.id, () => p),
  });
}

export function useDeletePost() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: Post) => del(`/posts/${p.id}`),
    onSuccess: (_r, p) => {
      removePost(qc, p.id);
      qc.invalidateQueries({ queryKey: ['profile', p.author.username] });
    },
  });
}

export const useComments = (postId: string) =>
  useQuery({ queryKey: ['comments', postId], queryFn: ({ signal }) => get<Comment[]>(`/posts/${postId}/comments`, signal) });

export function useAddComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => post<Comment>(`/posts/${postId}/comments`, { text }),
    onSuccess: (c) => {
      qc.setQueryData<Comment[]>(['comments', postId], (list) => [...(list ?? []), c]);
      patchPost(qc, postId, (p) => ({ ...p, commentCount: p.commentCount + 1 }));
    },
  });
}

export function useDeleteComment(postId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(`/comments/${id}`),
    onSuccess: (_r, id) => {
      qc.setQueryData<Comment[]>(['comments', postId], (list) => list?.filter((c) => c.id !== id));
      patchPost(qc, postId, (p) => ({ ...p, commentCount: Math.max(0, p.commentCount - 1) }));
    },
  });
}

// ---------- books & shelves ----------

export const useBook = (id: string) =>
  useQuery({ queryKey: ['book', id], queryFn: ({ signal }) => get<BookDetail>(`/books/${id}`, signal) });

export const useTrending = (genre?: string | null, limit = 24) =>
  useQuery({
    queryKey: ['trending', genre ?? 'all', limit],
    queryFn: ({ signal }) => get<Book[]>(`/books/trending?limit=${limit}${genre ? `&genre=${encodeURIComponent(genre)}` : ''}`, signal),
    staleTime: 5 * 60_000,
  });

export const useBookSearch = (q: string) =>
  useQuery({
    queryKey: ['bookSearch', q],
    queryFn: ({ signal }) => get<Book[]>(`/books/search?q=${encodeURIComponent(q)}`, signal),
    enabled: q.length >= 2,
    staleTime: 10 * 60_000,
    placeholderData: (prev) => prev,
  });

export const usePeopleSearch = (q: string) =>
  useQuery({
    queryKey: ['peopleSearch', q],
    queryFn: ({ signal }) => get<UserSummary[]>(`/search/people?q=${encodeURIComponent(q)}`, signal),
    enabled: q.length >= 1,
    placeholderData: (prev) => prev,
  });

export const useShelf = (username: string | undefined, status?: ShelfStatus) =>
  useQuery({
    queryKey: ['shelf', username, status ?? 'all'],
    queryFn: ({ signal }) => get<ShelfEntry[]>(`/shelves/${encodeURIComponent(username!)}${status ? `?status=${status}` : ''}`, signal),
    enabled: !!username,
  });

export interface ShelfUpdate {
  status?: ShelfStatus;
  progress?: number;
  rating?: number | null;
  share?: boolean;
  note?: string;
}

export function useUpdateShelf() {
  const qc = useQueryClient();
  const me = qc.getQueryData<Me>(['me']);
  return useMutation({
    mutationFn: ({ bookId, ...body }: ShelfUpdate & { bookId: string }) =>
      put<{ entry: Omit<ShelfEntry, 'book'>; post: Post | null }>(`/shelves/${bookId}`, body),
    onSuccess: (res, vars) => {
      qc.setQueryData<BookDetail>(['book', vars.bookId], (b) => (b ? { ...b, myShelf: res.entry } : b));
      if (res.post) prependPost(qc, res.post);
      qc.invalidateQueries({ queryKey: ['shelf', me?.username] });
      qc.invalidateQueries({ queryKey: ['book', vars.bookId] });
      qc.invalidateQueries({ queryKey: ['profile', me?.username] });
    },
  });
}

export function useRemoveFromShelf() {
  const qc = useQueryClient();
  const me = qc.getQueryData<Me>(['me']);
  return useMutation({
    mutationFn: (bookId: string) => del(`/shelves/${bookId}`),
    onSuccess: (_r, bookId) => {
      qc.setQueryData<BookDetail>(['book', bookId], (b) => (b ? { ...b, myShelf: null } : b));
      qc.invalidateQueries({ queryKey: ['shelf', me?.username] });
      qc.invalidateQueries({ queryKey: ['book', bookId] });
      qc.invalidateQueries({ queryKey: ['profile', me?.username] });
    },
  });
}

// ---------- people ----------

export const useProfile = (username: string) =>
  useQuery({ queryKey: ['profile', username], queryFn: ({ signal }) => get<Profile>(`/users/${encodeURIComponent(username)}`, signal) });

export const useFollowList = (username: string, list: 'followers' | 'following') =>
  useQuery({
    queryKey: ['follows', username, list],
    queryFn: ({ signal }) => get<UserSummary[]>(`/users/${encodeURIComponent(username)}/${list}`, signal),
  });

export const useSuggested = (enabled = true) =>
  useQuery({
    queryKey: ['suggested'],
    queryFn: ({ signal }) => get<(UserSummary & { bio: string; followers: number })[]>('/users/suggested', signal),
    enabled,
  });

export function useFollow() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ user, follow }: { user: UserSummary; follow: boolean }) =>
      follow ? put(`/users/${user.id}/follow`) : del(`/users/${user.id}/follow`),
    onMutate: ({ user, follow }) => {
      qc.setQueryData<Profile>(['profile', user.username], (p) =>
        p ? { ...p, isFollowing: follow, stats: { ...p.stats, followers: p.stats.followers + (follow ? 1 : -1) } } : p,
      );
    },
    onError: (_e, { user }) => qc.invalidateQueries({ queryKey: ['profile', user.username] }),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['feed', 'following'] });
      qc.invalidateQueries({ queryKey: ['follows'] });
      const me = qc.getQueryData<Me>(['me']);
      if (me) qc.invalidateQueries({ queryKey: ['profile', me.username] });
    },
  });
}

// ---------- inbox ----------

export const useBadge = (enabled: boolean) =>
  useQuery({
    queryKey: ['badge'],
    queryFn: ({ signal }) => get<Badge>('/me/badge', signal),
    enabled,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

export const useNotifications = () =>
  useInfiniteQuery({
    queryKey: ['notifications'],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      get<Page<AppNotification>>(`/notifications?limit=30${pageParam ? `&cursor=${pageParam}` : ''}`, signal),
    getNextPageParam: (last) => last.nextCursor,
  });

export const useThreads = () =>
  useQuery({ queryKey: ['threads'], queryFn: ({ signal }) => get<Thread[]>('/threads', signal), refetchInterval: 15_000 });

export const useThread = (id: string) =>
  useQuery({ queryKey: ['thread', id], queryFn: ({ signal }) => get<Thread>(`/threads/${id}`, signal) });

export function useOpenThread() {
  return useMutation({ mutationFn: (userId: string) => post<Thread>('/threads', { userId }) });
}

export type PendingMessage = Message & { pending?: boolean; failed?: boolean };

export const messagesKey = (id: string) => ['messages', id];
export const fetchMessages = (id: string, after?: string) =>
  get<Message[]>(`/threads/${id}/messages${after ? `?after=${encodeURIComponent(after)}` : ''}`);

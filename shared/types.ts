// Types shared by the API (server/) and the app (src/). Keep JSON-serializable.

export type ShelfStatus = 'want' | 'reading' | 'read';
export type PostKind = 'post' | 'started' | 'finished';
export type NotificationType = 'like' | 'comment' | 'follow';

export interface UserSummary {
  id: string;
  username: string;
  name: string;
  avatarUrl: string | null;
}

export interface Me extends UserSummary {
  email: string;
  bio: string;
  favoriteGenres: string[];
  onboarded: boolean;
  createdAt: string;
}

export interface ProfileStats {
  followers: number;
  following: number;
  posts: number;
  read: number;
  readThisYear: number;
  reading: number;
  want: number;
}

export interface Profile extends UserSummary {
  bio: string;
  createdAt: string;
  stats: ProfileStats;
  isMe: boolean;
  isFollowing: boolean;
  followsYou: boolean;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverUrl: string | null;
  description: string | null;
  publishedYear: number | null;
  pageCount: number | null;
  categories: string[];
}

export interface ShelfEntry {
  book: Book;
  status: ShelfStatus;
  progress: number;
  rating: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  updatedAt: string;
}

export interface BookStats {
  readers: number;
  reading: number;
  want: number;
  ratingsCount: number;
  avgRating: number | null;
  posts: number;
}

export interface BookDetail extends Book {
  stats: BookStats;
  myShelf: Omit<ShelfEntry, 'book'> | null;
  readersYouFollow: UserSummary[];
}

export interface Post {
  id: string;
  kind: PostKind;
  text: string;
  rating: number | null;
  createdAt: string;
  updatedAt: string;
  author: UserSummary;
  book: Book | null;
  likeCount: number;
  commentCount: number;
  liked: boolean;
}

export interface Comment {
  id: string;
  postId: string;
  text: string;
  createdAt: string;
  author: UserSummary;
}

export interface AppNotification {
  id: string;
  type: NotificationType;
  createdAt: string;
  read: boolean;
  actor: UserSummary;
  post: { id: string; text: string; bookTitle: string | null } | null;
  commentText: string | null;
  youFollow: boolean;
}

export interface Thread {
  id: string;
  other: UserSummary;
  lastMessage: { text: string; createdAt: string; fromMe: boolean } | null;
  unread: number;
  updatedAt: string;
}

export interface Message {
  id: string;
  threadId: string;
  userId: string;
  text: string;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface Badge {
  notifications: number;
  messages: number;
}

export interface ApiError {
  error: string;
  fields?: Record<string, string>;
}

export const GENRES = [
  'Literary Fiction',
  'Classics',
  'Mystery & Thriller',
  'Science Fiction',
  'Fantasy',
  'Romance',
  'Horror',
  'Nonfiction',
  'Memoir',
  'Poetry',
  'Self-Improvement',
  'History',
] as const;

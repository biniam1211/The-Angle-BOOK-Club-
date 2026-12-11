import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PageSpinner } from './components/Skeletons';
import { useMe } from './lib/queries';
import { Splash } from './pages/Splash';
import { HomePage } from './pages/Home';

const Welcome = lazy(() => import('./pages/Welcome'));
const SignIn = lazy(() => import('./pages/Auth').then((m) => ({ default: m.SignIn })));
const SignUp = lazy(() => import('./pages/Auth').then((m) => ({ default: m.SignUp })));
const Onboarding = lazy(() => import('./pages/Onboarding'));
const PostPage = lazy(() => import('./pages/PostPage'));
const BookPage = lazy(() => import('./pages/BookPage'));
const SearchPage = lazy(() => import('./pages/SearchPage'));
const LibraryPage = lazy(() => import('./pages/LibraryPage'));
const ActivityPage = lazy(() => import('./pages/ActivityPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const FollowsPage = lazy(() => import('./pages/FollowsPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const NotFound = lazy(() => import('./pages/NotFound'));

export function App() {
  const { data: me, isLoading, isError, refetch } = useMe();
  const location = useLocation();

  if (isLoading) return <Splash />;
  if (isError) return <Splash error onRetry={() => refetch()} />;

  if (!me) {
    const from = location.pathname + location.search;
    return (
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/signin" element={<SignIn />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="*" element={<Navigate to={from === '/' ? '/welcome' : `/signin?next=${encodeURIComponent(from)}`} replace />} />
        </Routes>
      </Suspense>
    );
  }

  if (!me.onboarded) {
    return (
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="*" element={<Navigate to="/onboarding" replace />} />
        </Routes>
      </Suspense>
    );
  }

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route
          path="*"
          element={
            <Suspense fallback={<PageSpinner />}>
              <Routes>
                <Route index element={<HomePage />} />
                <Route path="p/:id" element={<PostPage />} />
                <Route path="b/:id" element={<BookPage />} />
                <Route path="search" element={<SearchPage />} />
                <Route path="library" element={<LibraryPage />} />
                <Route path="u/:username/library" element={<LibraryPage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route path="u/:username" element={<ProfilePage />} />
                <Route path="u/:username/followers" element={<FollowsPage list="followers" />} />
                <Route path="u/:username/following" element={<FollowsPage list="following" />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="messages/:id" element={<ChatPage />} />
                <Route path="settings" element={<SettingsPage />} />
                <Route path="welcome" element={<Navigate to="/" replace />} />
                <Route path="signin" element={<Navigate to="/" replace />} />
                <Route path="signup" element={<Navigate to="/" replace />} />
                <Route path="onboarding" element={<Navigate to="/" replace />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          }
        />
      </Route>
    </Routes>
  );
}

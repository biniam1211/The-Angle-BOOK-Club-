import { useParams } from 'react-router-dom';
import { EmptyState, ErrorState } from '../components/EmptyState';
import { RowSkeleton } from '../components/Skeletons';
import { TopBar } from '../components/TopBar';
import { UserRow } from '../components/UserRow';
import { errorMessage } from '../lib/api';
import { useFollowList } from '../lib/queries';

export default function FollowsPage({ list }: { list: 'followers' | 'following' }) {
  const { username = '' } = useParams();
  const q = useFollowList(username, list);
  return (
    <div>
      <TopBar back fallback={`/u/${username}`} title={list === 'followers' ? 'Followers' : 'Following'} />
      {q.isLoading && <RowSkeleton />}
      {q.isError && <ErrorState message={errorMessage(q.error)} />}
      {q.data?.length === 0 && <EmptyState title={list === 'followers' ? 'No followers yet' : 'Not following anyone yet'} />}
      <div className="stack-rows">
        {q.data?.map((u) => (
          <UserRow key={u.id} user={u} />
        ))}
      </div>
    </div>
  );
}

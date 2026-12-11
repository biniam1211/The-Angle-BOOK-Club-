export function PostSkeleton() {
  return (
    <div className="post" aria-hidden="true">
      <div className="post-gutter">
        <span className="sk" style={{ width: 40, height: 40, borderRadius: 999 }} />
      </div>
      <div className="post-main" style={{ display: 'grid', gap: 10 }}>
        <span className="sk" style={{ width: '45%', height: 12 }} />
        <span className="sk" style={{ width: '92%', height: 12 }} />
        <span className="sk" style={{ width: '70%', height: 12 }} />
        <div style={{ display: 'flex', gap: 12, marginTop: 4 }}>
          <span className="sk" style={{ width: 52, height: 78, borderRadius: 4 }} />
          <div style={{ display: 'grid', gap: 8, alignContent: 'center', flex: 1 }}>
            <span className="sk" style={{ width: '60%', height: 14 }} />
            <span className="sk" style={{ width: '35%', height: 11 }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function FeedSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <PostSkeleton key={i} />
      ))}
    </div>
  );
}

export function RowSkeleton({ count = 5 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading" className="stack-rows">
      {Array.from({ length: count }, (_, i) => (
        <div className="row" key={i} aria-hidden="true">
          <span className="sk" style={{ width: 44, height: 44, borderRadius: 999 }} />
          <div style={{ display: 'grid', gap: 8, flex: 1 }}>
            <span className="sk" style={{ width: '40%', height: 12 }} />
            <span className="sk" style={{ width: '70%', height: 11 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageSpinner() {
  return (
    <div className="page-spinner" role="status" aria-label="Loading">
      <span className="spinner" />
    </div>
  );
}

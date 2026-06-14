// src/components/ui/LoadingSkeleton.tsx
interface LoadingSkeletonProps {
  variant?: 'card' | 'text' | 'text-sm' | 'avatar' | 'custom';
  width?: string | number;
  height?: string | number;
  count?: number;
}

export const LoadingSkeleton = ({
  variant = 'card', width, height, count = 1,
}: LoadingSkeletonProps) => {
  const getStyle = () => {
    switch (variant) {
      case 'card':    return { height: height || 120, borderRadius: 16 };
      case 'text':    return { height: 14, borderRadius: 4, marginBottom: 8 };
      case 'text-sm': return { height: 12, width: '60%', borderRadius: 4 };
      case 'avatar':  return { height: 40, width: 40, borderRadius: '50%' };
      default:        return { height, borderRadius: 8 };
    }
  };

  const style = { ...getStyle(), width: width || '100%' };

  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="skeleton" style={style} />
      ))}
    </>
  );
};

export const PageSkeleton = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 }}>
      {[...Array(4)].map((_, i) => (
        <LoadingSkeleton key={i} variant="card" height={100} />
      ))}
    </div>
    <LoadingSkeleton variant="card" height={300} />
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      <LoadingSkeleton variant="card" height={200} />
      <LoadingSkeleton variant="card" height={200} />
    </div>
  </div>
);

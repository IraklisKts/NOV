export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-4" aria-busy="true">
      <div className="bg-surface h-8 w-64 rounded" />
      <div className="grid gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-surface h-24 rounded-lg" />
        ))}
      </div>
      <div className="bg-surface h-64 rounded-lg" />
    </div>
  );
}

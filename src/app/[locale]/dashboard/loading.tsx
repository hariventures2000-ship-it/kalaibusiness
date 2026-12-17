/** Placeholder shapes while an account page loads. */
export default function Loading() {
  return (
    <div role="status" className="animate-pulse">
      <div className="h-10 w-3/5 rounded-xl bg-white/10" />
      <div className="mt-8 grid gap-5 sm:grid-cols-3">
        {[0, 1, 2].map((item) => <div key={item} className="h-40 rounded-3xl bg-white/7" />)}
      </div>
      <div className="mt-6 h-72 rounded-3xl bg-white/7" />
    </div>
  );
}

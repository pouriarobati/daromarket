export function FoundationPage({ available }: { available: boolean | null }) {
  return (
    <main>
      <h1>Daromarket Admin</h1>
      <p>
        {available === null
          ? 'Checking service'
          : available
            ? 'Service available'
            : 'Service unavailable'}
      </p>
    </main>
  );
}

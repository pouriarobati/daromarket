export function FoundationPage({ available }: { available: boolean }) {
  return (
    <main>
      <h1>Daromarket foundation</h1>
      <p>{available ? 'Service available' : 'Service unavailable'}</p>
    </main>
  );
}

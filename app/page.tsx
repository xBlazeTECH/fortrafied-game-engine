import AppRouter from './components/AppRouter';

/**
 * The only Next.js route in the application. Everything else is a hash route
 * resolved client-side by AppRouter. See SPEC.md §7.
 */
export default function Page() {
  return <AppRouter />;
}

'use client';

import { useEffect } from 'react';
import { redirect } from '@/lib/router';
import { useRoute } from '@/lib/useRoute';
import AdminScreen from './admin/AdminScreen';
import GalleryScreen from './GalleryScreen';
import GameScreen from './GameScreen';
import HubScreen from './HubScreen';
import KioskControls from './KioskControls';
import ModifiedBanner from './ModifiedBanner';
import LeaderboardScreen from './LeaderboardScreen';
import { PackProvider, usePacks } from './PackProvider';

export default function AppRouter() {
  return (
    <PackProvider>
      <ModifiedBanner />
      <KioskControls />
      <Routes />
    </PackProvider>
  );
}

function Routes() {
  const route = useRoute();
  const { findGame, packVersionFor, loading } = usePacks();

  const game = route.name === 'play' ? findGame(route.gameId) : null;
  const missing = route.name === 'play' && !loading && !game;

  // A hash pointing at a game that isn't loaded (renamed pack, stale QR code,
  // typo) must not strand the machine on a blank screen.
  useEffect(() => {
    if (missing) redirect({ name: 'hub' });
  }, [missing]);

  switch (route.name) {
    case 'play':
      if (!game) {
        return (
          <div className="app-root">
            <div className="screen screen-center">
              <p className="subtitle">{loading ? 'Loading…' : 'That game isn’t available.'}</p>
            </div>
          </div>
        );
      }
      return <GameScreen key={game.id} game={game} packVersion={packVersionFor(game.id)} />;

    case 'leaderboard':
      return (
        <div className="app-root">
          <LeaderboardScreen />
        </div>
      );

    case 'admin':
      return (
        <div className="app-root">
          <AdminScreen tab={route.tab} />
        </div>
      );

    case 'gallery':
      return (
        <div className="app-root">
          <GalleryScreen />
        </div>
      );

    // Summary is owned by GameScreen, which holds the session state. A direct
    // hit on #/summary has no session to show, so it falls through to the hub.
    case 'summary':
    case 'hub':
    default:
      return (
        <div className="app-root">
          <HubScreen />
        </div>
      );
  }
}

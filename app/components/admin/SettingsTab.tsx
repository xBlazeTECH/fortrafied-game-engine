'use client';

import { isDefaultSettings } from '@/lib/engine/settings';
import { isSoundSupported, playCue } from '@/lib/engine/sound';
import { usePacks } from '../PackProvider';
import ConfirmButton from './ConfirmButton';
import { Fieldset, FieldRow, NumberField, TextField, ToggleField } from './fields';

/**
 * Machine behaviour, as opposed to content. These are per-laptop, so two
 * booths at the same event can be configured differently.
 */
export default function SettingsTab() {
  const { settings, updateSettings, restoreDefaultSettings, allGames } = usePacks();

  return (
    <div className="admin-stack">
      <Fieldset legend="Unattended behaviour">
        <FieldRow>
          <NumberField
            label="Abandon an idle session after"
            suffix="sec"
            min={15}
            max={600}
            hint="An attendee who walks off mid-game shouldn't hold the machine. 15–600."
            value={settings.idleAbandonSeconds}
            onChange={(v) => updateSettings({ idleAbandonSeconds: v })}
          />
          <NumberField
            label="Leaderboard returns to menu after"
            suffix="sec"
            min={5}
            max={300}
            value={settings.leaderboardReturnSeconds}
            onChange={(v) => updateSettings({ leaderboardReturnSeconds: v })}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Kiosk">
        <ToggleField
          label="Kiosk mode"
          hint="Offers the fullscreen toggle and suppresses the right-click menu outside inputs and artifacts."
          value={settings.kioskMode}
          onChange={(v) => updateSettings({ kioskMode: v })}
        />
        <ToggleField
          label="Offer 'email me my score' on the summary"
          hint="Opt-in either way. Turn this off for events where you'd rather collect nothing at all — the leaderboard still works."
          value={settings.leadCaptureEnabled}
          onChange={(v) => updateSettings({ leadCaptureEnabled: v })}
        />
      </Fieldset>

      <Fieldset legend="Pause">
        <ToggleField
          label="Allow pausing mid-round"
          hint="For a staffed booth where a rep may need to interrupt a player. Off by default — an unattended kiosk should not offer a way to freeze itself."
          value={settings.pauseEnabled}
          onChange={(v) => updateSettings({ pauseEnabled: v })}
        />
        {settings.pauseEnabled && (
          <TextField
            label="Pause hotkey"
            hint="One letter or digit. Always live during a session, including mid-round."
            maxLength={1}
            value={settings.pauseHotkey.toUpperCase()}
            onChange={(v) => updateSettings({ pauseHotkey: v })}
          />
        )}
      </Fieldset>

      <Fieldset legend="Sound">
        <ToggleField
          label="Feedback sounds"
          hint="Off by default — expo halls are loud and the next stand is close. Turn on only if your space carries it."
          value={settings.soundEnabled}
          onChange={(v) => updateSettings({ soundEnabled: v })}
        />
        {settings.soundEnabled && (
          <>
            <NumberField
              label="Volume"
              suffix="%"
              min={0}
              max={100}
              value={settings.soundVolume}
              onChange={(v) => updateSettings({ soundVolume: v })}
            />
            <div className="admin-actions admin-sound-audition">
              {(['correct', 'wrong', 'bonus', 'finish'] as const).map((cue) => (
                <button
                  key={cue}
                  className="btn btn-ghost"
                  onClick={() => playCue(cue, settings.soundVolume / 100)}
                >
                  ▶ {cue}
                </button>
              ))}
            </div>
            {!isSoundSupported() && (
              <p className="afield-hint afield-hint-bad">
                This browser has no Web Audio support — sound will stay silent.
              </p>
            )}
          </>
        )}
      </Fieldset>

      <Fieldset legend="Games shown on this machine">
        <p className="afield-hint">
          Hidden games stay loaded and editable here — they just don&apos;t appear on the menu.
        </p>
        {allGames.map((g) => {
          const hidden = settings.hiddenGameIds.includes(g.id);
          return (
            <ToggleField
              key={g.id}
              label={`${g.icon} ${g.title}`}
              hint={hidden ? 'Hidden from the menu' : 'Visible on the menu'}
              value={!hidden}
              onChange={(visible) =>
                updateSettings({
                  hiddenGameIds: visible
                    ? settings.hiddenGameIds.filter((id) => id !== g.id)
                    : [...settings.hiddenGameIds, g.id],
                })
              }
            />
          );
        })}
        {allGames.length > 0 && settings.hiddenGameIds.length === allGames.length && (
          <p className="afield-hint afield-hint-bad">
            Every game is hidden — the menu will be empty.
          </p>
        )}
      </Fieldset>

      <div className="admin-actions">
        <ConfirmButton
          label="Restore default settings"
          confirmLabel="Reset all settings on this machine?"
          disabled={isDefaultSettings(settings)}
          onConfirm={restoreDefaultSettings}
        />
      </div>
    </div>
  );
}

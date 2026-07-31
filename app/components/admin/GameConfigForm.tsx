'use client';

import type { GameDef } from '@/lib/engine/types';
import {
  Fieldset,
  FieldRow,
  ListField,
  NumberField,
  SelectField,
  TextField,
  ToggleField,
  setIn,
} from './fields';

interface Props {
  game: GameDef;
  onChange(next: GameDef): void;
}

export default function GameConfigForm({ game, onChange }: Props) {
  const set = (path: (string | number)[], value: unknown) => onChange(setIn(game, path, value));

  return (
    <div className="admin-stack">
      <Fieldset legend="Identity">
        <FieldRow>
          <TextField label="Title" value={game.title} onChange={(v) => set(['title'], v)} />
          <TextField
            label="Icon"
            hint="An emoji. No image files."
            value={game.icon}
            onChange={(v) => set(['icon'], v)}
          />
          <TextField
            label="Accent colour"
            hint="6-digit hex. The engine picks a readable foreground."
            value={game.accent}
            onChange={(v) => set(['accent'], v)}
          />
        </FieldRow>
        <TextField
          label="Tagline"
          hint="Shown on the hub card."
          maxLength={60}
          value={game.tagline}
          onChange={(v) => set(['tagline'], v)}
        />
        <ListField
          label="How to play"
          hint="One step per line. Three at most — this is read standing up."
          value={game.howToPlay}
          onChange={(v) => set(['howToPlay'], v)}
        />
      </Fieldset>

      <Fieldset legend="Rules">
        <FieldRow>
          <NumberField
            label="Rounds per run"
            hint={`${game.rounds.length} authored`}
            min={1}
            max={game.rounds.length}
            value={game.rules.roundCount ?? game.rounds.length}
            onChange={(v) => set(['rules', 'roundCount'], v)}
          />
          <SelectField
            label="Mode"
            value={game.rules.mode}
            options={[
              { value: 'fixed-rounds', label: 'Fixed rounds' },
              { value: 'time-attack', label: 'Time attack' },
            ]}
            onChange={(v) => set(['rules', 'mode'], v)}
          />
        </FieldRow>
        <FieldRow>
          <ToggleField
            label="Shuffle rounds"
            value={game.rules.shuffleRounds}
            onChange={(v) => set(['rules', 'shuffleRounds'], v)}
          />
          <ToggleField
            label="Difficulty ramp"
            hint="Order the drawn rounds easy → hard."
            value={game.rules.difficultyRamp}
            onChange={(v) => set(['rules', 'difficultyRamp'], v)}
          />
          <ToggleField
            label="Offer Expert mode"
            hint="Drift Happens: sequential panes for a score multiplier."
            value={game.rules.offersExpertMode ?? false}
            onChange={(v) => set(['rules', 'offersExpertMode'], v || undefined)}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Timing">
        <FieldRow>
          <NumberField
            label="Seconds per round"
            suffix="sec"
            min={0}
            value={game.timing.perRoundSeconds}
            onChange={(v) => set(['timing', 'perRoundSeconds'], v)}
          />
          <NumberField
            label="Warn at"
            suffix="sec"
            hint="Must be less than the round limit."
            min={0}
            value={game.timing.warnAtSeconds}
            onChange={(v) => set(['timing', 'warnAtSeconds'], v)}
          />
          <NumberField
            label="Start countdown"
            suffix="sec"
            min={0}
            value={game.timing.countdownBeforeStart}
            onChange={(v) => set(['timing', 'countdownBeforeStart'], v)}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Scoring">
        <FieldRow>
          <NumberField
            label="Base points"
            min={0}
            value={game.scoring.basePoints}
            onChange={(v) => set(['scoring', 'basePoints'], v)}
          />
          <NumberField
            label="Max speed bonus"
            min={0}
            value={game.scoring.speedBonus.maxBonus}
            onChange={(v) => set(['scoring', 'speedBonus', 'maxBonus'], v)}
          />
        </FieldRow>
        <FieldRow>
          <NumberField
            label="Easy ×"
            step={0.05}
            min={0.05}
            value={game.scoring.difficultyMultiplier.easy}
            onChange={(v) => set(['scoring', 'difficultyMultiplier', 'easy'], v)}
          />
          <NumberField
            label="Medium ×"
            step={0.05}
            min={0.05}
            value={game.scoring.difficultyMultiplier.medium}
            onChange={(v) => set(['scoring', 'difficultyMultiplier', 'medium'], v)}
          />
          <NumberField
            label="Hard ×"
            step={0.05}
            min={0.05}
            value={game.scoring.difficultyMultiplier.hard}
            onChange={(v) => set(['scoring', 'difficultyMultiplier', 'hard'], v)}
          />
        </FieldRow>
        <FieldRow>
          <ToggleField
            label="Streak bonus"
            value={game.scoring.streak.enabled}
            onChange={(v) => set(['scoring', 'streak', 'enabled'], v)}
          />
          <NumberField
            label="Per step"
            step={0.05}
            min={0}
            hint="0.1 = +10% per correct answer in a row."
            value={game.scoring.streak.bonusPerStep}
            onChange={(v) => set(['scoring', 'streak', 'bonusPerStep'], v)}
          />
          <NumberField
            label="Max multiplier"
            step={0.1}
            min={1}
            value={game.scoring.streak.maxMultiplier}
            onChange={(v) => set(['scoring', 'streak', 'maxMultiplier'], v)}
          />
        </FieldRow>
        <FieldRow>
          <NumberField
            label="Penalty: wrong"
            min={0}
            hint="0 by default — punishing wrong answers makes casual players quit."
            value={game.scoring.penalty.wrong}
            onChange={(v) => set(['scoring', 'penalty', 'wrong'], v)}
          />
          <NumberField
            label="Penalty: timeout"
            min={0}
            value={game.scoring.penalty.timeout}
            onChange={(v) => set(['scoring', 'penalty', 'timeout'], v)}
          />
          <NumberField
            label="Penalty: hint"
            min={0}
            value={game.scoring.penalty.hint}
            onChange={(v) => set(['scoring', 'penalty', 'hint'], v)}
          />
        </FieldRow>
        <FieldRow>
          <NumberField
            label="Over-classify credit"
            step={0.05}
            min={0}
            max={1}
            hint="Classify games only. 0.4 = 40% for guessing one level too high."
            value={game.scoring.overCreditFactor ?? 0.4}
            onChange={(v) => set(['scoring', 'overCreditFactor'], v)}
          />
          <NumberField
            label="Expert multiplier"
            step={0.1}
            min={1}
            value={game.scoring.expertMultiplier ?? 1.5}
            onChange={(v) => set(['scoring', 'expertMultiplier'], v)}
          />
          <ToggleField
            label="Floor score at zero"
            value={game.scoring.floorAtZero}
            onChange={(v) => set(['scoring', 'floorAtZero'], v)}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Bonus phase">
        <ToggleField
          label="Bonus phase enabled"
          hint="Turning this off removes the second question entirely with no other effect on the game."
          value={game.bonus.enabled}
          onChange={(v) => set(['bonus', 'enabled'], v)}
        />
        <FieldRow>
          <SelectField
            label="Kind"
            value={game.bonus.kind}
            options={[
              { value: 'indicators', label: 'Indicators' },
              { value: 'data-types', label: 'Data types' },
              { value: 'severity', label: 'Severity' },
            ]}
            onChange={(v) => set(['bonus', 'kind'], v)}
          />
          <NumberField
            label="Window"
            suffix="sec"
            min={0}
            value={game.bonus.windowSeconds}
            onChange={(v) => set(['bonus', 'windowSeconds'], v)}
          />
        </FieldRow>
        <FieldRow>
          <NumberField
            label="Points per correct"
            min={0}
            value={game.bonus.pointsPerCorrect}
            onChange={(v) => set(['bonus', 'pointsPerCorrect'], v)}
          />
          <NumberField
            label="Penalty per wrong flag"
            min={0}
            hint="Without this, selecting every chip is the optimal strategy."
            value={game.bonus.penaltyPerFalsePositive}
            onChange={(v) => set(['bonus', 'penaltyPerFalsePositive'], v)}
          />
        </FieldRow>
        <FieldRow>
          <ToggleField
            label="All or nothing"
            value={game.bonus.requireAll}
            onChange={(v) => set(['bonus', 'requireAll'], v)}
          />
          <ToggleField
            label="Skippable"
            value={game.bonus.skippable}
            onChange={(v) => set(['bonus', 'skippable'], v)}
          />
          <ToggleField
            label="Floor bonus at zero"
            value={game.bonus.floorAtZero}
            onChange={(v) => set(['bonus', 'floorAtZero'], v)}
          />
        </FieldRow>
      </Fieldset>

      <Fieldset legend="Feedback">
        <FieldRow>
          <NumberField
            label="Auto-advance after"
            suffix="ms"
            min={0}
            step={250}
            hint="0 waits for the player to tap Next."
            value={game.feedback.revealMs}
            onChange={(v) => set(['feedback', 'revealMs'], v)}
          />
          <ToggleField
            label="Show explanation"
            value={game.feedback.showExplanation}
            onChange={(v) => set(['feedback', 'showExplanation'], v)}
          />
          <ToggleField
            label="Show correct answer"
            value={game.feedback.showCorrectAnswer}
            onChange={(v) => set(['feedback', 'showCorrectAnswer'], v)}
          />
        </FieldRow>
      </Fieldset>
    </div>
  );
}

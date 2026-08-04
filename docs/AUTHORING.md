# Authoring content

How to write a round that a security practitioner won't roll their eyes at, and that a passer-by can still play.

**Companion docs:** [SPEC.md](../SPEC.md) (design authority) · [ANALYTICS.md](ANALYTICS.md) (what gets measured)

---

## Contents

- [The shape of a round](#the-shape-of-a-round)
- [Worked example: `verdict`](#worked-example-verdict) — Gone Phishing
- [Worked example: `classify`](#worked-example-classify) — Sensitive Situation
- [Worked example: `spot-diff`](#worked-example-spot-diff) — Drift Happens
- [Worked example: `multiple-choice`](#worked-example-multiple-choice)
- [Picking a renderer](#picking-a-renderer)
- [Metadata: the best content in the game](#metadata-the-best-content-in-the-game)
- [Shared vocabularies](#shared-vocabularies)
- [Round weighting](#round-weighting)
- [Deliberate misspellings](#deliberate-misspellings)
- [Rules that will save you a rewrite](#rules-that-will-save-you-a-rewrite)
- [Workflow](#workflow)

---

## The shape of a round

Every round is the join of two independent things:

| | | |
|---|---|---|
| **interaction** | how the player answers, and how it's graded | `verdict` · `classify` · `spot-diff` · `multiple-choice` |
| **artifact** | what they're looking at | 20 renderers across `comms/` `docs/` `config/` |

They're independent on purpose. The same `email` renderer serves Gone Phishing *and* Sensitive Situation, because an email doesn't know what question is being asked about it.

```json
{
  "id": "gp-001",
  "interaction": "verdict",
  "difficulty": "easy",
  "tags": ["credential-phish"],
  "prompt": { "instruction": "Phish or legit?", "bonusInstruction": "Which tells did you spot?" },
  "artifact": { "renderer": "email", "chrome": "microsoft", "payload": { }, "metadata": { } },
  "answer": { "primary": "suspicious", "bonus": ["lookalike-domain"] },
  "bonusOptions": ["lookalike-domain", "urgent-language", "shortened-url", "qr-code-lure"],
  "explanation": { "headline": "One line, under 80 chars", "detail": "One to three sentences.", "indicators": ["The first tell"] }
}
```

`answer.primary` is graded. `answer.bonus` is the optional second dimension. `explanation` is the only place depth belongs — the round itself must be readable in seconds.

---

## Worked example: `verdict`

Two buttons: **Legitimate** or **Suspicious**. Bonus = which indicators applied.

```json
{
  "id": "gp-010",
  "interaction": "verdict",
  "difficulty": "medium",
  "prompt": { "instruction": "Phish or legit?", "bonusInstruction": "Which tells did you spot?" },
  "artifact": {
    "renderer": "email",
    "chrome": "microsoft",
    "payload": {
      "from": { "display": "DocuSign", "address": "notify@docu-sign-secure.net" },
      "to": "you@contoso.com",
      "subject": "Aldridge MSA — awaiting your signature",
      "receivedAt": "Tue 11:04",
      "externalBanner": true,
      "body": "A document is waiting for your signature.\n\nThis link expires in 48 hours.",
      "links": [{ "text": "Review document", "href": "https://docu-sign-secure.net/s/8821" }]
    },
    "metadata": {
      "properties": [
        { "label": "SPF", "value": "fail", "suspect": true },
        { "label": "Reply-To", "value": "docs@mail-relay-19.ru", "suspect": true }
      ]
    }
  },
  "answer": { "primary": "suspicious", "bonus": ["lookalike-domain", "urgent-language"] },
  "bonusOptions": ["lookalike-domain", "urgent-language", "credential-request", "shortened-url"],
  "explanation": {
    "headline": "Lookalike domain wearing a brand you trust",
    "detail": "DocuSign sends from docusign.net. Nothing authenticates docu-sign-secure.net, and the 48-hour expiry exists to stop you checking with the sender.",
    "indicators": ["Sender domain is not docusign.net", "SPF fail", "Reply-To is a different domain entirely"]
  }
}
```

**`answer.primary`** is `"legitimate"` or `"suspicious"`. Nothing else validates.

**Legitimate rounds must be genuinely alarming.** A real security alert, a real expiry notice. If every scary message is a phish, the game teaches tone-matching instead of evidence, and a practitioner cracks it in one round. Give those rounds `"bonus": []` — the bonus phase then skips, which is a supported case, not a degenerate one.

---

## Worked example: `classify`

Four ranked levels. Bonus = which kinds of protected data are present.

```json
{
  "id": "ss-014",
  "interaction": "classify",
  "difficulty": "medium",
  "prompt": { "instruction": "How should this be classified?", "bonusInstruction": "What sensitive data does it contain?" },
  "artifact": {
    "renderer": "sheet",
    "chrome": "microsoft",
    "payload": {
      "filename": "supplier-bank-details.xlsx",
      "columns": ["Supplier", "IBAN", "Contact", "Terms"],
      "rows": [["Aldridge Ltd", "GB29 NWBK 6016 1331 9268 19", "j.hall@aldridge.co.uk", "Net 30"]],
      "footerMarking": "Internal Use Only"
    },
    "metadata": {
      "markings": { "footer": "Internal Use Only", "suspect": true },
      "properties": [{ "label": "Sensitivity label", "value": "None applied", "suspect": true }]
    }
  },
  "answer": { "primary": "restricted", "bonus": ["financial", "pii"] },
  "bonusOptions": ["financial", "pii", "pci", "credentials"],
  "explanation": {
    "headline": "Supplier bank details are a payment-fraud target",
    "detail": "IBANs tied to named suppliers are exactly what a BEC attacker needs to redirect a payment. The Internal footer under-states it, and no sensitivity label was applied.",
    "indicators": ["Full IBANs", "Named contacts alongside them", "Footer marking contradicts the content"]
  }
}
```

**Scoring is upward-only.** Over-classifying earns partial credit (`0.4^n`); under-classifying earns zero. Author with that in mind — a round whose answer is genuinely arguable between two adjacent levels is fine, because the safer guess still scores.

**Never make two offered data types overlap on the same round.** `pci` already implies financial data, so don't also mark `financial` correct — a player penalised for a defensible answer stops trusting the game.

Exactly **4 chips per round**, with at least as many distractors as correct answers.

---

## Worked example: `spot-diff`

Tap the line that introduces risk. Bonus = tap the remaining differences.

```json
{
  "id": "dh-009",
  "interaction": "spot-diff",
  "difficulty": "medium",
  "prompt": { "instruction": "Which change introduces risk?", "bonusInstruction": "What else changed?" },
  "artifact": {
    "renderer": "code-pane",
    "flavor": "yaml",
    "payload": {
      "title": "prod-cluster · rbac.yaml",
      "leftLabel": "Known good",
      "rightLabel": "Current",
      "left": [
        { "id": "l1", "text": "kind: RoleBinding" },
        { "id": "l2", "text": "name: ci-deployer", "depth": 1 },
        { "id": "l3", "text": "roleRef: deploy-only", "depth": 1 },
        { "id": "l4", "text": "# reviewed 2026-10-01", "depth": 1 }
      ],
      "right": [
        { "id": "r1", "text": "kind: ClusterRoleBinding" },
        { "id": "r2", "text": "name: ci-deployer", "depth": 1 },
        { "id": "r3", "text": "roleRef: cluster-admin", "depth": 1 },
        { "id": "r4", "text": "# reviewed 2026-10-30", "depth": 1 }
      ],
      "diffs": [
        { "lineId": "r1", "kind": "changed", "risky": false, "why": "Scope widened to cluster-wide. Meaningful, but the roleRef below is what grants the power." },
        { "lineId": "r3", "kind": "changed", "risky": true, "severity": "critical", "why": "The CI service account is now cluster-admin." },
        { "lineId": "r4", "kind": "changed", "risky": false, "why": "Review date updated." }
      ]
    }
  },
  "answer": { "primary": { "lineIds": ["r3"] }, "bonus": ["r1", "r4"] },
  "explanation": {
    "headline": "CI went from deploy-only to cluster-admin",
    "detail": "Anything able to trigger a pipeline can now do anything to the cluster. The ClusterRoleBinding change is real too, but the roleRef is what actually grants the power.",
    "indicators": ["roleRef deploy-only → cluster-admin", "Binding scope widened at the same time", "The review comment is just a date"]
  }
}
```

**Every round needs benign diffs.** A round with a single difference is spot-the-highlight, not a judgment. Target 3–5 diffs with exactly 1 risky.

**`answer.bonus` must list every benign diff and nothing else.** The validator errors if you include the risky line and warns if you omit a benign one — an omitted benign diff is an unavoidable miss for the player.

**Don't set `bonusOptions`** — the whole current pane is selectable, so a line that didn't change *is* the distractor.

---

## Worked example: `multiple-choice`

The generic fallback, for when a drift isn't localised to one line, or a question doesn't fit the other three.

```json
{
  "id": "dh-010",
  "interaction": "multiple-choice",
  "difficulty": "easy",
  "prompt": { "instruction": "Which change should be reverted first?" },
  "artifact": {
    "renderer": "code-pane",
    "flavor": "ini",
    "payload": {
      "title": "sshd_config",
      "options": [
        "PermitRootLogin yes",
        "Port changed from 22 to 2222",
        "Banner path updated"
      ]
    }
  },
  "answer": { "primary": 0 },
  "explanation": { "headline": "Root login over SSH", "detail": "The other two are cosmetic." }
}
```

`answer.primary` is a **zero-based index** into `payload.options`.

---

## Picking a renderer

Run `npm run dev` and open **`#/gallery`** — every renderer with a live sample. The samples in `app/components/gallery-samples.ts` are the payload-shape reference: whatever fields a sample uses are the fields that renderer reads.

| Group | Renderers |
|---|---|
| `comms/` | `email` `sms` `chat` `social` `qr-prompt` `mfa-push` `voicemail` |
| `docs/` | `doc` `sheet` `slides` `pdf` `csv` `db-table` `record` `contract` `cad` |
| `config/` | `code-pane` `table-pane` `hash-pane` |

`chrome` reskins a renderer (`microsoft` · `google` · `slack` · `teams` · `ios`). `flavor` selects syntax or record type (`yaml` · `json` · `registry` · `nginx` · `iam-policy` · `kubernetes` · `firewall`; `hr` · `ehr`).

An unknown renderer degrades to a plain view with a validation warning — the round still plays.

---

## Metadata: the best content in the game

`artifact.metadata` renders in a shared drawer for every renderer: docprops, email headers, sensitivity labels, header/footer markings.

```json
"metadata": {
  "markings": { "footer": "Internal Use Only", "suspect": true },
  "labels": [{ "source": "Purview", "value": "Confidential", "suspect": true }],
  "properties": [
    { "label": "SPF", "value": "fail", "suspect": true },
    { "label": "Author", "value": "Finance Ops" }
  ]
}
```

**`suspect: true` marks metadata that is misleading or contradicted by the content.** It is deliberately *not* highlighted while playing — that would give the answer away — and lights up in feedback.

### Sensitivity labels

Author the label once; the engine derives the product chip *and* the document properties that product really writes.

```json
"labels": [
  { "source": "purview", "value": "Confidential", "sublabel": "All Employees",
    "appliedAt": "2026-10-04", "method": "Automatic" },
  { "source": "dcs", "value": "Restricted", "suspect": true }
]
```

| `source` | Product | What it writes into the file |
|---|---|---|
| `dcs` | Fortra Data Classification Suite | `bjDocumentSecurityLabel`, `bjDocumentLabelXML` |
| `purview` | Microsoft Purview | `MSIP_Label_<guid>_Name`, `_Enabled`, `_Method`, `_SetDate` |
| `google-drive` | Google Drive labels | **Nothing** — Drive labels live in Drive |
| `generic` | Anything else | `Classification` |

**The Drive case is a round in itself.** A file labelled in Drive and then downloaded carries no trace of the label. Any other product's label travels with the file; Drive's does not.

Labels are also editable in `#/admin/content`, with a product dropdown and a live preview of the properties each choice writes.

The most valuable rounds are **mismatches**: a footer stamped `Internal Use Only` on a spreadsheet full of card numbers, a Purview label of `Confidential` on a genuine press release. Metadata is evidence for the player; the engine never derives the answer from it.

It's also the expert path. Put SPF/DKIM/`Return-Path` failures in `properties` — casual players ignore the drawer and play on vibes, practitioners open it and get certainty. Same round, two depths.

---

## Shared vocabularies

Don't restate PII in every pack. Import it:

```json
"vocabulary": { "imports": ["classifications", "data-types"] }
```

Available in `content/vocabularies/`. A pack's own list wins over an import, so you can take the shared set and reword one term:

```json
"vocabulary": {
  "imports": ["data-types"],
  "dataTypes": [{ "id": "pii", "label": "Personal data (GDPR)" }],
  "indicators": [ ]
}
```

---

## Round weighting

`weight` sets relative draw probability. Default `1`.

```json
{ "id": "gp-004", "weight": 3 }   // three times as likely to be drawn
{ "id": "gp-011", "weight": 0 }   // benched — never drawn, but not deleted
```

`weight: 0` retires a round that reviewed badly without throwing away the work. Validation errors if *every* round is benched.

---

## Deliberate misspellings

Phishing content sometimes needs to be badly written, because bad writing is a tell. `npm run check:spelling` splits every pack into two zones so that can happen without also letting real typos ship:

| Zone | Who is talking | Rule |
|---|---|---|
| `artifact.payload` | the attacker | may contain mistakes, **if the round declares them** |
| everything else — `prompt`, `explanation`, `hint`, `vocabulary`, pack metadata | Fortra | must be clean, no exceptions |

Declare them on the round, next to the artifact they belong to:

```json
{
  "id": "gp-016",
  "lint": {
    "intentionalTypos": ["you're renewal", "sucessfully", "12 month's", "Recieved"],
    "note": "The mistakes are the round content — poor-spelling-grammar is a graded tell."
  }
}
```

`lint` is the JSON equivalent of *[sic]*: it marks the mistake as quoted rather than committed, and it puts the claim in the diff where a reviewer sees it. The engine and the pack validator both ignore the block.

Three rules make the declaration honest:

- **Declare exactly what the checker reports.** It reports phrases as phrases — `"12 month's"`, not `"month's"` — because the grammar rules match across words.
- **A stale declaration is an error.** Remove the typo from the artifact and the checker fails until the declaration goes too, so the *[sic]* can never outlive the thing it excused.
- **The explanation may quote the mistake, in quotation marks.** `"sucessfully" — no billing system writes like this` passes; the same word unquoted in Fortra's own voice does not.

If the misspelling is a tell, make it *gradeable* rather than decorative: put `poor-spelling-grammar` in `answer.bonus` so a player earns something for noticing it.

The word list in `scripts/check-spelling.mjs` is a list of wrong spellings, not a dictionary of right ones — that keeps the check dependency-free, and stops it flagging every hostname, product and surname in the packs. Add to it when a mistake gets past review.

---

## Game modes and options

```json
"rules": {
  "mode": "time-attack",          // one session clock; the pool is drawn whole
  "livesAllowed": 3,              // fail-out after 3 wrong answers
  "hintsEnabled": true,           // per-round hints, charged scoring.penalty.hint
  "adaptiveDifficulty": { "enabled": true, "raiseAfter": 2, "lowerAfter": 2 }
},
"timing": { "sessionSeconds": 120 }   // required when mode is time-attack
```

| Option | Effect |
|---|---|
| `mode: "time-attack"` | Session clock replaces `roundCount`. Runs during play and the bonus; **pauses during feedback** so reading is free. |
| `livesAllowed` | Wrong answers cost a life; the run ends at zero. Hearts appear in the HUD. Omit for no lives. |
| `hintsEnabled` | Shows a hint button for any round with a `hint`. Cost is stated up front and charged once. |
| `adaptiveDifficulty` | After `raiseAfter` correct in a row, pulls a harder round forward; after `lowerAfter` wrong, an easier one. Only reorders what's ahead — the drawn set never changes. |

**Pausing is not a pack setting.** It's per machine, in `#/admin/settings`, because it depends on whether the booth is staffed.

---

## Rules that will save you a rewrite

| Rule | Why |
|---|---|
| `prompt.instruction` ≤ 70 chars, `explanation.headline` ≤ 80, `tagline` ≤ 60 | Longer breaks the booth layout at 4 feet. Validator warns. |
| Put the evidence in the artifact, not the prompt | The prompt is read at a glance; the artifact is the puzzle. |
| Every bonus id must exist in the vocabulary | The single most common authoring error. Validator errors. |
| `answer.bonus` ⊆ `bonusOptions` | A correct term never offered is unwinnable. Validator errors. |
| At least as many distractors as correct answers | Otherwise "select everything" wins. Validator warns. |
| Bump `pack.version` on every content change | Drives loader merge order and the admin's staleness warning. `npm run check:versions` enforces it. |

---

## Workflow

```bash
npm run new:pack -- my-game "My Game"   # scaffold; validates on the first run
npm run validate                        # path-prefixed errors, e.g.
                                        #   game.rounds[4].answer.bonus[1]: unknown term 'lookalike-domian'
npm run dev                             # then #/admin/content to edit live, #/gallery to check renderers
npm run check                           # everything CI runs
```

**Editing in the browser:** `#/admin/content` gives you forms for game settings and every round, a raw-JSON editor, and live validation — an invalid pack cannot be saved. Edits persist to that browser only; **Download JSON** produces the file to commit. A banner appears on every screen while a machine is running edited content.

**Before it ships:** a practitioner should read every explanation. One wrong SPF explanation costs more credibility than the game earns.

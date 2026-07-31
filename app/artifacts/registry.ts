import { ARTIFACT_RENDERER_IDS, type KnownRendererId } from '@/lib/engine/registry-ids';

import EmailView from './comms/EmailView';
import SmsView from './comms/SmsView';
import ChatView from './comms/ChatView';
import SocialView from './comms/SocialView';
import QrPromptView from './comms/QrPromptView';
import MfaPushView from './comms/MfaPushView';
import VoicemailView from './comms/VoicemailView';
import DocView from './docs/DocView';
import SheetView from './docs/SheetView';
import SlidesView from './docs/SlidesView';
import PdfView from './docs/PdfView';
import CsvView from './docs/CsvView';
import DbTableView from './docs/DbTableView';
import RecordView from './docs/RecordView';
import ContractView from './docs/ContractView';
import CadView from './docs/CadView';
import CodePaneView from './config/CodePaneView';
import TablePaneView from './config/TablePaneView';
import HashPaneView from './config/HashPaneView';
import FallbackView from './FallbackView';

import type { ArtifactComponent } from './types';

/**
 * AXIS 2 registry. SPEC.md §8.3.
 *
 * Adding a communication format, document type, or config syntax is one file
 * plus one line here — and it immediately works with every existing
 * interaction, because artifacts know nothing about grading.
 */
export const ARTIFACTS: Record<KnownRendererId, ArtifactComponent> = {
  // comms
  email: EmailView,
  sms: SmsView,
  chat: ChatView,
  social: SocialView,
  'qr-prompt': QrPromptView,
  'mfa-push': MfaPushView,
  voicemail: VoicemailView,
  // docs
  doc: DocView,
  sheet: SheetView,
  slides: SlidesView,
  pdf: PdfView,
  csv: CsvView,
  'db-table': DbTableView,
  record: RecordView,
  contract: ContractView,
  cad: CadView,
  // config
  'code-pane': CodePaneView,
  'table-pane': TablePaneView,
  'hash-pane': HashPaneView,
};

/** Unknown renderers degrade to a plain view rather than failing the round. */
export function resolveArtifact(id: string): ArtifactComponent {
  const found = ARTIFACTS[id as KnownRendererId];
  if (found) return found;
  if (typeof console !== 'undefined') {
    console.warn(`[fge] unknown artifact renderer '${id}' — falling back to plain view`);
  }
  return FallbackView;
}

/** Asserted by a unit test so the validator and the registry can't drift. */
export function missingRenderers(): string[] {
  return ARTIFACT_RENDERER_IDS.filter((id) => !(id in ARTIFACTS));
}

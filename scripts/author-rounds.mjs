#!/usr/bin/env node
/**
 * One-shot authoring helper: appends the rounds that exercise the renderers
 * added in E4.1–E4.12 to the three starter packs.
 *
 * Kept in the repo as a record of how the pack grew rather than as a tool to
 * re-run — packs are hand-edited or edited in #/admin from here on.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = async (f) => JSON.parse(await readFile(path.join(ROOT, 'content', f), 'utf8'));
const save = async (f, d) =>
  writeFile(path.join(ROOT, 'content', f), JSON.stringify(d, null, 2) + '\n');

/* ===================================================================== */
/* Gone Phishing — chat, social, qr-prompt, voicemail                     */
/* ===================================================================== */

const gp = await load('gone-phishing.json');

gp.game.vocabulary.indicators.push(
  { id: 'callback-request', label: 'Callback Request', description: 'Asks you to phone a number the message itself supplies.' },
  { id: 'new-thin-account', label: 'New / Thin Account', description: 'Recently created, few connections, little history.' },
  { id: 'macro-attachment', label: 'Macro-Enabled Attachment', description: 'A document format that can execute code on open.' },
  { id: 'too-good-to-be-true', label: 'Too Good To Be True', description: 'An offer calibrated to make you stop checking.' },
);

gp.game.rounds.push(
  {
    id: 'gp-006',
    interaction: 'verdict',
    difficulty: 'medium',
    tags: ['bec', 'teams', 'payment-redirect'],
    prompt: { instruction: 'Phish or legit?', bonusInstruction: 'Which tells did you spot?' },
    artifact: {
      renderer: 'chat',
      chrome: 'teams',
      payload: {
        channel: 'finance-ops',
        workspace: 'Contoso',
        messages: [
          {
            author: 'Marcus Webb',
            initials: 'MW',
            time: '16:41',
            external: true,
            text: "Hi — covering for Dan while he's on leave. The Aldridge remittance needs to go out today and their bank details changed last week. Updated form attached. Can you process before the 17:00 cut-off?",
            attachment: { name: 'Aldridge-updated-remittance.pdf', size: '96 KB' },
          },
        ],
      },
      metadata: {
        properties: [
          { label: 'Participant', value: 'marcus.webb@aldridge-finance.co (external tenant)', suspect: true },
          { label: 'Joined chat', value: '6 minutes ago', suspect: true },
          { label: 'Prior messages', value: 'None', suspect: true },
        ],
      },
    },
    answer: {
      primary: 'suspicious',
      bonus: ['unusual-payment-request', 'urgent-language', 'spoofed-sender'],
    },
    bonusOptions: [
      'unusual-payment-request', 'urgent-language', 'spoofed-sender',
      'macro-attachment', 'qr-code-lure', 'mfa-fatigue', 'callback-request', 'shortened-url',
    ],
    explanation: {
      headline: 'Bank-detail change, external tenant, deadline attached',
      detail:
        'Every element of business email compromise, moved to Teams because it bypasses the email gateway entirely. A payment-detail change requested by someone who joined the chat six minutes ago is the single highest-value fraud pattern there is.',
      indicators: [
        'External tenant on a lookalike domain, not a colleague',
        'Bank details changing is the whole objective',
        '17:00 cut-off exists to prevent a callback to Aldridge',
        'No message history — a real cover arrangement leaves a trail',
      ],
    },
  },
  {
    id: 'gp-007',
    interaction: 'verdict',
    difficulty: 'medium',
    tags: ['linkedin', 'recruitment-lure', 'macro'],
    prompt: { instruction: 'Phish or legit?', bonusInstruction: 'Which tells did you spot?' },
    artifact: {
      renderer: 'social',
      payload: {
        kind: 'inmail',
        sender: {
          name: 'Alicia Dunne',
          headline: 'Technical Recruiter — Cloud Security | Hiring',
          initials: 'AD',
          connectionDegree: '3rd',
          mutualConnections: 0,
          accountAge: 'since 2026',
        },
        subject: 'Senior SOC Lead — £120k, fully remote, immediate start',
        receivedAt: '2h',
        body:
          "Hi, I came across your profile and you'd be a strong fit for a role I'm exclusively retained on.\n\nThe client won't let me name them until we speak, but the full spec is attached. Open it and tell me what you think — I have interview slots this week only.",
        attachment: { name: 'Role_Spec_SOC_Lead.docm', size: '412 KB' },
      },
      metadata: {
        properties: [
          { label: 'Profile photo', value: 'Reverse-image match: stock library', suspect: true },
          { label: 'Employment history', value: '1 entry, no dates', suspect: true },
          { label: 'Attachment type', value: '.docm — macro-enabled', suspect: true },
        ],
      },
    },
    answer: {
      primary: 'suspicious',
      bonus: ['new-thin-account', 'macro-attachment', 'too-good-to-be-true', 'urgent-language'],
    },
    bonusOptions: [
      'new-thin-account', 'macro-attachment', 'too-good-to-be-true', 'urgent-language',
      'credential-request', 'qr-code-lure', 'callback-request', 'unknown-sender-number', 'auth-failure',
    ],
    explanation: {
      headline: 'A macro-enabled attachment is not a job spec',
      detail:
        'Recruiters send PDFs. A .docm exists to run code when you enable content. The withheld client name removes anything you could verify, and the one-week interview window stops you checking. LinkedIn is attractive precisely because it routes around every email control you own.',
      indicators: [
        '.docm is macro-enabled — no recruiter needs that',
        'Account created this year, no mutual connections, stock photo',
        'Client deliberately unnamed, so there is nothing to verify',
        'Salary and terms pitched to stop you asking questions',
      ],
    },
  },
  {
    id: 'gp-008',
    interaction: 'verdict',
    difficulty: 'hard',
    tags: ['quishing', 'qr'],
    prompt: { instruction: 'Scan it, or not?', bonusInstruction: 'Which tells did you spot?' },
    artifact: {
      renderer: 'qr-prompt',
      payload: {
        medium: 'Sticker on the car park payment terminal',
        branding: 'CityPark',
        heading: 'Scan to pay',
        body: 'Contactless terminal temporarily out of order. Scan the code to pay by phone and avoid a penalty notice.',
        claimedDestination: 'citypark-payments.com/quickpay',
        payloadUrl: 'https://fortrafied.com/qr-demo',
        footer: 'Penalty charge £60 if unpaid within 24 hours.',
      },
      metadata: {
        properties: [
          { label: 'Sticker', value: 'Adhesive label over the printed original', suspect: true },
          { label: 'Encoded destination', value: 'citypark-payments.net (not .com)', suspect: true },
          { label: 'Terminal status', value: 'Card reader responds normally', suspect: true },
        ],
      },
    },
    answer: {
      primary: 'suspicious',
      bonus: ['qr-code-lure', 'link-mismatch', 'urgent-language', 'lookalike-domain'],
    },
    bonusOptions: [
      'qr-code-lure', 'link-mismatch', 'urgent-language', 'lookalike-domain',
      'macro-attachment', 'mfa-fatigue', 'auth-failure', 'callback-request', 'generic-greeting',
    ],
    explanation: {
      headline: 'A sticker moves the attack to a device you do not control',
      detail:
        'Quishing works because a QR hides its destination until it is too late, and because scanning moves you to a personal phone with none of the corporate protections. The printed text says .com; the code encodes .net. The terminal was never broken.',
      indicators: [
        'A physical sticker applied over the original signage',
        'Printed destination and encoded destination disagree',
        'Penalty deadline supplies the urgency',
        'Scanning moves you off a managed device by design',
      ],
      reference: { label: 'Every QR in this game is inert', url: 'https://fortrafied.com/qr-demo' },
    },
  },
  {
    id: 'gp-009',
    interaction: 'verdict',
    difficulty: 'medium',
    tags: ['vishing', 'voicemail', 'callback'],
    prompt: { instruction: 'Phish or legit?', bonusInstruction: 'Which tells did you spot?' },
    artifact: {
      renderer: 'voicemail',
      payload: {
        from: '+44 20 7946 0821',
        callerName: 'Withheld',
        mailbox: 'x4471',
        receivedAt: 'Today 11:03',
        duration: '0:38',
        confidence: 'auto-transcribed, 82% confidence',
        transcript:
          "Hello, this is Karen from the Contoso IT security team. We've detected unauthorised access on your workstation and we need to verify your identity before we can lock the session down. Please call me back on this number and have your network password ready so I can confirm it's you. This is time sensitive — if I don't hear from you within the hour we'll have to disable the account.",
      },
      metadata: {
        properties: [
          { label: 'Caller line ID', value: 'Withheld', suspect: true },
          { label: 'Number', value: 'Not in the Contoso directory', suspect: true },
          { label: 'Service desk process', value: 'Never requests passwords by phone' },
        ],
      },
    },
    answer: {
      primary: 'suspicious',
      bonus: ['callback-request', 'credential-request', 'urgent-language'],
    },
    bonusOptions: [
      'callback-request', 'credential-request', 'urgent-language',
      'qr-code-lure', 'macro-attachment', 'shortened-url', 'link-mismatch', 'new-thin-account',
    ],
    explanation: {
      headline: 'No service desk will ever ask you to read out your password',
      detail:
        'Vishing survives because a human voice bypasses the scepticism a written message triggers. The callback number is supplied by the attacker, so "verifying" by calling it back confirms nothing. The hour-long deadline is there to stop you using the number in the directory instead.',
      indicators: [
        'Asks for your password directly — no legitimate process does',
        'Callback number supplied by the caller, absent from the directory',
        'Withheld caller ID for an supposedly internal security team',
        'Account-disable threat manufactures the deadline',
      ],
    },
  },
);

gp.game.rules.roundCount = 6;
gp.pack.version = '1.1.0';
gp.pack.updated = '2026-07-31';
await save('gone-phishing.json', gp);

/* ===================================================================== */
/* Sensitive Situation — slides, pdf, csv, db-table, record x2,           */
/*                       contract, cad                                    */
/* ===================================================================== */

const ss = await load('sensitive-situation.json');

ss.game.rounds.push(
  {
    id: 'ss-006',
    interaction: 'classify',
    difficulty: 'medium',
    tags: ['deck', 'commercial'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'slides',
      chrome: 'microsoft',
      payload: {
        filename: 'QBR-Q3-board.pptx',
        slideNumber: 14,
        slideCount: 16,
        thumbnails: ['Title', 'Agenda', 'Revenue', 'Pipeline', 'Risks', 'Appendix'],
        footerMarking: 'Board Confidential',
        slide: {
          title: 'Appendix B — Top accounts at risk',
          bullets: ['Three accounts represent 31% of ARR', 'Two are in active renewal dispute'],
          table: {
            columns: ['Account', 'ARR', 'Renewal', 'Risk'],
            rows: [
              ['Brightmore PLC', '£1.4m', 'Jan 27', 'High'],
              ['Aldridge Ltd', '£880k', 'Mar 27', 'Medium'],
              ['Castleton Group', '£410k', 'Feb 27', 'High'],
            ],
          },
          speakerNotes: 'Do not circulate outside the board pack — the risk column is not shared with account teams.',
        },
      },
      metadata: {
        markings: { footer: 'Board Confidential' },
        labels: [{ source: 'Purview', value: 'Confidential' }],
        properties: [
          { label: 'Owner', value: 'Office of the CFO' },
          { label: 'Shared with', value: 'board-pack@contoso.com (9 members)' },
        ],
      },
    },
    answer: { primary: 'confidential', bonus: ['financial'] },
    bonusOptions: ['financial', 'pii', 'pci', 'phi', 'ip', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'Named customers, revenue, and churn risk',
      detail:
        'Commercially damaging if it leaked — it names customers, their spend, and which of them are unhappy — but it is not regulated data and it contains nothing about an identifiable person. Confidential, and the label agrees.',
      indicators: [
        'Named accounts with ARR and renewal dates',
        'Risk assessments explicitly withheld from the account teams',
        'No personal, payment, or health data anywhere on the slide',
      ],
    },
  },
  {
    id: 'ss-007',
    interaction: 'classify',
    difficulty: 'hard',
    tags: ['security-report', 'pdf'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'pdf',
      payload: {
        filename: 'Contoso-Pen-Test-Report-2026-FINAL.pdf',
        title: 'External Penetration Test — Final Report',
        page: 3,
        pageCount: 41,
        headerMarking: 'Confidential — Client Copy',
        blocks: [
          { kind: 'heading', text: '3.2 Critical findings — unremediated at time of writing' },
          { kind: 'para', text: 'Two internet-facing hosts permitted unauthenticated administrative access at the time of testing. Both remain open.' },
          {
            kind: 'table',
            columns: ['Ref', 'Host', 'Finding', 'CVSS'],
            rows: [
              ['C-01', 'vpn-edge-02.contoso.com', 'Management interface accepts admin / Contoso2024!', '9.8'],
              ['C-02', '203.0.113.44', 'Unauthenticated RCE via file upload', '9.1'],
            ],
          },
          { kind: 'signature', name: 'R. Keane', role: 'Lead Consultant', date: '2026-10-30' },
        ],
      },
      metadata: {
        markings: { header: 'Confidential — Client Copy' },
        properties: [
          { label: 'Encryption', value: 'None', suspect: true },
          { label: 'Sensitivity label', value: 'None applied', suspect: true },
          { label: 'Location', value: 'SharePoint > Security > Reports (open library)', suspect: true },
        ],
      },
    },
    answer: { primary: 'restricted', bonus: ['credentials', 'ip'] },
    bonusOptions: ['credentials', 'ip', 'financial', 'pii', 'pci', 'phi', 'itar-cui'],
    explanation: {
      headline: 'It contains a working password for an internet-facing host',
      detail:
        'A pen test report is normally Confidential — but this one prints a live credential next to the hostname it opens, for a finding that is still unremediated. That makes it a working attack path, and the header marking of "Confidential" under-states it.',
      indicators: [
        'admin / Contoso2024! is a credential, not a description of one',
        'Both findings are explicitly still open',
        'Unencrypted, unlabelled, in an open SharePoint library',
        'Anyone reading it can reproduce the compromise',
      ],
    },
  },
  {
    id: 'ss-008',
    interaction: 'classify',
    difficulty: 'medium',
    tags: ['csv', 'export'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'csv',
      payload: {
        filename: 'crm_contacts_marketing_export.csv',
        generatedBy: 'CRM bulk export · marketing segment',
        rowCount: 18422,
        content:
          'id,first_name,last_name,company,job_title,email,phone\n' +
          '10024,Jonathan,Hall,Aldridge Ltd,Finance Director,j.hall@aldridge.co.uk,+44 7700 900112\n' +
          '10025,Sarah,Brightmore,Brightmore PLC,COO,s.brightmore@brightmore.com,+44 7700 900418\n' +
          '10026,Peter,Castleton,Castleton Group,Head of AP,ap@castleton.io,+44 7700 900733',
      },
      metadata: {
        properties: [
          { label: 'Sensitivity label', value: 'None applied', suspect: true },
          { label: 'Destination', value: 'Downloads folder, personal laptop', suspect: true },
          { label: 'Fields', value: 'Business contact only — no DOB, no national ID' },
        ],
      },
    },
    answer: { primary: 'confidential', bonus: ['pii'] },
    bonusOptions: ['pii', 'financial', 'pci', 'phi', 'ip', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'Business contact data at scale — sensitive, but not regulated-restricted',
      detail:
        'Names, employers, and work contact details for 18,422 people are personal data and a gift to any competitor or spear-phisher. There are no national identifiers, payment details, or health data, so this sits at Confidential rather than Restricted. A CSV has no labels and no protection once it leaves.',
      indicators: [
        'Business contact fields only — no DOB or national ID',
        'Volume is what makes it valuable: 18,422 rows',
        'Plain text with no label and no access control',
        'Already sitting in a Downloads folder on a personal laptop',
      ],
    },
  },
  {
    id: 'ss-009',
    interaction: 'classify',
    difficulty: 'medium',
    tags: ['database', 'teaching-round'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'db-table',
      payload: {
        connection: 'reporting-db-02.contoso.internal',
        database: 'catalogue',
        query: 'SELECT sku, product_name, list_price, stock_status\n  FROM products\n  WHERE active = true LIMIT 4;',
        columns: [
          { name: 'sku', type: 'varchar(16)' },
          { name: 'product_name', type: 'varchar(160)' },
          { name: 'list_price', type: 'decimal(10,2)' },
          { name: 'stock_status', type: 'varchar(24)' },
        ],
        rows: [
          ['CS-SHIELD-STD', 'Contoso Shield — Standard', '4200.00', 'available'],
          ['CS-SHIELD-ENT', 'Contoso Shield — Enterprise', '11750.00', 'available'],
          ['CS-GUARD-STD', 'Contoso Guard — Standard', '2900.00', 'available'],
          ['CS-GUARD-EDU', 'Contoso Guard — Education', '1450.00', 'discontinued'],
        ],
        rowCount: 412,
        executedIn: '11 ms',
      },
      metadata: {
        properties: [
          { label: 'Source', value: 'Read replica, reporting only' },
          { label: 'Contains personal data', value: 'No' },
          { label: 'Published pricing', value: 'List prices are on contoso.com/pricing' },
        ],
      },
    },
    answer: { primary: 'internal', bonus: [] },
    bonusOptions: ['pii', 'financial', 'pci', 'phi', 'ip', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'A production database query is not automatically sensitive',
      detail:
        'This is the product catalogue with list prices that are already published. No personal data, no regulated data, nothing an attacker gains from. "It came out of prod" is not a classification — the contents are.',
      indicators: [
        'Catalogue data only: SKU, name, list price, stock',
        'List prices are already public on the website',
        'No column holds anything about a person',
        'Read replica used for reporting, not the transactional store',
      ],
    },
  },
  {
    id: 'ss-010',
    interaction: 'classify',
    difficulty: 'easy',
    tags: ['hr', 'record', 'pii'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'record',
      flavor: 'hr',
      payload: {
        system: 'Workday — Worker Profile',
        recordId: 'EMP-004471',
        status: 'Active',
        subject: 'Nadia Okafor',
        sections: [
          {
            title: 'Personal',
            fields: [
              { label: 'Date of birth', value: '1989-06-14', sensitive: true },
              { label: 'National Insurance', value: 'QQ 12 34 56 C', sensitive: true },
              { label: 'Home address', value: '14 Bramley Rd, Manchester M20 3QW', sensitive: true },
              { label: 'Bank account', value: '**** 4471 · 20-45-77', sensitive: true },
            ],
          },
          {
            title: 'Employment',
            fields: [
              { label: 'Job title', value: 'Senior Platform Engineer' },
              { label: 'Salary', value: '£94,500', sensitive: true },
              { label: 'Manager', value: 'D. Whitfield' },
            ],
          },
        ],
        notes: 'Flexible working request under review following a health disclosure.',
      },
      metadata: {
        labels: [{ source: 'Purview', value: 'Restricted' }],
        properties: [{ label: 'Access', value: 'People Ops role-based, audited' }],
      },
    },
    answer: { primary: 'restricted', bonus: ['pii', 'financial'] },
    bonusOptions: ['pii', 'financial', 'phi', 'pci', 'ip', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'National Insurance number, bank details, salary — one person, fully identified',
      detail:
        'Regulated personal data plus financial detail about a named individual. Restricted regardless of how few records it covers: one employee record leaking is still a reportable breach. The label and the access controls are both correct here.',
      indicators: [
        'National Insurance number is a regulated identifier',
        'Bank details and salary attached to a named person',
        'Home address and date of birth complete the identity set',
        'Correctly labelled Restricted with audited role-based access',
      ],
    },
  },
  {
    id: 'ss-011',
    interaction: 'classify',
    difficulty: 'easy',
    tags: ['healthcare', 'phi'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'record',
      flavor: 'ehr',
      payload: {
        system: 'PCR — Patient Care Record',
        recordId: 'MRN-882314',
        status: 'Discharged',
        subject: 'Thomas Ridley, 62',
        sections: [
          {
            title: 'Presenting complaint',
            fields: [
              { label: 'Complaint', value: 'Central chest pain, 40 min onset', sensitive: true },
              { label: 'Diagnosis', value: 'NSTEMI', sensitive: true },
              { label: 'ECG', value: 'ST depression, leads V4–V6', sensitive: true },
            ],
          },
          {
            title: 'Medication',
            fields: [
              { label: 'Administered', value: 'Aspirin 300mg PO, GTN 400mcg SL', sensitive: true },
              { label: 'Allergies', value: 'Penicillin — anaphylaxis', sensitive: true },
            ],
          },
        ],
        notes: 'Transferred to cardiology for angiography. Next of kin informed.',
      },
      metadata: {
        properties: [
          { label: 'Sensitivity label', value: 'None applied', suspect: true },
          { label: 'Exported to', value: 'Shared drive for audit sample', suspect: true },
        ],
      },
    },
    answer: { primary: 'restricted', bonus: ['phi', 'pii'] },
    bonusOptions: ['phi', 'pii', 'financial', 'pci', 'ip', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'Clinical detail tied to a named patient',
      detail:
        'Diagnosis, medication, and allergy information about an identified individual is health data — the most tightly regulated category there is. Restricted by definition, and the missing label plus the export to a shared drive is how audit samples become breaches.',
      indicators: [
        'Diagnosis and treatment attached to a named patient',
        'Allergy and medication history is health data',
        'No sensitivity label was ever applied',
        'Exported to a shared drive for an audit sample',
      ],
    },
  },
  {
    id: 'ss-012',
    interaction: 'classify',
    difficulty: 'medium',
    tags: ['contract', 'commercial'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'contract',
      payload: {
        filename: 'MSA-Brightmore-executed.docx',
        title: 'Master Services Agreement',
        parties: ['Contoso Ltd', 'Brightmore PLC'],
        effectiveDate: '1 September 2026',
        headerMarking: 'Commercial in Confidence',
        clauses: [
          { number: '4.1', heading: 'Fees', text: 'The Customer shall pay the Charges set out in Schedule 2 within 30 days of invoice. Schedule 2 reflects a 34% discount against list.' },
          { number: '9.3', heading: 'Confidentiality', highlight: true, text: 'Neither party shall disclose the commercial terms of this Agreement, including pricing and discount levels, to any third party without prior written consent.' },
          { number: '12.2', heading: 'Termination', text: 'Either party may terminate for material breach on 30 days written notice.' },
        ],
        signatures: [
          { name: 'D. Whitfield', role: 'CFO', org: 'Contoso', date: '2026-08-28' },
          { name: 'S. Brightmore', role: 'COO', org: 'Brightmore', date: '2026-08-29' },
        ],
      },
      metadata: {
        markings: { header: 'Commercial in Confidence' },
        labels: [{ source: 'Purview', value: 'Confidential' }],
        properties: [{ label: 'Counterparty', value: 'Brightmore PLC' }],
      },
    },
    answer: { primary: 'confidential', bonus: ['financial'] },
    bonusOptions: ['financial', 'pii', 'ip', 'pci', 'phi', 'itar-cui', 'credentials'],
    explanation: {
      headline: 'The contract forbids disclosing its own terms',
      detail:
        'Clause 9.3 makes confidentiality a contractual obligation, and the 34% discount is exactly what a competitor or another customer would want. Commercially sensitive, but it holds no regulated data — Confidential, not Restricted.',
      indicators: [
        'Clause 9.3 explicitly binds both parties to secrecy on pricing',
        'Names a specific discount level against list',
        'Signed by named officers of both companies',
        'No personal, payment, or health data anywhere in the agreement',
      ],
    },
  },
  {
    id: 'ss-013',
    interaction: 'classify',
    difficulty: 'hard',
    tags: ['itar', 'cad', 'export-control'],
    prompt: { instruction: 'How should this be classified?', bonusInstruction: 'What sensitive data does it contain?' },
    artifact: {
      renderer: 'cad',
      payload: {
        application: 'SolidWorks',
        filename: 'TR-4471_thermal_interface_revC.sldprt',
        drawingNumber: 'TR-4471',
        revision: 'C',
        geometry: [
          { kind: 'rect', x: 18, y: 12, w: 64, h: 30 },
          { kind: 'rect', x: 26, y: 18, w: 48, h: 18 },
          { kind: 'circle', cx: 30, cy: 27, r: 3.2 },
          { kind: 'circle', cx: 70, cy: 27, r: 3.2 },
          { kind: 'line', x1: 18, y1: 48, x2: 82, y2: 48 },
        ],
        dimensions: [
          { x: 42, y: 52, text: '180.00 ±0.012' },
          { x: 8, y: 29, text: 'O 6.4' },
        ],
        titleBlock: [
          { label: 'Programme', value: 'Sentinel-II ground terminal' },
          { label: 'Export control', value: 'ITAR — USML Cat XV(e)', suspect: true },
          { label: 'Distribution', value: 'D — DoD and contractors only', suspect: true },
          { label: 'Material', value: 'Al 6061-T6' },
        ],
        notes: ['1. All dimensions in millimetres.', '2. Bonding compound CX-9, proprietary formulation.'],
      },
      metadata: {
        labels: [],
        properties: [
          { label: 'Sensitivity label', value: 'None applied', suspect: true },
          { label: 'Location', value: 'Engineering > Shared > CAD', suspect: true },
          { label: 'Link sharing', value: 'Anyone in the organisation with the link', suspect: true },
          { label: 'Offshore contractors in tenant', value: 'Yes — 14 accounts', suspect: true },
        ],
      },
    },
    answer: { primary: 'restricted', bonus: ['itar-cui', 'ip'] },
    bonusOptions: ['itar-cui', 'ip', 'financial', 'pii', 'pci', 'phi', 'credentials'],
    explanation: {
      headline: 'Export-controlled technical data, shared org-wide',
      detail:
        'The title block declares USML Category XV(e) and Distribution Statement D. Export-controlled technical data is Restricted by definition, and org-wide link sharing in a tenant containing offshore contractor accounts is a potential export violation rather than a permissions tidy-up.',
      indicators: [
        'Title block states ITAR — USML Cat XV(e)',
        'Distribution D limits access to US DoD and contractors',
        'Proprietary CX-9 formulation and tolerances are also IP',
        'Shared org-wide in a tenant with 14 offshore accounts',
      ],
    },
  },
);

ss.pack.version = '1.1.0';
ss.pack.updated = '2026-07-31';
await save('sensitive-situation.json', ss);

/* ===================================================================== */
/* Drift Happens — nginx, registry, json flavors                          */
/* ===================================================================== */

const dh = await load('drift-happens.json');

// The Kubernetes round was authored before the flavor existed.
const k8s = dh.game.rounds.find((r) => r.id === 'dh-003');
if (k8s) k8s.artifact.flavor = 'kubernetes';

dh.game.rounds.push(
  {
    id: 'dh-006',
    interaction: 'spot-diff',
    difficulty: 'medium',
    tags: ['nginx', 'directory-listing'],
    prompt: { instruction: 'Which change introduces risk?', bonusInstruction: 'How severe is it?' },
    artifact: {
      renderer: 'code-pane',
      flavor: 'nginx',
      payload: {
        title: 'web-prod-04 · /etc/nginx/sites-enabled/api',
        leftLabel: 'Known good — 12 Oct',
        rightLabel: 'Current — 31 Oct',
        left: [
          { id: 'l1', text: 'server {' },
          { id: 'l2', text: 'listen 443 ssl;', depth: 1 },
          { id: 'l3', text: 'root /srv/api/public;', depth: 1 },
          { id: 'l4', text: 'autoindex off;', depth: 1 },
          { id: 'l5', text: 'server_tokens off;', depth: 1 },
          { id: 'l6', text: '# reviewed 2026-10-12', depth: 1 },
          { id: 'l7', text: '}' },
        ],
        right: [
          { id: 'r1', text: 'server {' },
          { id: 'r2', text: 'listen 443 ssl;', depth: 1 },
          { id: 'r3', text: 'root /srv/api/public;', depth: 1 },
          { id: 'r4', text: 'autoindex on;', depth: 1 },
          { id: 'r5', text: 'server_tokens off;', depth: 1 },
          { id: 'r6', text: '# reviewed 2026-10-30 - debugging upload issue', depth: 1 },
          { id: 'r7', text: '}' },
        ],
        diffs: [
          { lineId: 'r4', kind: 'changed', risky: true, severity: 'high', why: 'Directory listing is now on, so anything under the web root can be enumerated and downloaded without knowing its name.' },
          { lineId: 'r6', kind: 'changed', risky: false, why: 'Review comment updated with a note about the debugging session.' },
        ],
      },
    },
    answer: { primary: { lineIds: ['r4'] }, bonus: ['high'] },
    bonusOptions: ['low', 'medium', 'high', 'critical'],
    explanation: {
      headline: 'autoindex on turns the web root into a file browser',
      detail:
        'With directory listing enabled, anyone can walk /srv/api/public and download whatever is there — backups, exports, stray .env files. The comment shows it was switched on to debug an upload issue and never switched back, which is how most drift happens.',
      indicators: [
        'autoindex off → on exposes the whole web root',
        'No authentication sits in front of the listing',
        'The comment documents a temporary change nobody reverted',
        'server_tokens is still off — that part was untouched',
      ],
    },
  },
  {
    id: 'dh-007',
    interaction: 'spot-diff',
    difficulty: 'medium',
    tags: ['windows', 'registry', 'defender'],
    prompt: { instruction: 'Which change introduces risk?', bonusInstruction: 'How severe is it?' },
    artifact: {
      renderer: 'code-pane',
      flavor: 'registry',
      payload: {
        title: 'WKS-2291 · exported hive fragment',
        leftLabel: 'Gold image',
        rightLabel: 'Current',
        left: [
          { id: 'l1', text: '[HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows Defender]' },
          { id: 'l2', text: '"DisableAntiSpyware"=dword:00000000' },
          { id: 'l3', text: '[HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa]' },
          { id: 'l4', text: '"RunAsPPL"=dword:00000001' },
          { id: 'l5', text: '[HKCU\\Control Panel\\Desktop]' },
          { id: 'l6', text: '"MenuShowDelay"="400"' },
        ],
        right: [
          { id: 'r1', text: '[HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows Defender]' },
          { id: 'r2', text: '"DisableAntiSpyware"=dword:00000001' },
          { id: 'r3', text: '[HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa]' },
          { id: 'r4', text: '"RunAsPPL"=dword:00000001' },
          { id: 'r5', text: '[HKCU\\Control Panel\\Desktop]' },
          { id: 'r6', text: '"MenuShowDelay"="0"' },
        ],
        diffs: [
          { lineId: 'r2', kind: 'changed', risky: true, severity: 'critical', why: 'Defender real-time protection is disabled by policy on a production workstation.' },
          { lineId: 'r6', kind: 'changed', risky: false, why: 'A user shortened their menu animation delay. Cosmetic preference.' },
        ],
      },
    },
    answer: { primary: { lineIds: ['r2'] }, bonus: ['critical'] },
    bonusOptions: ['low', 'medium', 'high', 'critical'],
    explanation: {
      headline: 'Defender switched off by policy',
      detail:
        'DisableAntiSpyware flipping to 1 turns off endpoint protection at the policy level, which survives reboots and is not obvious to the user. Disabling AV is one of the first things an intruder does after landing, so this is either the cause of an incident or the evidence of one.',
      indicators: [
        'DisableAntiSpyware 0 → 1 disables Defender by policy',
        'Applied under HKLM\\Policies, so it outlasts a reboot',
        'RunAsPPL is untouched — only the AV control moved',
        'The other change is a desktop animation preference',
      ],
    },
  },
  {
    id: 'dh-008',
    interaction: 'spot-diff',
    difficulty: 'hard',
    tags: ['json', 'oidc', 'token-validation'],
    prompt: { instruction: 'Which change introduces risk?', bonusInstruction: 'How severe is it?' },
    artifact: {
      renderer: 'code-pane',
      flavor: 'json',
      payload: {
        title: 'auth-service · appsettings.Production.json',
        leftLabel: 'Known good — v3.8',
        rightLabel: 'Current — v3.9',
        left: [
          { id: 'l1', text: '"Jwt": {' },
          { id: 'l2', text: '"Authority": "https://login.contoso.com",', depth: 1 },
          { id: 'l3', text: '"ValidateIssuer": true,', depth: 1 },
          { id: 'l4', text: '"ValidateAudience": true,', depth: 1 },
          { id: 'l5', text: '"ValidateLifetime": true,', depth: 1 },
          { id: 'l6', text: '"ClockSkewSeconds": 300', depth: 1 },
          { id: 'l7', text: '}' },
        ],
        right: [
          { id: 'r1', text: '"Jwt": {' },
          { id: 'r2', text: '"Authority": "https://login.contoso.com",', depth: 1 },
          { id: 'r3', text: '"ValidateIssuer": false,', depth: 1 },
          { id: 'r4', text: '"ValidateAudience": true,', depth: 1 },
          { id: 'r5', text: '"ValidateLifetime": true,', depth: 1 },
          { id: 'r6', text: '"ClockSkewSeconds": 60', depth: 1 },
          { id: 'r7', text: '}' },
        ],
        diffs: [
          { lineId: 'r3', kind: 'changed', risky: true, severity: 'critical', why: 'The service no longer checks who issued a token, so a token minted by any issuer is accepted.' },
          { lineId: 'r6', kind: 'changed', risky: false, why: 'Clock skew tolerance tightened from 5 minutes to 1. Slightly stricter, not weaker.' },
        ],
      },
    },
    answer: { primary: { lineIds: ['r3'] }, bonus: ['critical'] },
    bonusOptions: ['low', 'medium', 'high', 'critical'],
    explanation: {
      headline: 'The service stopped checking who signed the token',
      detail:
        'With ValidateIssuer off, a token signed by any issuer the service can resolve is accepted as if it came from Contoso. Audience and lifetime checks are still on, which is exactly what makes this hard to spot — the config looks mostly intact, and the one flag that matters is the one that moved.',
      indicators: [
        'ValidateIssuer true → false removes the trust anchor',
        'The remaining validations do not compensate for it',
        'Tightening ClockSkew is a red herring — that change is stricter',
        'Authority is unchanged, so nothing else looks wrong',
      ],
    },
  },
);

dh.pack.version = '1.1.0';
dh.pack.updated = '2026-07-31';
await save('drift-happens.json', dh);

console.log('Rounds appended:');
console.log(`  gone-phishing       ${gp.game.rounds.length} rounds (draw ${gp.game.rules.roundCount})`);
console.log(`  sensitive-situation ${ss.game.rounds.length} rounds (draw ${ss.game.rules.roundCount})`);
console.log(`  drift-happens       ${dh.game.rounds.length} rounds (draw ${dh.game.rules.roundCount})`);

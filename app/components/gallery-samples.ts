import type { ArtifactMetadata, DiffLine } from '@/lib/engine/types';

/**
 * One representative sample per artifact renderer.
 *
 * These double as the payload-shape reference for content authors — when you
 * write a round using `record` or `cad`, this is the file that tells you what
 * fields it reads. Keep one sample per renderer, and add one whenever a
 * renderer is added; the gallery flags any renderer that has none.
 */
export interface GallerySample {
  renderer: string;
  caption: string;
  chrome?: string;
  flavor?: string;
  payload: unknown;
  metadata?: ArtifactMetadata;
  lines?: DiffLine[];
  revealLineIds?: string[];
  benignLineIds?: string[];
}

export const GALLERY_SAMPLES: GallerySample[] = [
  /* ===== comms ===== */
  {
    renderer: 'email',
    caption: 'Outlook chrome, external banner, link with a visible destination',
    chrome: 'microsoft',
    payload: {
      from: { display: 'IT Service Desk', address: 'servicedesk@contoso-support.net' },
      to: 'you@contoso.com',
      subject: 'Your mailbox is over quota',
      receivedAt: 'Thu 08:12',
      externalBanner: true,
      body: 'Your mailbox has exceeded its storage limit.\n\nRelease held messages using the link below.',
      links: [{ text: 'Release held messages', href: 'https://contoso-support.net/owa/release' }],
      attachments: [],
    },
    metadata: {
      properties: [
        { label: 'SPF', value: 'softfail', suspect: true },
        { label: 'Reply-To', value: 'helpdesk@mail.ru', suspect: true },
      ],
    },
  },
  {
    renderer: 'sms',
    caption: 'iOS message thread with a shortened link',
    chrome: 'ios',
    payload: {
      sender: '+1 (415) 555-0142',
      senderLabel: 'Unknown',
      receivedAt: 'Today 19:44',
      messages: [
        { from: 'them', text: 'Contoso IT: your VPN certificate expires tonight. Renew to avoid losing access.' },
      ],
      link: 'https://tinyurl.com/cx-vpn',
    },
  },
  {
    renderer: 'chat',
    caption: 'Teams chrome with an EXTERNAL participant',
    chrome: 'teams',
    payload: {
      channel: 'finance-ops',
      workspace: 'Contoso',
      messages: [
        {
          author: 'Marcus Webb',
          initials: 'MW',
          time: '14:02',
          external: true,
          text: 'Hi — I’m covering for Dan while he’s out. Can you push the Aldridge payment through today? New bank details attached.',
          attachment: { name: 'Aldridge-updated-remittance.pdf', size: '96 KB' },
        },
      ],
    },
  },
  {
    renderer: 'chat',
    caption: 'Slack chrome — same renderer, different skin',
    chrome: 'slack',
    payload: {
      channel: 'incident-response',
      workspace: 'contoso.slack.com',
      messages: [
        { author: 'Priya Raman', initials: 'PR', time: '09:15', text: 'Confirmed — rotating the affected keys now.', self: true },
        { author: 'On-call bot', initials: 'OC', time: '09:16', text: 'PagerDuty incident #4471 acknowledged.' },
      ],
    },
  },
  {
    renderer: 'social',
    caption: 'LinkedIn InMail from a thin, new account',
    payload: {
      kind: 'inmail',
      sender: {
        name: 'Alicia Dunne',
        headline: 'Technical Recruiter — Cloud Security',
        initials: 'AD',
        connectionDegree: '3rd',
        mutualConnections: 0,
        accountAge: 'since 2026',
      },
      subject: 'Senior SOC role — £120k, fully remote',
      receivedAt: '2h',
      body: 'Hi, I came across your profile and think you’d be a great fit.\n\nThe full spec is in the attached document — open it and let me know your thoughts.',
      attachment: { name: 'Role_Spec_SOC_Lead.docm', size: '412 KB' },
    },
  },
  {
    renderer: 'qr-prompt',
    caption: 'Real, scannable QR — always encodes an inert fortrafied.com URL',
    payload: {
      medium: 'Sticker on the car park payment terminal',
      branding: 'CityPark',
      heading: 'Scan to pay',
      body: 'Contactless terminal out of order. Scan to pay by phone and avoid a penalty notice.',
      claimedDestination: 'citypark-payments.com/quickpay',
      payloadUrl: 'https://fortrafied.com/qr-demo',
      footer: 'Penalty charge £60 if unpaid within 24 hours.',
    },
  },
  {
    renderer: 'mfa-push',
    caption: 'Approve/deny sheet with a repeat-request counter',
    payload: {
      app: 'Contoso Authenticator',
      account: 'you@contoso.com',
      location: 'Ho Chi Minh City, VN',
      ipAddress: '103.148.22.91',
      device: 'Chrome on Windows',
      requestedAt: '02:14',
      attemptNumber: 7,
      totalAttempts: 7,
    },
  },
  {
    renderer: 'voicemail',
    caption: 'Transcript card — no audio playback by design',
    payload: {
      from: '+44 20 7946 0821',
      callerName: 'Withheld',
      mailbox: 'x4471',
      receivedAt: 'Today 11:03',
      duration: '0:38',
      confidence: 'auto-transcribed, 82% confidence',
      transcript:
        'Hello, this is Karen calling from the Contoso IT security team. We’ve detected unauthorised access on your workstation and we need to verify your identity. Please call me back on this number and have your network password ready. This is time sensitive.',
    },
  },

  /* ===== docs ===== */
  {
    renderer: 'doc',
    caption: 'Word chrome with header marking and a watermark',
    chrome: 'microsoft',
    payload: {
      filename: 'Acquisition-Timeline-DRAFT.docx',
      title: 'Project Harbour — Indicative Timeline',
      watermark: 'DRAFT',
      headerMarking: 'Strictly Confidential',
      blocks: [
        { kind: 'para', text: 'Target: Brightmore PLC. Indicative offer £48m, subject to diligence.' },
        { kind: 'bullets', items: ['Exclusivity signed 4 Oct', 'Diligence closes 19 Nov', 'Announcement pencilled 8 Dec'] },
      ],
    },
    metadata: {
      markings: { header: 'Strictly Confidential', watermark: 'DRAFT' },
      // Two products on one file, each writing its own docprops — the panel
      // derives those rather than making the author restate them.
      labels: [
        { source: 'purview', value: 'Confidential', sublabel: 'All Employees', appliedAt: '2026-10-04', method: 'Automatic' },
        { source: 'dcs', value: 'Restricted', appliedAt: '2026-10-04' },
      ],
    },
  },
  {
    renderer: 'sheet',
    caption: 'Excel chrome with generated column letters and a truncation note',
    chrome: 'microsoft',
    payload: {
      filename: 'headcount-plan-FY27.xlsx',
      tabs: ['Plan', 'Actuals', 'Notes'],
      columns: ['Team', 'Headcount', 'Budget', 'Status'],
      rows: [
        ['Platform', '24', '£2,880,000', 'approved'],
        ['Security', '11', '£1,430,000', 'approved'],
        ['Data', '9', '£1,035,000', 'pending'],
      ],
      truncatedRows: 42,
      footerMarking: 'Internal Use Only',
    },
  },
  {
    renderer: 'slides',
    caption: 'Deck chrome with slide sorter and speaker notes',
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
          ],
        },
        speakerNotes: 'Do not circulate outside the board pack — the risk column is not shared with account teams.',
      },
    },
  },
  {
    renderer: 'pdf',
    caption: 'PDF viewer chrome with a signature block',
    payload: {
      filename: 'Contoso-Pen-Test-Report-2026.pdf',
      title: 'External Penetration Test — Final Report',
      page: 3,
      pageCount: 41,
      headerMarking: 'Confidential — Client Copy',
      blocks: [
        { kind: 'heading', text: '3.2 Critical findings' },
        { kind: 'para', text: 'Two internet-facing hosts permitted unauthenticated administrative access.' },
        {
          kind: 'table',
          columns: ['Ref', 'Host', 'Finding', 'CVSS'],
          rows: [
            ['C-01', 'vpn-edge-02.contoso.com', 'Default credentials on management interface', '9.8'],
            ['C-02', '203.0.113.44', 'Unauthenticated RCE in file upload', '9.1'],
          ],
        },
        { kind: 'signature', name: 'R. Keane', role: 'Lead Consultant', date: '2026-10-30' },
      ],
    },
    metadata: {
      properties: [
        { label: 'Producer', value: 'Ghostscript 10.02' },
        { label: 'Encryption', value: 'None', suspect: true },
      ],
    },
  },
  {
    renderer: 'csv',
    caption: 'Raw export — no formatting, no labels, no protection',
    payload: {
      filename: 'crm_contacts_full_export.csv',
      generatedBy: 'CRM bulk export',
      rowCount: 18422,
      content:
        'id,first_name,last_name,email,phone,dob,account_value\n' +
        '10024,Jonathan,Hall,j.hall@aldridge.co.uk,+44 7700 900112,1978-04-11,42000\n' +
        '10025,Sarah,Brightmore,s.brightmore@brightmore.com,+44 7700 900418,1985-09-02,117500\n' +
        '10026,Peter,Castleton,ap@castleton.io,+44 7700 900733,1991-01-27,8800',
    },
  },
  {
    renderer: 'db-table',
    caption: 'Query result — the column types are the tell',
    payload: {
      connection: 'prod-db-01.contoso.internal',
      database: 'billing',
      query: 'SELECT customer_id, full_name, national_id, card_pan\n  FROM customers LIMIT 3;',
      columns: [
        { name: 'customer_id', type: 'int' },
        { name: 'full_name', type: 'varchar(120)' },
        { name: 'national_id', type: 'char(9)' },
        { name: 'card_pan', type: 'char(16)' },
      ],
      rows: [
        ['48812', 'Jonathan Hall', '447-92-1183', '4539871233449021'],
        ['48813', 'Sarah Brightmore', '221-88-4410', '5412753488912210'],
        ['48814', 'Peter Castleton', '619-04-7752', '4024007155661188'],
      ],
      rowCount: 1284004,
      executedIn: '42 ms',
    },
  },
  {
    renderer: 'record',
    caption: 'HRIS record — flavor: hr',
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
      notes: 'Flexible working request under review. Do not discuss outside People Ops.',
    },
  },
  {
    renderer: 'record',
    caption: 'Clinical record — flavor: ehr, same renderer',
    flavor: 'ehr',
    payload: {
      system: 'PCR — Patient Care Record',
      recordId: 'MRN-882314',
      status: 'Discharged',
      subject: 'Thomas Ridley, 62',
      sections: [
        {
          title: 'Presenting',
          fields: [
            { label: 'Complaint', value: 'Chest pain, 40 min onset', sensitive: true },
            { label: 'Diagnosis', value: 'NSTEMI', sensitive: true },
          ],
        },
        {
          title: 'Medication',
          fields: [
            { label: 'Administered', value: 'Aspirin 300mg PO', sensitive: true },
            { label: 'Allergies', value: 'Penicillin — anaphylaxis', sensitive: true },
          ],
        },
      ],
      notes: 'Transferred to cardiology. Next of kin informed.',
    },
  },
  {
    renderer: 'contract',
    caption: 'Numbered clauses with a highlighted key term and signatures',
    payload: {
      filename: 'MSA-Brightmore-executed.docx',
      title: 'Master Services Agreement',
      parties: ['Contoso Ltd', 'Brightmore PLC'],
      effectiveDate: '1 September 2026',
      headerMarking: 'Commercial in Confidence',
      clauses: [
        { number: '4.1', heading: 'Fees', text: 'The Customer shall pay the Charges set out in Schedule 2 within 30 days of invoice.' },
        {
          number: '9.3',
          heading: 'Confidentiality',
          highlight: true,
          text: 'Neither party shall disclose the commercial terms of this Agreement, including pricing and discount levels, to any third party without prior written consent.',
        },
        { number: '12.2', heading: 'Termination', text: 'Either party may terminate for material breach on 30 days written notice.' },
      ],
      signatures: [
        { name: 'D. Whitfield', role: 'CFO', org: 'Contoso', date: '2026-08-28' },
        { name: 'S. Brightmore', role: 'COO', org: 'Brightmore', date: '2026-08-29' },
      ],
    },
  },
  {
    renderer: 'cad',
    caption: 'Drawing with a title block carrying export-control markings',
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
        { x: 46, y: 52, text: '180.00 ±0.012' },
        { x: 10, y: 29, text: 'Ø6.4' },
      ],
      titleBlock: [
        { label: 'Programme', value: 'Sentinel-II ground terminal' },
        { label: 'Export control', value: 'ITAR — USML Cat XV(e)', suspect: true },
        { label: 'Distribution', value: 'D — DoD and contractors only', suspect: true },
        { label: 'Material', value: 'Al 6061-T6' },
      ],
      notes: ['1. All dimensions in millimetres.', '2. Bonding compound CX-9, proprietary.'],
    },
  },

  /* ===== config ===== */
  {
    renderer: 'code-pane',
    caption: 'flavor: nginx',
    flavor: 'nginx',
    payload: { title: 'web-prod-04 · /etc/nginx/sites-enabled/api' },
    lines: [
      { id: 'n1', text: 'server {' },
      { id: 'n2', text: 'listen 443 ssl;', depth: 1 },
      { id: 'n3', text: 'ssl_protocols TLSv1.2 TLSv1.3;', depth: 1 },
      { id: 'n4', text: 'ssl_verify_client off;', depth: 1 },
      { id: 'n5', text: '# rev 2026-10-29', depth: 1 },
      { id: 'n6', text: 'autoindex on;', depth: 1 },
      { id: 'n7', text: '}' },
    ],
    revealLineIds: ['n6'],
    benignLineIds: ['n5'],
  },
  {
    renderer: 'code-pane',
    caption: 'flavor: registry',
    flavor: 'registry',
    payload: { title: 'WKS-2291 · exported hive' },
    lines: [
      { id: 'g1', text: '[HKLM\\SYSTEM\\CurrentControlSet\\Control\\Lsa]' },
      { id: 'g2', text: '"RunAsPPL"=dword:00000000' },
      { id: 'g3', text: '"LimitBlankPasswordUse"=dword:00000001' },
      { id: 'g4', text: '[HKLM\\SOFTWARE\\Policies\\Microsoft\\Windows Defender]' },
      { id: 'g5', text: '"DisableAntiSpyware"=dword:00000001' },
    ],
    revealLineIds: ['g5'],
    benignLineIds: ['g3'],
  },
  {
    renderer: 'code-pane',
    caption: 'flavor: kubernetes',
    flavor: 'kubernetes',
    payload: { title: 'payments-api · deployment.yaml' },
    lines: [
      { id: 'k1', text: 'spec:' },
      { id: 'k2', text: 'replicas: 6', depth: 1 },
      { id: 'k3', text: 'securityContext:', depth: 2 },
      { id: 'k4', text: 'privileged: true', depth: 3 },
      { id: 'k5', text: 'runAsNonRoot: true', depth: 3 },
    ],
    revealLineIds: ['k4'],
    benignLineIds: ['k2'],
  },
  {
    renderer: 'table-pane',
    caption: 'Membership / ACL rows',
    payload: {
      title: 'CONTOSO\\Domain Admins — membership',
      columns: ['Member', 'Type', 'Added'],
    },
    lines: [
      { id: 't1', text: 'adm-jhalliday | User | 2024-03-11' },
      { id: 't2', text: 'Tier0-Admins | Group | 2024-03-11' },
      { id: 't3', text: 'svc-backup-veeam | Service | 2026-10-30' },
    ],
    revealLineIds: ['t3'],
    benignLineIds: ['t1'],
  },
  {
    renderer: 'hash-pane',
    caption: 'File integrity comparison with elided digests',
    payload: { title: 'web-prod-04 · SHA-256 baseline' },
    lines: [
      { id: 'h1', text: '/usr/sbin/sshd | 2c74e0a91fb385d6027ac4913e5b8f2064d17ae90c3b256f81da4079e2c8b613' },
      { id: 'h2', text: '/etc/nginx/nginx.conf | 8a41c05e7b29d3f6014ae8c25db307f9e26b41ad570c9832fb6e04da19c7b5e3' },
      { id: 'h3', text: '/var/log/nginx/access.log | e04a71bd32c895f61748ae0d29b3c5f7016dae82b40c9137e5d206ba81c4f39e' },
    ],
    revealLineIds: ['h1'],
    benignLineIds: ['h3'],
  },
];

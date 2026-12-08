export const site = {
  name: 'Arsalan Sheikh',
  fullName: 'Arsalan Ahmad Sheikh',
  handle: 'cybars69',
  email: 'a@arsalan.sh',
  location: 'Kashmir',
  url: 'https://arsalan.sh',
  image: '/images/arse.jpg',
  resume: '/resumes/Arsalan_Sheikh-Resume.pdf',
  /** shown beside the download link: change it when the PDF changes */
  resumeUpdated: 'December 2026',
  description:
    'Arsalan Sheikh (cybars69) is a software engineer from Kashmir. Backends, integrations, platforms and agents, plus open-source agent skills and the odd generative-art experiment.',
};

/** the share image for pages without their own */
export const ogImage = {
  src: '/images/og/arsalan.png',
  alt: 'I build software that holds up. Arsalan Sheikh, software engineer.',
};

export type LinkItem = { label: string; href: string; icon: string };
export type LinkGroup = { title: string; items: LinkItem[] };

// Everything on the Links page. Order matters.
export const linkGroups: LinkGroup[] = [
  {
    title: 'Find me',
    items: [
      { label: 'LinkedIn', href: 'https://www.linkedin.com/in/arsalan-a-sheikh/', icon: 'fab fa-linkedin-in' },
      { label: 'GitHub', href: 'https://github.com/cybars69/', icon: 'fab fa-github' },
      { label: 'Email', href: `mailto:${site.email}`, icon: 'far fa-envelope' },
    ],
  },
  {
    title: 'Résumé',
    items: [
      { label: 'Résumé', href: '/resume/', icon: 'far fa-file-lines' },
      { label: 'Résumé (PDF)', href: site.resume, icon: 'far fa-file-pdf' },
    ],
  },
  {
    title: 'Open source',
    items: [
      { label: 'aeo-skills', href: '/projects/aeo-skills/', icon: 'fas fa-bullseye' },
      { label: 'Nonslop Sidebar', href: '/projects/nonslop-sidebar/', icon: 'fas fa-columns' },
      { label: 'All repositories', href: 'https://github.com/cybars69?tab=repositories', icon: 'fab fa-github' },
    ],
  },
  {
    title: 'Things I made',
    items: [
      { label: 'Generative Art', href: 'https://cybars69.github.io/creative-art', icon: 'fas fa-palette' },
      { label: 'Valor Tutors', href: 'https://valortutors.com/', icon: 'fas fa-globe' },
      { label: 'Kashmir Clock', href: '/miscellaneous_stuff/kashmir_clock.html', icon: 'far fa-clock' },
      { label: 'Power Schedule', href: '/miscellaneous_stuff/power_schedule.html', icon: 'fas fa-bolt' },
    ],
  },
];

// Off-site profiles only, for schema.org `sameAs`.
export const socials = linkGroups[0].items.filter((l) => l.href.startsWith('http'));

export const about = [
  'I’m a software engineer from Kashmir who likes owning the whole thing: the API, the integrations, the deployment, and the interface people use.',
  'Right now I’m a forward deployed engineer at Gruve, working inside Bio-Rad. I sit with a team, learn how the work gets done, and turn the spreadsheets, inboxes and printouts into software.',
  'Before that I was lead engineer and architect at a small studio, where I built a stays marketplace for a remote valley, a white-label commerce platform that AI agents can operate over MCP, and conversational booking agents on WhatsApp. Earlier, I worked on distributed data pipelines on AWS Lambda, and on streaming transcription and contact-centre integrations at Kore.ai.',
  'I studied Electrical Engineering at IIT Hyderabad. On the side I write open-source agent skills, scrape things, and make generative art.',
];

type Job = { org: string; role: string; where: string; when: string; points: string[]; awards?: string[] };
export const experience: Job[] = [
  {
    org: 'Gruve',
    role: 'Forward Deployed Engineer',
    where: 'Remote',
    when: 'Oct 2026 – Present',
    points: [
      'Embedded at Bio-Rad. Shipped or piloted 9 internal applications in the first 60 days, across 6 business units: sales, regulatory affairs, finance, procurement, IT and marketing.',
      'Built approval and document workflows: tender authorisation with configurable multi-level approvals and digitally signed letters, and product safety notice tracking with a tamper-proof logbook that removes most of the manual work.',
      'Built a procurement tracker that shows where every purchase stands and compares supplier quotes side by side, spend and sales dashboards, an offline-first lead capture app, and brochure translation.',
      'Wrote a reusable delivery playbook as agent skills, covering setup, review and release, and a shared component kit used across the apps.',
    ],
  },
  {
    org: 'Valor Tutors',
    role: 'Founder & CTO',
    where: 'Kashmir',
    when: '2020 – Present',
    points: ['Founded a tutoring institute for Classes 6 to 12 across the Kashmir Valley, and have led its technology since 2020.'],
  },
  {
    org: 'Qudelta Studios',
    role: 'Lead Engineer & Software Architect (part-time)',
    where: 'Remote',
    when: 'May 2025 – Sep 2026',
    points: [
      'Built and launched a stays marketplace for a remote valley: customer Next.js app, merchant PWA and admin, on a FastAPI and PostgreSQL backend. Booking state transitions, webhook-driven payments, iCal sync and swappable payment, payout, SMS and search providers.',
      'Built a multi-agent booking and discovery assistant with Gemini and Google ADK and 15+ database-backed tools, and a separate framework-free WhatsApp booking agent: 35 businesses use it daily, and it handles 95 percent of conversations without staff.',
      'Architected a multi-tenant, white-label commerce platform with per-store Workers, signed entitlements, 176 admin tools for AI agents over MCP and OAuth, and a zero-touch provisioning engine.',
      'Built a members video platform from upload to playback: queued ffmpeg transcoding, adaptive HLS, encrypted segments and session-bound links. Also built a white-label clinic queue platform.',
      'Automated Twilio sub-account, WhatsApp Business and Chatwoot setup, turning a manual checklist into a workflow.',
    ],
  },
  {
    org: 'Airnguru',
    role: 'Backend Developer (contract)',
    where: 'Remote',
    when: 'Apr 2024 – Jun 2025',
    points: [
      'Replaced a monolithic batch job with distributed AWS Lambda workers: 170 s down to 40 s, with SQS dead-letter retries and 99.9 percent pipeline success.',
      'Ingestion of 500K+ rows a day with validation and backpressure; Aurora queries 45 percent faster; a BigQuery process cut from 10 GB to 800 MB of memory.',
      'Won the Passion for Excellence award (Feb 2025).',
    ],
    awards: ['Passion for Excellence, 2025'],
  },
  {
    org: 'Kore.ai',
    role: 'Associate Software Engineer',
    where: 'Hyderabad',
    when: 'Jun 2023 – Apr 2024',
    points: [
      'Owned a production streaming transcription pipeline end to end, cutting latency from about 10 seconds to under 1 second.',
      'FastAPI and Express middleware for Salesforce, Amazon Connect, Talkdesk and NICE CXone, with retries and circuit breakers. Shining Start and Spotlight awards.',
    ],
    awards: ['Shining Start and Spotlight'],
  },
  {
    org: 'IIT Hyderabad, Office of Career Services',
    role: 'Backend Developer → Technology Team Lead (part-time)',
    where: 'Hyderabad',
    when: 'May 2021 – Mar 2023',
    points: ['Built and maintained the placement platform, later leading technical work and releases, mentoring junior developers and reviewing code.'],
  },
  {
    org: 'Mable.ai, SuperPe & Samsung R&D',
    role: 'Software engineering internships',
    where: 'Remote / Bengaluru',
    when: 'May 2022 – May 2023',
    points: ['REST APIs, Django and MongoDB services, automation, data-integrity checks, metrics pipelines and CI-integrated developer tooling.'],
  },
];

export const education = {
  school: 'IIT Hyderabad',
  degree: 'B.Tech, Electrical Engineering and Engineering Science',
  when: 'Aug 2019 – Apr 2023',
};

export const skills: { title: string; items: string[] }[] = [
  { title: 'Product engineering', items: ['Python', 'FastAPI', 'Node.js', 'TypeScript', 'React', 'Next.js', 'Hono', 'Astro', 'PostgreSQL', 'MySQL', 'MongoDB', 'WebSockets', 'PWAs'] },
  { title: 'AI & agents', items: ['Gemini', 'Claude', 'Google ADK', 'Tool calling', 'MCP', 'RAG', 'Structured outputs', 'Evals', 'Agent Skills'] },
  { title: 'Platforms & integrations', items: ['Twilio', 'WhatsApp Business', 'Chatwoot', 'Stripe', 'Razorpay', 'Webhooks', 'OAuth', 'iCal', 'Google Sheets API', 'Entra ID', 'Microsoft Graph', 'Power Automate'] },
  { title: 'Distributed systems', items: ['RabbitMQ', 'SQS', 'Redis', 'Event-driven design', 'Retries & DLQs', 'Circuit breakers'] },
  { title: 'Cloud & infra', items: ['AWS', 'Azure', 'GCP', 'Cloudflare Workers, D1, KV, R2', 'Docker', 'Nginx', 'GitHub Actions', 'Linux'] },
  { title: 'Observability', items: ['Grafana', 'Loki', 'Prometheus'] },
  { title: 'Search & discoverability', items: ['SEO', 'GEO / AEO', 'Search Console', 'JSON-LD', 'llms.txt'] },
  { title: 'Leadership', items: ['Architecture', 'Scoping', 'ADRs', 'Code review', 'Mentoring'] },
];

// Measured results, as stated in the experience above. `home` is the same result worded for the home page.
export type Result = { what: string; before?: string; after: string; where: string; home?: { from: string; to: string; caption: string } };
export const benchmarks: Result[] = [
  {
    what: 'Streaming transcription latency, from end of speech to the agent’s screen', before: 'about 10 s', after: 'under 1 s', where: 'Kore.ai',
    home: { from: 'about 10 s', to: 'under 1 s', caption: 'Transcription latency, end to end · Kore.ai' },
  },
  {
    what: 'Batch job runtime, after a monolith became distributed AWS Lambda workers', before: '170 s', after: '40 s', where: 'Airnguru',
    home: { from: '170 s', to: '40 s', caption: 'Batch job runtime · Airnguru' },
  },
  {
    what: 'Memory for one BigQuery process', before: '10 GB', after: '800 MB', where: 'Airnguru',
    home: { from: '10 GB', to: '800 MB', caption: 'Memory for one BigQuery process · Airnguru' },
  },
  { what: 'Aurora query time', after: '45% less', where: 'Airnguru' },
  { what: 'Pipeline success rate, with dead-letter retries', after: '99.9%', where: 'Airnguru' },
  { what: 'Daily ingestion, with validation and backpressure', after: '500K+ rows', where: 'Airnguru' },
  { what: 'Database-backed tools in one booking assistant', after: '15+', where: 'Qudelta Studios' },
];

import type { Post, Story } from '../types/post';

function makeEvidenceSvgDataUrl(
  title: string,
  subtitle: string,
  accentHex: string,
  metric: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b1220"/>
      <stop offset="100%" stop-color="#172554"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect x="28" y="28" width="744" height="394" rx="18" fill="#0f172a" stroke="${accentHex}" stroke-width="2"/>
  <text x="56" y="84" fill="${accentHex}" font-family="system-ui,sans-serif" font-size="18" font-weight="700" letter-spacing="2">S3T EVIDENCE ARCHIVE // #JUSTICEFORHIMASSTANVUU</text>
  <text x="56" y="168" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="34" font-weight="800">${title}</text>
  <text x="56" y="216" fill="#cbd5e1" font-family="system-ui,sans-serif" font-size="22">${subtitle}</text>
  <rect x="56" y="274" width="688" height="96" rx="12" fill="#1e293b"/>
  <text x="80" y="316" fill="#94a3b8" font-family="monospace" font-size="16">VERIFIED TELEMETRY DIGEST</text>
  <text x="80" y="350" fill="#38bdf8" font-family="monospace" font-size="22" font-weight="700">${metric}</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const INITIAL_STORIES: Story[] = [
  {
    _id: 'story-himass-01',
    playerHandle: 'Himass_POV',
    matchPhase: 'Round 4 • Erangel',
    summary:
      'Handcam 60fps capture confirmed 0.4ms mouse polling consistency with zero macro bursts during final ridge spray.',
    timestamp: '2026-12-10T14:12:00.000Z',
    severity: 'verified',
    thumbnailUrl: makeEvidenceSvgDataUrl(
      'Himass Handcam Frame Sync',
      '60fps Desk Camera vs In-Game Crosshair',
      '#34d399',
      'DELTA: 0.4ms | STATUS: NOMINAL',
    ),
  },
  {
    _id: 'story-tanvuu-02',
    playerHandle: 'TanVuu_Log',
    matchPhase: 'Round 7 • Miramar',
    summary:
      'Server replay tickrate drop (22Hz -> 11Hz) overlapped with spectator recoil interpolation glitch at 18:42 UTC.',
    timestamp: '2026-12-10T15:05:00.000Z',
    severity: 'telemetry',
    thumbnailUrl: makeEvidenceSvgDataUrl(
      'TanVuu Replay Tick Analysis',
      'Spectator Interpolation Desync Window',
      '#38bdf8',
      'TICKRATE: 11Hz SPIKE | SPECTATOR ARTIFACT',
    ),
  },
  {
    _id: 'story-mod-03',
    playerHandle: 'S3T_AuditMod',
    matchPhase: 'Appeal Dossier #19',
    summary:
      'Independent community moderators cross-verified SHA-256 checksums on raw local replay files before ruling appeal.',
    timestamp: '2026-12-10T16:30:00.000Z',
    severity: 'urgent',
    thumbnailUrl: makeEvidenceSvgDataUrl(
      'Moderator Checksum Verification',
      'Chain-of-Custody Replay Digest Signed',
      '#fbbf24',
      'SHA-256 VERIFIED | 3/3 MODERATORS SIGNED',
    ),
  },
  {
    _id: 'story-net-04',
    playerHandle: 'LAN_PacketLab',
    matchPhase: 'Network Audit',
    summary:
      'Packet capture log shows 140ms upstream jitter coinciding with flagged burst sequence — zero unauthorized input drivers.',
    timestamp: '2026-12-10T17:15:00.000Z',
    severity: 'telemetry',
    thumbnailUrl: makeEvidenceSvgDataUrl(
      'Upstream Packet Jitter Trace',
      'RTT Variance & Client Tick Alignment',
      '#a78bfa',
      'JITTER: 140ms | DRIVER INTEGRITY: CLEAN',
    ),
  },
];

export const INITIAL_POSTS: Post[] = [
  {
    _id: 'post-evidence-101',
    authorUid: 'uid-s3t-lead',
    username: 'Himass_Analyst',
    caption:
      'Frame-by-frame 60fps handcam overlay proving manual downward wrist recoil compensation across all 18 bullets in Round 4. Zero abnormal micro-corrections detected.',
    mediaUrl: makeEvidenceSvgDataUrl(
      'Dossier #101: Handcam Recoil Overlay',
      'Round 4 Erangel — Manual Wrist Vector Trace',
      '#34d399',
      'CORRELATION: 99.4% | VERDICT: VERIFIED HUMAN INPUT',
    ),
    createdAt: '2026-12-10T18:20:00.000Z',
    matchTag: 'Round 4 • Erangel',
    verifiedCount: 42,
    likeCount: 128,
    moderatorVerified: true,
  },
  {
    _id: 'post-evidence-102',
    authorUid: 'uid-tanvuu-team',
    username: 'TanVuu_Defense',
    caption:
      'Side-by-side comparison between raw client POV and broadcast spectator client showing 3-frame spectator camera snap caused by packet re-ordering.',
    mediaUrl: makeEvidenceSvgDataUrl(
      'Dossier #102: Spectator Camera Desync',
      'Round 7 Miramar — Raw POV vs Broadcast Feed',
      '#38bdf8',
      'OFFSET: +3 FRAMES | CAUSE: SPECTATOR INTERPOLATION',
    ),
    createdAt: '2026-12-10T17:45:00.000Z',
    matchTag: 'Round 7 • Miramar',
    verifiedCount: 31,
    likeCount: 94,
    moderatorVerified: true,
  },
  {
    _id: 'post-evidence-103',
    authorUid: 'uid-community-03',
    username: 'UIT_EsportsWatch',
    caption:
      'Community timeline audit linking organizer ruling timestamps against unreviewed hardware diagnostic attachments submitted prior to the suspension notice.',
    mediaUrl: makeEvidenceSvgDataUrl(
      'Dossier #103: Ruling Timeline Audit',
      'Submission Receipts vs Disciplinary Timestamp',
      '#fbbf24',
      'ATTACHMENTS PENDING REVIEW: 4 | PUBLIC AUDIT OPEN',
    ),
    createdAt: '2026-12-10T16:10:00.000Z',
    matchTag: 'Appeal Timeline',
    verifiedCount: 19,
    likeCount: 67,
    moderatorVerified: false,
  },
];

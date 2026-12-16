import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app';

const DEV_BEARER = 'Bearer dev-token:uid-bonus4:SecTester';

describe('Bonus Homework 4 (Advanced A4) — Enterprise Security Headers & Binary Magic-Byte Hardening', () => {
  it('delivers strict Content-Security-Policy, HSTS preload, X-Content-Type-Options: nosniff, and Permissions-Policy', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v2/health');

    expect(res.status).toBe(200);
    expect(res.headers['content-security-policy']).toContain("object-src 'none'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['strict-transport-security']).toContain('preload');
    expect(res.headers['strict-transport-security']).toContain('max-age=63072000');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['permissions-policy']).toContain('camera=()');
  });

  it('rejects Linux ELF and SVG/XSS payloads spoofing JPEG/PNG Content-Type via hex magic-byte sniffing', async () => {
    const app = createApp();

    // Linux ELF executable header: 7F 45 4C 46
    const elfBinary = Buffer.from([
      0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    ]);

    const elfRes = await request(app)
      .post('/api/v2/media/avatar')
      .set('Authorization', DEV_BEARER)
      .attach('avatar', elfBinary, {
        filename: 'payload.png',
        contentType: 'image/png',
      });
    expect(elfRes.status).toBe(400);
    expect(String(elfRes.body.error)).toMatch(/magic-byte/i);

    const svgPayload = Buffer.from('<svg onload="alert(1)"><script>evil()</script></svg>');
    const svgRes = await request(app)
      .post('/api/v2/media/avatar')
      .set('Authorization', DEV_BEARER)
      .attach('avatar', svgPayload, {
        filename: 'xss.jpg',
        contentType: 'image/jpeg',
      });
    expect(svgRes.status).toBe(400);
  });
});

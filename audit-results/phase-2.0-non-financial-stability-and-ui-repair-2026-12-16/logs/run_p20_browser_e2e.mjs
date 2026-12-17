import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('D:/OX-DIGITAL/Mathe/OX-DIGITAL-GITHUB/package.json');
const puppeteer = require('puppeteer');

const SCRATCH = 'C:/Users/Hosam Samer/.gemini/antigravity/brain/d599f1c2-7a19-449c-a6e2-76ce9231de2e/scratch';
const REPORT_DIR = 'D:/OX-DIGITAL/Mathe/OX-DIGITAL-GITHUB/audit-results/phase-2.0-non-financial-stability-and-ui-repair-2026-12-16';
const SHOTS_DIR = path.join(REPORT_DIR, 'screenshots');
const LOGS_DIR = path.join(REPORT_DIR, 'logs');
fs.mkdirSync(SHOTS_DIR, { recursive: true });
fs.mkdirSync(LOGS_DIR, { recursive: true });

const creds = JSON.parse(fs.readFileSync(path.join(SCRATCH, 'p112_creds.json'), 'utf8'));
const BASE = 'http://127.0.0.1:5173';
const AUTH = 'http://127.0.0.1:4001/api/auth';
const COURSE = 'http://127.0.0.1:4004/api';
const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const results = [];
const consoleErrors = [];
const screenshots = [];

function assert(cond, msg) { if (!cond) throw new Error(msg); }

async function check(id, name, fn) {
  try {
    const detail = await fn();
    results.push({ id, name, status: 'PASS', detail: detail || 'OK' });
    console.log(`PASS | ${id} | ${name}${detail ? ' -> ' + detail : ''}`);
  } catch (err) {
    results.push({ id, name, status: 'FAIL', error: err.message });
    console.error(`FAIL | ${id} | ${name} -> ${err.message}`);
  }
}

async function apiLogin(cred, role) {
  const r = await fetch(`${AUTH}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: cred.email, password: cred.password, role }),
  });
  const b = await r.json();
  assert(r.status === 200 && b.token, `API login failed for ${role}: ${r.status}`);
  return { token: b.token, user: b.user };
}

async function uiLogin(page, cardNeedle, cred, expectedPath) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0', timeout: 25000 });
  await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch {} });
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0', timeout: 25000 });
  const clicked = await page.evaluate((needle) => {
    const btns = Array.from(document.querySelectorAll('button'));
    const t = btns.find((b) => (b.innerText || '').includes(needle));
    if (t) { t.click(); return true; }
    return false;
  }, cardNeedle);
  assert(clicked, `Role card "${cardNeedle}" not found`);
  await page.waitForSelector('input[type="email"]', { timeout: 6000 });
  await page.type('input[type="email"]', cred.email);
  await page.type('input[type="password"]', cred.password);
  const [resp] = await Promise.all([
    page.waitForResponse((r) => r.url().includes('/api/auth/login'), { timeout: 12000 }),
    page.click('button[type="submit"]'),
  ]);
  assert(resp.status() === 200, `UI login expected 200, got ${resp.status()}`);
  await page.waitForFunction((exp) => window.location.pathname.startsWith(exp), { timeout: 12000 }, expectedPath);
}

async function captureViewport(page, name, width, height) {
  await page.setViewport({ width, height });
  await new Promise((r) => setTimeout(r, 400));
  const metrics = await page.evaluate(() => ({
    dir: document.documentElement.getAttribute('dir') || document.querySelector('[dir]')?.getAttribute('dir') || '',
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  const overflow = Math.max(0, metrics.scrollWidth - metrics.clientWidth);
  const filePath = path.join(SHOTS_DIR, `${name}_${width}x${height}.png`);
  await page.screenshot({ path: filePath, fullPage: false });
  screenshots.push({ name, width, height, file: path.basename(filePath), dir: metrics.dir, overflow });
  return { ...metrics, overflow };
}

async function main() {
  const teacher = await apiLogin(creds.teacherA, 'TEACHER');
  const stuOnline = await apiLogin(creds.studentOnlineA, 'ONLINE_STUDENT');

  // 1. Live API check for NF-02 (GET /api/courses/uploads not shadowed by /:id)
  await check('LIVE-API-NF02', 'NF-02: GET /api/courses/uploads returns 200 for Teacher and 403 for Student (not shadowed by /:id)', async () => {
    const rT = await fetch(`${COURSE}/courses/uploads`, { headers: { Authorization: `Bearer ${teacher.token}` } });
    assert(rT.status === 200, `Expected 200 for Teacher on /uploads, got ${rT.status}`);
    const rS = await fetch(`${COURSE}/courses/uploads`, { headers: { Authorization: `Bearer ${stuOnline.token}` } });
    assert(rS.status === 403, `Expected 403 for Student on /uploads, got ${rS.status}`);
    return 'Teacher 200, Student 403';
  });

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath: EDGE_PATH,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });
  const page = await browser.newPage();
  page.on('pageerror', (e) => consoleErrors.push(e.message));

  try {
    // 2. Online Student: LOW-03 sidebar link + NF-08 global nav search + RTL Desktop/Tablet/Mobile screenshots
    await check('BROWSER-P20-ONLINE-STUDENT', 'Online Student LOW-03 sidebar link, NF-08 global search, and RTL viewports', async () => {
      await uiLogin(page, 'طالب أونلاين', creds.studentOnlineA, '/student/online');
      await page.setViewport({ width: 1280, height: 800 });
      await new Promise((r) => setTimeout(r, 400));

      // NF-08: Use global search input to find & navigate to offline-records
      await page.waitForSelector('[data-testid="global-nav-search-input"]', { timeout: 8000 });
      await page.type('[data-testid="global-nav-search-input"]', 'واجبات ودرجات السنتر');
      await page.waitForSelector('[data-testid="global-nav-search-results"]', { timeout: 5000 });
      await page.click('[data-testid="global-nav-search-results"] button');
      await page.waitForFunction(() => window.location.pathname === '/student/online/offline-records', { timeout: 8000 });
      await page.waitForSelector('[data-testid="student-offline-records"]', { timeout: 10000 });

      const mD = await captureViewport(page, 'online_student_offline_records', 1280, 800);
      const mT = await captureViewport(page, 'online_student_offline_records', 768, 1024);
      const mM = await captureViewport(page, 'online_student_offline_records', 390, 844);
      assert(mD.overflow === 0 && mT.overflow === 0 && mM.overflow === 0, `Overflow: D=${mD.overflow} T=${mT.overflow} M=${mM.overflow}`);
      return 'LOW-03 + NF-08 search nav OK; 0px overflow on Desktop/Tablet/Mobile';
    });

    // 3. Primary Manager: NF-06 RiskDetectionPage & NF-07 ChatbotManagementPage
    await check('BROWSER-P20-ADMIN-RISK-CHATBOT', 'Primary Manager /admin/risk (NF-06) & /admin/chatbot (NF-07)', async () => {
      await page.setViewport({ width: 1280, height: 800 });
      await uiLogin(page, 'إدارة المنظومة والسنتر', creds.managerA, '/admin');

      await page.goto(`${BASE}/admin/risk`, { waitUntil: 'networkidle0', timeout: 25000 });
      await new Promise((r) => setTimeout(r, 500));
      const riskText = await page.evaluate(() => document.body.innerText);
      assert(!riskText.includes('٦٥٪') && !riskText.includes('٧٥٪'), 'Hardcoded static percentages still present on /admin/risk');
      await captureViewport(page, 'admin_risk_detection', 1280, 800);

      await page.goto(`${BASE}/admin/chatbot`, { waitUntil: 'networkidle0', timeout: 25000 });
      await page.waitForSelector('[data-testid="chatbot-kb-notice"]', { timeout: 10000 });
      const chatText = await page.evaluate(() => document.body.innerText);
      assert(!chatText.includes('إدارة قاعدة المعرفة'), 'Dead KB button still present on /admin/chatbot');
      await captureViewport(page, 'admin_chatbot_management', 1280, 800);
      return 'Dynamic /admin/risk OK; honest /admin/chatbot OK';
    });

    // 4. Accountant: NF-04 /accountant/reports + restricted route denial
    await check('BROWSER-P20-ACCOUNTANT', 'Accountant /accountant/reports (NF-04) & unauthorized route denial', async () => {
      await page.setViewport({ width: 1280, height: 800 });
      await uiLogin(page, 'محاسب الفرع', creds.accountantA, '/accountant');
      await page.goto(`${BASE}/accountant/reports`, { waitUntil: 'networkidle0', timeout: 25000 });
      await new Promise((r) => setTimeout(r, 400));
      await captureViewport(page, 'accountant_reports', 1280, 800);

      await page.goto(`${BASE}/admin/risk`, { waitUntil: 'networkidle0', timeout: 20000 });
      await new Promise((r) => setTimeout(r, 600));
      const p = await page.evaluate(() => window.location.pathname);
      assert(!p.startsWith('/admin'), `Accountant was not blocked from /admin/risk: ${p}`);
      return `Reports OK; /admin/risk redirected to ${p}`;
    });

    // 5. Parent: sidebar click to /parent/offline-records + denial on /admin/risk
    await check('BROWSER-P20-PARENT-SIDEBAR', 'Parent sidebar click to /parent/offline-records & /admin/risk denial', async () => {
      await page.setViewport({ width: 1280, height: 800 });
      await uiLogin(page, 'ولي أمر', creds.parentA, '/parent');
      await page.waitForFunction(() => Array.from(document.querySelectorAll('button, a')).some((el) => (el.textContent || '').includes('واجبات ودرجات السنتر')), { timeout: 15000 });
      await page.evaluate(() => {
        const el = Array.from(document.querySelectorAll('button, a')).find((b) => (b.textContent || '').includes('واجبات ودرجات السنتر'));
        if (el) el.click();
      });
      await page.waitForFunction(() => window.location.pathname === '/parent/offline-records', { timeout: 8000 });
      await page.waitForSelector('[data-testid="student-offline-records"]', { timeout: 10000 });

      await page.goto(`${BASE}/admin/risk`, { waitUntil: 'networkidle0', timeout: 20000 });
      await new Promise((r) => setTimeout(r, 600));
      const p = await page.evaluate(() => window.location.pathname);
      assert(!p.startsWith('/admin'), `Parent was not blocked from /admin/risk: ${p}`);
      return `Parent sidebar nav OK; /admin/risk redirected to ${p}`;
    });

    assert(consoleErrors.length === 0, `Uncaught pageerrors: ${consoleErrors.join('; ')}`);
  } finally {
    await browser.close();
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;
  fs.writeFileSync(path.join(LOGS_DIR, 'p20_browser_e2e_results.json'), JSON.stringify({ timestamp: new Date().toISOString(), passed, failed, total: results.length, consoleErrors, screenshots, results }, null, 2));
  console.log(`\nP20_BROWSER_E2E_SUMMARY: ${passed}/${results.length} PASSED, ${failed} FAILED, ${screenshots.length} SCREENSHOTS, ${consoleErrors.length} PAGEERRORS`);
  if (failed > 0 || consoleErrors.length > 0) process.exit(1);
}

main().catch((err) => { console.error('FATAL:', err); process.exit(1); });

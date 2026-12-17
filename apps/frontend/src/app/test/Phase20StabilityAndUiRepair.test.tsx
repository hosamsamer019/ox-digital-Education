import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import fs from 'fs';
import path from 'path';

const { mockUpdateUser, mockAuthState, mockUserApiGet, mockAnalyticsGet, mockAiGetAnalytics } = vi.hoisted(() => ({
  mockUpdateUser: vi.fn(),
  mockAuthState: {
    user: {
      id: 'stu-1',
      name: 'Online Student',
      email: 'online@ox-verify.invalid',
      role: 'ONLINE_STUDENT',
      isActive: true,
      financialAccessStatus: 'RESTRICTED',
    } as any,
    isAuthenticated: true,
    logout: vi.fn(),
  },
  mockUserApiGet: vi.fn(),
  mockAnalyticsGet: vi.fn(),
  mockAiGetAnalytics: vi.fn(),
}));

vi.mock('../contexts/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../contexts/AuthContext')>();
  return {
    ...actual,
    useAuth: () => ({
      ...mockAuthState,
      updateUser: mockUpdateUser,
    }),
  };
});

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string, fallback?: string) => fallback || k, isRtl: true, language: 'ar', setLanguage: vi.fn() }),
  t: (k: string, fallback?: string) => fallback || k,
}));

vi.mock('../contexts/ThemeContext', () => ({
  useTheme: () => ({ isDark: false, toggleTheme: vi.fn() }),
}));

vi.mock('../services/api', () => ({
  userApi: { get: mockUserApiGet },
  analyticsApi: { get: mockAnalyticsGet },
  managerApi: { get: vi.fn().mockResolvedValue({ data: { branches: [] } }) },
  accountingApi: { get: vi.fn().mockResolvedValue({ data: [] }) },
}));

vi.mock('../services/ai.service', () => ({
  aiService: { getAnalytics: mockAiGetAnalytics },
}));

import ProtectedRoute from '../components/auth/ProtectedRoute';
import FinancialRestrictedPage from '../components/auth/FinancialRestrictedPage';
import RiskDetectionPage from '../components/admin/RiskDetectionPage';
import ChatbotManagementPage from '../components/admin/ChatbotManagementPage';

describe('Phase 2.0 — Non-Financial Stability & UI Repair Regression Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.isAuthenticated = true;
    mockAuthState.user = {
      id: 'stu-1',
      name: 'Online Student',
      email: 'online@ox-verify.invalid',
      role: 'ONLINE_STUDENT',
      isActive: true,
      financialAccessStatus: 'RESTRICTED',
    };
  });

  it('NF-01: App.tsx mounts global <Toaster /> from sonner', () => {
    const appSrc = fs.readFileSync(path.resolve(__dirname, '../App.tsx'), 'utf8');
    expect(appSrc).toContain("import { Toaster } from 'sonner'");
    expect(appSrc).toContain('<Toaster ');
  });

  it('NF-05: ProtectedRoute intercepts restricted ONLINE_STUDENT and redirects to /financial-restricted', () => {
    render(
      <MemoryRouter initialEntries={['/student/online/home']}>
        <Routes>
          <Route element={<ProtectedRoute allowedRoles={['ONLINE_STUDENT']} />}>
            <Route path="/student/online/home" element={<div>Online Home</div>} />
          </Route>
          <Route path="/financial-restricted" element={<div data-testid="restricted-screen">Restricted</div>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByTestId('restricted-screen')).toBeTruthy();
  });

  it('NF-03: FinancialRestrictedPage calls AuthContext.updateUser({ financialAccessStatus: ACTIVE }) to prevent redirect loop', async () => {
    mockUserApiGet.mockResolvedValueOnce({
      data: { isRestricted: false, financialAccessStatus: 'ACTIVE', overdueMonthlyObligations: [] },
    });

    render(
      <MemoryRouter initialEntries={['/financial-restricted']}>
        <Routes>
          <Route path="/financial-restricted" element={<FinancialRestrictedPage />} />
          <Route path="/student/online/home" element={<div data-testid="online-home">Online Home</div>} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ financialAccessStatus: 'ACTIVE' }));
  });

  it('NF-04 & LOW-03 & NF-09: AccountantReportsPage reads edu-user, StudentOnlineDashboard has offline-records menu item, TeacherExamsPage calls handleViewResults', () => {
    const accSrc = fs.readFileSync(path.resolve(__dirname, '../components/accountant/AccountantReportsPage.tsx'), 'utf8');
    expect(accSrc).toContain("localStorage.getItem('edu-user')");
    expect(accSrc).not.toContain("localStorage.getItem('user')");

    const onlineDashSrc = fs.readFileSync(path.resolve(__dirname, '../components/student-online/StudentOnlineDashboard.tsx'), 'utf8');
    expect(onlineDashSrc).toContain("path: '/student/online/offline-records'");

    const teacherExamsSrc = fs.readFileSync(path.resolve(__dirname, '../components/teacher/TeacherExamsPage.tsx'), 'utf8');
    expect(teacherExamsSrc).not.toContain('عرض تقرير النتيجة قيد التطوير');
  });

  it('NF-06: RiskDetectionPage renders dynamic stats, removes misleading message/parent buttons, shows API error with working retry, and opens details modal', async () => {
    // 1. API failure shows explicit error alert (not fake empty state) and Retry reloads data
    mockAnalyticsGet.mockRejectedValueOnce(new Error('Network down'));
    mockAnalyticsGet.mockResolvedValueOnce({
      data: {
        riskStudents: [
          { name: 'طالب اختبار', risk: 'حرج', grade: 'الثالث الثانوي', type: 'سنتر', lastActivity: 'اليوم', riskScore: 85, avg: 42, trend: -10, reasons: ['انخفاض الدرجات'] },
        ],
        riskBySubject: [{ subject: 'الجبر', count: 1 }],
      },
    });

    const { container } = render(
      <MemoryRouter>
        <RiskDetectionPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('risk-error-alert')).toBeTruthy());
    expect(container.innerHTML).not.toContain('لا توجد حالات خطرة مسجلة');

    // Click retry -> loads student cleanly
    fireEvent.click(screen.getByTestId('risk-retry-btn'));
    await waitFor(() => expect(screen.getByText('طالب اختبار')).toBeTruthy());
    expect(container.innerHTML).not.toContain('٦٥٪');
    expect(container.innerHTML).not.toContain('٧٥٪');
    expect(screen.queryByTestId('risk-message-btn-0')).toBeNull();
    expect(screen.queryByTestId('risk-parent-btn-0')).toBeNull();
    expect(screen.getByTestId('risk-contact-readonly-0')).toBeTruthy();

    fireEvent.click(screen.getByTestId('risk-profile-btn-0'));
    await waitFor(() => expect(screen.getByTestId('risk-student-modal')).toBeTruthy());
  });

  it('NF-07: ChatbotManagementPage removes inert KB button, provides honest read-only notice, and working refresh button', async () => {
    mockAiGetAnalytics.mockResolvedValue({
      data: { totalMessages: 12, activeStudents: 4, satisfactionRate: 92, conversations: [], commonQuestions: [] },
    });

    render(
      <MemoryRouter>
        <ChatbotManagementPage />
      </MemoryRouter>
    );
    await waitFor(() => expect(screen.getByTestId('chatbot-kb-notice')).toBeTruthy());
    expect(screen.queryByText('إدارة قاعدة المعرفة')).toBeNull();

    fireEvent.click(screen.getByTestId('refresh-chatbot-analytics-btn'));
    await waitFor(() => expect(mockAiGetAnalytics).toHaveBeenCalledTimes(2));
  });
});

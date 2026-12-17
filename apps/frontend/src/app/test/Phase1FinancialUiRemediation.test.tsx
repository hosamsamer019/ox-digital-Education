import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import TeacherEvidencePage from '../components/accountant/TeacherEvidencePage';
import AccountantHomePage from '../components/accountant/AccountantHomePage';
import CollectionDeskPage from '../components/accountant/CollectionDeskPage';
import StudentSubLedgersPage from '../components/accountant/StudentSubLedgersPage';
import { brdSubscriptionService } from '../services/brdSubscription.service';
import { accountingService } from '../services/accounting.service';

vi.mock('../contexts/LanguageContext', () => ({
  useLanguage: () => ({ t: (k: string) => k, language: 'ar', isRtl: true }),
  t: (k: string) => k
}));

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() }
}));

describe('Phase 1.2 Frontend Financial Data Integrity (Component Rendered — No Network/DB)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('AccountantHomePage renders honest empty cashbox state with zero Dokki or fake CB-MAIN-01 strings', async () => {
    vi.spyOn(brdSubscriptionService, 'getAccountantReceipts').mockResolvedValue({ data: [] } as any);
    vi.spyOn(accountingService, 'getCashboxes').mockResolvedValue([] as any);
    vi.spyOn(accountingService, 'getExpenses').mockResolvedValue({ data: [] } as any);

    render(
      <MemoryRouter>
        <AccountantHomePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('لا توجد خزينة مسجلة لهذا الفرع بعد')).toBeInTheDocument();
    });

    expect(screen.queryByText(/CB-MAIN-01/)).not.toBeInTheDocument();
    expect(screen.queryByText(/REC-DK-01/)).not.toBeInTheDocument();
    expect(screen.queryByText(/الدقي/)).not.toBeInTheDocument();
  });

  it('TeacherEvidencePage renders real teacher data without fabricated 150 EGP multiplier or 2 provisional hours', async () => {
    vi.spyOn(brdSubscriptionService, 'getAccountantTeachers').mockResolvedValue({
      success: true,
      branch: { id: 'br-1', name: 'فرع المعادي' },
      teachers: [{ id: 'tch-12345678', name: 'أ. أحمد علي', activeStudentsCount: 10 }]
    } as any);

    render(
      <MemoryRouter>
        <TeacherEvidencePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText(/أ\. أحمد علي/).length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/1,500|١٬٥٠٠/)).not.toBeInTheDocument();
    expect(screen.queryByText(/2 ساعة تدريسية/)).not.toBeInTheDocument();
    expect(screen.getByText('التحصيلات المؤكدة فقط')).toBeInTheDocument();
  });

  it('CollectionDeskPage disables submit button when unitPrice is 0 (unavailable)', async () => {
    vi.spyOn(brdSubscriptionService, 'getAccountantTeachers').mockResolvedValue({ teachers: [{ id: 'tch-1', name: 'أ. سامي' }] } as any);
    vi.spyOn(brdSubscriptionService, 'getAccountantStudents').mockResolvedValue({
      data: [{ studentId: 'stu-1', studentName: 'طالب تجريبي', teacherId: 'tch-1', teacherName: 'أ. سامي', gradeLevel: 'SECONDARY_1', accessStatus: 'ACTIVE' }]
    } as any);

    render(
      <MemoryRouter>
        <CollectionDeskPage />
      </MemoryRouter>
    );

    const submitBtn = await screen.findByRole('button', { name: /تأكيد السداد وإصدار الإيصال/ });
    expect(submitBtn).toBeDisabled();
  });

  it('StudentSubLedgersPage displays authoritative arrears and never fabricates 3000 EGP or 01000000000', async () => {
    vi.spyOn(accountingService, 'getStudentSubLedgers').mockResolvedValue({
      subLedgers: [{ studentId: 'stu-999999', name: 'طالب حقيقي', phone: null, totalCharged: 0, totalCollected: 0, balance: 0, arrears: 0 }]
    } as any);
    vi.spyOn(accountingService, 'getStudentFinancialAccount').mockResolvedValue(null as any);

    render(
      <MemoryRouter>
        <StudentSubLedgersPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByText('طالب حقيقي').length).toBeGreaterThan(0);
    });

    expect(screen.queryByText(/01000000000/)).not.toBeInTheDocument();
    expect(screen.queryByText(/3,000|٣٬٠٠٠/)).not.toBeInTheDocument();
    expect(screen.queryByText(/المركز الرئيسي/)).not.toBeInTheDocument();
  });
});

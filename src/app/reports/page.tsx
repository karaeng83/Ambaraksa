import React from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { ExecutiveReportView } from '@/components/ExecutiveReportView';

export default function ReportsPage() {
  return (
    <DashboardShell>
      <ExecutiveReportView />
    </DashboardShell>
  );
}

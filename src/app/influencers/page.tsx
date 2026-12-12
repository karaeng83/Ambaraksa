import React from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { InfluencersBotsView } from '@/components/InfluencersBotsView';

export default function InfluencersPage() {
  return (
    <DashboardShell>
      <InfluencersBotsView />
    </DashboardShell>
  );
}

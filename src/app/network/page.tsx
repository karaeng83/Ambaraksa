import React from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { SnaNetworkView } from '@/components/SnaNetworkView';

export default function NetworkPage() {
  return (
    <DashboardShell>
      <SnaNetworkView />
    </DashboardShell>
  );
}

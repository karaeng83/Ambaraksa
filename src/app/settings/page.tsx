import React from 'react';
import { DashboardShell } from '@/components/DashboardShell';
import { ProjectSettingsView } from '@/components/ProjectSettingsView';

export default function SettingsPage() {
  return (
    <DashboardShell>
      <ProjectSettingsView />
    </DashboardShell>
  );
}

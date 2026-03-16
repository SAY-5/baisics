import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Import from MFP | baisics',
  description: 'Import your MyFitnessPal food diary via screenshots',
};

export default function ImportLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

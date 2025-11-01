// app/org/(protected)/layout.tsx
// This layout is now simplified since middleware handles auth
export default function OrgLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Middleware already handles authentication
  // Just render children
  return <>{children}</>;
}
import type { ReactNode } from "react";

interface PageWrapperProps {
  children: ReactNode;
}

export default function PageWrapper({ children }: PageWrapperProps) {
  return (
    <div className="w-full animate-in fade-in slide-in-from-top-2 duration-500 ease-out">
      {children}
    </div>
  );
}

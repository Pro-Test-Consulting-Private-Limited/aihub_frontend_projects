"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useIsAuthenticated, useMsal } from "@azure/msal-react";
import { InteractionStatus } from "@azure/msal-browser";
import { isLocalAuthBypassEnabled } from "@/app/lib/auth-bypass";
import { getPlatformToken, hasPlatformSession } from "@/app/lib/platform-session";

export default function AuthGuard({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const isAuthenticated = useIsAuthenticated();
  const { inProgress } = useMsal();
  const bypass = isLocalAuthBypassEnabled();

  useEffect(() => {
    async function checkAuth() {
      if (!bypass && !isAuthenticated) {
        const platformToken = hasPlatformSession() ? await getPlatformToken() : null;
        if (!platformToken) router.replace("/login");
      }
      setLoading(false);
    }
    if (bypass || inProgress === InteractionStatus.None) void checkAuth();
  }, [isAuthenticated, router, inProgress, bypass]);

  if (loading)
    return (
      <div className="w-[100%] h-[calc(100%-80px)] flex items-center justify-center">
        <Image
          src={"/icons/loading.gif"}
          width={100}
          height={100}
          alt="Loading..."
          unoptimized
          className="w-[100px] h-[100px]"
        />
      </div>
    );

  return <>{children}</>;
}

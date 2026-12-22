"use client";

import Image from "next/image";
import AuthImage from "../../../public/images/auth.jpg";
import FullLogo from "../../../public/images/full-logo.png";
import WorkspaceStyles from "./styles";
import { brandingAssetUrl, useBranding } from "@/app/lib/branding";
import { useTheme } from "next-themes";

/** Login and invitation layout, matching the existing authentication pages, with the workspace branding. */
export default function AuthFrame({ children }: { children: React.ReactNode }) {
  const branding = useBranding();
  const { resolvedTheme } = useTheme();
  const logo = brandingAssetUrl(resolvedTheme === "dark" ? branding.logoDarkUrl || branding.logoLightUrl : branding.logoLightUrl || branding.logoDarkUrl);
  return (
    <div className="auth-layout-wrapper flex">
      <WorkspaceStyles />
      <div
        className="auth-layout-logo relative flex items-center justify-center"
        style={
          branding.primaryColor && branding.accentColor
            ? { background: `linear-gradient(to top right, ${branding.primaryColor}, ${branding.accentColor})` }
            : undefined
        }
      >
        <Image src={AuthImage} fill priority sizes="55vw" className="object-cover object-center" alt="" style={{ opacity: branding.primaryColor ? 0.25 : 1 }} />
      </div>
      <div className="auth-layout-left-container">
        <div className="auth-inner">
          {branding.poweredBy && <div>Powered</div>}
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logo} alt={branding.productName} className="h-[30px] w-auto ml-[10px]" />
          ) : branding.poweredBy || !branding.productName ? (
            <Image src={FullLogo} width={140} height={30} className="h-[30px] w-auto ml-[10px]" alt="Logo" priority />
          ) : (
            <span className="ml-[10px] text-[20px]">{branding.productName}</span>
          )}
        </div>
      </div>
      <div className="auth-layout-form-container">{children}</div>
    </div>
  );
}

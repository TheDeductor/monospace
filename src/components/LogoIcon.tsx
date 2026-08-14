import React from "react";

/**
 * LogoIcon — The Monospace pixel logo SVG.
 * Theme-aware via CSS variables defined in globals.css:
 *   .logo-icon .bg / .logo-icon .fg
 */
export const LogoIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 54 54"
    className={`logo-icon${className ? ` ${className}` : ""}`}
  >
    <rect width="54" height="54" className="bg" />
    <rect x="0"  y="0"  width="54" height="6"  className="fg" />
    <rect x="0"  y="48" width="54" height="6"  className="fg" />
    <rect x="0"  y="6"  width="6"  height="42" className="fg" />
    <rect x="48" y="6"  width="6"  height="42" className="fg" />
    <rect x="12" y="12" width="6"  height="30" className="fg" />
    <rect x="18" y="18" width="6"  height="6"  className="fg" />
    <rect x="24" y="24" width="6"  height="12" className="fg" />
    <rect x="30" y="18" width="6"  height="6"  className="fg" />
    <rect x="36" y="12" width="6"  height="30" className="fg" />
  </svg>
);

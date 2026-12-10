import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "better-sqlite3", "nodemailer"],
  experimental: {
    // Set by `next upgrade --agent=security` (16.4.2 → 16.5.1). It tells Next
    // which upgrades this app takes without being asked: security only, so a
    // breaking change still waits for somebody to decide.
    agentUpgrade: "security",
    serverActions: {
      // Course materials and film clips can be large, and a course register is
      // worse: FQ's B Diploma registers run to 52MB because each one carries
      // twenty-nine embedded photographs of coaches behind a row the
      // spreadsheet renders as `#VALUE!`. 50mb refused one outright.
      bodySizeLimit: "80mb",
    },
  },
};

export default nextConfig;

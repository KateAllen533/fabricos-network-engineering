import crypto from "crypto";
import { db, userProfilesTable, type UserProfileRow } from "@workspace/db";

export async function getActiveUserProfile(): Promise<UserProfileRow> {
  const rows = await db.select().from(userProfilesTable).limit(1);
  if (rows.length > 0) return rows[0];

  const [created] = await db
    .insert(userProfilesTable)
    .values({
      displayName: "Kate Allen",
      email: "Globaltechnologyconsultingllc@gmail.com",
      roleTitle: "Principal Network Architect",
      organization: "Global Technology Consulting LLC",
      signingEnabled: true,
      signingKeyId: "FABOS-KA-ED25519-01",
      signatureLine: "Signed-off-by: Kate Allen <Globaltechnologyconsultingllc@gmail.com>",
    })
    .returning();
  return created;
}

export function signGeneratedCode(
  code: string,
  opts?: {
    displayName?: string;
    email?: string;
    signingKeyId?: string;
    signatureLine?: string;
    signingEnabled?: boolean;
  },
  commentPrefix = "#",
): string {
  if (opts?.signingEnabled === false) return code;

  const displayName = opts?.displayName || "Kate Allen";
  const email = opts?.email || "Globaltechnologyconsultingllc@gmail.com";
  const keyId = opts?.signingKeyId || "FABOS-KA-ED25519-01";
  const sigLine = opts?.signatureLine || `Signed-off-by: ${displayName} <${email}>`;

  const digest = crypto
    .createHash("sha256")
    .update(`${code}\n${sigLine}\n${keyId}`)
    .digest("hex")
    .slice(0, 16);

  return `${code}
${commentPrefix} =====================================================================
${commentPrefix} ${sigLine}
${commentPrefix} Author: ${displayName} | Key-ID: ${keyId}
${commentPrefix} FabricOS-Signature: sha256:${digest}
${commentPrefix} =====================================================================`;
}

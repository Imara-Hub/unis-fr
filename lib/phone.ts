// "+25779123456" → "+257 79 123 456" (display only; the API stores the compact form).
export function formatPhone(phone: string | null | undefined) {
  if (!phone) return "—";
  const m = /^\+257(\d{2})(\d{3})(\d{3})$/.exec(phone);
  return m ? `+257 ${m[1]} ${m[2]} ${m[3]}` : phone;
}

// The number to call about a participant: their own, else the guardian's or institution's.
export const reachPhone = (p: { phone: string | null; contact: { phone: string } | null }) =>
  p.phone ?? p.contact?.phone ?? null;

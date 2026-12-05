"use client";

import { useMutation, useQuery } from "@apollo/client/react";
import { Button, Stack, Text } from "@chakra-ui/react";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthCard, FullPageSpinner } from "@/components/AuthCard";
import { ErrorAlert } from "@/components/ErrorAlert";
import { AccountFields, useAccountForm } from "@/components/AccountFields";
import { GoogleSignIn } from "@/components/GoogleSignIn";
import { MIN_PASSWORD_LENGTH } from "@/components/PasswordInput";
import { readApiError } from "@/lib/errors";
import { GREETING } from "@/lib/greeting";
import { useI18n } from "@/lib/i18n";
import { ACCEPT_STAFF_INVITATION, ACCEPT_STAFF_INVITATION_WITH_GOOGLE, INVITATION_CHECK } from "@/lib/graphql/staff";

export default function InvitePage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Invite />
    </Suspense>
  );
}


function Invite() {
  const router = useRouter();
  const { t, apiError } = useI18n();
  const { token } = useParams<{ token: string }>();
  const check = useQuery(INVITATION_CHECK, { variables: { token }, fetchPolicy: "network-only" });
  const [accept, { loading }] = useMutation(ACCEPT_STAFF_INVITATION);
  const [acceptWithGoogle, { loading: googleLoading }] = useMutation(ACCEPT_STAFF_INVITATION_WITH_GOOGLE);
  const busy = loading || googleLoading;
  const [leaving, setLeaving] = useState(false);
  const account = useAccountForm();
  const { form } = account;
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    // The button is always active (solid blue, like Log in): the checks happen here.
    const errors: Record<string, string> = {};
    if (!form.name.trim()) errors.name = t.common.enterName;
    if (!form.email.trim()) errors.email = t.common.enterEmail;
    if (form.password.length < MIN_PASSWORD_LENGTH) errors.password = t.password.atLeast(MIN_PASSWORD_LENGTH);
    if (form.password !== form.confirm) errors.confirm = t.common.passwordsDontMatch;
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;
    try {
      const { name, email, password } = form;
      await accept({ variables: { input: { token, name, email, password } } });
      setLeaving(true);
      const params = new URLSearchParams({ created: "1", email: email.trim() });
      router.replace(`/login?${params}`);
    } catch (err) {
      const failure = apiError(readApiError(err));
      setError(failure.message);
      setFieldErrors(failure.fields);
    }
  }

  // With Google: the account takes Google's name and email; they log in with Google next.
  async function onGoogle(idToken: string) {
    setError(null);
    setFieldErrors({});
    try {
      const res = await acceptWithGoogle({ variables: { input: { token, idToken } } });
      setLeaving(true);
      const params = new URLSearchParams({ created: "1", google: "1" });
      const email = res.data?.acceptStaffInvitationWithGoogle.user.email;
      if (email) params.set("email", email);
      router.replace(`/login?${params}`);
    } catch (err) {
      const failure = apiError(readApiError(err));
      setError(failure.message);
      setFieldErrors(failure.fields);
    }
  }

  // Account created: on the way to the login page.
  if (leaving || check.loading) return <FullPageSpinner />;
  if (check.error) {
    return (
      <AuthCard panel title={t.invite.eyebrow}>
        <ErrorAlert message={apiError(readApiError(check.error)).message} />
      </AuthCard>
    );
  }

  const invitation = check.data?.invitationCheck;
  if (!invitation?.valid || !invitation.role) {
    return (
      <AuthCard
        panel
        eyebrow={t.invite.eyebrow}
        title={t.invite.invalidTitle}
        subtitle={t.invite.invalidSubtitle}
      >
        <Text color="fg.muted">{t.invite.invalidHelp}</Text>
      </AuthCard>
    );
  }

  const role = invitation.role;

  return (
    <AuthCard
      panel
      eyebrow={GREETING}
      title={t.invite.joinAs(t.invite.roles[role] ?? role)}
      subtitle={role === "JUDGE" ? t.invite.subtitleJudge : t.invite.subtitleStaff}
      footer={t.invite.footer}
    >
      <form onSubmit={onSubmit} noValidate>
        <Stack gap="5">
          <ErrorAlert message={error} />

          <AccountFields account={account} fieldErrors={fieldErrors} />

          <Button type="submit" colorPalette="brand" size="lg" loading={busy}>
            {t.invite.submit}
          </Button>

          <GoogleSignIn onCredential={onGoogle} text="continue_with" disabled={busy} />
        </Stack>
      </form>
    </AuthCard>
  );
}
